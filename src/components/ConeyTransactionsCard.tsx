import React, { useState, useMemo } from 'react';
import { MonthKey, MonthTransaction } from '../types/financial';
import { formatIDR } from '../utils/formatters';
import { parseQuickTransaction } from '../utils/quickParser';
import { Search, Plus, Trash2, ArrowDownLeft, ArrowUpRight, Zap } from 'lucide-react';

interface ConeyTransactionsCardProps {
  transactions: MonthTransaction[];
  activeMonth: MonthKey;
  monthLabel: string;
  selectedCategoryName: string | null;
  selectedAccountId: string | null;
  onClearFilters: () => void;
  onOpenAddModal: () => void;
  onAddTransaction?: (tx: Omit<MonthTransaction, 'id'>, targetAccountId: string) => void;
  onDeleteTransaction?: (id: string) => void;
}

export const ConeyTransactionsCard: React.FC<ConeyTransactionsCardProps> = ({
  transactions,
  activeMonth,
  monthLabel,
  selectedCategoryName,
  selectedAccountId,
  onClearFilters,
  onOpenAddModal,
  onAddTransaction,
  onDeleteTransaction,
}) => {
  const [search, setSearch] = useState('');
  const [quickInput, setQuickInput] = useState('');
  const [quickFeedback, setQuickFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddTransaction) return;
    const parsed = parseQuickTransaction(quickInput, activeMonth);
    if (!parsed.ok) {
      setQuickFeedback({ type: 'error', text: parsed.error });
      return;
    }
    onAddTransaction(parsed.result.tx, parsed.result.accountId);
    setQuickInput('');
    setQuickFeedback({
      type: 'success',
      text: `Tercatat: ${parsed.result.tx.title} (${parsed.result.tx.isIncome ? '+' : '-'}${formatIDR(parsed.result.tx.amt)})`,
    });
    setTimeout(() => setQuickFeedback(null), 2800);
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchTitle = t.title.toLowerCase().includes(q);
        const matchMeta = t.meta.toLowerCase().includes(q);
        const matchTag = t.tag.toLowerCase().includes(q);
        if (!matchTitle && !matchMeta && !matchTag) return false;
      }

      if (selectedCategoryName) {
        // match category by tag or title
        const catQ = selectedCategoryName.toLowerCase();
        const tagL = t.tag.toLowerCase();
        const titleL = t.title.toLowerCase();

        const match =
          tagL.includes(catQ) ||
          catQ.includes(tagL) ||
          titleL.includes(catQ) ||
          (catQ.includes('kpr') && (tagL.includes('kpr') || titleL.includes('kpr') || titleL.includes('angsuran'))) ||
          ((catQ.includes('kuliner') || catQ.includes('jajan') || catQ.includes('konsumsi') || catQ.includes('pasar') || catQ.includes('molen') || catQ.includes('angkringan') || catQ.includes('ultah')) && (tagL.includes('kuliner') || tagL.includes('buah') || titleL.includes('buah') || titleL.includes('pisang') || titleL.includes('solaria') || titleL.includes('makan') || titleL.includes('jajan') || titleL.includes('molen') || titleL.includes('angkringan') || titleL.includes('sarapan') || titleL.includes('kopi joss') || titleL.includes('teh') || titleL.includes('ss') || titleL.includes('purworejo') || titleL.includes('indomaret') || titleL.includes('jagung') || titleL.includes('ayam') || titleL.includes('hara') || titleL.includes('chicken') || titleL.includes('chikyo') || titleL.includes('omah') || titleL.includes('ultah') || titleL.includes('bakso') || titleL.includes('tahu') || titleL.includes('rujak') || titleL.includes('roti susu'))) ||
          ((catQ.includes('pendidikan') || catQ.includes('anak') || catQ.includes('kesehatan')) && (tagL.includes('pendidikan') || tagL.includes('anak') || tagL.includes('kesehatan') || titleL.includes('sardjito') || titleL.includes('kontrol') || titleL.includes('zhafran') || titleL.includes('baju') || titleL.includes('topi') || titleL.includes('karate') || titleL.includes('origami') || titleL.includes('buku') || titleL.includes('spp') || titleL.includes('fotokopi') || titleL.includes('tugas') || titleL.includes('sekolah') || titleL.includes('perlengkapan') || titleL.includes('nohan') || titleL.includes('nabung') || titleL.includes('foto') || titleL.includes('tabungan'))) ||
          ((catQ.includes('transfer') || catQ.includes('istri')) && (tagL.includes('transfer') || tagL.includes('istri') || titleL.includes('istri') || titleL.includes('trf') || titleL.includes('checkout'))) ||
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

      return true;
    });
  }, [transactions, search, selectedCategoryName, selectedAccountId]);

  return (
    <div className="bg-white dark:bg-[#161e2e] border border-gray-100 dark:border-[#1f293d] rounded-2xl p-6 shadow-xs transition-colors">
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

        <button
          onClick={onOpenAddModal}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 dark:bg-indigo-600 dark:hover:bg-indigo-500 rounded-lg shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Tambah Transaksi</span>
        </button>
      </div>

      {/* Quick Shorthand Input */}
      {onAddTransaction && (
        <form onSubmit={handleQuickSubmit} className="mb-3">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Zap className="w-3.5 h-3.5 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Catat cepat: Bensin 20rb dompet / Makan 50k mandiri"
                value={quickInput}
                onChange={(e) => {
                  setQuickInput(e.target.value);
                  if (quickFeedback) setQuickFeedback(null);
                }}
                className="w-full pl-8 pr-3 py-2 text-xs bg-indigo-50/40 dark:bg-slate-900/90 border border-indigo-100 dark:border-indigo-900/50 rounded-lg text-gray-800 dark:text-gray-200 placeholder:text-gray-400 focus:outline-none focus:border-indigo-500"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-semibold text-indigo-700 dark:text-indigo-200 bg-indigo-100 hover:bg-indigo-200 dark:bg-indigo-950 dark:hover:bg-indigo-900 rounded-lg transition-colors shrink-0"
            >
              Catat
            </button>
          </div>
          {quickFeedback && (
            <p
              className={`mt-1.5 text-[11px] font-medium ${
                quickFeedback.type === 'error'
                  ? 'text-rose-500 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {quickFeedback.text}
            </p>
          )}
        </form>
      )}

      {/* Search Input */}
      <div className="relative mb-3">
        <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          placeholder="Cari transaksi, merchant, atau metode..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-lg text-gray-800 dark:text-gray-200 focus:outline-none focus:border-indigo-500"
        />
      </div>

      {/* Active filters pill-less indicator */}
      {(selectedCategoryName || selectedAccountId || search) && (
        <div className="flex items-center justify-between p-2 mb-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-lg text-xs text-indigo-700 dark:text-indigo-300">
          <div className="flex items-center gap-1.5 truncate">
            <span className="font-semibold">Filter:</span>
            {selectedCategoryName && <span>Pos {selectedCategoryName}</span>}
            {selectedAccountId && <span>· Akun {selectedAccountId}</span>}
            {search && <span>· "{search}"</span>}
          </div>
          <button
            onClick={() => {
              setSearch('');
              onClearFilters();
            }}
            className="text-[11px] font-bold underline hover:text-indigo-900 dark:hover:text-white shrink-0 ml-2"
          >
            Reset
          </button>
        </div>
      )}

      {/* Transaction List */}
      <div className="space-y-2.5">
        {filteredTransactions.length === 0 ? (
          <div className="p-8 text-center text-gray-400">
            <p className="text-xs font-medium">Tidak ada transaksi ditemukan</p>
          </div>
        ) : (
          filteredTransactions.map((t) => (
            <div
              key={t.id}
              className={`flex justify-between items-center p-3.5 rounded-xl transition-all group ${
                t.isIncome
                  ? 'bg-emerald-50/70 border border-emerald-100 dark:bg-emerald-950/30 dark:border-emerald-900/40'
                  : 'bg-gray-50 dark:bg-gray-800/40 hover:bg-gray-100/80 dark:hover:bg-gray-800/70'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0 pr-2">
                <div
                  className={`p-2 rounded-lg shrink-0 mt-0.5 ${
                    t.isIncome
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400'
                      : 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400'
                  }`}
                >
                  {t.isIncome ? (
                    <ArrowDownLeft className="w-3.5 h-3.5" />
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
                  <span
                    className={`inline-block mt-1 ${t.tagBg} text-[10px] font-semibold px-2 py-0.5 rounded-md`}
                  >
                    {t.tag}
                  </span>
                </div>
              </div>

              <div className="text-right shrink-0">
                <p
                  className={`text-sm font-extrabold font-mono tabular-nums ${
                    t.isIncome
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-500 dark:text-rose-400'
                  }`}
                >
                  {t.isIncome ? `+ ${formatIDR(t.amt)}` : `- ${formatIDR(t.amt)}`}
                </p>

                {onDeleteTransaction && (
                  <button
                    onClick={() => onDeleteTransaction(t.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-rose-500 rounded transition-opacity mt-1"
                    title="Hapus Transaksi"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
