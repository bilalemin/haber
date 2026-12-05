import React, { useState, useEffect } from 'react';
import { Save, RotateCw, Plus, ExternalLink, CheckCircle2 } from 'lucide-react';
import type { SourceEntry } from '../../00-00-NewsAnalyseOrchestrator/types';

interface SourcesEditorProps {
  onSourcesUpdated: (sources: SourceEntry[]) => void;
}

export const SourcesEditor: React.FC<SourcesEditorProps> = ({
  onSourcesUpdated,
}) => {
  const [markdown, setMarkdown] = useState('');
  const [parsed, setParsed] = useState<SourceEntry[]>([]);
  const [filePath, setFilePath] = useState(
    '00-00-NewsAnalyseOrchestrator/newsSources/sources.md'
  );
  const [newName, setNewName] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');

  const loadSources = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/sources');
      const data = await res.json();
      setMarkdown(data.markdown || '');
      setParsed(data.parsed || []);
      if (data.filePath) setFilePath(data.filePath);
      onSourcesUpdated(data.parsed || []);
    } catch {
      setError('مەنبە ھۆججىتىنى ئوقۇش مەغلۇپ بولدى.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSources();
  }, []);

  const handleSave = async (nextContent = markdown) => {
    setSaving(true);
    setError('');
    setSavedNotice('');
    try {
      const res = await fetch('/api/sources', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ markdown: nextContent }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'ساقلاش مەغلۇپ بولدى.');
        return;
      }
      setParsed(data.parsed || []);
      onSourcesUpdated(data.parsed || []);
      setSavedNotice('ھۆججەت مۇۋەپپەقىيەتلىك ساقلاندى.');
      setTimeout(() => setSavedNotice(''), 3000);
    } catch {
      setError('مۇلازىمەت بىلەن ئالاقە قىلىشتا خاتالىق كۆرۈلدى.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const urlTrim = newUrl.trim();
    if (!urlTrim) return;
    const normalizedUrl = urlTrim.startsWith('http')
      ? urlTrim
      : `https://${urlTrim}`;
    const label = newName.trim() || normalizedUrl.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
    const nextMd = `${markdown.trimEnd()}\n- [${label}](${normalizedUrl})\n`;
    setMarkdown(nextMd);
    setNewName('');
    setNewUrl('');
    await handleSave(nextMd);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Markdown File Editor */}
      <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              مەنبە تىزىملىكى ھۆججىتى (sources.md)
            </h2>
            <p className="text-xs text-slate-500 font-mono-tabular mt-0.5" dir="ltr">
              {filePath}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadSources()}
              disabled={loading}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>قايتا ئوقۇش</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || loading}
              className="px-4 py-2 text-xs font-medium bg-sky-700 text-white rounded-lg hover:bg-sky-800 transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'ساقلىنىۋاتىدۇ...' : 'ساقلاش'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-3 p-2.5 text-xs bg-red-50 border border-red-200 text-red-700 rounded-lg">
            {error}
          </div>
        )}
        {savedNotice && (
          <div className="mb-3 p-2.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        <textarea
          value={markdown}
          onChange={(e) => setMarkdown(e.target.value)}
          rows={14}
          dir="auto"
          spellCheck={false}
          className="w-full flex-1 rounded-lg border border-slate-300 bg-slate-50 p-3.5 text-sm font-mono-tabular text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600"
          placeholder="- [Foreign Policy](https://foreignpolicy.com)"
        />
      </div>

      {/* Right: Parsed Active Sources & Quick Add */}
      <div className="lg:col-span-5 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-bold text-slate-900 pb-3 mb-3 border-b border-slate-200">
            يېڭى توربەت قوشۇش
          </h3>
          <form onSubmit={handleQuickAdd} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">
                توربەت نامى
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="مەسىلەن: Reuters"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">
                توربەت ئادرېسى (URL)
              </label>
              <input
                type="text"
                dir="ltr"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="https://www.reuters.com"
                required
                className="w-full px-3 py-2 text-sm font-mono-tabular border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-600"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2 px-4 text-sm font-medium bg-slate-900 text-white rounded-lg hover:bg-slate-800 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>تىزىملىككە قوشۇش</span>
            </button>
          </form>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200">
            <h3 className="text-sm font-bold text-slate-900">
              ئىناۋەتلىك مەنبەلەر
            </h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {parsed.length} توربەت
            </span>
          </div>

          {parsed.length === 0 ? (
            <p className="text-xs text-slate-500">
              ھازىرچە ئىناۋەتلىك توربەت ئادرېسى يوق.
            </p>
          ) : (
            <div className="divide-y divide-slate-200">
              {parsed.map((src, idx) => (
                <div
                  key={src.url}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900">
                      {idx + 1}. {src.name}
                    </div>
                    <div
                      className="text-xs text-slate-500 font-mono-tabular truncate"
                      dir="ltr"
                    >
                      {src.url}
                    </div>
                  </div>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 text-slate-500 hover:text-sky-700 shrink-0"
                    aria-label={src.name}
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
