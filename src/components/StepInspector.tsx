import React from 'react';
import { ExternalLink, Check, X } from 'lucide-react';
import type {
  OrchestratorRunState,
  StepId,
} from '../../00-00-NewsAnalyseOrchestrator/types';

interface StepInspectorProps {
  runState: OrchestratorRunState;
  selectedStepId: StepId;
  onOpenReportTab: () => void;
}

export const StepInspector: React.FC<StepInspectorProps> = ({
  runState,
  selectedStepId,
  onOpenReportTab,
}) => {
  const step = runState.steps.find((s) => s.id === selectedStepId);
  const stepLogs = runState.logs.filter((l) => l.stepId === selectedStepId);

  return (
    <div className="space-y-5">
      {/* Selected Step Detail Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-start justify-between gap-4 pb-3 mb-4 border-b border-slate-200">
          <div>
            <div className="text-xs text-slate-500">تاللانغان باسقۇچ تەپسىلاتى</div>
            <h3 className="text-base font-bold text-slate-900 mt-0.5">
              {step?.titleUy ?? 'باسقۇچ'}
            </h3>
          </div>
          {step?.durationMs !== undefined && (
            <span className="text-xs text-slate-500 font-mono-tabular" dir="ltr">
              {(step.durationMs / 1000).toFixed(2)}s
            </span>
          )}
        </div>

        {step?.summaryUy ? (
          <p className="text-sm text-slate-700 mb-4">{step.summaryUy}</p>
        ) : (
          <p className="text-sm text-slate-500 mb-4">
            بۇ باسقۇچ تېخى ئىجرا قىلىنمىدى. يۇقىرىدىن «تەھلىلنى باشلاش» كۇنۇپكىسىنى بېسىڭ.
          </p>
        )}

        {/* Contextual rich output depending on step */}
        {(selectedStepId === 'S1' || selectedStepId === 'S2') &&
          runState.articles.length > 0 && (
            <div className="space-y-3 mb-4">
              <div className="text-xs font-semibold text-slate-700">
                دەلىللەنگەن خەۋەرلەر ({runState.articles.length})
              </div>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                {runState.articles.map((art) => (
                  <div key={art.id} className="p-3 bg-white flex items-start gap-3">
                    <img
                      src={art.imageUrl}
                      alt={art.title}
                      referrerPolicy="no-referrer"
                      className="w-20 h-14 object-cover rounded border border-slate-200 bg-slate-100 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs text-slate-500">
                        {art.sourceName} · <span dir="ltr">{art.publishedAt}</span>
                      </div>
                      <div className="text-sm font-medium text-slate-900 mt-0.5 leading-snug">
                        {art.titleUy || art.title}
                      </div>
                      <a
                        href={art.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline mt-1"
                        dir="ltr"
                      >
                        <span className="truncate max-w-xs">{art.url}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

        {selectedStepId === 'S3' && runState.markdownContent && (
          <div className="mb-4">
            <div className="text-xs font-semibold text-slate-700 mb-2">
              output/latest-news.md مەزمۇنى
            </div>
            <pre
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 overflow-x-auto max-h-72 text-slate-800 whitespace-pre-wrap"
              dir="auto"
            >
              {runState.markdownContent}
            </pre>
          </div>
        )}

        {(selectedStepId === 'S4' || selectedStepId === 'S5') &&
          runState.strategicPoints.length > 0 && (
            <div className="space-y-3 mb-4">
              <div className="text-xs font-semibold text-slate-700">
                شەرقىي تۈركىستان مۇستەقىللىقى نۇقتىسىدىن 5 تەھلىل
              </div>
              {runState.strategicPoints.map((pt) => (
                <div
                  key={pt.key}
                  className="p-3 rounded-lg border border-slate-200 bg-slate-50/70"
                >
                  <div className="text-sm font-semibold text-sky-800 mb-1">
                    {pt.index}. {pt.headingUy}
                  </div>
                  <p className="text-sm text-slate-800 leading-relaxed">
                    {selectedStepId === 'S4'
                      ? pt.analysisEn
                      : pt.analysisUy || pt.analysisEn}
                  </p>
                </div>
              ))}
            </div>
          )}

        {selectedStepId === 'S6' && runState.spellcheck && (
          <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 mb-4 space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              ئىملا تەكشۈرۈش نەتىجىسى:{' '}
              {runState.spellcheck.passed ? 'ئۆتتى' : 'قايتا تەھرىرلەندى'}
            </div>
            {runState.spellcheck.correctionsApplied.length > 0 && (
              <ul className="text-xs text-slate-700 space-y-1 list-disc pr-4">
                {runState.spellcheck.correctionsApplied.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {(selectedStepId === 'S7' || selectedStepId === 'S8') &&
          runState.htmlValidation && (
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 mb-4 space-y-2">
              <div className="text-xs font-semibold text-slate-800">
                HTML5 قۇرۇلما تەستىقى
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  ['HTML5 DOCTYPE', runState.htmlValidation.checks.hasDoctypeAndHtml],
                  ['dir="rtl" يۆنىلىشى', runState.htmlValidation.checks.hasRtlDir],
                  ['head / body قۇرۇلمىسى', runState.htmlValidation.checks.hasHeadAndBody],
                  ['ئۇيغۇرچە خەت شەكلى', runState.htmlValidation.checks.hasUyghurFonts],
                  ['رەسىم بەلگىلىرى (<img>)', runState.htmlValidation.checks.allImagesPresent],
                  ['مەنبە ئۇلانمىلىرى (<a href>)', runState.htmlValidation.checks.allSourceLinksPresent],
                ].map(([label, ok], idx) => (
                  <div key={idx} className="flex items-center gap-2 text-slate-700">
                    {ok ? (
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <X className="w-4 h-4 text-red-600 shrink-0" />
                    )}
                    <span>{label as string}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

        {(selectedStepId === 'S9' || selectedStepId === 'H') &&
          runState.reportHtml && (
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <button
                type="button"
                onClick={onOpenReportTab}
                className="px-4 py-2 text-sm font-medium bg-sky-700 text-white rounded-lg hover:bg-sky-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                دوكلاتنى كۆرۈش
              </button>
              <a
                href="/report.html"
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 text-sm font-medium bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>يېڭى بەتتە ئېچىش</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          )}

        {step?.detailText &&
          selectedStepId !== 'S3' &&
          selectedStepId !== 'S4' &&
          selectedStepId !== 'S5' && (
            <pre
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 overflow-x-auto max-h-60 text-slate-700 whitespace-pre-wrap"
              dir="auto"
            >
              {step.detailText}
            </pre>
          )}
      </div>

      {/* Live Execution Log */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">
            ئىجرا جەريانى خاتىرىسى
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            {stepLogs.length > 0
              ? `${stepLogs.length} قۇر (باسقۇچ)`
              : `${runState.logs.length} قۇر (ئومۇمىي)`}
          </span>
        </div>

        {runState.logs.length === 0 ? (
          <p className="text-xs text-slate-500">
            ئىجرا باشلانغاندا ھەر بىر قەدەم خاتىرىسى بۇ يەردە كۆرۈنىدۇ.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {(stepLogs.length > 0 ? stepLogs : runState.logs)
              .slice()
              .reverse()
              .map((entry) => (
                <div
                  key={entry.id}
                  className="text-xs flex items-start justify-between gap-3 py-1.5 border-b border-slate-100 last:border-b-0"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <span
                      className={`font-mono-tabular shrink-0 font-semibold ${
                        entry.level === 'error'
                          ? 'text-red-600'
                          : entry.level === 'warn'
                            ? 'text-amber-700'
                            : entry.level === 'success'
                              ? 'text-emerald-700'
                              : 'text-sky-700'
                      }`}
                      dir="ltr"
                    >
                      [{entry.stepId}]
                    </span>
                    <span className="text-slate-800">{entry.messageUy}</span>
                  </div>
                  <span
                    className="font-mono-tabular text-slate-400 shrink-0"
                    dir="ltr"
                  >
                    {entry.timestamp.slice(11, 19)}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};
