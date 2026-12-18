import React, { useState, useEffect, useMemo } from 'react';
import {
  AccountMetadata,
  CustomCategory,
  MonthCategory,
  MonthTransaction,
} from '../../types/financial';
import { DEFAULT_ACCOUNTS, getAccountLabel } from '../../utils/accountUtils';
import { formatMonthDayMeta } from '../../utils/quickParser';
import {
  ALL_EXPENSE_CATEGORIES,
  buildCustomCategoryId,
  CATEGORY_COLOR_PRESETS,
  detectTransactionCategory,
  getCategoryVisuals,
} from '../../utils/autoCategorizer';
import {
  INTERNAL_TRANSFER_TAG,
  isInternalTransfer,
  parseInternalTransferAccounts,
} from '../../utils/transactionUtils';
import { X, ArrowDownLeft, ArrowUpRight, ArrowLeftRight, Save, Sparkles, Plus, Check } from 'lucide-react';

export interface EditTransactionSaveOptions {
  skipDestBalanceUpdate?: boolean;
}

interface EditTransactionModalProps {
  isOpen: boolean;
  transaction: MonthTransaction | null;
  monthLabel: string;
  categories: MonthCategory[];
  accounts?: AccountMetadata[];
  customCategories?: CustomCategory[];
  onCreateCustomCategory?: (category: CustomCategory) => void;
  onClose: () => void;
  onSaveTransaction: (updatedTx: MonthTransaction, options?: EditTransactionSaveOptions) => void;
}

type TxEntryMode = 'expense' | 'income' | 'transfer';

function inferAccountId(tx: MonthTransaction, accounts: AccountMetadata[]): string {
  if (tx.accountId && accounts.some((a) => a.id === tx.accountId)) {
    return tx.accountId;
  }
  const metaLower = tx.meta.toLowerCase();
  const sorted = [...accounts].sort((a, b) => b.name.length - a.name.length);
  for (const acc of sorted) {
    if (metaLower.includes(acc.name.toLowerCase())) return acc.id;
  }
  if (metaLower.includes('sleman')) return 'sleman';
  if (metaLower.includes('bpd')) return 'bpd';
  if (metaLower.includes('dompet') || metaLower.includes('tunai')) return 'dompet';
  return 'mandiri';
}

function inferMentionedDestination(
  text: string,
  sourceAcc: string,
  accounts: AccountMetadata[]
): string {
  const lower = text.toLowerCase();
  const sorted = [...accounts].sort((a, b) => b.name.length - a.name.length);
  for (const acc of sorted) {
    if (
      acc.id !== sourceAcc &&
      (lower.includes(acc.name.toLowerCase()) || lower.includes(acc.id.toLowerCase()))
    ) {
      return acc.id;
    }
  }
  const candidates: { kw: RegExp; id: string }[] = [
    { kw: /\bsleman\b/i, id: 'sleman' },
    { kw: /\bbpd\b/i, id: 'bpd' },
    { kw: /\b(mandiri|livin)\b/i, id: 'mandiri' },
    { kw: /\b(dompet|tunai|cash|tarik)\b/i, id: 'dompet' },
  ];
  for (const c of candidates) {
    if (c.kw.test(lower) && c.id !== sourceAcc) {
      return c.id;
    }
  }
  return accounts.find((a) => a.id !== sourceAcc)?.id || 'bpd';
}

export const EditTransactionModal: React.FC<EditTransactionModalProps> = ({
  isOpen,
  transaction,
  monthLabel,
  categories,
  accounts = DEFAULT_ACCOUNTS,
  customCategories = [],
  onCreateCustomCategory,
  onClose,
  onSaveTransaction,
}) => {
  const [entryMode, setEntryMode] = useState<TxEntryMode>('expense');
  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [accountId, setAccountId] = useState<string>('mandiri');
  const [toAccountId, setToAccountId] = useState<string>('bpd');
  const [adjustDestBalance, setAdjustDestBalance] = useState(true);
  const [tag, setTag] = useState('');
  const [isCreatingManualCat, setIsCreatingManualCat] = useState(false);
  const [newManualCatName, setNewManualCatName] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');

  const isTransferMode = entryMode === 'transfer';
  const isIncome = entryMode === 'income';

  useEffect(() => {
    if (isOpen && transaction) {
      const transferFlag = isInternalTransfer(transaction);
      const inferredSource = inferAccountId(transaction, accounts);

      setEntryMode(transferFlag ? 'transfer' : transaction.isIncome ? 'income' : 'expense');
      setTitle(transaction.title);
      setAmountStr(new Intl.NumberFormat('id-ID').format(transaction.amt));
      setAdjustDestBalance(true);
      setIsCreatingManualCat(false);
      setNewManualCatName('');

      if (transferFlag) {
        const pair = parseInternalTransferAccounts(transaction, accounts);
        const fromAcc = pair?.from || inferredSource;
        setAccountId(fromAcc);
        setToAccountId(
          pair?.to || accounts.find((a) => a.id !== fromAcc)?.id || 'mandiri'
        );
      } else {
        setAccountId(inferredSource);
        setToAccountId(inferMentionedDestination(transaction.title, inferredSource, accounts));
      }

      setTag(
        transferFlag
          ? categories[0]?.name || 'Konsumsi, Kuliner & Jajan'
          : transaction.tag || categories[0]?.name || 'Lainnya'
      );
      setDate(transaction.date || '2026-12-01');
      setNotes(transaction.notes || '');
    }
  }, [isOpen, transaction, categories, accounts]);

  const detection = useMemo(
    () => detectTransactionCategory(title, categories, isIncome, customCategories),
    [title, categories, isIncome, customCategories]
  );

  if (!isOpen || !transaction) return null;

  const wasOriginallyTransfer = isInternalTransfer(transaction);
  const numericAmount = parseFloat(amountStr.replace(/[^0-9]/g, '')) || 0;
  const isSameTransferAcc = isTransferMode && accountId === toAccountId;

  const categoryOptions = Array.from(
    new Set([
      ...(tag && !isIncome && tag !== INTERNAL_TRANSFER_TAG ? [tag] : []),
      ...categories.map((c) => c.name),
      ...customCategories.map((c) => c.name),
      ...ALL_EXPENSE_CATEGORIES,
      detection.categoryName,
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
    setIsCreatingManualCat(false);
    setNewManualCatName('');
  };

  const switchToTransferMode = () => {
    setToAccountId(inferMentionedDestination(title || transaction.title, accountId, accounts));
    setEntryMode('transfer');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0 || isSameTransferAcc) return;

    if (isTransferMode) {
      const transferTitle = `Transfer Dana: ${getAccountLabel(accountId, accounts)} → ${getAccountLabel(toAccountId, accounts)}`;
      const defaultTransferNote =
        !wasOriginallyTransfer && transaction.title
          ? `Diubah ke transfer (semula: ${transaction.title})`
          : 'Transfer antar rekening (bukan pengeluaran)';

      onSaveTransaction(
        {
          ...transaction,
          title: transferTitle,
          meta: formatMonthDayMeta(date, accountId, accounts),
          tag: INTERNAL_TRANSFER_TAG,
          tagBg: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
          amt: numericAmount,
          isIncome: false,
          date,
          accountId,
          notes: notes.trim() || defaultTransferNote,
        },
        !wasOriginallyTransfer ? { skipDestBalanceUpdate: !adjustDestBalance } : undefined
      );
      onClose();
      return;
    }

    const cleanedTitle = title.trim();
    if (!cleanedTitle) return;

    let finalTag = isIncome
      ? transaction.isIncome && transaction.tag
        ? transaction.tag
        : 'Payroll'
      : tag || 'Lainnya';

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

    const meta = formatMonthDayMeta(date, accountId, accounts);
    const visual = getCategoryVisuals(finalTag, isIncome, customCategories);

    onSaveTransaction({
      ...transaction,
      title: cleanedTitle,
      meta,
      tag: finalTag,
      tagBg: visual.tagBg || transaction.tagBg,
      amt: numericAmount,
      isIncome,
      date,
      accountId,
      notes: notes.trim() || undefined,
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330] sticky top-0 bg-white dark:bg-[#0d1f1d] z-10">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              {isTransferMode ? `Edit Transfer Rekening (${monthLabel})` : `Edit Transaksi (${monthLabel})`}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {isTransferMode
                ? 'Memindahkan saldo antar rekening — tidak dihitung pengeluaran'
                : 'Ubah jenis transaksi, rekening, atau ganti/buat kategori'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors"
            aria-label="Tutup modal edit"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* 3-Way Type Switcher */}
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Jenis Transaksi
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-gray-100 dark:bg-[#091816] rounded-xl">
              <button
                type="button"
                onClick={() => {
                  if (wasOriginallyTransfer && title.startsWith('Transfer Dana:')) {
                    setTitle('Pengeluaran Lainnya');
                  }
                  setEntryMode('expense');
                }}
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
              <button
                type="button"
                onClick={switchToTransferMode}
                className={`flex items-center justify-center gap-1 py-2 rounded-lg font-bold transition-all ${
                  entryMode === 'transfer'
                    ? 'bg-white dark:bg-teal-950/80 text-teal-600 dark:text-teal-300 shadow-xs'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Transfer</span>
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
                className="w-full pl-11 pr-3 py-2 text-base font-bold font-mono bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          {isTransferMode ? (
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
                <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-100 dark:border-teal-900/50 text-teal-700 dark:text-teal-300 space-y-2">
                  <p className="font-semibold">
                    {!wasOriginallyTransfer
                      ? 'Transaksi ini akan dikeluarkan dari Total Pengeluaran dan dihapus dari kategori lamanya.'
                      : 'Pemindahan saldo antar rekening sendiri tidak menambah Total Pengeluaran.'}
                  </p>
                  {!wasOriginallyTransfer && (
                    <label className="flex items-start gap-2 cursor-pointer text-[11px] font-medium text-teal-800 dark:text-teal-200 pt-1 border-t border-teal-200/70 dark:border-teal-800/60">
                      <input
                        type="checkbox"
                        checked={adjustDestBalance}
                        onChange={(e) => setAdjustDestBalance(e.target.checked)}
                        className="mt-0.5 rounded border-teal-300 text-teal-600 focus:ring-teal-500"
                      />
                      <span>
                        Tambah saldo otomatis ke {getAccountLabel(toAccountId, accounts)} (hapus centang jika saldo tujuan sudah dikoreksi manual)
                      </span>
                    </label>
                  )}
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
                  placeholder="Contoh: Belanja Superindo, Bensin Pertamax..."
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
                {!isIncome && detection.suggestedIsTransfer && title.trim() && (
                  <button
                    type="button"
                    onClick={switchToTransferMode}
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
                      {!isIncome && !isCreatingManualCat && detection.isMatched && detection.categoryName !== tag && (
                        <button
                          type="button"
                          onClick={() => setTag(detection.categoryName)}
                          className="inline-flex items-center gap-1 text-[10px] font-semibold text-teal-600 dark:text-teal-400 hover:underline"
                          title={`Gunakan kategori otomatis: ${detection.categoryName}`}
                        >
                          <Sparkles className="w-2.5 h-2.5" />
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
                      value={transaction.isIncome && transaction.tag ? transaction.tag : 'Payroll'}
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
                      onChange={(e) => setTag(e.target.value)}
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
            </>
          )}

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

          {/* Notes */}
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Catatan (Opsional)
            </label>
            <input
              type="text"
              placeholder="Catatan tambahan transaksi..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
            />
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
              disabled={numericAmount <= 0 || (!isTransferMode && !title.trim()) || isSameTransferAcc}
              className="inline-flex items-center gap-1.5 px-5 py-2 font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-xs transition-colors disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Simpan Perubahan</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
