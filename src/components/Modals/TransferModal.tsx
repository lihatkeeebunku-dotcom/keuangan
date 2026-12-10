import React, { useState } from 'react';
import { AccountBalances } from '../../types/financial';
import { formatIDR } from '../../utils/formatters';
import { X, ArrowLeftRight } from 'lucide-react';

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthLabel: string;
  balances: AccountBalances;
  onExecuteTransfer: (from: keyof AccountBalances, to: keyof AccountBalances, amount: number) => void;
}

export const TransferModal: React.FC<TransferModalProps> = ({
  isOpen,
  onClose,
  monthLabel,
  balances,
  onExecuteTransfer,
}) => {
  const [fromAcc, setFromAcc] = useState<keyof AccountBalances>('bpd');
  const [toAcc, setToAcc] = useState<keyof AccountBalances>('mandiri');
  const [amountStr, setAmountStr] = useState('');

  if (!isOpen) return null;

  const numericAmount = parseFloat(amountStr.replace(/[^0-9]/g, '')) || 0;

  const accountNames: Record<keyof AccountBalances, string> = {
    sleman: 'Bank Sleman',
    bpd: 'Bank BPD',
    mandiri: 'Bank Mandiri',
    dompet: 'Dompet Tunai',
  };

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0 || fromAcc === toAcc) return;

    onExecuteTransfer(fromAcc, toAcc, numericAmount);
    setAmountStr('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#161e2e] border border-gray-100 dark:border-[#1f293d] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Transfer Antar Rekening
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Pindahkan dana untuk periode {monthLabel}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleTransfer} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Dari Rekening (Sumber)
            </label>
            <select
              value={fromAcc}
              onChange={(e) => setFromAcc(e.target.value as keyof AccountBalances)}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
            >
              {(Object.keys(balances) as (keyof AccountBalances)[]).map((key) => (
                <option key={key} value={key}>
                  {accountNames[key]} — {formatIDR(balances[key])}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Ke Rekening (Tujuan)
            </label>
            <select
              value={toAcc}
              onChange={(e) => setToAcc(e.target.value as keyof AccountBalances)}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
            >
              {(Object.keys(balances) as (keyof AccountBalances)[])
                .filter((key) => key !== fromAcc)
                .map((key) => (
                  <option key={key} value={key}>
                    {accountNames[key]} — {formatIDR(balances[key])}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Nominal Transfer (Rp)
            </label>
            <input
              type="text"
              required
              placeholder="0"
              value={amountStr}
              onChange={(e) => {
                const val = e.target.value.replace(/[^0-9]/g, '');
                setAmountStr(val ? new Intl.NumberFormat('id-ID').format(Number(val)) : '');
              }}
              className="w-full px-3 py-2 text-base font-bold font-mono bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
            {numericAmount > balances[fromAcc] && (
              <p className="text-[11px] text-rose-500 mt-1">
                ⚠️ Nominal melebihi saldo tersedia di {accountNames[fromAcc]}!
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={numericAmount <= 0 || fromAcc === toAcc}
              className="px-5 py-2 font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors disabled:opacity-50"
            >
              Eksekusi Transfer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
