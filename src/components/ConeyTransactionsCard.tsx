import React, { useState, useMemo } from 'react';
import {
  AccountBalances,
  AccountMetadata,
  CustomCategory,
  MonthCategory,
  MonthKey,
  MonthTransaction,
  RecurringTemplate,
  TransactionSortOrder,
  TransactionTypeFilter,
} from '../types/financial';
import { DEFAULT_ACCOUNTS, getAccountLabel } from '../utils/accountUtils';
import { QuickAction } from '../utils/quickParser';
import { matchesCategoryName } from '../utils/autoCategorizer';
import { usePrivacy } from '../context/PrivacyContext';
import { aggregateDailyCashflow, resolveTransactionDate } from '../utils/dailyCashflow';
import { isInternalTransfer } from '../utils/transactionUtils';
import { RecurringTemplatesPanel } from './RecurringTemplatesPanel';
import { QuickRecordCard } from './QuickRecordCard';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  ArrowDownLeft,
  ArrowUpRight,
  ArrowLeftRight,
  Camera,
  FileSpreadsheet,
  ArrowUpDown,
  CalendarDays,
  List,
} from 'lucide-react';

interface ConeyTransactionsCardProps {
  transactions: MonthTransaction[];
  categories?: MonthCategory[];
  balances?: AccountBalances;
  accounts?: AccountMetadata[];
  customCategories?: CustomCategory[];
  activeMonth: MonthKey;
  monthLabel: string;
  selectedCategoryName: string | null;
  selectedAccountId: string | null;
  selectedDate?: string | null;
  onSelectDate?: (isoDate: string | null) => void;
  onClearFilters: () => void;
  onOpenAddModal: () => void;
  onOpenScanReceipt?: () => void;
  onOpenImportStatement?: () => void;
  onAddTransaction?: (tx: Omit<MonthTransaction, 'id'>, targetAccountId: string) => void;
  onAddTransactionsBatch?: (entries: { tx: Omit<MonthTransaction, 'id'>; accountId: string }[]) => void;
  onExecuteQuickActions?: (actions: QuickAction[]) => void;
  onEditTransaction?: (tx: MonthTransaction) => void;
  onDeleteTransaction?: (id: string) => void;
  recurringTemplates?: RecurringTemplate[];
  onAddRecurringTemplate?: (tpl: Omit<RecurringTemplate, 'id'>) => void;
  onDeleteRecurringTemplate?: (id: string) => void;
  hideQuickRecord?: boolean;
}

export const ConeyTransactionsCard: React.FC<ConeyTransactionsCardProps> = ({
  transactions,
  categories = [],
  balances,
  accounts = DEFAULT_ACCOUNTS,
  customCategories = [],
  activeMonth,
  monthLabel,
  selectedCategoryName,
  selectedAccountId,
  selectedDate = null,
  onSelectDate,
  onClearFilters,
  onOpenAddModal,
  onOpenScanReceipt,
  onOpenImportStatement,
  onAddTransaction,
  onAddTransactionsBatch,
  onExecuteQuickActions,
  onEditTransaction,
  onDeleteTransaction,
  recurringTemplates,
  onAddRecurringTemplate,
  onDeleteRecurringTemplate,
  hideQuickRecord = false,
}) => {
  const { displayIDR } = usePrivacy();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TransactionTypeFilter>('all');
  const [sortOrder, setSortOrder] = useState<TransactionSortOrder>('latest');
  const [listViewMode, setListViewMode] = useState<'grouped' | 'daily_summary'>('grouped');

  const filteredTransactions = useMemo(() => {
    const filtered = transactions.filter((t) => {
      if (typeFilter === 'income' && !t.isIncome) return false;
      if (typeFilter === 'expense') {
        if (t.isIncome || isInternalTransfer(t)) return false;
      }
      if (typeFilter === 'transfer') {
        if (!isInternalTransfer(t) && t.tag.toLowerCase() !== 'transfer') return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTitle = t.title.toLowerCase().includes(q);
        const matchMeta = t.meta.toLowerCase().includes(q);
        const matchTag = t.tag.toLowerCase().includes(q);
        const matchNotes = t.notes ? t.notes.toLowerCase().includes(q) : false;
        if (!matchTitle && !matchMeta && !matchTag && !matchNotes) return false;
      }

      if (selectedCategoryName) {
        if (isInternalTransfer(t)) return false;
        const catQ = selectedCategoryName.toLowerCase();
        const tagL = t.tag.toLowerCase();
        const titleL = t.title.toLowerCase();

        const match =
          matchesCategoryName(selectedCategoryName, t.tag) ||
          tagL.includes(catQ) ||
          catQ.includes(tagL) ||
          titleL.includes(catQ) ||
          (catQ.includes('kpr') && (tagL.includes('kpr') || titleL.includes('kpr') || titleL.includes('angsuran'))) ||
          ((catQ.includes('kuliner') || catQ.includes('jajan') || catQ.includes('konsumsi') || catQ.includes('pasar') || catQ.includes('molen') || catQ.includes('angkringan') || catQ.includes('ultah')) && (tagL.includes('kuliner') || tagL.includes('buah') || titleL.includes('buah') || titleL.includes('pisang') || titleL.includes('solaria') || titleL.includes('makan') || titleL.includes('jajan') || titleL.includes('molen') || titleL.includes('angkringan') || titleL.includes('sarapan') || titleL.includes('kopi joss') || titleL.includes('teh') || titleL.includes('ss') || titleL.includes('purworejo') || titleL.includes('indomaret') || titleL.includes('jagung') || titleL.includes('ayam') || titleL.includes('hara') || titleL.includes('chicken') || titleL.includes('chikyo') || titleL.includes('omah') || titleL.includes('ultah') || titleL.includes('bakso') || titleL.includes('tahu') || titleL.includes('rujak') || titleL.includes('roti susu'))) ||
          ((catQ.includes('pendidikan') || catQ.includes('anak') || catQ.includes('kesehatan')) && (tagL.includes('pendidikan') || tagL.includes('anak') || tagL.includes('kesehatan') || titleL.includes('sardjito') || titleL.includes('kontrol') || titleL.includes('zhafran') || titleL.includes('baju') || titleL.includes('topi') || titleL.includes('karate') || titleL.includes('origami') || titleL.includes('buku') || titleL.includes('spp') || titleL.includes('fotokopi') || titleL.includes('tugas') || titleL.includes('sekolah') || titleL.includes('perlengkapan') || titleL.includes('nohan') || titleL.includes('nabung') || titleL.includes('foto') || titleL.includes('tabungan'))) ||
          ((catQ.includes('transfer') || catQ.includes('istri')) && (tagL.includes('transfer istri') || tagL.includes('istri') || titleL.includes('istri') || titleL.includes('checkout'))) ||
          ((catQ.includes('utilitas') || catQ.includes('gas')) && (tagL.includes('utilitas') || titleL.includes('indihome') || titleL.includes('pln') || titleL.includes('pdam') || titleL.includes('gas') || titleL.includes('lpg') || titleL.includes('elpiji') || titleL.includes('token') || titleL.includes('listrik'))) ||
          ((catQ.includes('transport') || catQ.includes('bensin') || catQ.includes('ban') || catQ.includes('parkir')) && (tagL.includes('transport') || titleL.includes('e-money') || titleL.includes('bensin') || titleL.includes('pertalite') || titleL.includes('ban') || titleL.includes('tambal') || titleL.includes('parkir'))) ||
          ((catQ.includes('hobi') || catQ.includes('game') || catQ.includes('olahraga')) && (tagL.includes('hobi') || tagL.includes('game') || tagL.includes('olahraga') || titleL.includes('xbox') || titleL.includes('stick') || titleL.includes('game') || titleL.includes('fc 27') || titleL.includes('football') || titleL.includes('olahraga'))) ||
          (catQ.includes('infaq') && (tagL.includes('infaq') || tagL.includes('sosial') || titleL.includes('jumat') || titleL.includes('subuh'))) ||
          ((catQ.includes('data') || catQ.includes('komunikasi')) && (tagL.includes('data') || tagL.includes('komunikasi') || titleL.includes('xl') || titleL.includes('kuota') || titleL.includes('m3') || titleL.includes('indosat'))) ||
          ((catQ.includes('payroll') || catQ.includes('potongan')) && (tagL.includes('payroll') || tagL.includes('potongan') || titleL.includes('gaji') || titleL.includes('potongan'))) ||
          (catQ.includes('penyesuaian') && (tagL.includes('penyesuaian') || titleL.includes('penyesuaian') || titleL.includes('saldo'))) ||
          ((catQ.includes('rumah tangga') || catQ.includes('dapur')) && (tagL.includes('belanja') || tagL.includes('rumah') || tagL.includes('dapur') || titleL.includes('telur') || titleL.includes('garam') || (titleL.includes('roti') && !titleL.includes('kopi') && !titleL.includes('roti susu')) || titleL.includes('softex') || titleL.includes('sabun') || titleL.includes('harian') || (titleL.includes('kopi') && !titleL.includes('roti')) || titleL.includes('odol') || titleL.includes('ciptadent') || titleL.includes('skm')));
        if (!match) return false;
      }

      if (selectedAccountId) {
        if (t.accountId && t.accountId !== selectedAccountId) {
          return false;
        }
      }

      if (selectedDate) {
        if (resolveTransactionDate(t, activeMonth) !== selectedDate) {
          return false;
        }
      }

      return true;
    });

    if (sortOrder === 'highest') {
      return [...filtered].sort((a, b) => b.amt - a.amt);
    }
    if (sortOrder === 'lowest') {
      return [...filtered].sort((a, b) => a.amt - b.amt);
    }
    return [...filtered].sort((a, b) => {
      const da = resolveTransactionDate(a, activeMonth);
      const db = resolveTransactionDate(b, activeMonth);
      return db.localeCompare(da);
    });
  }, [
    transactions,
    activeMonth,
    search,
    typeFilter,
    sortOrder,
    selectedCategoryName,
    selectedAccountId,
    selectedDate,
  ]);

  const dailySummary = useMemo(
    () => aggregateDailyCashflow(filteredTransactions, activeMonth),
    [filteredTransactions, activeMonth]
  );

  const monthDailyOverview = useMemo(
    () => aggregateDailyCashflow(transactions, activeMonth),
    [transactions, activeMonth]
  );

  const hasActiveFilter = Boolean(
    selectedCategoryName ||
      selectedAccountId ||
      selectedDate ||
      search.trim() ||
      typeFilter !== 'all'
  );

  return (
    <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl p-6 shadow-xs transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-gray-800 dark:text-white uppercase tracking-tight">
              RIWAYAT TRANSAKSI DETIL
            </h2>
            <span className="text-xs text-gray-400 font-mono">
              ({filteredTransactions.length} entri)
            </span>
          </div>
          <span className="text-xs text-gray-400 dark:text-gray-500">
            Periode: {monthLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
          {onOpenScanReceipt && (
            <button
              type="button"
              onClick={onOpenScanReceipt}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors"
              title="Foto atau unggah struk belanja untuk dicatat otomatis"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Scan Struk</span>
            </button>
          )}

          {onOpenImportStatement && (
            <button
              type="button"
              onClick={onOpenImportStatement}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 dark:bg-[#122b27] dark:text-gray-200 dark:hover:bg-[#183833] rounded-lg transition-colors"
              title="Impor CSV atau salin teks mutasi m-banking"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Impor Mutasi</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenAddModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah</span>
          </button>
        </div>
      </div>

      {/* Quick Shorthand Input (Placed at Top directly below header unless rendered externally) */}
      {!hideQuickRecord && (onExecuteQuickActions || onAddTransaction || onAddTransactionsBatch) && (
        <QuickRecordCard
          variant="embedded"
          activeMonth={activeMonth}
          monthLabel={monthLabel}
          categories={categories}
          balances={balances}
          accounts={accounts}
          customCategories={customCategories}
          onExecuteQuickActions={onExecuteQuickActions}
          onAddTransaction={onAddTransaction}
          onAddTransactionsBatch={onAddTransactionsBatch}
        />
      )}

      {/* Recurring Monthly Templates Panel */}
      {recurringTemplates && onAddTransaction && onAddRecurringTemplate && onDeleteRecurringTemplate && (
        <RecurringTemplatesPanel
          templates={recurringTemplates}
          activeMonth={activeMonth}
          monthLabel={monthLabel}
          categories={categories}
          accounts={accounts}
          customCategories={customCategories}
          onApplyTemplate={onAddTransaction}
          onAddTemplate={onAddRecurringTemplate}
          onDeleteTemplate={onDeleteRecurringTemplate}
        />
      )}

      {/* Search + Advanced Type Filters & Sort */}
      <div className="space-y-2.5 mb-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Cari transaksi, merchant, atau catatan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-lg text-gray-800 dark:text-gray-200 focus:outline-none focus:border-teal-500"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ArrowUpDown className="w-3.5 h-3.5 text-gray-400" />
            <select
              aria-label="Urutkan transaksi"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as TransactionSortOrder)}
              className="px-2.5 py-1.5 text-xs bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-lg text-gray-700 dark:text-gray-200 focus:outline-none focus:border-teal-500"
            >
              <option value="latest">Terbaru</option>
              <option value="highest">Nominal Terbesar</option>
              <option value="lowest">Nominal Terkecil</option>
            </select>
          </div>
        </div>

        {/* Type Filter Segmented Strip */}
        <div className="flex flex-wrap items-center gap-1 bg-gray-100/80 dark:bg-[#091816] p-1 rounded-xl text-[11px]">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'expense', label: 'Pengeluaran' },
              { id: 'income', label: 'Pemasukan' },
              { id: 'transfer', label: 'Transfer' },
            ] as { id: TransactionTypeFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`flex-1 min-w-[72px] py-1 px-2.5 rounded-lg font-semibold transition-colors ${
                typeFilter === tab.id
                  ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 shadow-2xs'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Daily Stats Strip & List Mode Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50/90 dark:bg-[#091816] border border-gray-100 dark:border-[#173330] text-[11px]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {monthDailyOverview.todayRow || monthDailyOverview.daysDesc[0] ? (
              (() => {
                const refDay = monthDailyOverview.todayRow || monthDailyOverview.daysDesc[0];
                const prefixLabel = monthDailyOverview.todayRow
                  ? `Hari Ini (${refDay.shortDateLabel})`
                  : `Terakhir (${refDay.shortDateLabel})`;
                return (
                  <span className="inline-flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
                    <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <strong className="font-semibold">{prefixLabel}:</strong>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      +{displayIDR(refDay.inflow)}
                    </span>
                    <span className="text-gray-300 dark:text-gray-600">|</span>
                    <span className="font-mono font-bold text-rose-500 dark:text-rose-400">
                      -{displayIDR(refDay.outflow)}
                    </span>
                  </span>
                );
              })()
            ) : (
              <span className="text-gray-400">Belum ada ringkasan harian</span>
            )}
            {monthDailyOverview.expenseDaysCount > 0 && (
              <span className="text-gray-500 dark:text-gray-400 font-mono">
                · Rerata keluar: -{displayIDR(monthDailyOverview.avgOutflowPerActiveDay)}/hr
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-1 bg-white dark:bg-[#0d1f1d] p-0.5 rounded-lg border border-gray-200 dark:border-[#173330] shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setListViewMode('grouped')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold transition-colors ${
                listViewMode === 'grouped'
                  ? 'bg-teal-600 text-white'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
              }`}
            >
              <List className="w-3 h-3" />
              <span>Transaksi</span>
            </button>
            <button
              type="button"
              onClick={() => setListViewMode('daily_summary')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-semibold transition-colors ${
                listViewMode === 'daily_summary'
                  ? 'bg-teal-600 text-white'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="w-3 h-3" />
              <span>Rekap Harian ({dailySummary.daysDesc.length})</span>
            </button>
          </div>
        </div>
      </div>

      {/* Active filters indicator */}
      {hasActiveFilter && (
        <div className="flex items-center justify-between p-2 mb-3 bg-teal-50 dark:bg-teal-950/40 rounded-lg text-xs text-teal-700 dark:text-teal-300">
          <div className="flex items-center gap-1.5 truncate">
            <span className="font-semibold">Filter:</span>
            {typeFilter !== 'all' && <span>Tipe {typeFilter}</span>}
            {selectedDate && <span>· Tgl {selectedDate}</span>}
            {selectedCategoryName && <span>· Pos {selectedCategoryName}</span>}
            {selectedAccountId && <span>· Akun {getAccountLabel(selectedAccountId, accounts)}</span>}
            {search && <span>· "{search}"</span>}
          </div>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setTypeFilter('all');
              onSelectDate?.(null);
              onClearFilters();
            }}
            className="text-[11px] font-bold underline hover:text-teal-900 dark:hover:text-white shrink-0 ml-2"
          >
            Reset
          </button>
        </div>
      )}

      {/* Transaction List OR Daily Summary Table */}
      {filteredTransactions.length === 0 ? (
        <div className="p-8 text-center text-gray-400">
          <p className="text-xs font-medium">Tidak ada transaksi ditemukan</p>
        </div>
      ) : listViewMode === 'daily_summary' ? (
        <div className="space-y-2">
          {dailySummary.daysDesc.map((day) => (
            <button
              key={day.date}
              type="button"
              onClick={() => {
                onSelectDate?.(day.date);
                setListViewMode('grouped');
              }}
              className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-xl bg-gray-50 dark:bg-[#102220] hover:bg-teal-50/70 dark:hover:bg-teal-950/30 border border-gray-100 dark:border-[#173330] transition-colors"
            >
              <div>
                <p className="text-sm font-bold text-gray-800 dark:text-gray-100">
                  {day.weekdayFull}, {day.dayLabel}
                </p>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {day.txCount} transaksi
                  {day.transferTotal > 0 && ` · Transfer internal ${displayIDR(day.transferTotal)}`}
                  {onSelectDate && ' · Klik untuk lihat detail'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-xs">
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  +{displayIDR(day.inflow)}
                </span>
                <span className="text-rose-500 dark:text-rose-400 font-bold">
                  -{displayIDR(day.outflow)}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                    day.net >= 0
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  }`}
                >
                  {day.net >= 0 ? `+${displayIDR(day.net)}` : displayIDR(day.net)}
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : sortOrder === 'latest' ? (
        <div className="space-y-4">
          {dailySummary.daysDesc.map((day) => (
            <div key={day.date} className="space-y-2">
              {/* Daily Subtotal Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-gray-100/90 dark:bg-[#091816] border border-gray-200/70 dark:border-[#173330] text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-gray-700 dark:text-gray-200">
                    {day.weekdayFull}, {day.dayLabel}
                  </span>
                  <span className="text-gray-400 font-mono">({day.txCount})</span>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 font-mono tabular-nums font-bold">
                  {day.inflow > 0 && (
                    <span className="text-emerald-600 dark:text-emerald-400">
                      Masuk +{displayIDR(day.inflow)}
                    </span>
                  )}
                  {day.outflow > 0 && (
                    <span className="text-rose-500 dark:text-rose-400">
                      Keluar -{displayIDR(day.outflow)}
                    </span>
                  )}
                  {day.inflow === 0 && day.outflow === 0 && day.transferTotal > 0 && (
                    <span className="text-teal-600 dark:text-teal-400">
                      Transfer {displayIDR(day.transferTotal)}
                    </span>
                  )}
                </div>
              </div>

              {day.transactions.map((t) => {
                const internalTransfer = isInternalTransfer(t);
                return (
                  <div
                    key={t.id}
                    className={`flex justify-between items-center p-3.5 rounded-xl transition-all group ${
                      t.isIncome
                        ? 'bg-emerald-50/70 border border-emerald-100 dark:bg-emerald-950/30 dark:border-emerald-900/40'
                        : internalTransfer
                        ? 'bg-teal-50/55 border border-teal-100/80 dark:bg-teal-950/25 dark:border-teal-900/40'
                        : 'bg-gray-50 dark:bg-[#102220] hover:bg-gray-100/80 dark:hover:bg-[#142d2a]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 pr-2">
                      <div
                        className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                          t.isIncome
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400'
                            : internalTransfer
                            ? 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-400'
                            : 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                        }`}
                      >
                        {t.isIncome ? (
                          <ArrowDownLeft className="w-3.5 h-3.5" />
                        ) : internalTransfer ? (
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        )}
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">
                          {t.title}
                        </p>
                        <p className="text-xs text-gray-400 dark:text-gray-400 mt-0.5">
                          {t.meta}
                        </p>
                        {t.notes && (
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 italic mt-0.5 truncate">
                            {t.notes}
                          </p>
                        )}
                        <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                          {onEditTransaction ? (
                            <button
                              type="button"
                              onClick={() => onEditTransaction(t)}
                              title="Klik untuk ganti kategori atau ubah ke Transfer"
                              className={`inline-flex items-center gap-1 ${t.tagBg} text-[10px] font-semibold px-2 py-0.5 rounded-md hover:ring-1 hover:ring-teal-400/70 transition-all cursor-pointer`}
                            >
                              <span>{t.tag}</span>
                              <Pencil className="w-2.5 h-2.5 opacity-60" />
                            </button>
                          ) : (
                            <span
                              className={`inline-block ${t.tagBg} text-[10px] font-semibold px-2 py-0.5 rounded-md`}
                            >
                              {t.tag}
                            </span>
                          )}
                          {internalTransfer && (
                            <span className="text-[10px] font-medium text-teal-600 dark:text-teal-400">
                              · Bukan Pengeluaran
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-extrabold font-mono tabular-nums ${
                          t.isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : internalTransfer
                            ? 'text-teal-600 dark:text-teal-400'
                            : 'text-rose-500 dark:text-rose-400'
                        }`}
                      >
                        {t.isIncome
                          ? `+ ${displayIDR(t.amt)}`
                          : internalTransfer
                          ? displayIDR(t.amt)
                          : `- ${displayIDR(t.amt)}`}
                      </p>

                      {(onEditTransaction || onDeleteTransaction) && (
                        <div className="flex items-center justify-end gap-1 mt-1 opacity-100 sm:opacity-80 sm:group-hover:opacity-100 transition-opacity">
                          {onEditTransaction && (
                            <button
                              type="button"
                              onClick={() => onEditTransaction(t)}
                              className="p-1 text-gray-400 hover:text-teal-600 dark:hover:text-teal-400 rounded transition-colors"
                              title="Edit / Ganti Kategori"
                              aria-label={`Edit ${t.title}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteTransaction && (
                            <button
                              type="button"
                              onClick={() => onDeleteTransaction(t.id)}
                              className="p-1 text-gray-400 hover:text-rose-500 rounded transition-colors"
                              title="Hapus Transaksi"
                              aria-label={`Hapus ${t.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredTransactions.map((t) => {
            const internalTransfer = isInternalTransfer(t);
            return (
            <div
              key={t.id}
              className={`flex justify-between items-center p-3.5 rounded-xl transition-all group ${
                t.isIncome
                  ? 'bg-emerald-50/70 border border-emerald-100 dark:bg-emerald-950/30 dark:border-emerald-900/40'
                  : internalTransfer
                  ? 'bg-teal-50/55 border border-teal-100/80 dark:bg-teal-950/25 dark:border-teal-900/40'
                  : 'bg-gray-50 dark:bg-[#102220] hover:bg-gray-100/80 dark:hover:bg-[#142d2a]'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0 pr-2">
                <div
                  className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                    t.isIncome
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400'
                      : internalTransfer
                      ? 'bg-teal-100 text-teal-700 dark:bg-teal-900/50 dark:text-teal-400'
                      : 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                  }`}
                >
                  {t.isIncome ? (
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                  ) : internalTransfer ? (
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                  ) : (
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">
                    {t.title}
                  </p>
                  <p className="text-xs text-gray-400 dark:text-gray-400 mt-0.5">
                    {t.meta}
                  </p>
                  {t.notes && (
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 italic mt-0.5 truncate">
                      {t.notes}
                    </p>
                  )}
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    {onEditTransaction ? (
                      <button
                        type="button"
                        onClick={() => onEditTransaction(t)}
                        title="Klik untuk ganti kategori atau ubah ke Transfer"
                        className={`inline-flex items-center gap-1 ${t.tagBg} text-[10px] font-semibold px-2 py-0.5 rounded-md hover:ring-1 hover:ring-teal-400/70 transition-all cursor-pointer`}
                      >
                        <span>{t.tag}</span>
                        <Pencil className="w-2.5 h-2.5 opacity-60" />
                      </button>
                    ) : (
                      <span
                        className={`inline-block ${t.tagBg} text-[10px] font-semibold px-2 py-0.5 rounded-md`}
                      >
                        {t.tag}
                      </span>
                    )}
                    {internalTransfer && (
                      <span className="text-[10px] font-medium text-teal-600 dark:text-teal-400">
                        · Bukan Pengeluaran
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p
                  className={`text-sm font-extrabold font-mono tabular-nums ${
                    t.isIncome
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : internalTransfer
                      ? 'text-teal-600 dark:text-teal-400'
                      : 'text-rose-500 dark:text-rose-400'
                  }`}
                >
                  {t.isIncome
                    ? `+ ${displayIDR(t.amt)}`
                    : internalTransfer
                    ? displayIDR(t.amt)
                    : `- ${displayIDR(t.amt)}`}
                </p>

                {(onEditTransaction || onDeleteTransaction) && (
                  <div className="flex items-center justify-end gap-1 mt-1 opacity-100 sm:opacity-80 sm:group-hover:opacity-100 transition-opacity">
                    {onEditTransaction && (
                      <button
                        type="button"
                        onClick={() => onEditTransaction(t)}
                        className="p-1 text-gray-400 hover:text-teal-600 dark:hover:text-teal-400 rounded transition-colors"
                        title="Edit / Ganti Kategori"
                        aria-label={`Edit ${t.title}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {onDeleteTransaction && (
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(t.id)}
                        className="p-1 text-gray-400 hover:text-rose-500 rounded transition-colors"
                        title="Hapus Transaksi"
                        aria-label={`Hapus ${t.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
