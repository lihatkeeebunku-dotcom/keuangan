import React from 'react';
import { AccountBalances } from '../types/financial';
import { formatIDR } from '../utils/formatters';
import { ArrowLeftRight } from 'lucide-react';

interface ConeyAccountsCardProps {
  balances: AccountBalances;
  selectedAccountId: string | null;
  onSelectAccount: (accountId: string | null) => void;
  onOpenTransfer: () => void;
}

export const ConeyAccountsCard: React.FC<ConeyAccountsCardProps> = ({
  balances,
  selectedAccountId,
  onSelectAccount,
  onOpenTransfer,
}) => {
  const accounts = [
    {
      id: 'sleman',
      name: 'Bank Sleman',
      balance: balances.sleman,
      role: 'Aset Utama / Tabungan',
      roleClass: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      id: 'bpd',
      name: 'Bank BPD',
      balance: balances.bpd,
      role: 'Payroll & Rutin',
      roleClass: 'text-indigo-600 dark:text-indigo-400',
    },
    {
      id: 'mandiri',
      name: 'Bank Mandiri',
      balance: balances.mandiri,
      role: 'Operasional / QRIS',
      roleClass: 'text-amber-600 dark:text-amber-400',
    },
    {
      id: 'dompet',
      name: 'Dompet Tunai',
      balance: balances.dompet,
      role: 'Kas Kecil Harian',
      roleClass: 'text-rose-500 dark:text-rose-400',
    },
  ];

  return (
    <div className="bg-white dark:bg-[#161e2e] border border-gray-100 dark:border-[#1f293d] rounded-2xl p-6 shadow-xs transition-colors">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-bold text-gray-800 dark:text-white uppercase tracking-tight">
          SEBARAN SALDO REKENING
        </h2>
        <button
          onClick={onOpenTransfer}
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300"
          title="Transfer Antar Bank"
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span>Transfer</span>
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        {accounts.map((acc) => {
          const isSelected = selectedAccountId === acc.id;

          return (
            <div
              key={acc.id}
              onClick={() => onSelectAccount(isSelected ? null : acc.id)}
              className={`p-3 rounded-xl border cursor-pointer transition-all ${
                isSelected
                  ? 'bg-indigo-50 border-indigo-300 dark:bg-indigo-950/40 dark:border-indigo-700 shadow-xs'
                  : 'bg-gray-50 dark:bg-gray-800/40 border-gray-100 dark:border-gray-800 hover:bg-gray-100/70 dark:hover:bg-gray-800/70'
              }`}
            >
              <div className="flex justify-between items-start">
                <p className="text-gray-400 dark:text-gray-400 font-medium">{acc.name}</p>
              </div>
              <p className="text-sm font-bold text-gray-900 dark:text-white mt-1 font-mono tabular-nums">
                {formatIDR(acc.balance)}
              </p>
              <p className={`text-[10px] font-semibold mt-0.5 ${acc.roleClass}`}>
                {acc.role}
              </p>
            </div>
          );
        })}
      </div>

      {selectedAccountId && (
        <div className="mt-3 text-center">
          <button
            onClick={() => onSelectAccount(null)}
            className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
          >
            Tampilkan Semua Rekening
          </button>
        </div>
      )}
    </div>
  );
};
