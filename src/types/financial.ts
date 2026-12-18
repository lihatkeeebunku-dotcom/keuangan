export type MonthKey = string;

export type AccountBalances = Record<string, number>;

export interface AccountMetadata {
  id: string;
  name: string;
  role: string;
  accentHex: string;
  isDefault?: boolean;
}

export interface CustomCategory {
  id: string;
  name: string;
  color: string;
  budget?: number;
  tagBg?: string;
}

export interface CategoryItemDetail {
  title: string;
  meta: string;
  amt: string;
}

export interface MonthCategory {
  name: string;
  val: number;
  color: string;
  pct: string;
  budget?: number;
  isCustom?: boolean;
  items: CategoryItemDetail[];
}

export interface MonthTransaction {
  id: string;
  title: string;
  meta: string;
  tag: string;
  tagBg: string;
  amt: number;
  isIncome: boolean;
  date: string; // ISO YYYY-MM-DD
  accountId?: string;
  notes?: string;
}

export interface RecurringTemplate {
  id: string;
  title: string;
  amount: number;
  isIncome: boolean;
  accountId: string;
  tag: string;
  dayOfMonth: number;
  notes?: string;
}

export type TransactionTypeFilter = 'all' | 'expense' | 'income' | 'transfer';
export type TransactionSortOrder = 'latest' | 'highest' | 'lowest';

export interface MonthData {
  key: MonthKey;
  label: string;
  shortLabel: string;
  order?: number;
  netWorth: number;
  inflow: number;
  inflowNote: string;
  outflow: number;
  margin: number;
  balances: AccountBalances;
  categories: MonthCategory[];
  transactions: MonthTransaction[];
  chartData: number[];
}

export type MultiMonthDatabase = Record<string, MonthData>;

export interface AppSettings {
  darkMode: boolean;
  activeMonth: MonthKey;
}

export type AdvisorFocus = 'comprehensive' | 'savings' | 'cashflow';

export interface AdvisorPattern {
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
  spendingPatterns: AdvisorPattern[];
  savingRecommendations: AdvisorSavingRecommendation[];
  cashAllocationTip: string;
}

export interface AdvisorMessage {
  id: string;
  role: 'user' | 'advisor';
  text: string;
  createdAt: string;
}

export interface AdvisorSession {
  id: string;
  title: string;
  monthKey: MonthKey;
  monthLabel: string;
  focus: AdvisorFocus;
  messages: AdvisorMessage[];
  analysis?: AdvisorAnalysisResult;
  createdAt: string;
  updatedAt: string;
}

export interface ReceiptScanResult {
  title: string;
  amount: number;
  date: string;
  isIncome: boolean;
  suggestedAccount: string;
  suggestedCategory: string;
  notes?: string;
  confidenceNote?: string;
}
