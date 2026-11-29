export type SourceOrigin = 'url' | 'paste' | 'preset';

export interface PinnedSource {
  id: string;
  label: string;
  url: string;
  domain: string;
  content: string;
  structuredData?: string;
  tableCount: number;
  byteCount: number;
  origin: SourceOrigin;
  addedAt: string;
}

export type CellStatus = 'favorable' | 'neutral' | 'caveat' | 'missing';

export type AttributeGroup =
  | 'Pricing & Fees'
  | 'Core Limits & Specs'
  | 'Terms & Lock-In'
  | 'Support & Extras';

export interface ComparisonCell {
  sourceId: string;
  normalizedValue: string;
  rawValue: string;
  status: CellStatus;
  sourceQuote: string;
  note?: string;
}

export interface ComparisonRow {
  id: string;
  attribute: string;
  group: AttributeGroup;
  hasDifference: boolean;
  importance: 'high' | 'medium' | 'low';
  cells: ComparisonCell[];
}

export interface HiddenCatch {
  id: string;
  sourceId: string;
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  sourceQuote: string;
}

export interface BestForRecommendation {
  sourceId: string;
  persona: string;
  reason: string;
}

export interface ComparisonResult {
  id: string;
  createdAt: string;
  comparisonTitle: string;
  category: string;
  verdictSummary: string;
  sources: Array<{
    id: string;
    label: string;
    domain: string;
    url: string;
  }>;
  rows: ComparisonRow[];
  hiddenCatches: HiddenCatch[];
  bestFor: BestForRecommendation[];
}

export interface ExtensionFilePreview {
  path: string;
  language: string;
  description: string;
  content: string;
}
