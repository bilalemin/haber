import React, { useState } from 'react';
import { ExternalLink, Download, Code, Eye } from 'lucide-react';
import type { StrategicPoint } from '../../00-00-NewsAnalyseOrchestrator/types';

interface ReportViewerProps {
  reportHtml: string;
  strategicPoints: StrategicPoint[];
  onStartRun: () => void;
  isRunning: boolean;
}

export const ReportViewer: React.FC<ReportViewerProps> = ({
  reportHtml,
  strategicPoints,
  onStartRun,
  isRunning,
}) => {
  const [viewMode, setViewMode] = useState<'preview' | 'code'>('preview');

  if (!reportHtml) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
        <h2 className="text-lg font-bold text-slate-900 mb-2">
          تېخى HTML5 دوكلات ھاسىل قىلىنمىدى
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto mb-6">
          9 باسقۇچلۇق ئوركېستراتورنى قوزغاتسىڭىز، دەلىللەنگەن خەۋەرلەر ۋە شەرقىي تۈركىستان نۇقتىسىدىن 5 تەھلىل بىر پاكىز RTL HTML5 دوكلاتقا ئايلاندۇرۇلۇپ بۇ يەردە كۆرسىتىلىدۇ.
        </p>
        <button
          type="button"
          onClick={onStartRun}
          disabled={isRunning}
          className="px-5 py-2.5 text-sm font-medium bg-sky-700 text-white rounded-lg hover:bg-sky-800 transition-colors cursor-pointer"
        >
          {isRunning ? 'تەھلىل ئىجرا بولۇۋاتىدۇ...' : 'تەھلىلنى باشلاش'}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('preview')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              viewMode === 'preview'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>دوكلات كۆرۈنۈشى</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('code')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              viewMode === 'code'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Code className="w-3.5 h-3.5" />
            <span>HTML5 كودى</span>
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <a
            href="/api/report/latest?download=1"
            download="report.html"
            className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-800 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>report.html چۈشۈرۈش</span>
          </a>
          <a
            href="/report.html"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 text-xs font-medium bg-sky-700 text-white rounded-lg hover:bg-sky-800 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>توركۆرگۈچتە تولۇق ئېچىش</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {viewMode === 'preview' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <iframe
            title="خەۋەر تەھلىل دوكلاتى"
            srcDoc={reportHtml}
            className="w-full min-h-[760px] border-0 bg-slate-50"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
          />
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <pre
            className="text-xs font-mono-tabular bg-slate-950 text-slate-100 rounded-lg p-4 overflow-x-auto max-h-[720px]"
            dir="ltr"
          >
            {reportHtml}
          </pre>
        </div>
      )}

      {strategicPoints.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 pb-3 mb-3 border-b border-slate-200">
            5 نۇقتىلىق ئىستراتېگىيەلىك خۇلاسە
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {strategicPoints.map((pt) => (
              <div key={pt.key} className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/70">
                <div className="text-sm font-semibold text-sky-800 mb-1">
                  {pt.index}. {pt.headingUy}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {pt.analysisUy || pt.analysisEn}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
