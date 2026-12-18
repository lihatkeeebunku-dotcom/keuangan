import { MonthKey, MonthTransaction } from '../types/financial';
import { getMonthIsoPrefix, INDONESIAN_MONTH_SHORT } from './monthUtils';
import { isInternalTransfer } from './transactionUtils';

const WEEKDAYS_FULL = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const WEEKDAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export interface DailyCashflowRow {
  date: string; // YYYY-MM-DD
  dayNum: number;
  dayLabel: string; // e.g. "01 Des 2026"
  shortDateLabel: string; // e.g. "01 Des"
  weekdayFull: string;
  weekdayShort: string;
  inflow: number;
  outflow: number;
  net: number;
  transferTotal: number;
  txCount: number;
  transactions: MonthTransaction[];
}

export interface DailyCashflowSummary {
  monthKey: MonthKey;
  monthIsoPrefix: string;
  daysInMonth: number;
  daysDesc: DailyCashflowRow[];
  daysAsc: DailyCashflowRow[];
  totalInflow: number;
  totalOutflow: number;
  totalNet: number;
  activeDaysCount: number;
  expenseDaysCount: number;
  avgOutflowPerActiveDay: number;
  avgOutflowPerCalendarDay: number;
  highestExpenseDay: DailyCashflowRow | null;
  highestIncomeDay: DailyCashflowRow | null;
  todayIso: string;
  todayRow: DailyCashflowRow | null;
}

const MONTH_SHORT_TO_NUM: Record<string, string> = {
  jan: '01',
  feb: '02',
  mar: '03',
  apr: '04',
  mei: '05',
  may: '05',
  jun: '06',
  jul: '07',
  ags: '08',
  agu: '08',
  aug: '08',
  sep: '09',
  okt: '10',
  oct: '10',
  nov: '11',
  des: '12',
  dec: '12',
};

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function resolveTransactionDate(
  tx: Pick<MonthTransaction, 'date' | 'meta'>,
  monthKey: MonthKey
): string {
  const isoPrefix = getMonthIsoPrefix(monthKey);
  if (tx.date && /^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
    return tx.date;
  }

  // Fallback parse from meta like "01 Des • Bank Mandiri"
  const match = /^(\d{1,2})\s+([A-Za-z]{3})/.exec((tx.meta || '').trim());
  if (match) {
    const day = match[1].padStart(2, '0');
    const monthNum = MONTH_SHORT_TO_NUM[match[2].toLowerCase()];
    const year = isoPrefix.slice(0, 4);
    if (monthNum) return `${year}-${monthNum}-${day}`;
  }

  return `${isoPrefix}-01`;
}

export function formatDailyDateParts(isoDate: string): {
  dayNum: number;
  dayLabel: string;
  shortDateLabel: string;
  weekdayFull: string;
  weekdayShort: string;
} {
  const parts = isoDate.split('-').map(Number);
  const year = parts[0] || 2026;
  const month = parts[1] || 12;
  const day = parts[2] || 1;
  const dt = new Date(year, month - 1, day);
  const weekdayIdx = dt.getDay();
  const monthShort = INDONESIAN_MONTH_SHORT[month - 1] || 'Des';
  const paddedDay = String(day).padStart(2, '0');

  return {
    dayNum: day,
    dayLabel: `${paddedDay} ${monthShort} ${year}`,
    shortDateLabel: `${paddedDay} ${monthShort}`,
    weekdayFull: WEEKDAYS_FULL[weekdayIdx] || '',
    weekdayShort: WEEKDAYS_SHORT[weekdayIdx] || '',
  };
}

export function aggregateDailyCashflow(
  transactions: MonthTransaction[],
  monthKey: MonthKey
): DailyCashflowSummary {
  const monthIsoPrefix = getMonthIsoPrefix(monthKey);
  const [yStr, mStr] = monthIsoPrefix.split('-');
  const year = Number(yStr) || 2026;
  const monthNum = Number(mStr) || 12;
  const daysInMonth = new Date(year, monthNum, 0).getDate();

  const map = new Map<string, DailyCashflowRow>();

  for (const tx of transactions) {
    const date = resolveTransactionDate(tx, monthKey);
    let row = map.get(date);
    if (!row) {
      const parts = formatDailyDateParts(date);
      row = {
        date,
        dayNum: parts.dayNum,
        dayLabel: parts.dayLabel,
        shortDateLabel: parts.shortDateLabel,
        weekdayFull: parts.weekdayFull,
        weekdayShort: parts.weekdayShort,
        inflow: 0,
        outflow: 0,
        net: 0,
        transferTotal: 0,
        txCount: 0,
        transactions: [],
      };
      map.set(date, row);
    }

    row.txCount += 1;
    row.transactions.push(tx);

    if (isInternalTransfer(tx)) {
      row.transferTotal += tx.amt;
    } else if (tx.isIncome) {
      row.inflow += tx.amt;
    } else {
      row.outflow += tx.amt;
    }
    row.net = row.inflow - row.outflow;
  }

  const daysAsc = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  const daysDesc = [...daysAsc].reverse();

  let totalInflow = 0;
  let totalOutflow = 0;
  let activeDaysCount = 0;
  let expenseDaysCount = 0;
  let highestExpenseDay: DailyCashflowRow | null = null;
  let highestIncomeDay: DailyCashflowRow | null = null;

  for (const row of daysAsc) {
    totalInflow += row.inflow;
    totalOutflow += row.outflow;
    if (row.inflow > 0 || row.outflow > 0) {
      activeDaysCount += 1;
    }
    if (row.outflow > 0) {
      expenseDaysCount += 1;
      if (!highestExpenseDay || row.outflow > highestExpenseDay.outflow) {
        highestExpenseDay = row;
      }
    }
    if (row.inflow > 0) {
      if (!highestIncomeDay || row.inflow > highestIncomeDay.inflow) {
        highestIncomeDay = row;
      }
    }
  }

  const todayIso = getLocalTodayIso();
  const todayRow = map.get(todayIso) || null;

  return {
    monthKey,
    monthIsoPrefix,
    daysInMonth,
    daysDesc,
    daysAsc,
    totalInflow,
    totalOutflow,
    totalNet: totalInflow - totalOutflow,
    activeDaysCount,
    expenseDaysCount,
    avgOutflowPerActiveDay:
      expenseDaysCount > 0 ? Math.round(totalOutflow / expenseDaysCount) : 0,
    avgOutflowPerCalendarDay:
      daysInMonth > 0 ? Math.round(totalOutflow / daysInMonth) : 0,
    highestExpenseDay,
    highestIncomeDay,
    todayIso,
    todayRow,
  };
}
