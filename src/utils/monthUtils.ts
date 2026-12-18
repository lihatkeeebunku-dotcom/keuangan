import { AccountMetadata, MonthData, MonthKey, MultiMonthDatabase } from '../types/financial';
import { DEFAULT_ACCOUNTS, normalizeBalancesWithAccounts } from './accountUtils';

const LEGACY_MONTH_ORDER: Record<string, { order: number; isoPrefix: string; shortCode: string; defaultDay: string }> = {
  august: { order: 202608, isoPrefix: '2026-08', shortCode: 'Ags', defaultDay: '23' },
  september: { order: 202609, isoPrefix: '2026-09', shortCode: 'Sep', defaultDay: '30' },
  october: { order: 202610, isoPrefix: '2026-10', shortCode: 'Okt', defaultDay: '31' },
  november: { order: 202611, isoPrefix: '2026-11', shortCode: 'Nov', defaultDay: '30' },
  december: { order: 202612, isoPrefix: '2026-12', shortCode: 'Des', defaultDay: '01' },
};

export const INDONESIAN_MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const INDONESIAN_MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Ags',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const MONTH_BADGE_PALETTE = [
  { bg: 'bg-slate-400 dark:bg-slate-500', hex: '#94a3b8' },
  { bg: 'bg-sky-400', hex: '#38bdf8' },
  { bg: 'bg-amber-400', hex: '#fbbf24' },
  { bg: 'bg-purple-500', hex: '#a855f7' },
  { bg: 'bg-teal-600', hex: '#0d9488' },
  { bg: 'bg-emerald-500', hex: '#10b981' },
  { bg: 'bg-rose-500', hex: '#f43f5e' },
  { bg: 'bg-teal-500', hex: '#14b8a6' },
  { bg: 'bg-orange-500', hex: '#f97316' },
  { bg: 'bg-cyan-500', hex: '#06b6d4' },
  { bg: 'bg-pink-500', hex: '#ec4899' },
  { bg: 'bg-lime-500', hex: '#84cc16' },
];

export function getMonthSortOrder(monthKey: MonthKey, data?: Partial<MonthData>): number {
  if (data?.order && Number.isFinite(data.order)) {
    return data.order;
  }
  const legacy = LEGACY_MONTH_ORDER[monthKey];
  if (legacy) return legacy.order;

  const isoMatch = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (isoMatch) {
    return Number(isoMatch[1]) * 100 + Number(isoMatch[2]);
  }
  return 209912;
}

export function getMonthIsoPrefix(monthKey: MonthKey): string {
  const legacy = LEGACY_MONTH_ORDER[monthKey];
  if (legacy) return legacy.isoPrefix;
  if (/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  return '2026-12';
}

export function getMonthShortCode(monthKey: MonthKey, data?: MonthData): string {
  const legacy = LEGACY_MONTH_ORDER[monthKey];
  if (legacy) return legacy.shortCode;
  const isoMatch = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (isoMatch) {
    const idx = Number(isoMatch[2]) - 1;
    if (idx >= 0 && idx < 12) return INDONESIAN_MONTH_SHORT[idx];
  }
  if (data?.shortLabel) return data.shortLabel.split(' ')[0];
  return monthKey.slice(0, 3);
}

export function getMonthColorStyle(index: number, monthKey: MonthKey): { bg: string; hex: string } {
  const legacyKeys = ['august', 'september', 'october', 'november', 'december'];
  const legacyIdx = legacyKeys.indexOf(monthKey);
  const idx = legacyIdx >= 0 ? legacyIdx : index;
  return MONTH_BADGE_PALETTE[idx % MONTH_BADGE_PALETTE.length];
}

export function getOrderedMonthKeys(database: MultiMonthDatabase): MonthKey[] {
  return Object.keys(database).sort((a, b) => {
    const orderA = getMonthSortOrder(a, database[a]);
    const orderB = getMonthSortOrder(b, database[b]);
    if (orderA !== orderB) return orderA - orderB;
    return a.localeCompare(b);
  });
}

export function buildMonthIdentity(year: number, monthNum: number): {
  key: string;
  label: string;
  shortLabel: string;
  order: number;
} {
  const safeMonth = Math.min(12, Math.max(1, Math.round(monthNum)));
  const safeYear = Math.min(2099, Math.max(2020, Math.round(year)));
  const padded = String(safeMonth).padStart(2, '0');
  const idx = safeMonth - 1;

  // Match legacy key if within Aug-Dec 2026
  if (safeYear === 2026) {
    const legacyMap: Record<number, string> = {
      8: 'august',
      9: 'september',
      10: 'october',
      11: 'november',
      12: 'december',
    };
    if (legacyMap[safeMonth]) {
      return {
        key: legacyMap[safeMonth],
        label: `${INDONESIAN_MONTH_NAMES[idx]} ${safeYear}`,
        shortLabel: `${INDONESIAN_MONTH_SHORT[idx]} ${safeYear}`,
        order: safeYear * 100 + safeMonth,
      };
    }
  }

  return {
    key: `${safeYear}-${padded}`,
    label: `${INDONESIAN_MONTH_NAMES[idx]} ${safeYear}`,
    shortLabel: `${INDONESIAN_MONTH_SHORT[idx]} ${safeYear}`,
    order: safeYear * 100 + safeMonth,
  };
}

export function suggestNextMonthSpec(database: MultiMonthDatabase): {
  year: number;
  month: number;
  key: string;
  label: string;
  shortLabel: string;
  order: number;
} {
  const ordered = getOrderedMonthKeys(database);
  const latestKey = ordered[ordered.length - 1] || 'december';
  const latestOrder = getMonthSortOrder(latestKey, database[latestKey]);
  const latestYear = Math.floor(latestOrder / 100);
  const latestMonth = latestOrder % 100;

  let nextYear = latestYear;
  let nextMonth = latestMonth + 1;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }

  const identity = buildMonthIdentity(nextYear, nextMonth);
  return {
    year: nextYear,
    month: nextMonth,
    ...identity,
  };
}

export function createNewMonthData(
  database: MultiMonthDatabase,
  year: number,
  monthNum: number,
  carryForwardBudgets = true,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): MonthData {
  const identity = buildMonthIdentity(year, monthNum);
  const ordered = getOrderedMonthKeys(database);

  // Pick nearest preceding month for opening balances, or latest month overall
  let sourceMonth: MonthData | undefined;
  for (let i = ordered.length - 1; i >= 0; i--) {
    const k = ordered[i];
    if (getMonthSortOrder(k, database[k]) < identity.order) {
      sourceMonth = database[k];
      break;
    }
  }
  if (!sourceMonth && ordered.length > 0) {
    sourceMonth = database[ordered[ordered.length - 1]];
  }

  const openingBalances = normalizeBalancesWithAccounts(sourceMonth?.balances, accounts);

  const netWorth = Object.values(openingBalances).reduce((sum, v) => sum + v, 0);

  const carriedCategories =
    carryForwardBudgets && sourceMonth
      ? sourceMonth.categories
          .filter((c) => c.budget && c.budget > 0)
          .map((c) => ({
            name: c.name,
            val: 0,
            color: c.color,
            pct: '0,0%',
            budget: c.budget,
            items: [],
          }))
      : [];

  return {
    key: identity.key,
    label: identity.label,
    shortLabel: identity.shortLabel,
    order: identity.order,
    netWorth,
    inflow: 0,
    inflowNote: sourceMonth
      ? `Saldo awal terbawa dari ${sourceMonth.label}`
      : `Awal Bulan ${identity.label}`,
    outflow: 0,
    margin: 0,
    balances: openingBalances,
    categories: carriedCategories,
    transactions: [],
    chartData: carriedCategories.map((c) => c.val),
  };
}
