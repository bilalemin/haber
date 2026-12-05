import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import * as cheerio from 'cheerio';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  CollectedArticle,
  DailyScheduleConfig,
  HtmlValidationResult,
  OrchestratorRunState,
  SavedRunSummary,
  SourceEntry,
  SpellcheckResult,
  StepId,
  StepStatus,
  StrategicPoint,
  WorkflowLogEntry,
  WorkflowStepState,
} from './types.ts';

export const ORCHESTRATOR_DIR = path.resolve(
  process.cwd(),
  '00-00-NewsAnalyseOrchestrator'
);
export const SOURCES_DIR = path.resolve(ORCHESTRATOR_DIR, 'newsSources');
export const SOURCES_MD_PATH = path.resolve(SOURCES_DIR, 'sources.md');
export const WORKFLOW_MD_PATH = path.resolve(ORCHESTRATOR_DIR, 'WORKFLOW.md');
export const OUTPUT_DIR = path.resolve(ORCHESTRATOR_DIR, 'output');
export const LATEST_MD_PATH = path.resolve(OUTPUT_DIR, 'latest-news.md');
export const LATEST_REPORT_PATH = path.resolve(OUTPUT_DIR, 'report.html');
export const RUNS_HISTORY_PATH = path.resolve(OUTPUT_DIR, 'runs.json');
export const SEEN_ARTICLES_PATH = path.resolve(OUTPUT_DIR, 'seen-articles.json');
export const SCHEDULE_PATH = path.resolve(OUTPUT_DIR, 'schedule.json');

const KNOWN_BRAND_FEEDS: Record<string, string[]> = {
  'foreignpolicy.com': ['https://foreignpolicy.com/feed/'],
  'foreignaffairs.com': ['https://www.foreignaffairs.com/rss.xml'],
  'bbc.com': ['https://feeds.bbci.co.uk/news/world/rss.xml'],
  'bbc.co.uk': ['https://feeds.bbci.co.uk/news/world/rss.xml'],
  'aljazeera.com': ['https://www.aljazeera.com/xml/rss/all.xml'],
  'thediplomat.com': ['https://thediplomat.com/feed/'],
  'france24.com': ['https://www.france24.com/en/rss'],
  'dw.com': ['https://rss.dw.com/xml/rss-en-all'],
  'warontherocks.com': ['https://warontherocks.com/feed/'],
  'rfa.org': ['https://www.rfa.org/english/RSS'],
};

function ensureDirectories() {
  for (const dir of [ORCHESTRATOR_DIR, SOURCES_DIR, OUTPUT_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

export function isAllowedExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseSourcesMarkdown(markdown: string): SourceEntry[] {
  const entries: SourceEntry[] = [];
  const seenHosts = new Set<string>();

  const lines = markdown.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('<!--')) {
      continue;
    }
    // Match markdown link [Name](https://...)
    const mdLinkRegex = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
    let matched = false;
    let match: RegExpExecArray | null;
    while ((match = mdLinkRegex.exec(trimmed)) !== null) {
      matched = true;
      const name = match[1].trim();
      const parsed = isAllowedExternalUrl(match[2]);
      if (parsed && !seenHosts.has(parsed.hostname)) {
        seenHosts.add(parsed.hostname);
        entries.push({
          name,
          url: parsed.toString(),
          hostname: parsed.hostname.replace(/^www\./, ''),
        });
      }
    }
    if (matched) continue;

    // Match bare URL on bullet/plain line
    const bareUrlMatch = trimmed.match(/(https?:\/\/[^\s<>()]+)/);
    if (bareUrlMatch) {
      const parsed = isAllowedExternalUrl(bareUrlMatch[1]);
      if (parsed && !seenHosts.has(parsed.hostname)) {
        seenHosts.add(parsed.hostname);
        entries.push({
          name: parsed.hostname.replace(/^www\./, ''),
          url: parsed.toString(),
          hostname: parsed.hostname.replace(/^www\./, ''),
        });
      }
    }
  }
  return entries;
}

export function readSourcesMarkdown(): string {
  ensureDirectories();
  if (!fs.existsSync(SOURCES_MD_PATH)) {
    const defaultMd = `# خەۋەر مەنبەلىرى تىزىملىكى (News Sources)

- [Foreign Policy](https://foreignpolicy.com)
- [Foreign Affairs](https://www.foreignaffairs.com)
- [BBC World News](https://www.bbc.com/news/world)
- [Al Jazeera](https://www.aljazeera.com)
- [The Diplomat](https://thediplomat.com)
- [France 24](https://www.france24.com/en/)
- [Deutsche Welle (DW)](https://www.dw.com/en/)
- [War on the Rocks](https://warontherocks.com)
- [Radio Free Asia](https://www.rfa.org/english/)
- [Intelligence Online](https://www.intelligenceonline.com)
`;
    fs.writeFileSync(SOURCES_MD_PATH, defaultMd, 'utf-8');
    return defaultMd;
  }
  return fs.readFileSync(SOURCES_MD_PATH, 'utf-8');
}

export function writeSourcesMarkdown(content: string): SourceEntry[] {
  ensureDirectories();
  fs.writeFileSync(SOURCES_MD_PATH, content, 'utf-8');
  return parseSourcesMarkdown(content);
}

function createInitialSteps(): WorkflowStepState[] {
  return [
    {
      id: 'I',
      order: 0,
      titleUy: 'كىرگۈزۈش: توربەت ئادرېسلىرى',
      agentType: 'input',
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'S1',
      order: 1,
      titleUy: '1. يىغقۇچى: خەۋەر ۋە رەسىم يىغىش',
      agentType: 'hybrid',
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'S2',
      order: 2,
      titleUy: '2. مەنبە تەكشۈرگۈچى: مەزمۇن ۋە رەسىم دەلىللەش',
      agentType: 'agent',
      isDecision: true,
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'S3',
      order: 3,
      titleUy: '3. رەتلىگۈچى: ۋاقتى بويىچە Markdown ساقلاش',
      agentType: 'script',
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'S4',
      order: 4,
      titleUy: '4. ئىستراتېگىيەلىك تەھلىلچى: شەرقىي تۈركىستان 5 نۇقتا',
      agentType: 'agent',
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'S5',
      order: 5,
      titleUy: '5. تەرجىمان ئېيجېنت: ئەدەبىي ئۇيغۇرچە تەرجىمە',
      agentType: 'agent',
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'S6',
      order: 6,
      titleUy: '6. ئىملا تەكشۈرگۈچى: ئىملا ۋە ئۇسلۇب تەكشۈرۈش',
      agentType: 'agent',
      isDecision: true,
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'S7',
      order: 7,
      titleUy: '7. HTML ياسىغۇچى: RTL HTML5 دوكلات قۇرۇش',
      agentType: 'hybrid',
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'S8',
      order: 8,
      titleUy: '8. HTML تەستىقلىغۇچى: قۇرۇلما، خەت شەكلى ۋە مەنبە',
      agentType: 'hybrid',
      isDecision: true,
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'S9',
      order: 9,
      titleUy: '9. كۆرسەتكۈچى: دوكلاتنى ساقلاش ۋە كۆرسىتىش',
      agentType: 'script',
      status: 'pending',
      attempts: 0,
    },
    {
      id: 'H',
      order: 10,
      titleUy: 'ئىنسان: ئاخىرقى دوكلاتنى كۆرۈش ۋە قارار قىلىش',
      agentType: 'human',
      status: 'pending',
      attempts: 0,
    },
  ];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY تەڭشەلمىگەن. Settings > Secrets دىن ئاچقۇچنى تەڭشەڭ.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractJsonFromText<T>(raw: string): T {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const firstBracket = cleaned.indexOf('[');
    const start =
      firstBrace === -1
        ? firstBracket
        : firstBracket === -1
          ? firstBrace
          : Math.min(firstBrace, firstBracket);
    if (start !== -1) {
      const sub = cleaned.slice(start);
      const lastBrace = sub.lastIndexOf('}');
      const lastBracket = sub.lastIndexOf(']');
      const end = Math.max(lastBrace, lastBracket);
      if (end !== -1) {
        return JSON.parse(sub.slice(0, end + 1)) as T;
      }
    }
    throw new Error('JSON نەتىجىسىنى يېشىش مەغلۇپ بولدى.');
  }
}

async function fetchWithTimeout(
  url: string,
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function hostMatchesSource(candidateHost: string, sourceHost: string): boolean {
  const c = candidateHost.toLowerCase().replace(/^www\./, '');
  const s = sourceHost.toLowerCase().replace(/^www\./, '');
  if (c === s || c.endsWith('.' + s)) return true;
  if (
    (s === 'bbc.com' || s === 'bbc.co.uk') &&
    (c === 'bbc.com' || c === 'bbc.co.uk' || c.endsWith('.bbc.co.uk'))
  ) {
    return true;
  }
  return false;
}

function readSeenArticles(): Record<string, number> {
  try {
    if (!fs.existsSync(SEEN_ARTICLES_PATH)) return {};
    return JSON.parse(fs.readFileSync(SEEN_ARTICLES_PATH, 'utf-8')) as Record<
      string,
      number
    >;
  } catch {
    return {};
  }
}

function recordSeenArticles(urls: string[]): void {
  ensureDirectories();
  const seen = readSeenArticles();
  const now = Date.now();
  const cutoff = now - 14 * 24 * 60 * 60 * 1000; // keep 14 days
  for (const [k, ts] of Object.entries(seen)) {
    if (ts < cutoff) delete seen[k];
  }
  for (const u of urls) {
    seen[u] = now;
  }
  const entries = Object.entries(seen)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 600);
  fs.writeFileSync(
    SEEN_ARTICLES_PATH,
    JSON.stringify(Object.fromEntries(entries), null, 2),
    'utf-8'
  );
}

function parseTimestamp(dateStr: string | undefined): number {
  if (!dateStr) return Date.now();
  const parsed = Date.parse(dateStr);
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildFallbackSvgDataUrl(sourceName: string): string {
  const safe = escapeHtml(sourceName);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#0369a1"/></linearGradient></defs><rect width="800" height="450" fill="url(#g)"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#e2e8f0" font-family="sans-serif" font-size="28" font-weight="600">${safe}</text></svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isQuotaOrRateError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('quota') ||
    msg.includes('rate') ||
    msg.includes('503')
  );
}

function formatUserFriendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('quota')
  ) {
    return 'Gemini API ئىشلىتىش چېكى (429 RESOURCE_EXHAUSTED) توشۇپ قالدى. بىر ئاز ساقلاپ قايتا سىناڭ ياكى Settings > Secrets بۆلۈمىدىن Billing ئېچىلغان API ئاچقۇچنى تاللاڭ.';
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
    return 'Gemini API ئاچقۇچى ئىناۋەتسىز ياكى رۇخسەت يوق. Settings > Secrets بۆلۈمىدىن GEMINI_API_KEY نى تەكشۈرۈڭ.';
  }
  return msg;
}

async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`${label} مۆھلىتى (${ms / 1000}s) توشۇپ قالدى.`)),
          ms
        );
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function callGeminiWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0],
  onRetryLog?: (msg: string) => void,
  options?: { singleAttempt?: boolean; useLowThinking?: boolean; timeoutMs?: number }
) {
  const primary = params.model || 'gemini-3.1-flash-lite';
  const fallback =
    primary === 'gemini-3.1-flash-lite'
      ? 'gemini-4-hydrogen'
      : 'gemini-3.1-flash-lite';
  const modelsToTry = options?.singleAttempt ? [primary] : [primary, fallback];
  const maxAttempts = options?.singleAttempt ? 1 : 2;
  const timeoutMs = options?.timeoutMs ?? 25000;
  let lastError: unknown;

  for (let mIdx = 0; mIdx < modelsToTry.length; mIdx++) {
    const currentModel = modelsToTry[mIdx];
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const nextConfig = { ...(params.config || {}) };
        if (options?.useLowThinking && currentModel === 'gemini-4-hydrogen') {
          nextConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        } else if (currentModel === 'gemini-3.1-flash-lite') {
          delete nextConfig.thinkingConfig;
        }

        return await withTimeout(
          ai.models.generateContent({
            ...params,
            model: currentModel,
            config: nextConfig,
          }),
          timeoutMs,
          currentModel
        );
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTimeout = msg.includes('مۆھلىتى');
        if (isTimeout && mIdx < modelsToTry.length - 1) {
          if (onRetryLog) {
            onRetryLog(
              `${currentModel} ۋاقتى توشتى — زاپاس مودېل (${modelsToTry[mIdx + 1]}) بىلەن داۋاملىشىۋاتىدۇ...`
            );
          }
          break;
        }
        if (isQuotaOrRateError(err) && !options?.singleAttempt) {
          const waitMs = attempt * 2500;
          if (onRetryLog) {
            onRetryLog(
              `API سۈرئەت چېكىگە يەتتى (${currentModel}) — ${(waitMs / 1000).toFixed(1)} سېكۇنتتىن كېيىن قايتا سىنايدۇ...`
            );
          }
          await sleep(waitMs);
          continue;
        }
        if (isQuotaOrRateError(err) && mIdx < modelsToTry.length - 1) {
          break;
        }
        throw err;
      }
    }
  }
  throw lastError;
}

async function parseRssFeedText(
  xmlText: string,
  source: SourceEntry,
  seenUrls: Set<string>,
  articles: CollectedArticle[]
): Promise<void> {
  if (!xmlText.includes('<item') && !xmlText.includes('<entry')) return;
  const $ = cheerio.load(xmlText, { xmlMode: true });
  $('item, entry')
    .slice(0, 10)
    .each((_, el) => {
      const title = $(el).find('title').first().text().trim();
      const link =
        $(el).find('link').first().text().trim() ||
        $(el).find('link').first().attr('href') ||
        '';
      const pubDate =
        $(el).find('pubDate, published, updated').first().text().trim() ||
        new Date().toISOString();
      const rawDesc = $(el)
        .find('description, summary, content')
        .first()
        .text()
        .trim();
      const encodedHtml = $(el).find('content\\:encoded').first().text().trim();
      const summary = cheerio
        .load(rawDesc || encodedHtml)
        .text()
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 420);

      let imgUrl =
        $(el).find('media\\:content').first().attr('url') ||
        $(el).find('media\\:thumbnail').first().attr('url') ||
        $(el).find('enclosure[type^="image"]').first().attr('url') ||
        $(el).find('enclosure').first().attr('url') ||
        '';
      if (!imgUrl && encodedHtml) {
        const enc$ = cheerio.load(encodedHtml);
        imgUrl = enc$('img').first().attr('src') || '';
      }
      if (!imgUrl && rawDesc) {
        const desc$ = cheerio.load(rawDesc);
        imgUrl = desc$('img').first().attr('src') || '';
      }

      const parsedLink = isAllowedExternalUrl(link);
      if (
        title &&
        parsedLink &&
        hostMatchesSource(parsedLink.hostname, source.hostname) &&
        !seenUrls.has(parsedLink.toString())
      ) {
        seenUrls.add(parsedLink.toString());
        articles.push({
          id: crypto.randomUUID(),
          sourceName: source.name,
          sourceDomain: source.hostname,
          title,
          url: parsedLink.toString(),
          publishedAt: pubDate,
          publishedTimestamp: parseTimestamp(pubDate),
          imageUrl: isAllowedExternalUrl(imgUrl)?.toString() || '',
          summary: summary || title,
        });
      }
    });
}

async function scrapeDirectFromSource(
  source: SourceEntry
): Promise<{
  articles: CollectedArticle[];
  siteOgImage: string | null;
  blocked: boolean;
}> {
  const articles: CollectedArticle[] = [];
  let siteOgImage: string | null = null;
  let blocked = false;
  const seenUrls = new Set<string>();

  // 1. Try known official brand RSS feeds + standard RSS paths
  const brandFeeds = KNOWN_BRAND_FEEDS[source.hostname] || [];
  const feedUrlsToTry = [
    ...brandFeeds,
    ...['/feed/', '/feed', '/rss.xml', '/rss', '/feeds/all.xml'].map((fp) =>
      new URL(fp, source.url).toString()
    ),
  ];

  for (const feedUrl of feedUrlsToTry) {
    try {
      const res = await fetchWithTimeout(feedUrl, 8000);
      if (res.ok) {
        const text = await res.text();
        await parseRssFeedText(text, source, seenUrls, articles);
        if (articles.length > 0) break;
      }
    } catch {
      // ignore feed attempt error
    }
  }

  // 2. If still < 2 articles, fetch homepage HTML and auto-discover <link rel="alternate"> RSS or article links
  if (articles.length < 2) {
    try {
      const homeRes = await fetchWithTimeout(source.url, 9000);
      if (
        homeRes.status === 401 ||
        homeRes.status === 403 ||
        homeRes.status === 429
      ) {
        blocked = true;
      } else if (homeRes.ok) {
        const html = await homeRes.text();
        const $ = cheerio.load(html);
        const ogImg =
          $('meta[property="og:image"]').attr('content') ||
          $('meta[name="twitter:image"]').attr('content') ||
          '';
        if (ogImg) {
          try {
            const resolved = isAllowedExternalUrl(
              new URL(ogImg, source.url).toString()
            );
            if (resolved) siteOgImage = resolved.toString();
          } catch {
            // ignore
          }
        }

        // Auto-discover RSS link tag from HTML head
        const discoveredFeedHref = $(
          'link[rel="alternate"][type="application/rss+xml"], link[rel="alternate"][type="application/atom+xml"]'
        )
          .first()
          .attr('href');
        if (discoveredFeedHref) {
          try {
            const discoveredUrl = isAllowedExternalUrl(
              new URL(discoveredFeedHref, source.url).toString()
            );
            if (discoveredUrl) {
              const rssRes = await fetchWithTimeout(discoveredUrl.toString(), 7000);
              if (rssRes.ok) {
                await parseRssFeedText(
                  await rssRes.text(),
                  source,
                  seenUrls,
                  articles
                );
              }
            }
          } catch {
            // ignore
          }
        }

        if (articles.length < 2) {
          $('article a[href], h2 a[href], h3 a[href]').each((_, el) => {
            if (articles.length >= 6) return;
            const href = $(el).attr('href');
            const title = $(el).text().replace(/\s+/g, ' ').trim();
            if (!href || title.length < 18) return;
            try {
              const abs = new URL(href, source.url).toString();
              const parsed = isAllowedExternalUrl(abs);
              if (
                !parsed ||
                !hostMatchesSource(parsed.hostname, source.hostname) ||
                parsed.pathname === '/' ||
                seenUrls.has(parsed.toString())
              ) {
                return;
              }
              seenUrls.add(parsed.toString());
              const parentImg = $(el)
                .closest('article, div, li, section')
                .find('img')
                .first();
              const rawImg =
                parentImg.attr('src') || parentImg.attr('data-src') || '';
              let imgUrl = '';
              if (rawImg) {
                try {
                  imgUrl =
                    isAllowedExternalUrl(
                      new URL(rawImg, source.url).toString()
                    )?.toString() || '';
                } catch {
                  imgUrl = '';
                }
              }
              articles.push({
                id: crypto.randomUUID(),
                sourceName: source.name,
                sourceDomain: source.hostname,
                title,
                url: parsed.toString(),
                publishedAt: new Date().toISOString(),
                publishedTimestamp: Date.now(),
                imageUrl: imgUrl,
                summary: title,
              });
            } catch {
              // ignore invalid link
            }
          });
        }
      }
    } catch {
      blocked = true;
    }
  }

  // 3. Enrich each article's og:image, published time & description directly
  for (const art of articles.slice(0, 4)) {
    if (art.imageUrl && art.summary.length > 60) continue;
    try {
      const res = await fetchWithTimeout(art.url, 7000);
      if (res.ok) {
        const html = await res.text();
        const $ = cheerio.load(html);
        const ogImg =
          $('meta[property="og:image"]').attr('content') ||
          $('meta[name="twitter:image"]').attr('content') ||
          $('article img').first().attr('src') ||
          '';
        if (ogImg && !art.imageUrl) {
          try {
            const resolved = isAllowedExternalUrl(
              new URL(ogImg, art.url).toString()
            );
            if (resolved) art.imageUrl = resolved.toString();
          } catch {
            // ignore
          }
        }
        const pub =
          $('meta[property="article:published_time"]').attr('content') ||
          $('time').first().attr('datetime') ||
          '';
        if (pub) {
          art.publishedAt = pub;
          art.publishedTimestamp = parseTimestamp(pub);
        }
        const desc =
          $('meta[name="description"]').attr('content') ||
          $('meta[property="og:description"]').attr('content') ||
          $('article p').first().text().trim() ||
          '';
        if (desc && desc.length > art.summary.length) {
          art.summary = desc.replace(/\s+/g, ' ').trim().slice(0, 480);
        }
      }
    } catch {
      // ignore per-article enrichment failure
    }
  }

  return { articles, siteOgImage, blocked: articles.length === 0 && blocked };
}

async function collectViaGeminiGrounding(
  ai: GoogleGenAI,
  source: SourceEntry,
  retryHint?: string
): Promise<CollectedArticle[]> {
  const prompt = `You are Step 1 (News Collector) of a strict geopolitical news verification pipeline.
Search ONLY on the website domain "${source.hostname}" (${source.url}) for the 3 most recent real published news/analysis articles from ${source.name}.
CRITICAL RULES:
1. ONLY include articles whose URL belongs strictly to "${source.hostname}" (or its subdomains). Never include articles from other websites.
2. Do NOT fabricate titles, dates, summaries, or URLs. Every article must be grounded in actual search/URL results from ${source.hostname}.
3. For each article, provide an image URL (from the article's page / OpenGraph image on ${source.hostname} or its CDN) if available.
${retryHint ? `4. Retry note: ${retryHint}` : ''}

Return strictly a JSON array (no extra prose) of objects with fields:
- "title": string (exact article headline)
- "url": string (exact article URL on ${source.hostname})
- "publishedAt": string (ISO date or YYYY-MM-DD)
- "imageUrl": string (image URL from the article/site, or empty string if unknown)
- "summary": string (2-3 factual sentences summarizing the article)`;

  const response = await callGeminiWithRetry(
    ai,
    {
      model: 'gemini-3.1-flash-lite',
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }, { urlContext: {} }],
      },
    },
    undefined,
    { singleAttempt: true, timeoutMs: 10000 }
  );

  const rawText = response.text ?? '[]';
  let parsedItems: Array<{
    title?: string;
    url?: string;
    publishedAt?: string;
    imageUrl?: string;
    summary?: string;
  }> = [];

  try {
    const data = extractJsonFromText<unknown>(rawText);
    if (Array.isArray(data)) {
      parsedItems = data;
    } else if (
      data &&
      typeof data === 'object' &&
      Array.isArray((data as { articles?: unknown[] }).articles)
    ) {
      parsedItems = (data as { articles: typeof parsedItems }).articles;
    }
  } catch {
    parsedItems = [];
  }

  const collected: CollectedArticle[] = [];
  const seen = new Set<string>();
  for (const item of parsedItems) {
    if (!item.title || !item.url) continue;
    const validUrl = isAllowedExternalUrl(item.url);
    if (!validUrl || !hostMatchesSource(validUrl.hostname, source.hostname)) {
      continue;
    }
    const finalUrl = validUrl.toString();
    if (seen.has(finalUrl)) continue;
    seen.add(finalUrl);

    const imgValid = item.imageUrl
      ? isAllowedExternalUrl(item.imageUrl)?.toString() || ''
      : '';

    collected.push({
      id: crypto.randomUUID(),
      sourceName: source.name,
      sourceDomain: source.hostname,
      title: item.title.trim(),
      url: finalUrl,
      publishedAt: item.publishedAt?.trim() || new Date().toISOString().slice(0, 10),
      publishedTimestamp: parseTimestamp(item.publishedAt),
      imageUrl: imgValid,
      summary: (item.summary || item.title).trim(),
    });
  }

  return collected;
}

async function resolveArticleImage(
  article: CollectedArticle,
  fallbackSiteOg: string | null
): Promise<string> {
  // Check existing imageUrl
  if (article.imageUrl && isAllowedExternalUrl(article.imageUrl)) {
    try {
      const head = await fetchWithTimeout(article.imageUrl, 5000);
      const ct = head.headers.get('content-type') || '';
      if (head.ok && ct.startsWith('image/')) {
        return article.imageUrl;
      }
      if (/\.(jpe?g|png|webp|avif)(\?|$)/i.test(article.imageUrl)) {
        return article.imageUrl;
      }
    } catch {
      if (/\.(jpe?g|png|webp|avif)(\?|$)/i.test(article.imageUrl)) {
        return article.imageUrl;
      }
    }
  }

  // Try fetching article HTML for og:image
  try {
    const res = await fetchWithTimeout(article.url, 6000);
    if (res.ok) {
      const html = await res.text();
      const $ = cheerio.load(html);
      const ogImg =
        $('meta[property="og:image"]').attr('content') ||
        $('meta[name="twitter:image"]').attr('content') ||
        $('article img').first().attr('src') ||
        '';
      if (ogImg) {
        const resolved = isAllowedExternalUrl(
          new URL(ogImg, article.url).toString()
        );
        if (resolved) return resolved.toString();
      }
    }
  } catch {
    // ignore
  }

  if (fallbackSiteOg) return fallbackSiteOg;

  // Try site favicon/apple-touch-icon as clean verified visual fallback from the real domain
  const origin = new URL(article.url).origin;
  const appleIcon = `${origin}/apple-touch-icon.png`;
  try {
    const iconRes = await fetchWithTimeout(appleIcon, 4000);
    if (iconRes.ok) return appleIcon;
  } catch {
    // ignore
  }

  return buildFallbackSvgDataUrl(article.sourceName);
}

export class NewsOrchestratorEngine {
  private state: OrchestratorRunState;
  private subscribers = new Set<(state: OrchestratorRunState) => void>();
  private isAbortRequested = false;

  constructor() {
    ensureDirectories();
    const sourcesMd = readSourcesMarkdown();
    const sources = parseSourcesMarkdown(sourcesMd);
    this.state = this.createEmptyState(sources);
    this.loadLatestArtifactsIntoState();
  }

  private createEmptyState(sources: SourceEntry[]): OrchestratorRunState {
    return {
      runId: '',
      status: 'idle',
      activeStepId: null,
      startedAt: null,
      finishedAt: null,
      sources,
      steps: createInitialSteps(),
      logs: [],
      articles: [],
      rejectedArticles: [],
      markdownContent: '',
      strategicPoints: [],
      spellcheck: null,
      htmlValidation: null,
      reportHtml: '',
    };
  }

  private loadLatestArtifactsIntoState() {
    try {
      if (fs.existsSync(LATEST_MD_PATH)) {
        this.state.markdownContent = fs.readFileSync(LATEST_MD_PATH, 'utf-8');
      }
      if (fs.existsSync(LATEST_REPORT_PATH)) {
        this.state.reportHtml = fs.readFileSync(LATEST_REPORT_PATH, 'utf-8');
      }
    } catch {
      // ignore initial read error
    }
  }

  public getState(): OrchestratorRunState {
    return this.state;
  }

  public getHistory(): SavedRunSummary[] {
    try {
      if (!fs.existsSync(RUNS_HISTORY_PATH)) return [];
      const raw = fs.readFileSync(RUNS_HISTORY_PATH, 'utf-8');
      return JSON.parse(raw) as SavedRunSummary[];
    } catch {
      return [];
    }
  }

  public subscribe(cb: (state: OrchestratorRunState) => void): () => void {
    this.subscribers.add(cb);
    cb(this.state);
    return () => {
      this.subscribers.delete(cb);
    };
  }

  private emit() {
    for (const cb of this.subscribers) {
      try {
        cb(this.state);
      } catch {
        // ignore subscriber error
      }
    }
  }

  private log(
    stepId: StepId,
    level: WorkflowLogEntry['level'],
    messageUy: string
  ) {
    this.state.logs.push({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      stepId,
      level,
      messageUy,
    });
    this.emit();
  }

  private setStep(
    stepId: StepId,
    status: StepStatus,
    extra?: Partial<WorkflowStepState>
  ) {
    const step = this.state.steps.find((s) => s.id === stepId);
    if (!step) return;
    if (status === 'running' || status === 'retrying') {
      step.attempts += 1;
      step.startedAt = new Date().toISOString();
      this.state.activeStepId = stepId;
    }
    if (status === 'completed' || status === 'failed') {
      step.finishedAt = new Date().toISOString();
      if (step.startedAt) {
        step.durationMs =
          Date.parse(step.finishedAt) - Date.parse(step.startedAt);
      }
    }
    step.status = status;
    if (extra) {
      Object.assign(step, extra);
    }
    this.emit();
  }

  public abortRun() {
    if (this.state.status === 'running') {
      this.isAbortRequested = true;
      this.log('I', 'warn', 'ئىشلەتكۈچى تەرىپىدىن توختىتىش تەلىپى يوللاندى.');
    }
  }

  private checkAborted() {
    if (this.isAbortRequested) {
      throw new Error('ۋوركفلوۋ ئىشلەتكۈچى تەرىپىدىن توختىتىلدى.');
    }
  }

  public async startRun(customUrls?: string[]): Promise<void> {
    if (this.state.status === 'running') {
      throw new Error('ئوركېستراتور ھازىر ئىجرا بولۇۋاتىدۇ.');
    }

    this.isAbortRequested = false;
    ensureDirectories();

    // Parse sources from customUrls if provided, otherwise from newsSources/sources.md
    let activeSources: SourceEntry[] = [];
    if (customUrls && customUrls.length > 0) {
      const seen = new Set<string>();
      for (const u of customUrls) {
        const parsed = isAllowedExternalUrl(u);
        if (parsed && !seen.has(parsed.hostname)) {
          seen.add(parsed.hostname);
          activeSources.push({
            name: parsed.hostname.replace(/^www\./, ''),
            url: parsed.toString(),
            hostname: parsed.hostname.replace(/^www\./, ''),
          });
        }
      }
    } else {
      activeSources = parseSourcesMarkdown(readSourcesMarkdown());
    }

    if (activeSources.length === 0) {
      throw new Error(
        'ئىناۋەتلىك توربەت ئادرېسى تېپىلمىدى. newsSources/sources.md نى تەكشۈرۈڭ.'
      );
    }

    const runId = `run-${Date.now()}`;
    this.state = this.createEmptyState(activeSources);
    this.state.runId = runId;
    this.state.status = 'running';
    this.state.startedAt = new Date().toISOString();
    this.emit();

    try {
      const ai = getGeminiClient();

      // ================================================================
      // INPUT STEP (I)
      // ================================================================
      this.setStep('I', 'running', {
        summaryUy: `${activeSources.length} توربەت ئادرېسى يۈكلىنىۋاتىدۇ`,
      });
      this.log(
        'I',
        'info',
        `مەنبەلەر قوبۇل قىلىندى: ${activeSources.map((s) => s.hostname).join('، ')}`
      );
      this.setStep('I', 'completed', {
        summaryUy: `${activeSources.length} توربەت تەييارلاندى`,
        detailText: activeSources.map((s) => `- ${s.name}: ${s.url}`).join('\n'),
      });
      this.checkAborted();

      // ================================================================
      // STEP 1 & STEP 2 LOOP (Collector <-> Source & Image Verifier)
      // ================================================================
      let verifiedArticles: CollectedArticle[] = [];
      let rejectedArticles: CollectedArticle[] = [];
      const siteOgCache = new Map<string, string | null>();
      let collectionAttempt = 0;
      const maxCollectionAttempts = 2;

      while (collectionAttempt < maxCollectionAttempts) {
        collectionAttempt += 1;
        this.checkAborted();

        // --- STEP 1: Collector ---
        this.setStep(
          'S1',
          collectionAttempt === 1 ? 'running' : 'retrying',
          {
            summaryUy:
              collectionAttempt === 1
                ? 'توربەتلەردىن ئەڭ يېڭى خەۋەر ۋە رەسىملەر يىغىلىۋاتىدۇ...'
                : `قايتا يىغىش (${collectionAttempt}-قېتىم): كەم خەۋەر ياكى رەسىملەر تولۇقلىنىۋاتىدۇ...`,
          }
        );

        const previouslySeen = readSeenArticles();
        const rawCandidates: CollectedArticle[] = [];
        const perSourceBuckets: CollectedArticle[][] = [];

        await Promise.all(
          activeSources.map(async (source) => {
            if (this.isAbortRequested) return;
            this.log('S1', 'info', `${source.name} (${source.url}) تەكشۈرۈلۈۋاتىدۇ...`);
            const direct = await scrapeDirectFromSource(source);
            siteOgCache.set(source.hostname, direct.siteOgImage);

            let domainItems = direct.articles;
            if (domainItems.length > 0) {
              // Sort newest first & mark unseen fresh items
              domainItems = domainItems
                .sort((a, b) => b.publishedTimestamp - a.publishedTimestamp)
                .map((item) => ({
                  ...item,
                  isFreshUnseen: !previouslySeen[item.url],
                }));
              const unseenOnly = domainItems.filter((i) => i.isFreshUnseen);
              const selectedForDomain =
                unseenOnly.length > 0 ? unseenOnly : domainItems;
              this.log(
                'S1',
                'success',
                `${source.name} دىن ${domainItems.length} خەۋەر يىغىلدى (${unseenOnly.length} يېڭى).`
              );
              perSourceBuckets.push(selectedForDomain);
            } else {
              this.log(
                'S1',
                'info',
                `${source.name} بىۋاسىتە چەكلىمە سەۋەبلىك Gemini ئارقىلىق تەكشۈرۈلۈۋاتىدۇ...`
              );
              try {
                const grounded = await collectViaGeminiGrounding(
                  ai,
                  source,
                  collectionAttempt > 1
                    ? 'Ensure each article has a direct valid URL on this domain and an accurate publication date.'
                    : undefined
                );
                const tagged = grounded
                  .sort((a, b) => b.publishedTimestamp - a.publishedTimestamp)
                  .map((item) => ({
                    ...item,
                    isFreshUnseen: !previouslySeen[item.url],
                  }));
                if (tagged.length > 0) {
                  perSourceBuckets.push(tagged);
                }
              } catch (groundErr) {
                this.log(
                  'S1',
                  'warn',
                  `${source.name} توربېتى Cloudflare/توسۇش ياكى API چېكى سەۋەبلىك ئاتلاپ ئۆتۈلدى: ${formatUserFriendlyError(groundErr)}`
                );
              }
            }
          })
        );

        // Round-robin balanced selection across all famous channels (ensuring multi-channel diversity & max ~9 fresh items)
        let round = 0;
        const maxTotalCandidates = 9;
        while (rawCandidates.length < maxTotalCandidates) {
          let addedInRound = false;
          for (const bucket of perSourceBuckets) {
            if (round < bucket.length && rawCandidates.length < maxTotalCandidates) {
              rawCandidates.push(bucket[round]);
              addedInRound = true;
            }
          }
          if (!addedInRound) break;
          round += 1;
        }

        if (rawCandidates.length === 0) {
          throw new Error(
            'بېرىلگەن توربەتلەرنىڭ ھېچقايسىسىدىن خەۋەر ئوقۇغىلى بولمىدى. توربەت ئادرېسى ياكى API چەكلىمىسىنى تەكشۈرۈڭ.'
          );
        }

        this.setStep('S1', 'completed', {
          summaryUy: `${rawCandidates.length} خەۋەر كاندىداتى يىغىلدى`,
          detailText: rawCandidates
            .map((a) => `• [${a.sourceName}] ${a.title}\n  ${a.url}`)
            .join('\n'),
        });
        this.checkAborted();

        // --- STEP 2: Source & Image Verifier ---
        this.setStep('S2', 'running', {
          summaryUy:
            'ئەسلى توربەت مەۋجۇتلۇقى، پاكىت توغرىلىقى ۋە رەسىم دەلىللىنىۋاتىدۇ...',
        });
        this.log(
          'S2',
          'info',
          `${rawCandidates.length} خەۋەر مەنبە ۋە رەسىم بويىچە تەكشۈرۈلۈۋاتىدۇ...`
        );

        const currentVerified: CollectedArticle[] = [];
        const currentRejected: CollectedArticle[] = [];

        // Resolve images & verify host ownership
        for (const candidate of rawCandidates) {
          this.checkAborted();
          const parsedUrl = isAllowedExternalUrl(candidate.url);
          const matchingSource = activeSources.find(
            (s) => parsedUrl && hostMatchesSource(parsedUrl.hostname, s.hostname)
          );
          if (!parsedUrl || !matchingSource) {
            currentRejected.push({
              ...candidate,
              verificationStatus: 'rejected',
              verificationNote: 'توربەت ئادرېسى بەلگىلەنگەن مەنبەگە ماس كەلمىدى',
            });
            continue;
          }

          const resolvedImage = await resolveArticleImage(
            candidate,
            siteOgCache.get(matchingSource.hostname) ?? null
          );
          candidate.imageUrl = resolvedImage;
          currentVerified.push({
            ...candidate,
            verificationStatus: 'verified',
            verificationNote: 'ئەسلى مەنبە ۋە 1 رەسىم دەلىللەندى',
          });
        }

        // Gemini cross-check on candidate truthfulness & domain fidelity
        if (currentVerified.length > 0) {
          const checkPrompt = `You are Step 2 (Source & Fact Verifier).
Verify the following collected news items against these strict rules:
- Each URL must belong to one of these allowed domains: ${activeSources.map((s) => s.hostname).join(', ')}
- Each item must have a non-empty headline, factual summary, valid publication date, and non-empty imageUrl.
- Flag any item that appears fabricated, duplicated, or off-topic/non-article (e.g. a generic login page or privacy policy).

Items:
${JSON.stringify(
  currentVerified.map((a) => ({
    id: a.id,
    sourceDomain: a.sourceDomain,
    title: a.title,
    url: a.url,
    publishedAt: a.publishedAt,
    imageUrl: a.imageUrl ? 'present' : 'missing',
    summary: a.summary,
  })),
  null,
  2
)}`;

          const checkRes = await callGeminiWithRetry(
            ai,
            {
              model: 'gemini-3.1-flash-lite',
              contents: checkPrompt,
              config: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    results: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          id: { type: Type.STRING },
                          valid: { type: Type.BOOLEAN },
                          reason: { type: Type.STRING },
                        },
                        required: ['id', 'valid', 'reason'],
                      },
                    },
                  },
                  required: ['results'],
                },
              },
            },
            (msg) => this.log('S2', 'warn', msg),
            { useLowThinking: true }
          );

          try {
            const checkData = JSON.parse(checkRes.text ?? '{"results":[]}') as {
              results: Array<{ id: string; valid: boolean; reason: string }>;
            };
            const verdictMap = new Map(
              checkData.results.map((r) => [r.id, r])
            );
            const filtered: CollectedArticle[] = [];
            for (const item of currentVerified) {
              const verdict = verdictMap.get(item.id);
              if (verdict && !verdict.valid) {
                currentRejected.push({
                  ...item,
                  verificationStatus: 'rejected',
                  verificationNote: verdict.reason,
                });
              } else {
                filtered.push(item);
              }
            }
            verifiedArticles = filtered;
          } catch {
            verifiedArticles = currentVerified;
          }
        }

        rejectedArticles = currentRejected;

        if (
          verifiedArticles.length < 2 &&
          collectionAttempt < maxCollectionAttempts
        ) {
          this.log(
            'S2',
            'warn',
            `دەلىللەنگەن خەۋەر سانى يېتەرلىك ئەمەس (${verifiedArticles.length}). 1-باسقۇچقا قايتىپ قايتا يىغىلىۋاتىدۇ...`
          );
          this.setStep('S2', 'retrying', {
            summaryUy: 'دەلىللەش كەم بولغاچقا 1-باسقۇچقا قايتۇرۇلدى',
          });
          continue;
        }

        if (verifiedArticles.length === 0) {
          throw new Error(
            'بېرىلگەن توربەتلەردىن دەلىللەنگەن خەۋەر تېپىلمىدى. توربەت ئادرېسلىرىنى تەكشۈرۈپ قايتا سىناڭ.'
          );
        }

        this.setStep('S2', 'completed', {
          summaryUy: `${verifiedArticles.length} خەۋەر ۋە رەسىم دەلىللەندى (${rejectedArticles.length} چىقىرىۋېتىلدى)`,
          detailText: verifiedArticles
            .map(
              (a) =>
                `✓ [${a.sourceName}] ${a.title}\n  رەسىم: ${a.imageUrl.startsWith('data:') ? 'توربەت گرافىك بەلگىسى' : a.imageUrl}`
            )
            .join('\n'),
        });
        this.log(
          'S2',
          'success',
          `تەكشۈرۈش ئۆتتى: ${verifiedArticles.length} خەۋەر تەستىقلاندى.`
        );
        break;
      }

      this.state.articles = verifiedArticles;
      this.state.rejectedArticles = rejectedArticles;
      this.emit();
      this.checkAborted();

      // ================================================================
      // STEP 3: Chronological Markdown Sorter
      // ================================================================
      this.setStep('S3', 'running', {
        summaryUy: 'خەۋەرلەر ۋاقىت تەرتىپى بويىچە تىزىلىپ .md غا ساقلىنىۋاتىدۇ...',
      });

      const sortedArticles = [...verifiedArticles].sort(
        (a, b) => b.publishedTimestamp - a.publishedTimestamp
      );
      this.state.articles = sortedArticles;

      const mdLines = [
        `# تەكشۈرۈلگەن خەۋەرلەر توپلىمى (${new Date().toISOString().slice(0, 10)})`,
        '',
        `مەنبەلەر: ${activeSources.map((s) => `[${s.name}](${s.url})`).join(' · ')}`,
        '',
        '---',
        '',
      ];

      sortedArticles.forEach((art, idx) => {
        mdLines.push(`## ${idx + 1}. ${art.title}`);
        mdLines.push(
          `- **مەنبە**: ${art.sourceName} | **ۋاقتى**: ${art.publishedAt} | **ئەسلى ئۇلانما**: [${art.url}](${art.url})`
        );
        mdLines.push('');
        if (!art.imageUrl.startsWith('data:')) {
          mdLines.push(`![${art.title}](${art.imageUrl})`);
          mdLines.push('');
        }
        mdLines.push(art.summary);
        mdLines.push('');
      });

      const markdownContent = mdLines.join('\n');
      fs.writeFileSync(LATEST_MD_PATH, markdownContent, 'utf-8');
      this.state.markdownContent = markdownContent;

      this.setStep('S3', 'completed', {
        summaryUy: `${sortedArticles.length} خەۋەر latest-news.md غا ساقلاندى`,
        detailText: markdownContent,
      });
      this.log(
        'S3',
        'success',
        '3-باسقۇچ تامام: خەۋەرلەر ۋاقتى بويىچە تىزىلىپ output/latest-news.md غا ساقلاندى.'
      );
      this.checkAborted();

      // ================================================================
      // STEP 4: Strategic Analysis (5 Points from East Turkistan Perspective)
      // ================================================================
      this.setStep('S4', 'running', {
        summaryUy:
          'شەرقىي تۈركىستان مۇستەقىللىقى نۇقتىسىدىن 5 جەھەتتە تەھلىل يېزىلىۋاتىدۇ...',
      });
      this.log(
        'S4',
        'info',
        'شەرقىي تۈركىستان مۇستەقىللىقى نۇقتىسىدىن 5 نۇقتىلىق ئىستراتېگىيەلىك تەھلىل باشلاندى...'
      );

      const analysisPrompt = `You are Step 4 (Strategic Geopolitical Analyst).
Analyze the verified news articles below specifically from the strategic perspective of **East Turkistan's independence movement and future sovereignty (شەرقىي تۈركىستان مۇستەقىللىقى)**.

Verified News Items (newest first):
${sortedArticles
  .map(
    (a, i) =>
      `[${i + 1}] (${a.sourceName} | ${a.publishedAt}) ${a.title}\nURL: ${a.url}\nSummary: ${a.summary}`
  )
  .join('\n\n')}

Produce a rigorous, concrete, evidence-grounded strategic analysis across these EXACT 5 dimensions (connect directly to the news facts above, no generic fluff):
1. key: "geopolitics" — Geopolitical and Diplomatic Impact
2. key: "economy" — Economic and Supply-Chain Impact
3. key: "security" — Security, Military, or Technological Impact
4. key: "human_rights" — International Public Opinion and Human Rights Impact
5. key: "opportunity_risk" — Opportunities or Risks for Us (Actionable Strategic Recommendations)

Return JSON with "points" (array of 5 objects with "key" and "analysisEn" — rich 1-2 paragraph strategic analysis in English referencing the specific articles).`;

      await sleep(800);
      const analysisRes = await callGeminiWithRetry(
        ai,
        {
          model: 'gemini-3.1-flash-lite',
          contents: analysisPrompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                points: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      key: { type: Type.STRING },
                      analysisEn: { type: Type.STRING },
                    },
                    required: ['key', 'analysisEn'],
                  },
                },
              },
              required: ['points'],
            },
          },
        },
        (msg) => this.log('S4', 'warn', msg),
        { useLowThinking: true }
      );

      const analysisJson = JSON.parse(analysisRes.text ?? '{"points":[]}') as {
        points: Array<{ key: StrategicPoint['key']; analysisEn: string }>;
      };

      const headingMap: Record<StrategicPoint['key'], { index: number; uy: string }> = {
        geopolitics: { index: 1, uy: 'گېئوسىياسىي ۋە دىپلوماتىك تەسىرى' },
        economy: { index: 2, uy: 'ئىقتىسادىي ۋە تەمىنلەش زەنجىرىگە تەسىرى' },
        security: { index: 3, uy: 'بىخەتەرلىك، ھەربىي ياكى تېخنىكىلىق تەسىرى' },
        human_rights: { index: 4, uy: 'خەلقئارا جامائەت پىكرى ۋە كىشىلىك ھوقۇققا تەسىرى' },
        opportunity_risk: {
          index: 5,
          uy: 'بىز ئۈچۈن پۇرسەت ياكى خەتەر (ئەمەلىي تەۋسىيە)',
        },
      };

      let strategicPoints: StrategicPoint[] = (
        Object.keys(headingMap) as StrategicPoint['key'][]
      ).map((k) => {
        const found = analysisJson.points.find((p) => p.key === k);
        return {
          index: headingMap[k].index,
          key: k,
          headingUy: headingMap[k].uy,
          analysisEn:
            found?.analysisEn ||
            'Analysis derived from the verified geopolitical news sources.',
          analysisUy: '',
        };
      });

      this.state.strategicPoints = strategicPoints;
      this.setStep('S4', 'completed', {
        summaryUy: '5 نۇقتىلىق ئىستراتېگىيەلىك تەھلىل تاماملاندى',
        detailText: strategicPoints
          .map((p) => `${p.index}. ${p.headingUy}\n${p.analysisEn}`)
          .join('\n\n'),
      });
      this.log('S4', 'success', '4-باسقۇچ تامام: 5 نۇقتىلىق ئىستراتېگىيەلىك تەھلىل تەييارلاندى.');
      this.checkAborted();

      // ================================================================
      // STEP 5 & STEP 6 LOOP (Literary Uyghur Translator <-> Spellchecker)
      // ================================================================
      let translationAttempt = 0;
      const maxTranslationAttempts = 2;
      let spellcheckResult: SpellcheckResult | null = null;
      let spellFeedback = '';

      while (translationAttempt < maxTranslationAttempts) {
        translationAttempt += 1;
        this.checkAborted();

        // --- STEP 5: Literary Uyghur Translator ---
        this.setStep(
          'S5',
          translationAttempt === 1 ? 'running' : 'retrying',
          {
            summaryUy:
              translationAttempt === 1
                ? 'خەۋەر خۇلاسىسى ۋە 5 تەھلىل ئەدەبىي ئۇيغۇرچىغا تەرجىمە قىلىنىۋاتىدۇ...'
                : `ئىملا تەكشۈرگۈچ تەۋسىيەسى بويىچە قايتا تەھرىرلىنىۋاتىدۇ (${translationAttempt}-قېتىم)...`,
          }
        );

        const translatePrompt = `You are Step 5 (Literary Uyghur Translator Agent — تەرجىمان ئېيجېنت).
Translate ALL article headlines, article summaries, and the 5 strategic analysis points below into pure, fluent, literary Uyghur in standard Arabic script (ئۇيغۇر ئەرەب يېزىقى).
Rules:
- Use proper Uyghur orthography (ئە، ۆ، ۈ، ې، ى، ڭ، ژ، گ، چ، پ، and initial hamza ئـ before vowels like ئى، ئۇ، ئۆ، ئې، ئە، ئا).
- Use authentic Uyghur geopolitical vocabulary and smooth literary sentence flow; avoid awkward literal word-for-word phrasing.
- Use Uyghur punctuation marks («»، ، ، ؛ ، ؟).
${spellFeedback ? `\nIMPORTANT CORRECTIONS FROM SPELLCHECKER TO FIX:\n${spellFeedback}\n` : ''}
Articles to translate:
${JSON.stringify(
  sortedArticles.map((a) => ({
    id: a.id,
    title: a.title,
    summary: a.summary,
  })),
  null,
  2
)}

Strategic points to translate:
${JSON.stringify(
  strategicPoints.map((p) => ({
    key: p.key,
    headingUy: p.headingUy,
    analysisEn: p.analysisEn,
  })),
  null,
  2
)}`;

        await sleep(800);
        const transRes = await callGeminiWithRetry(
          ai,
          {
            model: 'gemini-3.1-flash-lite',
            contents: translatePrompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  articles: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        titleUy: { type: Type.STRING },
                        summaryUy: { type: Type.STRING },
                      },
                      required: ['id', 'titleUy', 'summaryUy'],
                    },
                  },
                  points: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        key: { type: Type.STRING },
                        analysisUy: { type: Type.STRING },
                      },
                      required: ['key', 'analysisUy'],
                    },
                  },
                },
                required: ['articles', 'points'],
              },
            },
          },
          (msg) => this.log('S5', 'warn', msg),
          { useLowThinking: true }
        );

        const transJson = JSON.parse(transRes.text ?? '{}') as {
          articles?: Array<{ id: string; titleUy: string; summaryUy: string }>;
          points?: Array<{ key: string; analysisUy: string }>;
        };

        const artTransMap = new Map(
          (transJson.articles ?? []).map((a) => [a.id, a])
        );
        for (const art of sortedArticles) {
          const t = artTransMap.get(art.id);
          if (t) {
            art.titleUy = t.titleUy;
            art.summaryUy = t.summaryUy;
          }
        }

        const ptTransMap = new Map(
          (transJson.points ?? []).map((p) => [p.key, p])
        );
        strategicPoints = strategicPoints.map((p) => ({
          ...p,
          analysisUy: ptTransMap.get(p.key)?.analysisUy || p.analysisUy,
        }));

        this.state.articles = sortedArticles;
        this.state.strategicPoints = strategicPoints;

        this.setStep('S5', 'completed', {
          summaryUy: 'ئەدەبىي ئۇيغۇرچە تەرجىمە تاماملاندى',
          detailText: strategicPoints
            .map((p) => `${p.index}. ${p.headingUy}\n${p.analysisUy}`)
            .join('\n\n'),
        });
        this.checkAborted();

        // --- STEP 6: Uyghur Spelling, Punctuation & Style Verifier ---
        this.setStep('S6', 'running', {
          summaryUy: 'ئۇيغۇرچە ئىملا، تىنىش بەلگىسى ۋە جۈملە ئۇسلۇبى تەكشۈرۈلۈۋاتىدۇ...',
        });

        const spellPrompt = `You are Step 6 (Strict Uyghur Orthography, Punctuation & Literary Style Proofreader — ئىملا تەكشۈرگۈچى).
Audit and polish the following Uyghur texts.
Check for:
1. Spelling accuracy in modern standard Uyghur Arabic script (proper use of ئـ before initial vowels, ە vs ه, ى vs ي, ۆ/ۈ/ۇ, ڭ, etc.).
2. Correct Uyghur punctuation («»، ، ، ؛ ، ؟).
3. Natural literary Uyghur syntax without foreign grammatical artifacts.

Input JSON:
${JSON.stringify(
  {
    articles: sortedArticles.map((a) => ({
      id: a.id,
      titleUy: a.titleUy,
      summaryUy: a.summaryUy,
    })),
    points: strategicPoints.map((p) => ({
      key: p.key,
      analysisUy: p.analysisUy,
    })),
  },
  null,
  2
)}

Return corrected texts along with "passed" (boolean: true if high quality after any minor polish, or false if major issues require re-translation), "issuesFound" (array of strings in Uyghur), and "correctionsApplied" (array of strings in Uyghur).`;

        await sleep(1000);
        const spellRes = await callGeminiWithRetry(
          ai,
          {
            model: 'gemini-3.1-flash-lite',
            contents: spellPrompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  passed: { type: Type.BOOLEAN },
                  issuesFound: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctionsApplied: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctedArticles: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        titleUy: { type: Type.STRING },
                        summaryUy: { type: Type.STRING },
                      },
                      required: ['id', 'titleUy', 'summaryUy'],
                    },
                  },
                  correctedPoints: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        key: { type: Type.STRING },
                        analysisUy: { type: Type.STRING },
                      },
                      required: ['key', 'analysisUy'],
                    },
                  },
                },
                required: [
                  'passed',
                  'issuesFound',
                  'correctionsApplied',
                  'correctedArticles',
                  'correctedPoints',
                ],
              },
            },
          },
          (msg) => this.log('S6', 'warn', msg),
          { useLowThinking: true }
        );

        const spellJson = JSON.parse(spellRes.text ?? '{}') as {
          passed: boolean;
          issuesFound: string[];
          correctionsApplied: string[];
          correctedArticles: Array<{
            id: string;
            titleUy: string;
            summaryUy: string;
          }>;
          correctedPoints: Array<{ key: string; analysisUy: string }>;
        };

        // Apply polished corrections
        const cArtMap = new Map(
          (spellJson.correctedArticles ?? []).map((a) => [a.id, a])
        );
        for (const art of sortedArticles) {
          const c = cArtMap.get(art.id);
          if (c) {
            art.titleUy = c.titleUy || art.titleUy;
            art.summaryUy = c.summaryUy || art.summaryUy;
          }
        }
        const cPtMap = new Map(
          (spellJson.correctedPoints ?? []).map((p) => [p.key, p])
        );
        strategicPoints = strategicPoints.map((p) => ({
          ...p,
          analysisUy: cPtMap.get(p.key)?.analysisUy || p.analysisUy,
        }));

        spellcheckResult = {
          passed: spellJson.passed ?? true,
          issuesFound: spellJson.issuesFound ?? [],
          correctionsApplied: spellJson.correctionsApplied ?? [],
        };
        this.state.articles = sortedArticles;
        this.state.strategicPoints = strategicPoints;
        this.state.spellcheck = spellcheckResult;

        if (
          !spellcheckResult.passed &&
          translationAttempt < maxTranslationAttempts
        ) {
          spellFeedback = spellcheckResult.issuesFound.join('\n');
          this.log(
            'S6',
            'warn',
            'ئىملا ۋە ئۇسلۇب تەكشۈرۈشىدە تۈزىتىش زۆرۈر بولدى. 5-باسقۇچقا قايتۇرۇلۇۋاتىدۇ...'
          );
          this.setStep('S6', 'retrying', {
            summaryUy: 'ئۇسلۇب تۈزىتىش ئۈچۈن 5-باسقۇچقا قايتۇرۇلدى',
          });
          continue;
        }

        this.setStep('S6', 'completed', {
          summaryUy: `ئىملا تەكشۈرۈش ئۆتتى (${spellcheckResult.correctionsApplied.length} تۈزىتىش)`,
          detailText:
            spellcheckResult.correctionsApplied.length > 0
              ? `تۈزىتىشلەر:\n${spellcheckResult.correctionsApplied.map((c) => `• ${c}`).join('\n')}`
              : 'بارلىق ئىملا، تىنىش بەلگىلىرى ۋە جۈملە قۇرۇلمىسى تەستىقلاندى.',
        });
        this.log('S6', 'success', '6-باسقۇچ تامام: ئىملا ۋە ئەدەبىي ئۇسلۇب تەستىقلاندى.');
        break;
      }

      this.checkAborted();

      // ================================================================
      // STEP 7 & STEP 8 LOOP (HTML Builder <-> HTML Validator)
      // ================================================================
      let htmlAttempt = 0;
      const maxHtmlAttempts = 2;
      let finalHtml = '';
      let htmlValidation: HtmlValidationResult | null = null;

      while (htmlAttempt < maxHtmlAttempts) {
        htmlAttempt += 1;
        this.checkAborted();

        // --- STEP 7: HTML5 Report Builder ---
        this.setStep('S7', htmlAttempt === 1 ? 'running' : 'retrying', {
          summaryUy:
            htmlAttempt === 1
              ? 'ئوڭدىن سولغا (RTL) ماسلىشىدىغان HTML5 دوكلات ھاسىل قىلىنىۋاتىدۇ...'
              : 'HTML قۇرۇلمىسى قايتا تۈزىتىلىپ ياسىلىۋاتىدۇ...',
        });

        finalHtml = this.buildHtml5Report(
          sortedArticles,
          strategicPoints,
          activeSources
        );
        this.state.reportHtml = finalHtml;

        this.setStep('S7', 'completed', {
          summaryUy: `HTML5 دوكلات قۇرۇلدى (${(finalHtml.length / 1024).toFixed(1)} KB)`,
        });
        this.checkAborted();

        // --- STEP 8: HTML Validator ---
        this.setStep('S8', 'running', {
          summaryUy:
            'HTML قۇرۇلمىسى، ئۇيغۇرچە خەت شەكلى، رەسىملەر ۋە مەنبە ئۇلانمىلىرى تەكشۈرۈلۈۋاتىدۇ...',
        });

        htmlValidation = this.validateHtml5Report(finalHtml, sortedArticles);
        this.state.htmlValidation = htmlValidation;

        if (!htmlValidation.passed && htmlAttempt < maxHtmlAttempts) {
          this.log(
            'S8',
            'warn',
            `HTML تەستىقلاشتا خاتالىق بايقالدى: ${htmlValidation.issues.join('، ')}. 7-باسقۇچقا قايتۇرۇلۇۋاتىدۇ...`
          );
          this.setStep('S8', 'retrying', {
            summaryUy: 'خاتالىق بايقالغاچقا 7-باسقۇچقا قايتۇرۇلدى',
          });
          continue;
        }

        if (!htmlValidation.passed) {
          throw new Error(
            `HTML تەستىقلاش مەغلۇپ بولدى: ${htmlValidation.issues.join('، ')}`
          );
        }

        this.setStep('S8', 'completed', {
          summaryUy: 'HTML قۇرۇلما، خەت شەكلى، رەسىم ۋە مەنبە تەستىقلاندى',
          detailText: [
            `• HTML5 / dir="rtl": ${htmlValidation.checks.hasRtlDir ? 'توغرا' : 'خاتا'}`,
            `• ئۇيغۇرچە خەت شەكلى (UKIJ Tuz / Noto Naskh Arabic / Tahoma): ${htmlValidation.checks.hasUyghurFonts ? 'توغرا' : 'خاتا'}`,
            `• بارلىق رەسىم بەلگىلىرى (<img>): ${htmlValidation.checks.allImagesPresent ? 'تولۇق' : 'كەم'}`,
            `• بارلىق مەنبە ئۇلانمىلىرى (<a href>): ${htmlValidation.checks.allSourceLinksPresent ? 'تولۇق' : 'كەم'}`,
          ].join('\n'),
        });
        this.log('S8', 'success', '8-باسقۇچ تامام: HTML5 دوكلات بارلىق ئۆلچەمدىن ئۆتتى.');
        break;
      }

      this.checkAborted();

      // ================================================================
      // STEP 9: Save & Display (Publisher)
      // ================================================================
      this.setStep('S9', 'running', {
        summaryUy: 'ئاخىرقى دوكلات report.html غا ساقلىنىپ كۆرسىتىلىۋاتىدۇ...',
      });

      fs.writeFileSync(LATEST_REPORT_PATH, finalHtml, 'utf-8');
      recordSeenArticles(sortedArticles.map((a) => a.url));
      const archivedMdName = `news-${runId}.md`;
      const archivedHtmlName = `report-${runId}.html`;
      fs.writeFileSync(
        path.resolve(OUTPUT_DIR, archivedMdName),
        markdownContent,
        'utf-8'
      );
      fs.writeFileSync(
        path.resolve(OUTPUT_DIR, archivedHtmlName),
        finalHtml,
        'utf-8'
      );

      this.state.finishedAt = new Date().toISOString();
      this.state.status = 'completed';
      this.state.activeStepId = 'H';

      const history = this.getHistory();
      history.unshift({
        runId,
        startedAt: this.state.startedAt || new Date().toISOString(),
        finishedAt: this.state.finishedAt,
        status: 'completed',
        sourceCount: activeSources.length,
        articleCount: sortedArticles.length,
        reportFile: archivedHtmlName,
        markdownFile: archivedMdName,
      });
      fs.writeFileSync(
        RUNS_HISTORY_PATH,
        JSON.stringify(history.slice(0, 20), null, 2),
        'utf-8'
      );

      this.setStep('S9', 'completed', {
        summaryUy: 'output/report.html ساقلاندى ۋە كۆرسىتىلدى',
      });
      this.setStep('H', 'completed', {
        summaryUy: 'ئىنسان تەكشۈرۈشى ئۈچۈن ئاخىرقى دوكلات تەييار',
      });
      this.log(
        'S9',
        'success',
        'بارلىق 9 باسقۇچ مۇۋەپپەقىيەتلىك تاماملاندى! ئاخىرقى دوكلات تەييار.'
      );
      this.emit();
    } catch (err) {
      const msg = formatUserFriendlyError(err);
      if (this.state.activeStepId) {
        this.setStep(this.state.activeStepId, 'failed', {
          summaryUy: msg,
        });
      }
      this.state.status = 'failed';
      this.state.finishedAt = new Date().toISOString();
      this.state.errorMessage = msg;
      this.log('I', 'error', `ئوركېستراتور توختىدى: ${msg}`);
      this.emit();
    }
  }

  private buildHtml5Report(
    articles: CollectedArticle[],
    points: StrategicPoint[],
    sources: SourceEntry[]
  ): string {
    const generatedDate = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const articleCardsHtml = articles
      .map((art, idx) => {
        const title = escapeHtml(art.titleUy || art.title);
        const origTitle = escapeHtml(art.title);
        const summary = escapeHtml(art.summaryUy || art.summary);
        const sourceName = escapeHtml(art.sourceName);
        const pubDate = escapeHtml(art.publishedAt);
        const url = escapeHtml(art.url);
        const imgUrl = escapeHtml(art.imageUrl);
        return `<article class="news-card">
          <div class="news-media">
            <img src="${imgUrl}" alt="${title}" loading="lazy" referrerpolicy="no-referrer" />
          </div>
          <div class="news-body">
            <div class="news-meta">
              <span>${idx + 1}-خەۋەر</span>
              <span>·</span>
              <span>${sourceName}</span>
              <span>·</span>
              <time>${pubDate}</time>
            </div>
            <h3>${title}</h3>
            <p class="orig-title" dir="ltr">${origTitle}</p>
            <p class="news-summary">${summary}</p>
            <a class="source-link" href="${url}" target="_blank" rel="noopener noreferrer">ئەسلى مەنبەنى ئوقۇش ↗</a>
          </div>
        </article>`;
      })
      .join('\n');

    const analysisHtml = points
      .map(
        (pt) => `<section class="analysis-block">
          <h3>${pt.index}. ${escapeHtml(pt.headingUy)}</h3>
          <p>${escapeHtml(pt.analysisUy)}</p>
        </section>`
      )
      .join('\n');

    const sourcesFooterHtml = sources
      .map(
        (s) =>
          `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.name)}</a>`
      )
      .join(' · ');

    return `<!doctype html>
<html lang="ug" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>خەۋەر تەھلىل دوكلاتى — شەرقىي تۈركىستان ئىستراتېگىيەلىك نۇقتىسى</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --border: #e2e8f0;
      --ink: #0f172a;
      --muted: #475569;
      --accent: #0369a1;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: 'Noto Naskh Arabic', 'UKIJ Tuz', 'Tahoma', sans-serif;
      line-height: 1.85;
    }
    .container {
      max-width: 1080px;
      margin: 0 auto;
      padding: 32px 20px 64px;
    }
    header.report-header {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 28px 32px;
      margin-bottom: 28px;
    }
    .report-kicker {
      font-size: 13px;
      color: var(--accent);
      font-weight: 600;
      margin-bottom: 8px;
    }
    h1 {
      margin: 0 0 12px;
      font-size: clamp(1.5rem, 3vw, 2.2rem);
      line-height: 1.45;
    }
    .report-meta {
      font-size: 13px;
      color: var(--muted);
    }
    .section-title {
      font-size: 1.35rem;
      margin: 36px 0 16px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border);
    }
    .analysis-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 16px;
    }
    .analysis-block {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 20px 24px;
    }
    .analysis-block h3 {
      margin: 0 0 10px;
      font-size: 1.12rem;
      color: var(--accent);
    }
    .analysis-block p {
      margin: 0;
      font-size: 1rem;
      color: var(--ink);
    }
    .news-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(310px, 1fr));
      gap: 20px;
    }
    .news-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .news-media {
      aspect-ratio: 16 / 9;
      background: #0f172a;
      overflow: hidden;
    }
    .news-media img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .news-body {
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .news-meta {
      font-size: 12px;
      color: var(--muted);
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 8px;
    }
    .news-body h3 {
      margin: 0 0 8px;
      font-size: 1.08rem;
      line-height: 1.55;
    }
    .orig-title {
      margin: 0 0 10px;
      font-size: 12px;
      color: var(--muted);
      font-family: system-ui, -apple-system, sans-serif;
    }
    .news-summary {
      margin: 0 0 16px;
      font-size: 0.95rem;
      color: #1e293b;
      flex: 1;
    }
    .source-link {
      display: inline-block;
      color: var(--accent);
      font-weight: 600;
      font-size: 14px;
      text-decoration: none;
    }
    .source-link:hover { text-decoration: underline; }
    footer.report-footer {
      margin-top: 44px;
      padding-top: 20px;
      border-top: 1px solid var(--border);
      font-size: 13px;
      color: var(--muted);
    }
    footer.report-footer a {
      color: var(--accent);
      text-decoration: none;
    }
  </style>
</head>
<body>
  <div class="container">
    <header class="report-header">
      <div class="report-kicker">ئىستراتېگىيەلىك خەۋەر تەھلىل دوكلاتى</div>
      <h1>خەلقئارالىق خەۋەرلەر خۇلاسىسى ۋە شەرقىي تۈركىستان مۇستەقىللىقى نۇقتىسىدىن 5 تەھلىل</h1>
      <div class="report-meta">
        تەييارلانغان ۋاقىت: <span dir="ltr">${generatedDate} UTC</span> · دەلىللەنگەن خەۋەر سانى: ${articles.length} · مەنبەلەر: ${sources.length}
      </div>
    </header>

    <h2 class="section-title">1-قىسىم: شەرقىي تۈركىستان مۇستەقىللىقى نۇقتىسىدىن 5 تەھلىل</h2>
    <div class="analysis-grid">
      ${analysisHtml}
    </div>

    <h2 class="section-title">2-قىسىم: دەلىللەنگەن ئەڭ يېڭى خەۋەرلەر (${articles.length})</h2>
    <div class="news-grid">
      ${articleCardsHtml}
    </div>

    <footer class="report-footer">
      دەلىللەنگەن مەنبەلەر: ${sourcesFooterHtml}
    </footer>
  </div>
</body>
</html>`;
  }

  private validateHtml5Report(
    html: string,
    articles: CollectedArticle[]
  ): HtmlValidationResult {
    const $ = cheerio.load(html);
    const hasDoctypeAndHtml =
      html.toLowerCase().includes('<!doctype html>') && $('html').length === 1;
    const hasRtlDir = $('html').attr('dir') === 'rtl';
    const hasHeadAndBody = $('head').length === 1 && $('body').length === 1;
    const styleText = $('style').text();
    const hasUyghurFonts =
      styleText.includes('UKIJ Tuz') &&
      styleText.includes('Noto Naskh Arabic') &&
      styleText.includes('Tahoma');

    const imgSrcs = $('img')
      .map((_, el) => $(el).attr('src') || '')
      .get();
    const allImagesPresent =
      imgSrcs.length >= articles.length &&
      imgSrcs.every((src) => src.trim().length > 0);

    const hrefs = $('a[href]')
      .map((_, el) => $(el).attr('href') || '')
      .get();
    const allSourceLinksPresent = articles.every((a) =>
      hrefs.includes(a.url)
    );

    const issues: string[] = [];
    if (!hasDoctypeAndHtml) issues.push('HTML5 DOCTYPE ياكى <html> بەلگىسى كەم');
    if (!hasRtlDir) issues.push('dir="rtl" خاسلىقى يوق');
    if (!hasHeadAndBody) issues.push('<head> ياكى <body> قۇرۇلمىسى كەم');
    if (!hasUyghurFonts) issues.push('ئۇيغۇرچە خەت شەكلى تولۇق بېكىتىلمىگەن');
    if (!allImagesPresent) issues.push('بەزى خەۋەرلەرنىڭ رەسىم بەلگىسى كەم');
    if (!allSourceLinksPresent)
      issues.push('بەزى ئەسلى مەنبە ئۇلانمىلىرى دوكلاتتا كەم');

    return {
      passed: issues.length === 0,
      checks: {
        hasDoctypeAndHtml,
        hasRtlDir,
        hasHeadAndBody,
        hasUyghurFonts,
        allImagesPresent,
        allSourceLinksPresent,
      },
      issues,
    };
  }

  public getSchedule(): DailyScheduleConfig {
    ensureDirectories();
    try {
      if (fs.existsSync(SCHEDULE_PATH)) {
        return JSON.parse(
          fs.readFileSync(SCHEDULE_PATH, 'utf-8')
        ) as DailyScheduleConfig;
      }
    } catch {
      // ignore
    }
    const defaultCfg: DailyScheduleConfig = {
      enabled: true,
      dailyTime: '08:00',
      lastAutoRunDate: null,
    };
    fs.writeFileSync(
      SCHEDULE_PATH,
      JSON.stringify(defaultCfg, null, 2),
      'utf-8'
    );
    return defaultCfg;
  }

  public updateSchedule(
    patch: Partial<Pick<DailyScheduleConfig, 'enabled' | 'dailyTime'>>
  ): DailyScheduleConfig {
    const current = this.getSchedule();
    const next: DailyScheduleConfig = {
      enabled:
        typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
      dailyTime:
        typeof patch.dailyTime === 'string' &&
        /^\d{2}:\d{2}$/.test(patch.dailyTime)
          ? patch.dailyTime
          : current.dailyTime,
      lastAutoRunDate: current.lastAutoRunDate,
    };
    fs.writeFileSync(SCHEDULE_PATH, JSON.stringify(next, null, 2), 'utf-8');
    return next;
  }

  public clearSeenHistory(): void {
    if (fs.existsSync(SEEN_ARTICLES_PATH)) {
      fs.unlinkSync(SEEN_ARTICLES_PATH);
    }
  }

  public startScheduler(): void {
    setInterval(() => {
      const cfg = this.getSchedule();
      if (!cfg.enabled || this.state.status === 'running') return;
      const now = new Date();
      const today = now.toISOString().slice(0, 10);
      if (cfg.lastAutoRunDate === today) return;

      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const currentHHMM = `${hh}:${mm}`;

      if (currentHHMM >= cfg.dailyTime) {
        const updated = { ...cfg, lastAutoRunDate: today };
        fs.writeFileSync(
          SCHEDULE_PATH,
          JSON.stringify(updated, null, 2),
          'utf-8'
        );
        void this.startRun().catch(() => {});
      }
    }, 60000);
  }
}

export const orchestratorEngine = new NewsOrchestratorEngine();

