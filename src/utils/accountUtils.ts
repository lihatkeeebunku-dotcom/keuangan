import { AccountBalances, AccountMetadata } from '../types/financial';

export const DEFAULT_ACCOUNTS: AccountMetadata[] = [
  {
    id: 'sleman',
    name: 'Bank Sleman',
    role: 'Aset Utama & Tabungan',
    accentHex: '#0d9488',
    isDefault: true,
  },
  {
    id: 'bpd',
    name: 'Bank BPD',
    role: 'Payroll & Tagihan Rutin',
    accentHex: '#10b981',
    isDefault: true,
  },
  {
    id: 'mandiri',
    name: 'Bank Mandiri',
    role: 'Belanja & QRIS Harian',
    accentHex: '#f59e0b',
    isDefault: true,
  },
  {
    id: 'dompet',
    name: 'Dompet Tunai',
    role: 'Uang Saku & Pengeluaran Cash',
    accentHex: '#06b6d4',
    isDefault: true,
  },
];

export const DEFAULT_ACCOUNT_IDS = DEFAULT_ACCOUNTS.map((a) => a.id);

export const ACCOUNT_ACCENT_PALETTE: { hex: string; label: string }[] = [
  { hex: '#0d9488', label: 'Teal' },
  { hex: '#10b981', label: 'Emerald' },
  { hex: '#06b6d4', label: 'Cyan' },
  { hex: '#0284c7', label: 'Biru' },
  { hex: '#6366f1', label: 'Indigo' },
  { hex: '#f59e0b', label: 'Amber' },
  { hex: '#f97316', label: 'Oranye' },
  { hex: '#ec4899', label: 'Rose' },
];

export function mergeWithDefaultAccounts(customOrStored: AccountMetadata[] = []): AccountMetadata[] {
  const byId = new Map<string, AccountMetadata>();
  for (const def of DEFAULT_ACCOUNTS) {
    byId.set(def.id, { ...def });
  }
  for (const item of customOrStored) {
    if (!item?.id || !item?.name) continue;
    const existing = byId.get(item.id);
    if (existing) {
      byId.set(item.id, {
        ...existing,
        name: item.name.trim() || existing.name,
        role: item.role?.trim() || existing.role,
        accentHex: item.accentHex || existing.accentHex,
        isDefault: existing.isDefault,
      });
    } else {
      byId.set(item.id, {
        id: item.id,
        name: item.name.trim(),
        role: item.role?.trim() || 'Rekening Tambahan',
        accentHex: item.accentHex || '#0d9488',
        isDefault: false,
      });
    }
  }
  return Array.from(byId.values());
}

export function buildAccountSlug(name: string, existingIds: string[]): string {
  const baseRaw = name
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .trim()
    .replace(/[\s_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);

  const base = baseRaw.length >= 2 ? baseRaw : `rek-${Date.now().toString(36).slice(-4)}`;
  const used = new Set(existingIds.map((id) => id.toLowerCase()));

  if (!used.has(base)) return base;
  let idx = 2;
  while (used.has(`${base}-${idx}`)) {
    idx += 1;
  }
  return `${base}-${idx}`;
}

export function getAccountMeta(
  accountId: string,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): AccountMetadata {
  const found = accounts.find((a) => a.id === accountId);
  if (found) return found;
  const def = DEFAULT_ACCOUNTS.find((a) => a.id === accountId);
  if (def) return def;
  const fallbackName = accountId
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
  return {
    id: accountId,
    name: fallbackName || 'Rekening',
    role: 'Rekening Tambahan',
    accentHex: '#0d9488',
    isDefault: false,
  };
}

export function getAccountLabel(
  accountId: string,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): string {
  return getAccountMeta(accountId, accounts).name;
}

export function normalizeBalancesWithAccounts(
  balances: AccountBalances | undefined,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): AccountBalances {
  const result: AccountBalances = {
    sleman: Number(balances?.sleman) || 0,
    bpd: Number(balances?.bpd) || 0,
    mandiri: Number(balances?.mandiri) || 0,
    dompet: Number(balances?.dompet) || 0,
  };

  if (balances) {
    for (const [k, v] of Object.entries(balances)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        result[k] = v;
      }
    }
  }

  for (const acc of accounts) {
    if (typeof result[acc.id] !== 'number') {
      result[acc.id] = 0;
    }
  }

  return result;
}

export function computeNetWorthFromBalances(balances: AccountBalances): number {
  return Object.values(balances).reduce((sum, val) => sum + (Number(val) || 0), 0);
}
