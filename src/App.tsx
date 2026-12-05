import React, { useEffect, useState } from 'react';
import { Play, Square, AlertCircle, CheckCircle2, ArrowLeft, CalendarClock } from 'lucide-react';
import type {
  DailyScheduleConfig,
  OrchestratorRunState,
  SavedRunSummary,
  SourceEntry,
  StepId,
} from '../00-00-NewsAnalyseOrchestrator/types';
import { WorkflowSchematic } from './components/WorkflowSchematic';
import { StepInspector } from './components/StepInspector';
import { SourcesEditor } from './components/SourcesEditor';
import { DocsViewer } from './components/DocsViewer';
import { ReportViewer } from './components/ReportViewer';

type ActiveTab = 'workflow' | 'sources' | 'docs' | 'report';

const STATUS_TEXT_UY: Record<OrchestratorRunState['status'], string> = {
  idle: 'تەييار',
  running: 'ئىجرا بولۇۋاتىدۇ',
  completed: 'تاماملاندى',
  failed: 'خاتالىق كۆرۈلدى',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('workflow');
  const [runState, setRunState] = useState<OrchestratorRunState | null>(null);
  const [history, setHistory] = useState<SavedRunSummary[]>([]);
  const [selectedStepId, setSelectedStepId] = useState<StepId>('S1');
  const [customUrlInput, setCustomUrlInput] = useState('');
  const [actionError, setActionError] = useState('');
  const [schedule, setSchedule] = useState<DailyScheduleConfig>({
    enabled: true,
    dailyTime: '08:00',
    lastAutoRunDate: null,
  });

  // Load initial state, history & schedule, then subscribe to live SSE stream
  useEffect(() => {
    fetch('/api/state')
      .then((r) => r.json())
      .then((data) => {
        if (data.state) setRunState(data.state);
        if (data.history) setHistory(data.history);
      })
      .catch(() => {});

    fetch('/api/schedule')
      .then((r) => r.json())
      .then((cfg) => {
        if (cfg && typeof cfg.enabled === 'boolean') setSchedule(cfg);
      })
      .catch(() => {});

    const es = new EventSource('/api/stream');
    es.onmessage = (event) => {
      try {
        const nextState = JSON.parse(event.data) as OrchestratorRunState;
        setRunState(nextState);
        if (nextState.status === 'running' && nextState.activeStepId) {
          setSelectedStepId(nextState.activeStepId);
        }
        if (nextState.status === 'completed') {
          fetch('/api/state')
            .then((r) => r.json())
            .then((d) => {
              if (d.history) setHistory(d.history);
            })
            .catch(() => {});
        }
      } catch {
        // ignore malformed chunk
      }
    };

    return () => {
      es.close();
    };
  }, []);

  const isRunning = runState?.status === 'running';

  const handleStartRun = async () => {
    setActionError('');
    const customUrls = customUrlInput
      .split(/[\s,\n]+/)
      .map((u) => u.trim())
      .filter((u) => u.length > 0);

    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          customUrls.length > 0 ? { urls: customUrls } : {}
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || 'ئىجرا قىلىشنى باشلاش مەغلۇپ بولدى.');
        return;
      }
      setActiveTab('workflow');
    } catch {
      setActionError('مۇلازىمەت بىلەن ئالاقە قىلىش مەغلۇپ بولدى.');
    }
  };

  const handleAbortRun = async () => {
    try {
      await fetch('/api/abort', { method: 'POST' });
    } catch {
      // ignore
    }
  };

  const handleSourcesUpdated = (sources: SourceEntry[]) => {
    setRunState((prev) => (prev ? { ...prev, sources } : prev));
  };

  const handleScheduleChange = async (
    patch: Partial<Pick<DailyScheduleConfig, 'enabled' | 'dailyTime'>>
  ) => {
    const optimistic = { ...schedule, ...patch };
    setSchedule(optimistic);
    try {
      const res = await fetch('/api/schedule', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const updated = (await res.json()) as DailyScheduleConfig;
        setSchedule(updated);
      }
    } catch {
      // ignore
    }
  };

  const activeStepObj = runState?.steps.find(
    (s) => s.id === runState.activeStepId
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Strict 3-Zone Top Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <a
            href="#workflow"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('workflow');
            }}
            className="text-lg font-bold text-slate-900 whitespace-nowrap shrink-0"
          >
            خەۋەر تەھلىل ئوركېستراتورى
          </a>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(
              [
                ['workflow', 'ۋوركفلوۋ كۆزىتىش'],
                ['sources', 'مەنبە تىزىملىكى'],
                ['docs', 'Markdown ئارخىپى'],
                ['report', 'ئاخىرقى دوكلات'],
              ] as [ActiveTab, string][]
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tabId
                    ? 'border-sky-700 text-sky-800 font-semibold'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary CTA Button */}
          <div className="flex items-center shrink-0">
            {isRunning ? (
              <button
                type="button"
                onClick={handleAbortRun}
                className="px-4 py-2 text-xs font-medium bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
                <span>توختىتىش</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartRun}
                className="px-4 py-2 text-xs font-medium bg-sky-700 text-white rounded-lg hover:bg-sky-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>تەھلىلنى باشلاش</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="md:hidden border-t border-slate-200 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium">
          {(
            [
              ['workflow', 'ۋوركفلوۋ كۆزىتىش'],
              ['sources', 'مەنبە تىزىملىكى'],
              ['docs', 'Markdown ئارخىپى'],
              ['report', 'ئاخىرقى دوكلات'],
            ] as [ActiveTab, string][]
          ).map(([tabId, label]) => (
            <button
              key={tabId}
              type="button"
              onClick={() => setActiveTab(tabId)}
              className={`py-1 border-b-2 whitespace-nowrap shrink-0 ${
                activeTab === tabId
                  ? 'border-sky-700 text-sky-800 font-semibold'
                  : 'border-transparent text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-6">
        {/* Workspace Control & Status Bar (Clean unboxed metadata + quick URL input) */}
        <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-medium text-slate-800">
                  ھالەت: {runState ? STATUS_TEXT_UY[runState.status] : 'ئۇلىنىۋاتىدۇ...'}
                </span>
                {activeStepObj && isRunning && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-sky-700 font-medium">
                      ھازىرقى باسقۇچ: {activeStepObj.titleUy}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  ئاكتىپ مەنبەلەر: {runState?.sources.length ?? 0}
                </span>
                {runState && runState.articles.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      دەلىللەنگەن خەۋەر: {runState.articles.length}
                    </span>
                  </>
                )}
              </div>
              <div className="text-xs text-slate-500">
                مەنبە توربەتلەر:{' '}
                {runState?.sources.map((s) => s.name).join(' · ') ||
                  'newsSources/sources.md'}
              </div>
            </div>

            {runState?.status === 'completed' && runState.reportHtml && (
              <button
                type="button"
                onClick={() => setActiveTab('report')}
                className="px-3.5 py-2 text-xs font-medium bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg hover:bg-emerald-100 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>دوكلات تەييار — كۆرۈش</span>
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              type="text"
              dir={customUrlInput.trim().length > 0 ? 'ltr' : 'rtl'}
              value={customUrlInput}
              onChange={(e) => setCustomUrlInput(e.target.value)}
              disabled={isRunning}
              placeholder="ئىختىيارىي: بىر ياكى بىر قانچە URL كىرگۈزۈڭ (بوش قالدۇرسىڭىز newsSources/sources.md دىكى داڭلىق قاناللار ئىشلىتىلىدۇ)"
              className="flex-1 px-3.5 py-2 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
            />
            <div className="flex items-center gap-2 shrink-0">
              <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
                <CalendarClock className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                  <input
                    type="checkbox"
                    checked={schedule.enabled}
                    onChange={(e) =>
                      void handleScheduleChange({ enabled: e.target.checked })
                    }
                    className="rounded border-slate-300 text-sky-700 focus:ring-sky-600"
                  />
                  <span>كۈندىلىك ئاپتوماتىك يېڭىلاش</span>
                </label>
                <input
                  type="time"
                  dir="ltr"
                  value={schedule.dailyTime}
                  disabled={!schedule.enabled}
                  onChange={(e) =>
                    void handleScheduleChange({ dailyTime: e.target.value })
                  }
                  className="font-mono-tabular text-xs bg-white border border-slate-300 rounded px-1.5 py-0.5 disabled:opacity-50"
                />
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('sources')}
                className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap cursor-pointer"
              >
                قاناللارنى باشقۇرۇش
              </button>
            </div>
          </div>

          {(actionError || runState?.errorMessage) && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{actionError || runState?.errorMessage}</span>
            </div>
          )}
        </section>

        {/* Tab Views */}
        {activeTab === 'workflow' && runState && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6">
              <WorkflowSchematic
                steps={runState.steps}
                activeStepId={runState.activeStepId}
                selectedStepId={selectedStepId}
                onSelectStep={setSelectedStepId}
              />
            </div>
            <div className="lg:col-span-6">
              <StepInspector
                runState={runState}
                selectedStepId={selectedStepId}
                onOpenReportTab={() => setActiveTab('report')}
              />
            </div>
          </div>
        )}

        {activeTab === 'sources' && (
          <SourcesEditor onSourcesUpdated={handleSourcesUpdated} />
        )}

        {activeTab === 'docs' && (
          <DocsViewer
            latestMarkdown={runState?.markdownContent ?? ''}
            history={history}
          />
        )}

        {activeTab === 'report' && (
          <ReportViewer
            reportHtml={runState?.reportHtml ?? ''}
            strategicPoints={runState?.strategicPoints ?? []}
            onStartRun={handleStartRun}
            isRunning={isRunning}
          />
        )}
      </main>
    </div>
  );
}
