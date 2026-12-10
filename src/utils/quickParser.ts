import { AccountBalances, MonthKey, MonthTransaction } from '../types/financial';

export interface ParsedQuickTx {
  tx: Omit<MonthTransaction, 'id'>;
  accountId: keyof AccountBalances;
}

const MONTH_META_MAP: Record<MonthKey, { short: string; isoPrefix: string; defaultDay: string }> = {
  august: { short: 'Ags', isoPrefix: '2026-08', defaultDay: '23' },
  september: { short: 'Sep', isoPrefix: '2026-09', defaultDay: '30' },
  october: { short: 'Okt', isoPrefix: '2026-10', defaultDay: '31' },
  november: { short: 'Nov', isoPrefix: '2026-11', defaultDay: '30' },
  december: { short: 'Des', isoPrefix: '2026-12', defaultDay: '01' },
};

const ACCOUNT_LABELS: Record<keyof AccountBalances, string> = {
  sleman: 'Bank Sleman',
  bpd: 'Bank BPD',
  mandiri: 'Bank Mandiri',
  dompet: 'Dompet Tunai',
};

export function formatMonthDayMeta(dateStr: string, accountId: string): string {
  const parts = dateStr.split('-');
  const monthNames: Record<string, string> = {
    '08': 'Ags',
    '09': 'Sep',
    '10': 'Okt',
    '11': 'Nov',
    '12': 'Des',
  };
  const d = parts[2] || '01';
  const m = monthNames[parts[1]] || 'Des';
  const accLabel = ACCOUNT_LABELS[accountId as keyof AccountBalances] || 'Bank Mandiri';
  return `${d} ${m} • ${accLabel}`;
}

export function getDefaultDateForMonth(monthKey: MonthKey): string {
  const meta = MONTH_META_MAP[monthKey];
  if (monthKey === 'december') {
    const now = new Date();
    if (now.getFullYear() === 2026 && now.getMonth() === 11) {
      return `2026-12-${String(now.getDate()).padStart(2, '0')}`;
    }
  }
  return `${meta.isoPrefix}-${meta.defaultDay}`;
}

export function parseQuickTransaction(
  rawInput: string,
  activeMonth: MonthKey
): { ok: true; result: ParsedQuickTx } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Masukkan keterangan dan nominal transaksi.' };
  }

  let working = trimmed;
  let explicitIncome = false;
  if (working.startsWith('+')) {
    explicitIncome = true;
    working = working.slice(1).trim();
  }

  // Detect account keyword anywhere as a standalone word
  let accountId: keyof AccountBalances = 'mandiri';
  const accountPatterns: { regex: RegExp; id: keyof AccountBalances }[] = [
    { regex: /\b(dompet|tunai|cash)\b/i, id: 'dompet' },
    { regex: /\b(mandiri|livin|qris)\b/i, id: 'mandiri' },
    { regex: /\b(bpd)\b/i, id: 'bpd' },
    { regex: /\b(sleman)\b/i, id: 'sleman' },
  ];

  for (const pat of accountPatterns) {
    if (pat.regex.test(working)) {
      accountId = pat.id;
      working = working.replace(pat.regex, ' ').trim();
      break;
    }
  }

  // Parse Indonesian shorthand amounts: e.g. 50rb, 52.5k, 1,5jt, 86.300, 50000
  const amountRegex = /(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)?\b/gi;
  let matchedAmount = 0;
  let matchedToken = '';

  const matches = [...working.matchAll(amountRegex)];
  // Prefer match with unit suffix or >= 100, taking the last amount token (so "FC 27 350rb" picks 350rb!)
  for (let i = matches.length - 1; i >= 0; i--) {
    const m = matches[i];
    const numRaw = m[1];
    const unit = (m[2] || '').toLowerCase();

    let val = 0;
    if (unit === 'rb' || unit === 'ribu' || unit === 'k') {
      val = Math.round(parseFloat(numRaw.replace(',', '.')) * 1000);
    } else if (unit === 'jt' || unit === 'juta') {
      val = Math.round(parseFloat(numRaw.replace(',', '.')) * 1000000);
    } else {
      // No unit: if formatted with thousand separator like 50.000 or 86.300
      if (/^\d{1,3}(\.\d{3})+$/.test(numRaw)) {
        val = parseInt(numRaw.replace(/\./g, ''), 10);
      } else {
        val = parseInt(numRaw.replace(/[.,]/g, ''), 10);
      }
    }

    if (unit || val >= 500) {
      matchedAmount = val;
      matchedToken = m[0];
      break;
    }
  }

  if (!matchedAmount || matchedAmount <= 0) {
    return {
      ok: false,
      error: 'Nominal belum terbaca. Contoh: "Bensin 20rb dompet" atau "Makan 50k mandiri".',
    };
  }

  const titleRaw = working.replace(matchedToken, ' ').replace(/\s+/g, ' ').trim();
  const title = titleRaw
    ? titleRaw.replace(/\b\w/g, (ch) => ch.toUpperCase())
    : 'Transaksi Cepat';

  const lower = title.toLowerCase();
  const isIncome =
    explicitIncome ||
    /\b(gaji|jual|masuk|bonus|terima|refund|tpp|jm)\b/i.test(lower);

  let tag = isIncome ? 'Pemasukan' : 'Konsumsi & Jajan';
  let tagBg = isIncome
    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
    : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400';

  if (!isIncome) {
    if (/(istri|checkout|trf|transfer)/i.test(lower)) {
      tag = lower.includes('trf') || lower.includes('transfer') ? 'Transfer' : 'Belanja Istri';
      tagBg = 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-400';
    } else if (/(bensin|parkir|pertalite|pertamax|tol|e-money|ban|tambal)/i.test(lower)) {
      tag = 'Transportasi';
      tagBg = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400';
    } else if (/(kpr|angsuran|cicilan)/i.test(lower)) {
      tag = 'Tagihan KPR';
      tagBg = 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400';
    } else if (/(pln|pdam|indihome|listrik|token|gas|lpg|wifi|kuota|xl)/i.test(lower)) {
      tag = 'Utilitas';
      tagBg = 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400';
    } else if (/(spp|anak|zhafran|nohan|sekolah|buku|foto|tabungan)/i.test(lower)) {
      tag = 'Pendidikan & Anak';
      tagBg = 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400';
    } else if (/(garam|dapur|sabun|odol|telur|minyak|beras|rumah)/i.test(lower)) {
      tag = 'Rumah Tangga';
      tagBg = 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400';
    } else if (/(game|xbox|fc|koin|olahraga|raket)/i.test(lower)) {
      tag = 'Hobi';
      tagBg = 'bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-400';
    }
  }

  const date = getDefaultDateForMonth(activeMonth);
  const meta = formatMonthDayMeta(date, accountId);

  return {
    ok: true,
    result: {
      accountId,
      tx: {
        title,
        meta,
        tag,
        tagBg,
        amt: matchedAmount,
        isIncome,
        date,
        accountId,
      },
    },
  };
}
