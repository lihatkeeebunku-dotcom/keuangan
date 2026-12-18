import { AccountBalances, MonthCategory } from '../types/financial';
import { detectTransactionCategory } from './autoCategorizer';
import { getMonthIsoPrefix } from './monthUtils';
import { INTERNAL_TRANSFER_TAG } from './transactionUtils';

export interface ParsedStatementRow {
  tempId: string;
  selected: boolean;
  date: string;
  title: string;
  amount: number;
  isIncome: boolean;
  isTransfer?: boolean;
  tag: string;
  tagBg: string;
  notes?: string;
}

function normalizeDateToken(raw: string, fallbackDate: string): string {
  const s = raw.trim();
  // YYYY-MM-DD or YYYY/MM/DD
  const iso = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  // DD/MM/YYYY or DD-MM-YYYY
  const dmyFull = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/.exec(s);
  if (dmyFull) {
    return `${dmyFull[3]}-${dmyFull[2].padStart(2, '0')}-${dmyFull[1].padStart(2, '0')}`;
  }
  // DD/MM or DD-MM
  const dmyShort = /^(\d{1,2})[-/](\d{1,2})$/.exec(s);
  if (dmyShort) {
    const year = fallbackDate.slice(0, 4);
    return `${year}-${dmyShort[2].padStart(2, '0')}-${dmyShort[1].padStart(2, '0')}`;
  }
  return fallbackDate;
}

function parseNumericIDR(raw: string): number {
  let s = raw.trim().replace(/rp\.?/gi, '').replace(/\s+/g, '');
  if (!s) return 0;
  // Handle decimals like 150000.00 or 150.000,00
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) {
    s = s.replace(/\./g, '').replace(/,\d{1,2}$/, '');
  } else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) {
    s = s.replace(/,/g, '').replace(/\.\d{1,2}$/, '');
  } else if (/^\d+[.,]00$/.test(s)) {
    s = s.slice(0, -3);
  }
  const digits = s.replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
}

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseBankStatementInput(
  rawText: string,
  activeMonthKey: string,
  availableCategories: MonthCategory[],
  _accountId: keyof AccountBalances
): ParsedStatementRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) return [];

  const fallbackDate = `${getMonthIsoPrefix(activeMonthKey)}-01`;
  const firstLineLower = lines[0].toLowerCase();

  // Detect structured CSV / TSV / semicolon table
  const delimiter = lines[0].includes('\t')
    ? '\t'
    : lines[0].includes(';')
    ? ';'
    : lines[0].includes(',')
    ? ','
    : null;

  const looksLikeHeader =
    delimiter !== null &&
    /(tanggal|date|tgl|uraian|keterangan|deskripsi|nominal|jumlah|debet|debit|kredit|credit|mutasi)/i.test(
      firstLineLower
    );

  const rows: ParsedStatementRow[] = [];

  if (delimiter && looksLikeHeader) {
    const headers = splitCsvLine(lines[0], delimiter).map((h) => h.toLowerCase());
    const idxDate = headers.findIndex((h) => /tanggal|date|tgl/.test(h));
    const idxTitle = headers.findIndex((h) => /uraian|keterangan|deskripsi|title|merchant|berita/.test(h));
    const idxAmt = headers.findIndex((h) => /nominal|jumlah|amount|mutasi/.test(h));
    const idxDebet = headers.findIndex((h) => /debet|debit|keluar/.test(h));
    const idxKredit = headers.findIndex((h) => /kredit|credit|masuk/.test(h));
    const idxType = headers.findIndex((h) => /tipe|type|dk|db\/cr|jenis/.test(h));

    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i], delimiter);
      if (cols.length < 2) continue;

      const rawDate = idxDate >= 0 ? cols[idxDate] || '' : '';
      const date = normalizeDateToken(rawDate, fallbackDate);
      const titleRaw =
        idxTitle >= 0
          ? cols[idxTitle]
          : cols.find((c, ci) => ci !== idxDate && !/^[\d.,+-]+$/.test(c)) || 'Mutasi Rekening';
      const title = titleRaw.replace(/\s+/g, ' ').trim();
      if (!title) continue;

      let amount = 0;
      let isIncome = false;

      if (idxDebet >= 0 || idxKredit >= 0) {
        const deb = idxDebet >= 0 ? parseNumericIDR(cols[idxDebet] || '') : 0;
        const kre = idxKredit >= 0 ? parseNumericIDR(cols[idxKredit] || '') : 0;
        if (kre > 0) {
          amount = kre;
          isIncome = true;
        } else if (deb > 0) {
          amount = deb;
          isIncome = false;
        }
      }

      if (amount <= 0 && idxAmt >= 0) {
        const rawAmt = cols[idxAmt] || '';
        amount = parseNumericIDR(rawAmt);
        const typeCol = idxType >= 0 ? (cols[idxType] || '').toLowerCase() : '';
        if (
          rawAmt.includes('+') ||
          /\b(cr|kredit|credit|masuk|pemasukan)\b/i.test(typeCol) ||
          /\b(cr|kredit)\b/i.test(rawAmt)
        ) {
          isIncome = true;
        } else if (
          rawAmt.startsWith('-') ||
          /\b(db|debet|debit|keluar|pengeluaran)\b/i.test(typeCol)
        ) {
          isIncome = false;
        }
      }

      if (amount <= 0) continue;

      const detected = detectTransactionCategory(title, availableCategories, isIncome);
      if (!idxType && idxDebet < 0 && idxKredit < 0 && detected.suggestedIsIncome) {
        isIncome = true;
      }
      const isTransfer = !isIncome && detected.suggestedIsTransfer;

      rows.push({
        tempId: `imp-${i}-${Date.now()}`,
        selected: true,
        date,
        title,
        amount,
        isIncome,
        isTransfer,
        tag: isIncome ? 'Payroll' : isTransfer ? INTERNAL_TRANSFER_TAG : detected.categoryName,
        tagBg: isTransfer
          ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
          : detected.tagBg,
      });
    }
    return rows;
  }

  // Free-form m-banking text lines parser
  // Examples:
  // "01/12 QRIS WARUNG BU TINI 25.000 DB"
  // "02-12-2026 | Transfer Masuk Gaji | +5.200.000"
  // "Indomaret Sleman -45.500"
  lines.forEach((line, idx) => {
    let working = line.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
    if (!working) return;

    let date = fallbackDate;
    const leadingDate = /^(\d{1,4}[-/]\d{1,2}(?:[-/]\d{2,4})?)\s+(.+)$/.exec(working);
    if (leadingDate) {
      date = normalizeDateToken(leadingDate[1], fallbackDate);
      working = leadingDate[2].trim();
    }

    let isIncome = false;
    if (/\b(CR|KREDIT|CREDIT|MASUK)\b/i.test(working)) {
      isIncome = true;
      working = working.replace(/\b(CR|KREDIT|CREDIT)\b/gi, ' ').trim();
    } else if (/\b(DB|DEBET|DEBIT|KELUAR)\b/i.test(working)) {
      isIncome = false;
      working = working.replace(/\b(DB|DEBET|DEBIT)\b/gi, ' ').trim();
    }

    const amtMatches = [
      ...working.matchAll(/([+-])?\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)*)\s*(rb|ribu|k|jt|juta)?\b/gi),
    ];
    let pickedMatch: RegExpMatchArray | null = null;
    let parsedAmt = 0;

    for (let i = amtMatches.length - 1; i >= 0; i--) {
      const m = amtMatches[i];
      const unit = (m[3] || '').toLowerCase();
      let val = 0;
      if (unit === 'rb' || unit === 'ribu' || unit === 'k') {
        val = Math.round(parseFloat(m[2].replace(',', '.')) * 1000);
      } else if (unit === 'jt' || unit === 'juta') {
        val = Math.round(parseFloat(m[2].replace(',', '.')) * 1000000);
      } else {
        val = parseNumericIDR(m[2]);
      }
      if (unit || val >= 500) {
        pickedMatch = m;
        parsedAmt = val;
        if (m[1] === '+') isIncome = true;
        if (m[1] === '-') isIncome = false;
        break;
      }
    }

    if (!pickedMatch || parsedAmt <= 0) return;

    const title = working
      .replace(pickedMatch[0], ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!title) return;

    const detected = detectTransactionCategory(title, availableCategories, isIncome);
    if (!pickedMatch[1] && !/\b(DB|DEBET|DEBIT)\b/i.test(line) && detected.suggestedIsIncome) {
      isIncome = true;
    }
    const isTransfer = !isIncome && detected.suggestedIsTransfer;

    rows.push({
      tempId: `imp-txt-${idx}-${Date.now()}`,
      selected: true,
      date,
      title: title.replace(/\b\w/g, (c) => c.toUpperCase()),
      amount: parsedAmt,
      isIncome,
      isTransfer,
      tag: isIncome ? 'Payroll' : isTransfer ? INTERNAL_TRANSFER_TAG : detected.categoryName,
      tagBg: isTransfer
        ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
        : detected.tagBg,
    });
  });

  return rows;
}
