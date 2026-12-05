export type StepId =
  | 'I'
  | 'S1'
  | 'S2'
  | 'S3'
  | 'S4'
  | 'S5'
  | 'S6'
  | 'S7'
  | 'S8'
  | 'S9'
  | 'H';

export type StepStatus =
  | 'pending'
  | 'running'
  | 'retrying'
  | 'completed'
  | 'failed';

export interface WorkflowStepState {
  id: StepId;
  order: number;
  titleUy: string;
  agentType: 'input' | 'script' | 'agent' | 'hybrid' | 'human';
  isDecision?: boolean;
  status: StepStatus;
  attempts: number;
  startedAt?: string;
  finishedAt?: string;
  durationMs?: number;
  summaryUy?: string;
  detailText?: string;
}

export interface SourceEntry {
  name: string;
  url: string;
  hostname: string;
}

export interface CollectedArticle {
  id: string;
  sourceName: string;
  sourceDomain: string;
  title: string;
  url: string;
  publishedAt: string;
  publishedTimestamp: number;
  imageUrl: string;
  summary: string;
  isFreshUnseen?: boolean;
  verificationStatus?: 'verified' | 'rejected';
  verificationNote?: string;
  titleUy?: string;
  summaryUy?: string;
}

export interface StrategicPoint {
  index: number;
  key:
    | 'geopolitics'
    | 'economy'
    | 'security'
    | 'human_rights'
    | 'opportunity_risk';
  headingUy: string;
  analysisEn: string;
  analysisUy: string;
}

export interface SpellcheckResult {
  passed: boolean;
  issuesFound: string[];
  correctionsApplied: string[];
}

export interface HtmlValidationResult {
  passed: boolean;
  checks: {
    hasDoctypeAndHtml: boolean;
    hasRtlDir: boolean;
    hasHeadAndBody: boolean;
    hasUyghurFonts: boolean;
    allImagesPresent: boolean;
    allSourceLinksPresent: boolean;
  };
  issues: string[];
}

export interface WorkflowLogEntry {
  id: string;
  timestamp: string;
  stepId: StepId;
  level: 'info' | 'warn' | 'success' | 'error';
  messageUy: string;
}

export interface DailyScheduleConfig {
  enabled: boolean;
  dailyTime: string; // "HH:MM" 24-hour local server time
  lastAutoRunDate: string | null; // "YYYY-MM-DD"
}

export interface OrchestratorRunState {
  runId: string;
  status: 'idle' | 'running' | 'completed' | 'failed';
  activeStepId: StepId | null;
  startedAt: string | null;
  finishedAt: string | null;
  sources: SourceEntry[];
  steps: WorkflowStepState[];
  logs: WorkflowLogEntry[];
  articles: CollectedArticle[];
  rejectedArticles: CollectedArticle[];
  markdownContent: string;
  strategicPoints: StrategicPoint[];
  spellcheck: SpellcheckResult | null;
  htmlValidation: HtmlValidationResult | null;
  reportHtml: string;
  errorMessage?: string;
}

export interface SavedRunSummary {
  runId: string;
  startedAt: string;
  finishedAt: string;
  status: 'completed' | 'failed';
  sourceCount: number;
  articleCount: number;
  reportFile: string;
  markdownFile: string;
}
