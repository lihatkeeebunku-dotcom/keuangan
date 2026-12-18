import {
  AccountBalances,
  AccountMetadata,
  CustomCategory,
  MonthCategory,
  MonthKey,
  MonthTransaction,
} from '../types/financial';
import { detectTransactionCategory } from './autoCategorizer';
import { DEFAULT_ACCOUNTS, getAccountLabel } from './accountUtils';
import { getMonthIsoPrefix, INDONESIAN_MONTH_SHORT } from './monthUtils';

export interface ParsedQuickTx {
  tx: Omit<MonthTransaction, 'id'>;
  accountId: keyof AccountBalances;
}

export type QuickAction =
  | {
      kind: 'transaction';
      tx: Omit<MonthTransaction, 'id'>;
      accountId: keyof AccountBalances;
    }
  | {
      kind: 'transfer';
      from: keyof AccountBalances;
      to: keyof AccountBalances;
      amount: number;
      date: string;
    }
  | {
      kind: 'correction';
      accountId: keyof AccountBalances;
      mode: 'set' | 'delta';
      amount: number;
      date: string;
    };

const MONTH_DEFAULT_DAY: Record<string, string> = {
  august: '23',
  september: '30',
  october: '31',
  november: '30',
  december: '01',
};

export const ACCOUNT_LABELS: Record<string, string> = {
  sleman: 'Bank Sleman',
  bpd: 'Bank BPD',
  mandiri: 'Bank Mandiri',
  dompet: 'Dompet Tunai',
};

export function formatMonthDayMeta(
  dateStr: string,
  accountId: string,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): string {
  const parts = dateStr.split('-');
  const monthIndex = Number(parts[1]) - 1;
  const d = parts[2] || '01';
  const m = INDONESIAN_MONTH_SHORT[monthIndex] || 'Des';
  const accLabel = getAccountLabel(accountId, accounts);
  return `${d} ${m} • ${accLabel}`;
}

export function getDefaultDateForMonth(monthKey: MonthKey): string {
  const isoPrefix = getMonthIsoPrefix(monthKey);
  const now = new Date();
  const currentIsoPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  if (isoPrefix === currentIsoPrefix) {
    return `${isoPrefix}-${String(now.getDate()).padStart(2, '0')}`;
  }
  const day = MONTH_DEFAULT_DAY[monthKey] || '01';
  return `${isoPrefix}-${day}`;
}

function extractAmountToken(
  input: string,
  allowZero = false
): { amount: number; sign: '+' | '-' | null; token: string } | null {
  const amountRegex = /([+-])?\s*(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)?\b/gi;
  const matches = [...input.matchAll(amountRegex)];

  for (let i = matches.length - 1; i >= 0; i--) {
    const m = matches[i];
    const sign = (m[1] as '+' | '-' | undefined) || null;
    const numRaw = m[2];
    const unit = (m[3] || '').toLowerCase();

    let val = 0;
    if (unit === 'rb' || unit === 'ribu' || unit === 'k') {
      val = Math.round(parseFloat(numRaw.replace(',', '.')) * 1000);
    } else if (unit === 'jt' || unit === 'juta') {
      val = Math.round(parseFloat(numRaw.replace(',', '.')) * 1000000);
    } else if (/^\d{1,3}(\.\d{3})+$/.test(numRaw)) {
      val = parseInt(numRaw.replace(/\./g, ''), 10);
    } else {
      val = parseInt(numRaw.replace(/[.,]/g, ''), 10);
    }

    if (allowZero && val === 0) {
      return { amount: 0, sign, token: m[0] };
    }
    if (unit || val >= 500) {
      return { amount: val, sign, token: m[0] };
    }
  }
  return null;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildAccountTokenList(
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): { regex: RegExp; id: keyof AccountBalances }[] {
  const defaults: { regex: RegExp; id: keyof AccountBalances }[] = [
    { regex: /\b(?:dompet\s+tunai|dompet|tunai|cash|kas)\b/gi, id: 'dompet' },
    { regex: /\b(?:bank\s+)?(?:mandiri|livin|qris)\b/gi, id: 'mandiri' },
    { regex: /\b(?:bank\s+)?bpd(?:\s+diy)?\b/gi, id: 'bpd' },
    { regex: /\b(?:bank\s+)?sleman\b/gi, id: 'sleman' },
  ];

  const customTokens: { regex: RegExp; id: keyof AccountBalances }[] = [];
  for (const acc of accounts) {
    if (acc.isDefault || ['sleman', 'bpd', 'mandiri', 'dompet'].includes(acc.id)) continue;
    const nameClean = acc.name.trim();
    const shortAlias = nameClean
      .replace(/^(?:bank|dompet|e-wallet|wallet)\s+/i, '')
      .trim();
    const aliases = new Set<string>();
    if (nameClean.length >= 2) aliases.add(escapeRegex(nameClean));
    if (shortAlias.length >= 2) aliases.add(escapeRegex(shortAlias));
    if (acc.id.length >= 2) aliases.add(escapeRegex(acc.id));

    const orderedAliases = Array.from(aliases).sort((a, b) => b.length - a.length);
    if (orderedAliases.length > 0) {
      customTokens.push({
        regex: new RegExp(`\\b(?:${orderedAliases.join('|')})\\b`, 'gi'),
        id: acc.id,
      });
    }
  }

  return [...customTokens, ...defaults];
}

function findAccountMentions(
  input: string,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): { id: keyof AccountBalances; index: number; token: string }[] {
  const tokenList = buildAccountTokenList(accounts);
  const hits: { id: keyof AccountBalances; index: number; token: string }[] = [];
  for (const item of tokenList) {
    const rx = new RegExp(item.regex.source, item.regex.flags);
    let m: RegExpExecArray | null;
    while ((m = rx.exec(input)) !== null) {
      hits.push({ id: item.id, index: m.index, token: m[0] });
    }
  }
  hits.sort((a, b) => a.index - b.index);
  const filtered: typeof hits = [];
  for (const h of hits) {
    const prev = filtered[filtered.length - 1];
    if (prev && h.index < prev.index + prev.token.length) continue;
    filtered.push(h);
  }
  return filtered;
}

function tryParseTransferAction(
  trimmed: string,
  activeMonth: MonthKey,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): { ok: true; action: QuickAction } | { ok: false; error: string } | null {
  const date = getDefaultDateForMonth(activeMonth);
  const isTarikTunai = /\btarik\s+(?:tunai|cash)\b/i.test(trimmed);
  const isSetorTunai = /\bsetor\s+(?:tunai|cash)\b/i.test(trimmed);

  if (isTarikTunai || isSetorTunai) {
    const cleaned = trimmed.replace(/\b(?:tarik|setor)\s+(?:tunai|cash)\b/gi, ' ');
    const mentions = findAccountMentions(cleaned, accounts);
    const bankAcc = mentions.find((m) => m.id !== 'dompet')?.id;
    const amt = extractAmountToken(cleaned);

    if (bankAcc) {
      if (!amt || amt.amount <= 0) {
        return {
          ok: false,
          error: 'Nominal transfer/tarik tunai belum terbaca. Contoh: "Tarik tunai mandiri 300rb".',
        };
      }
      return {
        ok: true,
        action: {
          kind: 'transfer',
          from: isTarikTunai ? bankAcc : 'dompet',
          to: isTarikTunai ? 'dompet' : bankAcc,
          amount: amt.amount,
          date,
        },
      };
    }
  }

  const mentions = findAccountMentions(trimmed, accounts);
  const distinctOrder: (keyof AccountBalances)[] = [];
  for (const m of mentions) {
    if (!distinctOrder.includes(m.id)) distinctOrder.push(m.id);
  }

  const hasTransferCue =
    /(?:->|=>|>|\bke\b|\bdari\b|\bpindah(?:\s+dana)?\b|\btransfer\b|\btrf\b|\btf\b|\bgeser\b)/i.test(
      trimmed
    );

  if (distinctOrder.length >= 2 && hasTransferCue) {
    let from = distinctOrder[0];
    let to = distinctOrder[1];

    const dariKeCheck = /\bke\s+([a-z0-9\s-]+?)\s+dari\s+([a-z0-9\s-]+)/i.exec(trimmed);
    const dstDariCheck = /^(.+?)\s+\bdari\s+([a-z0-9\s-]+)/i.exec(trimmed);
    if (dariKeCheck) {
      const toHit = findAccountMentions(dariKeCheck[1], accounts)[0]?.id;
      const fromHit = findAccountMentions(dariKeCheck[2], accounts)[0]?.id;
      if (fromHit && toHit && fromHit !== toHit) {
        from = fromHit;
        to = toHit;
      }
    } else if (dstDariCheck && !/\bdari\s+[a-z0-9\s-]+\s+ke\b/i.test(trimmed)) {
      const toHit = findAccountMentions(dstDariCheck[1], accounts)[0]?.id;
      const fromHit = findAccountMentions(dstDariCheck[2], accounts)[0]?.id;
      if (fromHit && toHit && fromHit !== toHit) {
        from = fromHit;
        to = toHit;
      }
    }

    const amt = extractAmountToken(trimmed);
    if (!amt || amt.amount <= 0) {
      return {
        ok: false,
        error: 'Nominal transfer antar rekening belum terbaca. Contoh: "Trf bpd ke mandiri 500rb".',
      };
    }

    return {
      ok: true,
      action: {
        kind: 'transfer',
        from,
        to,
        amount: amt.amount,
        date,
      },
    };
  }

  return null;
}

function tryParseCorrectionAction(
  trimmed: string,
  activeMonth: MonthKey,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): { ok: true; action: QuickAction } | { ok: false; error: string } | null {
  const isCorrectionCue =
    /\b(koreksi|rekon(?:siliasi)?|samakan|sesuaikan|set\s+saldo|update\s+saldo|ubah\s+saldo)\b/i.test(
      trimmed
    ) ||
    /^\s*(?:saldo|penyesuaian)\b/i.test(trimmed);

  if (!isCorrectionCue) return null;

  const mentions = findAccountMentions(trimmed, accounts);
  if (mentions.length === 0) {
    return {
      ok: false,
      error:
        'Sebutkan rekening yang ingin dikoreksi (contoh: sleman, bpd, mandiri, dompet, atau nama rekening baru Anda).',
    };
  }

  const accountId = mentions[0].id;
  const hasSetKeyword = /(?:jadi|menjadi|=|\bke\b|\bset\b|\bsamakan\b|^\s*saldo\b)/i.test(trimmed);
  const amt = extractAmountToken(trimmed, true);

  if (!amt) {
    return {
      ok: false,
      error:
        'Nominal koreksi belum terbaca. Contoh: "Koreksi dompet jadi 250rb" atau "Koreksi mandiri -25rb".',
    };
  }

  const date = getDefaultDateForMonth(activeMonth);

  if ((amt.sign === '+' || amt.sign === '-') && !hasSetKeyword) {
    if (amt.amount === 0) {
      return {
        ok: false,
        error: 'Nominal selisih koreksi tidak boleh Rp 0.',
      };
    }
    const signedDelta = amt.sign === '-' ? -amt.amount : amt.amount;
    return {
      ok: true,
      action: {
        kind: 'correction',
        accountId,
        mode: 'delta',
        amount: signedDelta,
        date,
      },
    };
  }

  return {
    ok: true,
    action: {
      kind: 'correction',
      accountId,
      mode: 'set',
      amount: amt.amount,
      date,
    },
  };
}

export function parseQuickAction(
  rawInput: string,
  activeMonth: MonthKey,
  availableCategories: MonthCategory[] = [],
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS,
  customCategories: CustomCategory[] = []
): { ok: true; action: QuickAction } | { ok: false; error: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Masukkan keterangan dan nominal transaksi.' };
  }

  const transferRes = tryParseTransferAction(trimmed, activeMonth, accounts);
  if (transferRes) return transferRes;

  const correctionRes = tryParseCorrectionAction(trimmed, activeMonth, accounts);
  if (correctionRes) return correctionRes;

  let working = trimmed;
  let explicitIncome = false;
  if (working.startsWith('+')) {
    explicitIncome = true;
    working = working.slice(1).trim();
  }

  let accountId: keyof AccountBalances = 'mandiri';
  const mentions = findAccountMentions(working, accounts);
  if (mentions.length > 0) {
    const picked = mentions[mentions.length - 1];
    accountId = picked.id;
    working = (
      working.slice(0, picked.index) +
      ' ' +
      working.slice(picked.index + picked.token.length)
    )
      .replace(/\s+/g, ' ')
      .trim();
  }

  const amt = extractAmountToken(working, false);
  if (!amt || amt.amount <= 0) {
    return {
      ok: false,
      error:
        'Nominal belum terbaca. Contoh: "Bensin 20rb dompet", "Trf bpd ke mandiri 500rb", atau "Koreksi dompet jadi 250rb".',
    };
  }

  const titleRaw = working.replace(amt.token, ' ').replace(/\s+/g, ' ').trim();
  const title = titleRaw
    ? titleRaw.replace(/\b\w/g, (ch) => ch.toUpperCase())
    : 'Transaksi Cepat';

  const lower = title.toLowerCase();
  const isIncome =
    explicitIncome ||
    /\b(gaji|jual|masuk|bonus|terima|refund|tpp|jm)\b/i.test(lower);

  const detected = detectTransactionCategory(
    title,
    availableCategories,
    isIncome,
    customCategories
  );
  const tag = isIncome ? 'Pemasukan' : detected.categoryName;
  const tagBg = detected.tagBg;

  const date = getDefaultDateForMonth(activeMonth);
  const meta = formatMonthDayMeta(date, accountId, accounts);

  return {
    ok: true,
    action: {
      kind: 'transaction',
      accountId,
      tx: {
        title,
        meta,
        tag,
        tagBg,
        amt: amt.amount,
        isIncome,
        date,
        accountId,
      },
    },
  };
}

export function parseQuickTransaction(
  rawInput: string,
  activeMonth: MonthKey,
  availableCategories: MonthCategory[] = [],
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS,
  customCategories: CustomCategory[] = []
): { ok: true; result: ParsedQuickTx } | { ok: false; error: string } {
  const parsed = parseQuickAction(
    rawInput,
    activeMonth,
    availableCategories,
    accounts,
    customCategories
  );
  if (!parsed.ok) return parsed;
  if (parsed.action.kind !== 'transaction') {
    return { ok: false, error: 'Gunakan parseQuickActions untuk transfer atau koreksi saldo.' };
  }
  return {
    ok: true,
    result: {
      tx: parsed.action.tx,
      accountId: parsed.action.accountId,
    },
  };
}

function splitQuickEntries(
  rawInput: string,
  activeMonth: MonthKey,
  availableCategories: MonthCategory[],
  accounts: AccountMetadata[],
  customCategories: CustomCategory[]
): string[] {
  const primaryChunks = rawInput
    .split(/[\r\n;|]+/)
    .map((s) => s.replace(/^[-•*\d.)]+\s*/, '').trim())
    .filter(Boolean);

  const finalChunks: string[] = [];
  for (const chunk of primaryChunks) {
    if (/,\s+(?=[a-zA-Z+])/.test(chunk)) {
      const commaParts = chunk
        .split(/,\s+(?=[a-zA-Z+])/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (
        commaParts.length > 1 &&
        commaParts.every(
          (p) =>
            parseQuickAction(p, activeMonth, availableCategories, accounts, customCategories).ok
        )
      ) {
        finalChunks.push(...commaParts);
        continue;
      }
    }
    finalChunks.push(chunk);
  }

  return finalChunks;
}

export function parseQuickActions(
  rawInput: string,
  activeMonth: MonthKey,
  availableCategories: MonthCategory[] = [],
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS,
  customCategories: CustomCategory[] = []
): { ok: true; actions: QuickAction[] } | { ok: false; error: string } {
  const chunks = splitQuickEntries(
    rawInput,
    activeMonth,
    availableCategories,
    accounts,
    customCategories
  );
  if (chunks.length === 0) {
    return {
      ok: false,
      error: 'Masukkan minimal 1 perintah. Contoh: "Bensin 20rb dompet".',
    };
  }

  const actions: QuickAction[] = [];
  for (let i = 0; i < chunks.length; i++) {
    const line = chunks[i];
    const parsed = parseQuickAction(
      line,
      activeMonth,
      availableCategories,
      accounts,
      customCategories
    );
    if (!parsed.ok) {
      const prefix = chunks.length > 1 ? `Baris ${i + 1} ("${line}"): ` : '';
      return { ok: false, error: `${prefix}${parsed.error}` };
    }
    actions.push(parsed.action);
  }

  return { ok: true, actions };
}
