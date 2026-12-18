import React from 'react';
import { AccountBalances, AccountMetadata } from '../types/financial';
import { DEFAULT_ACCOUNTS } from '../utils/accountUtils';
import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';

interface ConeyAccountsCardProps {
  balances: AccountBalances;
  accounts?: AccountMetadata[];
  selectedAccountId: string | null;
  onSelectAccount: (accountId: string | null) => void;
  onOpenTransfer: () => void;
  onOpenAddAccount?: () => void;
  onDeleteCustomAccount?: (accountId: string) => void;
}

export const ConeyAccountsCard: React.FC<ConeyAccountsCardProps> = ({
  balances,
  accounts = DEFAULT_ACCOUNTS,
  selectedAccountId,
  onSelectAccount,
  onOpenTransfer,
  onOpenAddAccount,
  onDeleteCustomAccount,
}) => {
  const { displayIDR } = usePrivacy();
  return (
    <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl p-6 shadow-xs transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <h2 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-tight">
          Sebaran Saldo Rekening ({accounts.length})
        </h2>
        <div className="flex items-center gap-3">
          {onOpenAddAccount && (
            <button
              type="button"
              onClick={onOpenAddAccount}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 border border-emerald-200/80 dark:border-emerald-800/70 px-2.5 py-1 rounded-lg transition-colors"
              title="Buat Rekening / Dompet Baru"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Rekening Baru</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenTransfer}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:text-teal-700 dark:hover:text-teal-300"
            title="Transfer Antar Bank"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Transfer</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        {accounts.map((acc) => {
          const isSelected = selectedAccountId === acc.id;
          const balance = Number(balances?.[acc.id]) || 0;
          const isCustom = !acc.isDefault && !['sleman', 'bpd', 'mandiri', 'dompet'].includes(acc.id);

          return (
            <div
              key={acc.id}
              onClick={() => onSelectAccount(isSelected ? null : acc.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectAccount(isSelected ? null : acc.id);
                }
              }}
              className={`group text-left p-3.5 rounded-xl border transition-all relative overflow-hidden cursor-pointer ${
                isSelected
                  ? 'bg-teal-50/80 border-teal-400 dark:bg-teal-950/40 dark:border-teal-600 shadow-xs'
                  : 'bg-[#f8faf9] dark:bg-[#112623] border-slate-200/70 dark:border-[#1b3a36] hover:bg-slate-100/70 dark:hover:bg-[#152f2b]'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <div
                  className="w-6 h-1 rounded-full"
                  style={{ backgroundColor: acc.accentHex || '#0d9488' }}
                />
                {isCustom && onDeleteCustomAccount && balance === 0 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteCustomAccount(acc.id);
                    }}
                    className="p-0.5 text-slate-400 hover:text-rose-500 transition-colors"
                    title={`Hapus rekening ${acc.name}`}
                    aria-label={`Hapus rekening ${acc.name}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
              <p className="text-slate-500 dark:text-slate-400 font-medium truncate">{acc.name}</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white mt-0.5 font-mono tabular-nums">
                {displayIDR(balance)}
              </p>
              <p
                className="text-[10px] font-semibold mt-1 truncate"
                style={{ color: acc.accentHex || '#0d9488' }}
              >
                {acc.role}
              </p>
            </div>
          );
        })}
      </div>

      {selectedAccountId && (
        <div className="mt-3 text-center">
          <button
            type="button"
            onClick={() => onSelectAccount(null)}
            className="text-[11px] text-teal-600 dark:text-teal-400 hover:underline font-semibold"
          >
            Tampilkan Semua Rekening
          </button>
        </div>
      )}
    </div>
  );
};
