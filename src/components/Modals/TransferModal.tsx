import React, { useEffect, useState } from 'react';
import { AccountBalances, AccountMetadata } from '../../types/financial';
import { DEFAULT_ACCOUNTS, getAccountLabel } from '../../utils/accountUtils';
import { formatIDR } from '../../utils/formatters';
import { X, ArrowLeftRight } from 'lucide-react';

interface TransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthLabel: string;
  balances: AccountBalances;
  accounts?: AccountMetadata[];
  onExecuteTransfer: (from: keyof AccountBalances, to: keyof AccountBalances, amount: number) => void;
}

export const TransferModal: React.FC<TransferModalProps> = ({
  isOpen,
  onClose,
  monthLabel,
  balances,
  accounts = DEFAULT_ACCOUNTS,
  onExecuteTransfer,
}) => {
  const [fromAcc, setFromAcc] = useState<string>(accounts[1]?.id || accounts[0]?.id || 'bpd');
  const [toAcc, setToAcc] = useState<string>(accounts[2]?.id || accounts[1]?.id || 'mandiri');
  const [amountStr, setAmountStr] = useState('');

  useEffect(() => {
    if (isOpen) {
      const validIds = accounts.map((a) => a.id);
      if (!validIds.includes(fromAcc)) {
        setFromAcc(validIds[0] || 'bpd');
      }
      if (!validIds.includes(toAcc) || toAcc === fromAcc) {
        const nextTo = validIds.find((id) => id !== fromAcc) || 'mandiri';
        setToAcc(nextTo);
      }
      setAmountStr('');
    }
  }, [isOpen, accounts, fromAcc, toAcc]);

  if (!isOpen) return null;

  const numericAmount = parseFloat(amountStr.replace(/[^0-9]/g, '')) || 0;
  const fromBalance = Number(balances?.[fromAcc]) || 0;

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0 || fromAcc === toAcc) return;

    onExecuteTransfer(fromAcc, toAcc, numericAmount);
    setAmountStr('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330]">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950 text-teal-600 dark:text-teal-400">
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
            type="button"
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
              onChange={(e) => {
                const nextFrom = e.target.value;
                setFromAcc(nextFrom);
                if (nextFrom === toAcc) {
                  const fallbackTo = accounts.find((a) => a.id !== nextFrom)?.id || '';
                  if (fallbackTo) setToAcc(fallbackTo);
                }
              }}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} — {formatIDR(Number(balances?.[acc.id]) || 0)}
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
              onChange={(e) => setToAcc(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
            >
              {accounts
                .filter((acc) => acc.id !== fromAcc)
                .map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} — {formatIDR(Number(balances?.[acc.id]) || 0)}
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
              className="w-full px-3 py-2 text-base font-bold font-mono bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
            />
            {numericAmount > fromBalance && (
              <p className="text-[11px] text-rose-500 mt-1">
                Nominal melebihi saldo tersedia di {getAccountLabel(fromAcc, accounts)}!
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100 dark:border-[#173330]">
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
              className="px-5 py-2 font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-xs transition-colors disabled:opacity-50"
            >
              Eksekusi Transfer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
