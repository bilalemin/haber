import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  isAllowedExternalUrl,
  LATEST_MD_PATH,
  LATEST_REPORT_PATH,
  orchestratorEngine,
  OUTPUT_DIR,
  parseSourcesMarkdown,
  readSourcesMarkdown,
  WORKFLOW_MD_PATH,
  writeSourcesMarkdown,
} from './00-00-NewsAnalyseOrchestrator/orchestrator.ts';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '2mb' }));

  // Health endpoint (used by قوزغىتىش.bat & monitoring)
  app.get('/api/health', (_req, res) => {
    const state = orchestratorEngine.getState();
    res.json({
      ok: true,
      status: state.status,
      activeStepId: state.activeStepId,
    });
  });

  // Current workflow state & run history
  app.get('/api/state', (_req, res) => {
    res.json({
      state: orchestratorEngine.getState(),
      history: orchestratorEngine.getHistory(),
    });
  });

  // Real-time SSE stream for live workflow diagram updates
  app.get('/api/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const unsubscribe = orchestratorEngine.subscribe((state) => {
      res.write(`data: ${JSON.stringify(state)}\n\n`);
    });

    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 15000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  // Read & update 00-00-NewsAnalyseOrchestrator/newsSources/sources.md
  app.get('/api/sources', (_req, res) => {
    const markdown = readSourcesMarkdown();
    const parsed = parseSourcesMarkdown(markdown);
    res.json({
      markdown,
      parsed,
      filePath: '00-00-NewsAnalyseOrchestrator/newsSources/sources.md',
    });
  });

  app.put('/api/sources', (req, res) => {
    const markdown = req.body?.markdown;
    if (typeof markdown !== 'string' || markdown.trim().length === 0) {
      res.status(400).json({ error: 'مەنبە ھۆججىتىنىڭ مەزمۇنى بوش بولسا بولمايدۇ.' });
      return;
    }
    const parsed = writeSourcesMarkdown(markdown);
    res.json({
      markdown,
      parsed,
      filePath: '00-00-NewsAnalyseOrchestrator/newsSources/sources.md',
    });
  });

  // Trigger 9-step orchestrator workflow
  app.post('/api/run', (req, res) => {
    const rawUrls = req.body?.urls;
    let customUrls: string[] | undefined;

    if (Array.isArray(rawUrls) && rawUrls.length > 0) {
      customUrls = [];
      for (const u of rawUrls) {
        if (typeof u !== 'string') continue;
        const validated = isAllowedExternalUrl(u);
        if (!validated) {
          res.status(400).json({
            error: `ئىناۋەتسىز ياكى چەكلەنگەن توربەت ئادرېسى: ${String(u)}`,
          });
          return;
        }
        customUrls.push(validated.toString());
      }
    }

    if (orchestratorEngine.getState().status === 'running') {
      res.status(409).json({
        error: 'ئوركېستراتور ھازىر ئىجرا بولۇۋاتىدۇ.',
      });
      return;
    }

    // Start asynchronously so client receives live SSE updates
    void orchestratorEngine.startRun(customUrls).catch(() => {
      // Errors are captured in orchestratorEngine state & emitted to SSE
    });

    res.status(202).json({ started: true });
  });

  app.post('/api/abort', (_req, res) => {
    orchestratorEngine.abortRun();
    res.json({ aborted: true });
  });

  // Daily scheduler configuration
  app.get('/api/schedule', (_req, res) => {
    res.json(orchestratorEngine.getSchedule());
  });

  app.put('/api/schedule', (req, res) => {
    const enabled = req.body?.enabled;
    const dailyTime = req.body?.dailyTime;
    const updated = orchestratorEngine.updateSchedule({
      enabled: typeof enabled === 'boolean' ? enabled : undefined,
      dailyTime: typeof dailyTime === 'string' ? dailyTime : undefined,
    });
    res.json(updated);
  });

  app.post('/api/seen/clear', (_req, res) => {
    orchestratorEngine.clearSeenHistory();
    res.json({ cleared: true });
  });

  // Read WORKFLOW.md and latest-news.md
  app.get('/api/docs/workflow', (_req, res) => {
    const markdown = fs.existsSync(WORKFLOW_MD_PATH)
      ? fs.readFileSync(WORKFLOW_MD_PATH, 'utf-8')
      : '';
    res.json({
      markdown,
      filePath: '00-00-NewsAnalyseOrchestrator/WORKFLOW.md',
    });
  });

  app.get('/api/docs/latest-news', (_req, res) => {
    const markdown = fs.existsSync(LATEST_MD_PATH)
      ? fs.readFileSync(LATEST_MD_PATH, 'utf-8')
      : '';
    res.json({
      markdown,
      filePath: '00-00-NewsAnalyseOrchestrator/output/latest-news.md',
    });
  });

  // Serve generated report.html directly
  const serveReportHandler = (req: express.Request, res: express.Response) => {
    if (!fs.existsSync(LATEST_REPORT_PATH)) {
      res
        .status(404)
        .setHeader('Content-Type', 'text/html; charset=utf-8')
        .send(
          '<!doctype html><html lang="ug" dir="rtl"><body style="font-family:Tahoma,sans-serif;padding:40px;text-align:center;"><h2>تېخى دوكلات ھاسىل قىلىنمىدى</h2><p>باشقۇرۇش بېتىدىن «تەھلىلنى باشلاش» كۇنۇپكىسىنى بېسىڭ.</p></body></html>'
        );
      return;
    }
    const html = fs.readFileSync(LATEST_REPORT_PATH, 'utf-8');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', 'attachment; filename="report.html"');
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  };

  app.get('/api/report/latest', serveReportHandler);
  app.get('/report.html', serveReportHandler);

  // Serve archived report/markdown strictly confined to OUTPUT_DIR
  app.get('/api/output/:filename', (req, res) => {
    const safeName = path.basename(req.params.filename || '');
    const resolved = path.resolve(OUTPUT_DIR, safeName);
    if (!resolved.startsWith(OUTPUT_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'ھۆججەت تېپىلمىدى.' });
      return;
    }
    if (safeName.endsWith('.html')) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(fs.readFileSync(resolved, 'utf-8'));
      return;
    }
    res.json({
      filename: safeName,
      content: fs.readFileSync(resolved, 'utf-8'),
    });
  });

  // Vite middleware in dev / static dist in prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  orchestratorEngine.startScheduler();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NewsAnalyseOrchestrator running on http://localhost:${PORT}`);
  });
}

startServer();
