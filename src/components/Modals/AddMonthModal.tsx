import React, { useEffect, useState } from 'react';
import { MultiMonthDatabase } from '../../types/financial';
import { formatIDR } from '../../utils/formatters';
import {
  buildMonthIdentity,
  getOrderedMonthKeys,
  INDONESIAN_MONTH_NAMES,
  suggestNextMonthSpec,
} from '../../utils/monthUtils';
import { CalendarPlus, CheckCircle2, X } from 'lucide-react';

interface AddMonthModalProps {
  isOpen: boolean;
  onClose: () => void;
  database: MultiMonthDatabase;
  onCreateMonth: (year: number, monthNum: number, carryBudgets: boolean) => void;
}

export const AddMonthModal: React.FC<AddMonthModalProps> = ({
  isOpen,
  onClose,
  database,
  onCreateMonth,
}) => {
  const [year, setYear] = useState(2027);
  const [monthNum, setMonthNum] = useState(1);
  const [carryBudgets, setCarryBudgets] = useState(true);

  useEffect(() => {
    if (isOpen) {
      const next = suggestNextMonthSpec(database);
      setYear(next.year);
      setMonthNum(next.month);
      setCarryBudgets(true);
    }
  }, [isOpen, database]);

  if (!isOpen) return null;

  const candidate = buildMonthIdentity(year, monthNum);
  const alreadyExists = Boolean(database[candidate.key]);

  const ordered = getOrderedMonthKeys(database);
  const latestKey = ordered[ordered.length - 1];
  const latestMonth = latestKey ? database[latestKey] : null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (alreadyExists) return;
    onCreateMonth(year, monthNum, carryBudgets);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400">
              <CalendarPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Buka Periode Bulan Baru
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Saldo rekening bulan terakhir dibawa otomatis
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
                Bulan
              </label>
              <select
                value={monthNum}
                onChange={(e) => setMonthNum(Number(e.target.value))}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
              >
                {INDONESIAN_MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
                Tahun
              </label>
              <input
                type="number"
                min={2026}
                max={2035}
                value={year}
                onChange={(e) => setYear(Number(e.target.value) || 2027)}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white font-mono focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          {latestMonth && (
            <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#091816] border border-gray-100 dark:border-[#173330] space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                <span>Saldo Awal dari {latestMonth.label}</span>
                <span className="font-mono text-gray-900 dark:text-white">
                  {formatIDR(latestMonth.netWorth)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px] font-mono text-gray-600 dark:text-gray-300">
                <div>Sleman: {formatIDR(latestMonth.balances.sleman)}</div>
                <div>BPD: {formatIDR(latestMonth.balances.bpd)}</div>
                <div>Mandiri: {formatIDR(latestMonth.balances.mandiri)}</div>
                <div>Dompet: {formatIDR(latestMonth.balances.dompet)}</div>
              </div>
            </div>
          )}

          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-100 dark:border-teal-900/40 cursor-pointer">
            <input
              type="checkbox"
              checked={carryBudgets}
              onChange={(e) => setCarryBudgets(e.target.checked)}
              className="mt-0.5 rounded border-gray-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <span className="font-semibold text-gray-800 dark:text-gray-100 block">
                Salin Target Batas Anggaran per Kategori
              </span>
              <span className="text-[11px] text-gray-500 dark:text-gray-400">
                Limit anggaran kategori bulan sebelumnya langsung aktif dengan realisasi Rp 0.
              </span>
            </div>
          </label>

          {alreadyExists && (
            <p className="text-rose-500 dark:text-rose-400 font-semibold">
              Periode {candidate.label} sudah ada. Pilih bulan atau tahun lain.
            </p>
          )}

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
              disabled={alreadyExists}
              className="inline-flex items-center gap-1.5 px-5 py-2 font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-xs transition-colors disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Buat {candidate.label}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
