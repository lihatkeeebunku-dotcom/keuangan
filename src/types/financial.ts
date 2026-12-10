export type MonthKey = 'august' | 'september' | 'october' | 'november' | 'december';

export interface CategoryBreakdownItem {
  title: string;
  meta: string;
  amt: string;
}

export interface MonthCategory {
  name: string;
  val: number; // numeric amount in IDR
  color: string;
  pct: string;
  budget?: number;
  items?: CategoryBreakdownItem[];
}

export interface MonthTransaction {
  id: string;
  title: string;
  meta: string;
  tag: string;
  tagBg: string;
  amt: number; // numeric amount
  isIncome: boolean;
  date: string;
  accountId?: string;
  notes?: string;
}

export interface AccountBalances {
  sleman: number;
  bpd: number;
  mandiri: number;
  dompet: number;
}

export interface MonthData {
  key: MonthKey;
  label: string;
  shortLabel: string;
  netWorth: number;
  inflow: number;
  inflowNote: string;
  outflow: number;
  margin: number;
  balances: AccountBalances;
  categories: MonthCategory[];
  transactions: MonthTransaction[];
  chartData: number[]; // expenses by category
}

export type MultiMonthDatabase = Record<MonthKey, MonthData>;

export type AdvisorFocus = 'comprehensive' | 'savings' | 'cashflow';

export interface AdvisorSpendingPattern {
  title: string;
  detail: string;
  impact: 'positif' | 'perhatian' | 'waspada' | string;
}

export interface AdvisorSavingRecommendation {
  action: string;
  rationale: string;
  estimatedMonthlySavings: number;
  targetCategory: string;
}

export interface AdvisorAnalysisResult {
  headline: string;
  executiveSummary: string;
  spendingPatterns: AdvisorSpendingPattern[];
  savingRecommendations: AdvisorSavingRecommendation[];
  cashAllocationTip: string;
}

