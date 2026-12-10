import { MonthKey, MultiMonthDatabase } from '../types/financial';

export interface CanonicalCategoryMeta {
  id: string;
  label: string;
  shortLabel: string;
  color: string;
}

export const CANONICAL_CATEGORIES: CanonicalCategoryMeta[] = [
  { id: 'istri', label: 'Transfer & Belanja Istri', shortLabel: 'Istri & Trf', color: '#a855f7' },
  { id: 'kpr', label: 'Tagihan KPR & Hunian', shortLabel: 'KPR', color: '#6366f1' },
  { id: 'pendidikan', label: 'Pendidikan & Anak', shortLabel: 'Anak', color: '#38bdf8' },
  { id: 'payroll', label: 'Potongan Bank & Payroll', shortLabel: 'Potongan', color: '#ec4899' },
  { id: 'konsumsi', label: 'Konsumsi & Kuliner', shortLabel: 'Kuliner', color: '#fbbf24' },
  { id: 'utilitas', label: 'Utilitas & Komunikasi', shortLabel: 'Utilitas', color: '#14b8a6' },
  { id: 'hobi', label: 'Hobi, Wisata & Kreatif', shortLabel: 'Hobi', color: '#d946ef' },
  { id: 'transportasi', label: 'Transportasi & Bensin', shortLabel: 'Transport', color: '#10b981' },
  { id: 'rumah_tangga', label: 'Rumah Tangga & Dapur', shortLabel: 'Dapur', color: '#fb7185' },
  { id: 'lainnya', label: 'Sosial & Penyesuaian', shortLabel: 'Lainnya', color: '#94a3b8' },
];

export function mapCategoryToCanonical(rawName: string): CanonicalCategoryMeta {
  const q = rawName.toLowerCase();

  if (q.includes('istri') || q.includes('transfer')) {
    return CANONICAL_CATEGORIES[0];
  }
  if (q.includes('kpr') || q.includes('hunian')) {
    return CANONICAL_CATEGORIES[1];
  }
  if (q.includes('pendidikan') || q.includes('anak') || q.includes('kesehatan')) {
    return CANONICAL_CATEGORIES[2];
  }
  if (q.includes('potongan') || q.includes('payroll')) {
    return CANONICAL_CATEGORIES[3];
  }
  if (q.includes('konsumsi') || q.includes('kuliner') || q.includes('jajan') || q.includes('pasar')) {
    return CANONICAL_CATEGORIES[4];
  }
  if (q.includes('utilitas') || q.includes('gas') || q.includes('komunikasi') || q.includes('data')) {
    return CANONICAL_CATEGORIES[5];
  }
  if (
    q.includes('hobi') ||
    q.includes('game') ||
    q.includes('olahraga') ||
    q.includes('wisata') ||
    q.includes('museum') ||
    q.includes('sarsa') ||
    q.includes('creative')
  ) {
    return CANONICAL_CATEGORIES[6];
  }
  if (q.includes('transport') || q.includes('bensin') || q.includes('ban') || q.includes('parkir')) {
    return CANONICAL_CATEGORIES[7];
  }
  if (q.includes('rumah tangga') || q.includes('dapur')) {
    return CANONICAL_CATEGORIES[8];
  }
  return CANONICAL_CATEGORIES[9];
}

export interface CategoryComparisonRow {
  id: string;
  label: string;
  shortLabel: string;
  color: string;
  valuesByMonth: Record<MonthKey, number>;
  totalAcrossMonths: number;
  activeMonthValue: number;
  prevMonthValue: number;
  momDelta: number;
}

export function buildCategoryComparisonMatrix(
  database: MultiMonthDatabase,
  months: MonthKey[],
  activeMonth: MonthKey
): CategoryComparisonRow[] {
  const map = new Map<string, CategoryComparisonRow>();

  for (const meta of CANONICAL_CATEGORIES) {
    const emptyMonths = {} as Record<MonthKey, number>;
    for (const m of months) emptyMonths[m] = 0;

    map.set(meta.id, {
      id: meta.id,
      label: meta.label,
      shortLabel: meta.shortLabel,
      color: meta.color,
      valuesByMonth: emptyMonths,
      totalAcrossMonths: 0,
      activeMonthValue: 0,
      prevMonthValue: 0,
      momDelta: 0,
    });
  }

  for (const m of months) {
    const monthData = database[m];
    if (!monthData) continue;
    for (const cat of monthData.categories) {
      const canonical = mapCategoryToCanonical(cat.name);
      const row = map.get(canonical.id)!;
      row.valuesByMonth[m] = (row.valuesByMonth[m] || 0) + cat.val;
      row.totalAcrossMonths += cat.val;
    }
  }

  const activeIdx = months.indexOf(activeMonth);
  const prevMonthKey = activeIdx > 0 ? months[activeIdx - 1] : null;

  const rows: CategoryComparisonRow[] = [];
  for (const row of map.values()) {
    if (row.totalAcrossMonths <= 0) continue;
    row.activeMonthValue = row.valuesByMonth[activeMonth] || 0;
    row.prevMonthValue = prevMonthKey ? row.valuesByMonth[prevMonthKey] || 0 : 0;
    row.momDelta = prevMonthKey ? row.activeMonthValue - row.prevMonthValue : 0;
    rows.push(row);
  }

  return rows;
}

export function formatCompactIDR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${Math.round(abs / 1_000)}rb`;
  }
  return `${sign}Rp ${abs}`;
}
