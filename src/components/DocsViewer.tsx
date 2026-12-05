import React, { useEffect, useState } from 'react';
import { FileText, GitBranch, History, Download } from 'lucide-react';
import type { SavedRunSummary } from '../../00-00-NewsAnalyseOrchestrator/types';

interface DocsViewerProps {
  latestMarkdown: string;
  history: SavedRunSummary[];
}

export const DocsViewer: React.FC<DocsViewerProps> = ({
  latestMarkdown,
  history,
}) => {
  const [subTab, setSubTab] = useState<'news' | 'workflow' | 'history'>('news');
  const [workflowMd, setWorkflowMd] = useState('');
  const [diskLatestMd, setDiskLatestMd] = useState('');

  useEffect(() => {
    fetch('/api/docs/workflow')
      .then((r) => r.json())
      .then((d) => setWorkflowMd(d.markdown || ''))
      .catch(() => {});
    fetch('/api/docs/latest-news')
      .then((r) => r.json())
      .then((d) => setDiskLatestMd(d.markdown || ''))
      .catch(() => {});
  }, [latestMarkdown]);

  const activeNewsMd = latestMarkdown || diskLatestMd;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-200">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('news')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'news'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>رەتلەنگەن خەۋەرلەر (.md)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('workflow')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'workflow'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            <span>ۋوركفلوۋ سخېمىسى (WORKFLOW.md)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              subTab === 'history'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>ئىجرا ئارخىپى ({history.length})</span>
          </button>
        </div>
      </div>

      {subTab === 'news' && (
        <div>
          {activeNewsMd ? (
            <pre
              className="text-sm bg-slate-50 border border-slate-200 rounded-lg p-4 overflow-x-auto max-h-[640px] text-slate-800 whitespace-pre-wrap leading-relaxed"
              dir="auto"
            >
              {activeNewsMd}
            </pre>
          ) : (
            <div className="py-16 text-center text-sm text-slate-500">
              3-باسقۇچ تاماملانغاندىن كېيىن `output/latest-news.md` ھۆججىتى بۇ يەردە كۆرۈنىدۇ.
            </div>
          )}
        </div>
      )}

      {subTab === 'workflow' && (
        <div>
          <pre
            className="text-sm bg-slate-50 border border-slate-200 rounded-lg p-4 overflow-x-auto max-h-[640px] text-slate-800 whitespace-pre-wrap leading-relaxed"
            dir="auto"
          >
            {workflowMd || 'WORKFLOW.md يۈكلىنىۋاتىدۇ...'}
          </pre>
        </div>
      )}

      {subTab === 'history' && (
        <div>
          {history.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-500">
              تېخى ساقلانغان ئىجرا ئارخىپى يوق.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2.5 px-3 font-medium">ئىجرا ID</th>
                    <th className="py-2.5 px-3 font-medium">ۋاقىت</th>
                    <th className="py-2.5 px-3 font-medium">مەنبە</th>
                    <th className="py-2.5 px-3 font-medium">خەۋەر</th>
                    <th className="py-2.5 px-3 font-medium">ھۆججەتلەر</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {history.map((item) => (
                    <tr key={item.runId} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono-tabular text-xs" dir="ltr">
                        {item.runId}
                      </td>
                      <td className="py-2.5 px-3 font-mono-tabular text-xs text-slate-600" dir="ltr">
                        {item.finishedAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">{item.sourceCount}</td>
                      <td className="py-2.5 px-3 tabular-nums">{item.articleCount}</td>
                      <td className="py-2.5 px-3">
                        <a
                          href={`/api/output/${encodeURIComponent(item.reportFile)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-sky-700 hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>دوكلاتنى ئېچىش</span>
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
