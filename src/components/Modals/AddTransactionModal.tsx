import React, { useState, useEffect, useMemo } from 'react';
import {
  AccountBalances,
  AccountMetadata,
  CustomCategory,
  MonthCategory,
  MonthKey,
  MonthTransaction,
} from '../../types/financial';
import { DEFAULT_ACCOUNTS } from '../../utils/accountUtils';
import { formatMonthDayMeta, getDefaultDateForMonth } from '../../utils/quickParser';
import {
  ALL_EXPENSE_CATEGORIES,
  buildCustomCategoryId,
  CATEGORY_COLOR_PRESETS,
  detectTransactionCategory,
  getCategoryVisuals,
} from '../../utils/autoCategorizer';
import { X, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Sparkles, Plus, Check } from 'lucide-react';

interface AddTransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeMonth: MonthKey;
  monthLabel: string;
  categories: MonthCategory[];
  accounts?: AccountMetadata[];
  customCategories?: CustomCategory[];
  onCreateCustomCategory?: (category: CustomCategory) => void;
  onAddTransaction: (tx: Omit<MonthTransaction, 'id'>, targetAccountId: string) => void;
  onExecuteTransfer?: (
    from: keyof AccountBalances,
    to: keyof AccountBalances,
    amount: number
  ) => void;
}

type TxEntryMode = 'expense' | 'income' | 'transfer';

export const AddTransactionModal: React.FC<AddTransactionModalProps> = ({
  isOpen,
  onClose,
  activeMonth,
  monthLabel,
  categories,
  accounts = DEFAULT_ACCOUNTS,
  customCategories = [],
  onCreateCustomCategory,
  onAddTransaction,
  onExecuteTransfer,
}) => {
  const defaultAccId =
    accounts.find((a) => a.id === 'mandiri')?.id || accounts[0]?.id || 'mandiri';
  const defaultToAccId =
    accounts.find((a) => a.id === 'bpd' && a.id !== defaultAccId)?.id ||
    accounts.find((a) => a.id !== defaultAccId)?.id ||
    'bpd';

  const [entryMode, setEntryMode] = useState<TxEntryMode>('expense');
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [accountId, setAccountId] = useState<string>(defaultAccId);
  const [toAccountId, setToAccountId] = useState<string>(defaultToAccId);
  const [tag, setTag] = useState(categories[0]?.name || 'Konsumsi, Kuliner & Jajan');
  const [isManualCategory, setIsManualCategory] = useState(false);
  const [isCreatingManualCat, setIsCreatingManualCat] = useState(false);
  const [newManualCatName, setNewManualCatName] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(() => getDefaultDateForMonth(activeMonth));

  const isIncome = entryMode === 'income';
  const isTransfer = entryMode === 'transfer';

  const detection = useMemo(
    () => detectTransactionCategory(title, categories, isIncome, customCategories),
    [title, categories, isIncome, customCategories]
  );

  useEffect(() => {
    if (isOpen) {
      setDate(getDefaultDateForMonth(activeMonth));
      setTag(categories[0]?.name || 'Konsumsi, Kuliner & Jajan');
      setIsManualCategory(false);
      setIsCreatingManualCat(false);
      setNewManualCatName('');
      setEntryMode('expense');
      setAccountId(defaultAccId);
      setToAccountId(defaultToAccId);
    }
  }, [isOpen, activeMonth, categories, defaultAccId, defaultToAccId]);

  useEffect(() => {
    if (!isManualCategory && entryMode === 'expense') {
      setTag(detection.categoryName);
    }
  }, [detection.categoryName, isManualCategory, entryMode]);

  if (!isOpen) return null;

  const numericAmount = parseFloat(amountStr.replace(/[^0-9]/g, '')) || 0;
  const isSameTransferAcc = isTransfer && accountId === toAccountId;

  const categoryOptions = Array.from(
    new Set([
      ...categories.map((c) => c.name),
      ...customCategories.map((c) => c.name),
      ...ALL_EXPENSE_CATEGORIES,
      detection.categoryName,
      tag,
    ].filter(Boolean))
  );

  const handleConfirmInlineCategory = () => {
    const cleaned = newManualCatName.trim();
    if (cleaned.length < 2) return;
    const preset =
      CATEGORY_COLOR_PRESETS[categoryOptions.length % CATEGORY_COLOR_PRESETS.length];
    onCreateCustomCategory?.({
      id: buildCustomCategoryId(cleaned),
      name: cleaned,
      color: preset.hex,
      tagBg: preset.tagBg,
    });
    setTag(cleaned);
    setIsManualCategory(true);
    setIsCreatingManualCat(false);
    setNewManualCatName('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0) return;

    if (isTransfer) {
      if (!onExecuteTransfer || accountId === toAccountId) return;
      onExecuteTransfer(accountId, toAccountId, numericAmount);
      setTitle('');
      setAmountStr('');
      setNotes('');
      onClose();
      return;
    }

    if (!title.trim()) return;

    let finalTag = isIncome ? 'Payroll' : tag;
    if (!isIncome && isCreatingManualCat && newManualCatName.trim().length >= 2) {
      const cleaned = newManualCatName.trim();
      const preset =
        CATEGORY_COLOR_PRESETS[categoryOptions.length % CATEGORY_COLOR_PRESETS.length];
      onCreateCustomCategory?.({
        id: buildCustomCategoryId(cleaned),
        name: cleaned,
        color: preset.hex,
        tagBg: preset.tagBg,
      });
      finalTag = cleaned;
    }

    const { tagBg } = getCategoryVisuals(finalTag, isIncome, customCategories);
    const meta = formatMonthDayMeta(date, accountId, accounts);

    onAddTransaction(
      {
        title: title.trim(),
        meta,
        tag: finalTag,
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
    setIsManualCategory(false);
    setIsCreatingManualCat(false);
    setNewManualCatName('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330] sticky top-0 bg-white dark:bg-[#0d1f1d] z-10">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              Catat Transaksi ({monthLabel})
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {isTransfer
                ? 'Pindah saldo antar rekening sendiri (bukan pengeluaran)'
                : 'Kategori otomatis aktif, atau pilih / buat kategori manual'}
            </p>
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
          {/* Expense vs Income vs Transfer */}
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Jenis Transaksi
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 dark:bg-[#091816] rounded-xl">
              <button
                type="button"
                onClick={() => setEntryMode('expense')}
                className={`flex items-center justify-center gap-1 py-2 rounded-lg font-bold transition-all ${
                  entryMode === 'expense'
                    ? 'bg-white dark:bg-rose-950/80 text-rose-600 dark:text-rose-300 shadow-xs'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>Pengeluaran</span>
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('income')}
                className={`flex items-center justify-center gap-1 py-2 rounded-lg font-bold transition-all ${
                  entryMode === 'income'
                    ? 'bg-white dark:bg-emerald-950/80 text-emerald-600 dark:text-emerald-300 shadow-xs'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" />
                <span>Pemasukan</span>
              </button>
              {onExecuteTransfer && (
                <button
                  type="button"
                  onClick={() => setEntryMode('transfer')}
                  className={`flex items-center justify-center gap-1 py-2 rounded-lg font-bold transition-all ${
                    entryMode === 'transfer'
                      ? 'bg-white dark:bg-teal-950/80 text-teal-600 dark:text-teal-300 shadow-xs'
                      : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>Transfer</span>
                </button>
              )}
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
                className="w-full pl-11 pr-3 py-2 text-base font-bold font-mono bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          {isTransfer ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
                    Dari Rekening
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
                    Ke Rekening Tujuan
                  </label>
                  <select
                    value={toAccountId}
                    onChange={(e) => setToAccountId(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isSameTransferAcc ? (
                <p className="text-rose-500 font-semibold">
                  Rekening asal dan tujuan harus berbeda.
                </p>
              ) : (
                <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-100 dark:border-teal-900/50 text-teal-700 dark:text-teal-300">
                  Pemindahan dana antar rekening pribadi tidak menambah total pengeluaran maupun mengubah total aset bersih.
                </div>
              )}
            </>
          ) : (
            <>
              {/* Title */}
              <div>
                <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
                  Uraian Transaksi / Merchant
                </label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Bensin Pertalite, Belanja Indomaret, Token Listrik..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
                {!isIncome && detection.suggestedIsIncome && title.trim() && (
                  <button
                    type="button"
                    onClick={() => setEntryMode('income')}
                    className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Terdeteksi sebagai pemasukan — ubah ke Pemasukan?</span>
                  </button>
                )}
                {!isIncome && onExecuteTransfer && detection.suggestedIsTransfer && title.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      const lower = title.toLowerCase();
                      const mentionedAcc = accounts.find(
                        (a) =>
                          a.id !== accountId &&
                          (lower.includes(a.name.toLowerCase()) || lower.includes(a.id.toLowerCase()))
                      );
                      const nextTo =
                        mentionedAcc?.id ||
                        accounts.find((a) => a.id !== accountId)?.id ||
                        'bpd';
                      setToAccountId(nextTo);
                      setEntryMode('transfer');
                    }}
                    className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors"
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>Terdeteksi transfer antar rekening — ubah ke Transfer?</span>
                  </button>
                )}
              </div>

              {/* Account & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
                    Rekening
                  </label>
                  <select
                    value={accountId}
                    onChange={(e) => setAccountId(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5 gap-1">
                    <label className="block text-gray-600 dark:text-gray-400 font-medium">
                      Kategori Pos
                    </label>
                    <div className="flex items-center gap-2">
                      {!isIncome && !isCreatingManualCat && detection.isMatched && !isManualCategory && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-teal-600 dark:text-teal-400">
                          <Sparkles className="w-2.5 h-2.5" />
                          Otomatis
                        </span>
                      )}
                      {!isIncome && isManualCategory && !isCreatingManualCat && (
                        <button
                          type="button"
                          onClick={() => {
                            setIsManualCategory(false);
                            setTag(detection.categoryName);
                          }}
                          className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                        >
                          Deteksi Auto
                        </button>
                      )}
                      {!isIncome && onCreateCustomCategory && !isCreatingManualCat && (
                        <button
                          type="button"
                          onClick={() => setIsCreatingManualCat(true)}
                          className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          <Plus className="w-2.5 h-2.5" />
                          Manual
                        </button>
                      )}
                    </div>
                  </div>
                  {isIncome ? (
                    <input
                      type="text"
                      value="Payroll / Pemasukan"
                      readOnly
                      className="w-full px-3 py-2 bg-gray-100 dark:bg-slate-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-500 cursor-not-allowed"
                    />
                  ) : isCreatingManualCat ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        autoFocus
                        maxLength={60}
                        placeholder="Nama kategori baru..."
                        value={newManualCatName}
                        onChange={(e) => setNewManualCatName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleConfirmInlineCategory();
                          }
                        }}
                        className="flex-1 min-w-0 px-2.5 py-2 bg-gray-50 dark:bg-[#091816] border border-teal-400 dark:border-teal-600 rounded-xl text-gray-900 dark:text-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleConfirmInlineCategory}
                        disabled={newManualCatName.trim().length < 2}
                        className="p-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl disabled:opacity-50"
                        title="Simpan kategori manual"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsCreatingManualCat(false);
                          setNewManualCatName('');
                        }}
                        className="p-2 bg-gray-100 dark:bg-[#122b27] text-gray-500 rounded-xl"
                        title="Batal"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <select
                      value={tag}
                      onChange={(e) => {
                        setTag(e.target.value);
                        setIsManualCategory(true);
                      }}
                      className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                    >
                      {categoryOptions.map((catName) => (
                        <option key={catName} value={catName}>
                          {catName}
                        </option>
                      ))}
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
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
              </div>
            </>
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
              disabled={numericAmount <= 0 || (!isTransfer && !title.trim()) || isSameTransferAcc}
              className="px-5 py-2 font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-xs transition-colors disabled:opacity-50"
            >
              {isTransfer ? 'Eksekusi Transfer' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
