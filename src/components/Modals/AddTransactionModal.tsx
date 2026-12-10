import React, { useState, useEffect } from 'react';
import { MonthCategory, MonthKey, MonthTransaction } from '../../types/financial';
import { formatMonthDayMeta, getDefaultDateForMonth } from '../../utils/quickParser';
import { X, ArrowDownLeft, ArrowUpRight } from 'lucide-react';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeMonth: MonthKey;
  monthLabel: string;
  categories: MonthCategory[];
  onAddTransaction: (tx: Omit<MonthTransaction, 'id'>, targetAccountId: string) => void;
}

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  onClose,
  activeMonth,
  monthLabel,
  categories,
  onAddTransaction,
}) => {
  const [isIncome, setIsIncome] = useState(false);
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [accountId, setAccountId] = useState('mandiri');
  const [tag, setTag] = useState(categories[0]?.name || 'Kuliner');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(() => getDefaultDateForMonth(activeMonth));

  useEffect(() => {
    if (isOpen) {
      setDate(getDefaultDateForMonth(activeMonth));
      setTag(categories[0]?.name || 'Kuliner');
    }
  }, [isOpen, activeMonth, categories]);

  if (!isOpen) return null;

  const numericAmount = parseFloat(amountStr.replace(/[^0-9]/g, '')) || 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || numericAmount <= 0) return;

    // Pick tag background
    let tagBg = 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300';
    if (isIncome) {
      tagBg = 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300';
    } else if (tag.includes('KPR')) {
      tagBg = 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400';
    } else if (tag.includes('Istri') || tag.includes('Transfer')) {
      tagBg = 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-400';
    } else if (tag.includes('Kuliner') || tag.includes('Konsumsi')) {
      tagBg = 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400';
    } else if (tag.includes('Pendidikan') || tag.includes('Anak')) {
      tagBg = 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400';
    } else if (tag.includes('Utilitas')) {
      tagBg = 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400';
    } else if (tag.includes('Transport')) {
      tagBg = 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400';
    } else if (tag.includes('Rumah') || tag.includes('Dapur')) {
      tagBg = 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400';
    }

    const meta = formatMonthDayMeta(date, accountId);

    onAddTransaction(
      {
        title: title.trim(),
        meta,
        tag: isIncome ? 'Payroll' : tag,
        tagBg,
        amt: numericAmount,
        isIncome,
        date,
        accountId,
        notes: notes.trim() || undefined,
      },
      accountId
    );

    setTitle('');
    setAmountStr('');
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#161e2e] border border-gray-100 dark:border-[#1f293d] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              Catat Transaksi ({monthLabel})
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Transaksi otomatis memutasi saldo akun dan pos pengeluaran
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Income vs Expense */}
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Jenis Transaksi
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 dark:bg-slate-900 rounded-xl">
              <button
                type="button"
                onClick={() => setIsIncome(false)}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg font-bold transition-all ${
                  !isIncome
                    ? 'bg-white dark:bg-rose-950/80 text-rose-600 dark:text-rose-300 shadow-xs'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Pengeluaran</span>
              </button>
              <button
                type="button"
                onClick={() => setIsIncome(true)}
                className={`flex items-center justify-center gap-1.5 py-2 rounded-lg font-bold transition-all ${
                  isIncome
                    ? 'bg-white dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-300 shadow-xs'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Pemasukan</span>
              </button>
            </div>
          </div>

          {/* Amount */}
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Nominal (Rupiah)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-400 text-sm">
                Rp
              </span>
              <input
                type="text"
                required
                placeholder="0"
                value={amountStr}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '');
                  setAmountStr(val ? new Intl.NumberFormat('id-ID').format(Number(val)) : '');
                }}
                className="w-full pl-11 pr-3 py-2 text-base font-bold font-mono bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Uraian Transaksi / Merchant
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Belanja Superindo, Bensin Pertamax..."
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>

          {/* Account & Category */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
                Rekening
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="sleman">Bank Sleman</option>
                <option value="bpd">Bank BPD</option>
                <option value="mandiri">Bank Mandiri</option>
                <option value="dompet">Dompet Tunai</option>
              </select>
            </div>

            <div>
              <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
                Kategori Pos
              </label>
              {isIncome ? (
                <input
                  type="text"
                  value="Payroll Gaji BPD"
                  readOnly
                  className="w-full px-3 py-2 bg-gray-100 dark:bg-slate-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-500 cursor-not-allowed"
                />
              ) : (
                <select
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
                >
                  {categories.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                  <option value="Lainnya">Lainnya</option>
                </select>
              )}
            </div>
          </div>

          {/* Date */}
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Tanggal Transaksi
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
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
              disabled={numericAmount <= 0 || !title.trim()}
              className="px-5 py-2 font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-xs transition-colors disabled:opacity-50"
            >
              Simpan Transaksi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
