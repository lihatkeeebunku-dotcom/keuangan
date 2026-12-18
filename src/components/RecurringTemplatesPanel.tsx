import React, { useState } from 'react';
import {
  AccountMetadata,
  CustomCategory,
  MonthCategory,
  MonthKey,
  MonthTransaction,
  RecurringTemplate,
} from '../types/financial';
import { DEFAULT_ACCOUNTS, getAccountLabel } from '../utils/accountUtils';
import { formatMonthDayMeta } from '../utils/quickParser';
import { usePrivacy } from '../context/PrivacyContext';
import { getMonthIsoPrefix } from '../utils/monthUtils';
import {
  ALL_EXPENSE_CATEGORIES,
  detectTransactionCategory,
  getCategoryVisuals,
} from '../utils/autoCategorizer';
import { CalendarClock, ChevronDown, Plus, Play, Trash2, Check } from 'lucide-react';

interface RecurringTemplatesPanelProps {
  templates: RecurringTemplate[];
  activeMonth: MonthKey;
  monthLabel: string;
  categories: MonthCategory[];
  accounts?: AccountMetadata[];
  customCategories?: CustomCategory[];
  onApplyTemplate: (tx: Omit<MonthTransaction, 'id'>, accountId: string) => void;
  onAddTemplate: (tpl: Omit<RecurringTemplate, 'id'>) => void;
  onDeleteTemplate: (id: string) => void;
}

export const RecurringTemplatesPanel: React.FC<RecurringTemplatesPanelProps> = ({
  templates,
  activeMonth,
  monthLabel,
  categories,
  accounts = DEFAULT_ACCOUNTS,
  customCategories = [],
  onApplyTemplate,
  onAddTemplate,
  onDeleteTemplate,
}) => {
  const { displayIDR } = usePrivacy();
  const [isExpanded, setIsExpanded] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [appliedId, setAppliedId] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [isIncome, setIsIncome] = useState(false);
  const [accountId, setAccountId] = useState<string>(
    accounts.find((a) => a.id === 'mandiri')?.id || accounts[0]?.id || 'mandiri'
  );
  const [manualCategory, setManualCategory] = useState<string>('__auto__');
  const [dayOfMonth, setDayOfMonth] = useState(1);

  const categoryChoices = Array.from(
    new Set([
      ...categories.map((c) => c.name),
      ...customCategories.map((c) => c.name),
      ...ALL_EXPENSE_CATEGORIES,
    ].filter(Boolean))
  );

  const handleRunTemplate = (tpl: RecurringTemplate) => {
    const isoPrefix = getMonthIsoPrefix(activeMonth);
    const dayStr = String(Math.min(28, Math.max(1, tpl.dayOfMonth))).padStart(2, '0');
    const date = `${isoPrefix}-${dayStr}`;
    const meta = formatMonthDayMeta(date, tpl.accountId, accounts);
    const { tagBg } = getCategoryVisuals(tpl.tag, tpl.isIncome, customCategories);

    onApplyTemplate(
      {
        title: tpl.title,
        meta,
        tag: tpl.isIncome ? 'Payroll' : tpl.tag,
        tagBg,
        amt: tpl.amount,
        isIncome: tpl.isIncome,
        date,
        accountId: tpl.accountId,
        notes: tpl.notes || `Template rutin tgl ${tpl.dayOfMonth}`,
      },
      tpl.accountId
    );

    setAppliedId(tpl.id);
    setTimeout(() => setAppliedId((curr) => (curr === tpl.id ? null : curr)), 2000);
  };

  const handleCreateTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(amountStr.replace(/[^0-9]/g, ''));
    if (!title.trim() || amt <= 0) return;

    const detected = detectTransactionCategory(title, categories, isIncome, customCategories);
    const chosenTag = isIncome
      ? 'Payroll'
      : manualCategory === '__auto__'
      ? detected.categoryName
      : manualCategory;

    onAddTemplate({
      title: title.trim(),
      amount: amt,
      isIncome,
      accountId,
      tag: chosenTag,
      dayOfMonth: Math.min(31, Math.max(1, Math.round(dayOfMonth))),
      notes: 'Template transaksi rutin',
    });

    setTitle('');
    setAmountStr('');
    setIsIncome(false);
    setManualCategory('__auto__');
    setDayOfMonth(1);
    setIsAdding(false);
  };

  return (
    <div className="mb-4 rounded-xl border border-gray-200/80 dark:border-[#173330] bg-gray-50/70 dark:bg-[#091816] overflow-hidden">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs hover:bg-gray-100/70 dark:hover:bg-[#122b27] transition-colors"
      >
        <div className="flex items-center gap-2">
          <CalendarClock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span className="font-bold text-gray-800 dark:text-gray-100">
            Template Transaksi Rutin ({templates.length})
          </span>
          <span className="text-[11px] text-gray-400 hidden sm:inline">
            · 1-klik catat gaji & tagihan ke {monthLabel}
          </span>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-gray-400 transition-transform ${
            isExpanded ? 'rotate-180 text-teal-600 dark:text-teal-400' : ''
          }`}
        />
      </button>

      {isExpanded && (
        <div className="px-3.5 pb-3.5 pt-1 border-t border-gray-200/70 dark:border-[#173330] space-y-2.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {templates.map((tpl) => {
              const justApplied = appliedId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#0d1f1d] border border-gray-100 dark:border-[#173330]"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-800 dark:text-gray-100 truncate">
                      {tpl.title}
                    </p>
                    <p className="text-[11px] text-gray-400 font-mono truncate">
                      <span
                        className={
                          tpl.isIncome
                            ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                            : 'text-rose-500 dark:text-rose-400 font-bold'
                        }
                      >
                        {tpl.isIncome ? '+' : '-'}
                        {displayIDR(tpl.amount)}
                      </span>{' '}
                      · {getAccountLabel(tpl.accountId, accounts)} · Tgl {tpl.dayOfMonth}
                    </p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRunTemplate(tpl)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                        justApplied
                          ? 'bg-emerald-600 text-white'
                          : 'bg-teal-50 text-teal-700 hover:bg-teal-600 hover:text-white dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-600 dark:hover:text-white'
                      }`}
                      title={`Catat ke ${monthLabel}`}
                    >
                      {justApplied ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Tercatat</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>Catat</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onDeleteTemplate(tpl.id)}
                      className="p-1.5 text-gray-400 hover:text-rose-500 rounded-lg transition-colors"
                      title="Hapus Template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {isAdding ? (
            <form
              onSubmit={handleCreateTemplate}
              className="p-3 rounded-xl bg-white dark:bg-[#0d1f1d] border border-teal-200 dark:border-teal-900/60 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  placeholder="Nama rutin (cth: Listrik PLN)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] text-gray-800 dark:text-gray-100"
                />
                <input
                  type="text"
                  required
                  placeholder="Nominal (Rp)"
                  value={amountStr}
                  onChange={(e) => {
                    const v = e.target.value.replace(/[^0-9]/g, '');
                    setAmountStr(v ? new Intl.NumberFormat('id-ID').format(Number(v)) : '');
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] text-gray-800 dark:text-gray-100 font-mono"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={isIncome ? 'income' : 'expense'}
                  onChange={(e) => setIsIncome(e.target.value === 'income')}
                  className="px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] text-gray-800 dark:text-gray-100"
                >
                  <option value="expense">Pengeluaran</option>
                  <option value="income">Pemasukan</option>
                </select>

                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] text-gray-800 dark:text-gray-100"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>

                {!isIncome && (
                  <select
                    value={manualCategory}
                    onChange={(e) => setManualCategory(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] text-gray-800 dark:text-gray-100 max-w-[180px]"
                  >
                    <option value="__auto__">Kategori: Auto</option>
                    {categoryChoices.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}

                <label className="inline-flex items-center gap-1 text-[11px] text-gray-500">
                  <span>Tgl</span>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={dayOfMonth}
                    onChange={(e) => setDayOfMonth(Number(e.target.value) || 1)}
                    className="w-12 px-2 py-1 rounded-lg bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] text-gray-800 dark:text-gray-100 font-mono"
                  />
                </label>

                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsAdding(false)}
                    className="px-2.5 py-1 text-gray-500 hover:text-gray-800 dark:hover:text-white"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 bg-teal-600 hover:bg-teal-700 text-white font-semibold rounded-lg"
                  >
                    Simpan Template
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => setIsAdding(true)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Template Rutin Baru</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
