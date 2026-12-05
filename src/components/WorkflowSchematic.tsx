import React from 'react';
import {
  CheckCircle2,
  CircleDot,
  AlertTriangle,
  RotateCcw,
  Clock,
  UserCheck,
  Download,
  Cog,
  Bot,
  GitFork,
} from 'lucide-react';
import type { StepId, StepStatus, WorkflowStepState } from '../../00-00-NewsAnalyseOrchestrator/types';

interface WorkflowSchematicProps {
  steps: WorkflowStepState[];
  activeStepId: StepId | null;
  selectedStepId: StepId;
  onSelectStep: (id: StepId) => void;
}

const STATUS_LABEL_UY: Record<StepStatus, string> = {
  pending: 'كۈتمەكتە',
  running: 'ئىجرا بولۇۋاتىدۇ',
  retrying: 'قايتا تەكشۈرۈش',
  completed: 'تاماملاندى',
  failed: 'خاتالىق',
};

function getNodeStyles(status: StepStatus, isSelected: boolean) {
  const ring = isSelected ? 'ring-2 ring-sky-600 ring-offset-2' : '';
  switch (status) {
    case 'running':
      return `bg-sky-50 border-sky-500 text-slate-900 shadow-sm ${ring}`;
    case 'retrying':
      return `bg-amber-50 border-amber-500 text-slate-900 shadow-sm ${ring}`;
    case 'completed':
      return `bg-white border-emerald-500/80 text-slate-900 ${ring}`;
    case 'failed':
      return `bg-red-50 border-red-500 text-red-950 ${ring}`;
    default:
      return `bg-white border-slate-200 text-slate-700 hover:border-slate-300 ${ring}`;
  }
}

function StepStatusIcon({ status }: { status: StepStatus }) {
  switch (status) {
    case 'running':
      return <CircleDot className="w-4 h-4 text-sky-600 animate-spin shrink-0" />;
    case 'retrying':
      return <RotateCcw className="w-4 h-4 text-amber-600 animate-spin shrink-0" />;
    case 'completed':
      return <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'failed':
      return <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />;
    default:
      return <Clock className="w-4 h-4 text-slate-400 shrink-0" />;
  }
}

function StepKindIcon({ agentType, isDecision }: { agentType: WorkflowStepState['agentType']; isDecision?: boolean }) {
  if (isDecision) return <GitFork className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  switch (agentType) {
    case 'input':
      return <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
    case 'script':
      return <Cog className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
    case 'agent':
    case 'hybrid':
      return <Bot className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
    case 'human':
      return <UserCheck className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  }
}

function formatDuration(ms?: number): string {
  if (ms === undefined || ms < 0) return '';
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export const WorkflowSchematic: React.FC<WorkflowSchematicProps> = ({
  steps,
  activeStepId,
  selectedStepId,
  onSelectStep,
}) => {
  const stepMap = new Map<StepId, WorkflowStepState>(
    steps.map((s) => [s.id, s])
  );

  const renderNode = (
    id: StepId,
    loopBadge?: { from: string; to: string; condition: string; isActive: boolean }
  ) => {
    const step = stepMap.get(id);
    if (!step) return null;
    const isSelected = selectedStepId === id;
    const isActive = activeStepId === id && (step.status === 'running' || step.status === 'retrying');

    return (
      <div key={id} className="relative">
        <button
          type="button"
          onClick={() => onSelectStep(id)}
          className={`w-full text-right rounded-lg border px-4 py-3 transition-colors duration-150 cursor-pointer flex items-start justify-between gap-3 ${getNodeStyles(
            step.status,
            isSelected
          )}`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
              <StepKindIcon agentType={step.agentType} isDecision={step.isDecision} />
              <span>{STATUS_LABEL_UY[step.status]}</span>
              {step.attempts > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 font-medium tabular-nums">
                    {step.attempts}-قېتىملىق سىناق
                  </span>
                </>
              )}
              {step.durationMs !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-slate-500" dir="ltr">
                    {formatDuration(step.durationMs)}
                  </span>
                </>
              )}
            </div>
            <div className="font-semibold text-sm text-slate-900 leading-snug">
              {step.titleUy}
            </div>
            {step.summaryUy && (
              <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                {step.summaryUy}
              </p>
            )}
          </div>
          <div className="pt-0.5 flex items-center gap-2 shrink-0">
            {isActive && (
              <span className="w-2 h-2 rounded-full bg-sky-600 animate-pulse" aria-hidden="true" />
            )}
            <StepStatusIcon status={step.status} />
          </div>
        </button>

        {loopBadge && (
          <div
            className={`mt-1.5 mr-4 flex items-center gap-2 text-xs px-2.5 py-1 rounded border ${
              loopBadge.isActive
                ? 'bg-amber-50 border-amber-300 text-amber-800 font-medium'
                : 'bg-slate-50 border-slate-200 text-slate-500'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>
              دەۋرىي تەكشۈرۈش: {loopBadge.condition} ← {loopBadge.to}
            </span>
          </div>
        )}
      </div>
    );
  };

  const s2 = stepMap.get('S2');
  const s6 = stepMap.get('S6');
  const s8 = stepMap.get('S8');

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex items-center justify-between gap-4 pb-4 mb-4 border-b border-slate-200">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            ئوركېستراتور ۋوركفلوۋ سخېمىسى (9 باسقۇچ)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            بىرەر باسقۇچنى بېسىپ شۇ باسقۇچنىڭ نەتىجىسى ۋە تەپسىلاتىنى كۆرۈڭ
          </p>
        </div>
        <div className="text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
          تاماملانغان: {steps.filter((s) => s.status === 'completed').length} / {steps.length}
        </div>
      </div>

      <div className="space-y-2.5">
        {renderNode('I')}
        <div className="flex justify-center">
          <div className="w-px h-3 bg-slate-300" />
        </div>

        {/* Phase 1: Collection & Verification Loop */}
        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
          <div className="text-xs font-medium text-slate-600">
            1-بۆلەك: خەۋەر يىغىش ۋە مەنبە دەلىللەش دەۋرىيىتى
          </div>
          {renderNode('S1')}
          <div className="flex justify-center">
            <div className="w-px h-2.5 bg-slate-300" />
          </div>
          {renderNode('S2', {
            from: '2-باسقۇچ',
            to: '1-باسقۇچ',
            condition: 'مەنبە ياكى رەسىم كەم بولسا',
            isActive: s2?.status === 'retrying' || (s2?.attempts ?? 0) > 1,
          })}
        </div>

        <div className="flex justify-center">
          <div className="w-px h-3 bg-slate-300" />
        </div>
        {renderNode('S3')}
        <div className="flex justify-center">
          <div className="w-px h-3 bg-slate-300" />
        </div>
        {renderNode('S4')}
        <div className="flex justify-center">
          <div className="w-px h-3 bg-slate-300" />
        </div>

        {/* Phase 2: Translation & Spellcheck Loop */}
        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
          <div className="text-xs font-medium text-slate-600">
            2-بۆلەك: ئەدەبىي ئۇيغۇرچە تەرجىمە ۋە ئىملا دەۋرىيىتى
          </div>
          {renderNode('S5')}
          <div className="flex justify-center">
            <div className="w-px h-2.5 bg-slate-300" />
          </div>
          {renderNode('S6', {
            from: '6-باسقۇچ',
            to: '5-باسقۇچ',
            condition: 'ئىملا ياكى ئۇسلۇب خاتالىقى بايقالسا',
            isActive: s6?.status === 'retrying' || (s6?.attempts ?? 0) > 1,
          })}
        </div>

        <div className="flex justify-center">
          <div className="w-px h-3 bg-slate-300" />
        </div>

        {/* Phase 3: HTML Build & Validation Loop */}
        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2.5">
          <div className="text-xs font-medium text-slate-600">
            3-بۆلەك: HTML5 دوكلات قۇرۇش ۋە تەستىقلاش دەۋرىيىتى
          </div>
          {renderNode('S7')}
          <div className="flex justify-center">
            <div className="w-px h-2.5 bg-slate-300" />
          </div>
          {renderNode('S8', {
            from: '8-باسقۇچ',
            to: '7-باسقۇچ',
            condition: 'قۇرۇلما، خەت شەكلى ياكى مەنبە كەم بولسا',
            isActive: s8?.status === 'retrying' || (s8?.attempts ?? 0) > 1,
          })}
        </div>

        <div className="flex justify-center">
          <div className="w-px h-3 bg-slate-300" />
        </div>
        {renderNode('S9')}
        <div className="flex justify-center">
          <div className="w-px h-3 bg-slate-300" />
        </div>
        {renderNode('H')}
      </div>
    </div>
  );
};
