import { AccountBalances, AccountMetadata, MonthTransaction } from '../types/financial';
import { DEFAULT_ACCOUNTS } from './accountUtils';

export const INTERNAL_TRANSFER_TAG = 'Transfer Internal';

export function isInternalTransfer(
  tx: Pick<MonthTransaction, 'title' | 'tag' | 'isIncome'>
): boolean {
  if (tx.isIncome) return false;
  const tagLower = (tx.tag || '').trim().toLowerCase();
  const titleLower = (tx.title || '').trim().toLowerCase();

  if (tagLower === 'transfer internal') return true;
  if (titleLower.startsWith('transfer dana:') && titleLower.includes('→')) return true;
  return false;
}

function matchAccountFromLabel(
  label: string,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): keyof AccountBalances | null {
  const lower = label.toLowerCase().trim();
  const sorted = [...accounts].sort((a, b) => b.name.length - a.name.length);
  for (const acc of sorted) {
    if (lower.includes(acc.name.toLowerCase()) || lower === acc.id.toLowerCase()) {
      return acc.id;
    }
  }
  if (lower.includes('sleman')) return 'sleman';
  if (lower.includes('bpd')) return 'bpd';
  if (lower.includes('mandiri')) return 'mandiri';
  if (lower.includes('dompet') || lower.includes('tunai')) return 'dompet';
  return null;
}

export function parseInternalTransferAccounts(
  tx: Pick<MonthTransaction, 'title' | 'accountId' | 'meta'>,
  accounts: AccountMetadata[] = DEFAULT_ACCOUNTS
): { from: keyof AccountBalances; to: keyof AccountBalances } | null {
  const match = /transfer\s+dana:\s*(.+?)\s*(?:->|→)\s*(.+)$/i.exec(tx.title || '');
  if (match) {
    const fromParsed = matchAccountFromLabel(match[1], accounts);
    const toParsed = matchAccountFromLabel(match[2], accounts);
    if (fromParsed && toParsed) {
      return { from: fromParsed, to: toParsed };
    }
  }

  const validIds = new Set(accounts.map((a) => a.id));
  const fallbackFrom =
    tx.accountId && (validIds.has(tx.accountId) || ['sleman', 'bpd', 'mandiri', 'dompet'].includes(tx.accountId))
      ? tx.accountId
      : matchAccountFromLabel(tx.meta || '', accounts);
  if (!fallbackFrom) return null;

  return {
    from: fallbackFrom,
    to: fallbackFrom === 'mandiri' ? 'bpd' : 'mandiri',
  };
}
