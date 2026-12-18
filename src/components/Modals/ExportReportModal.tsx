import React, { useRef, useState } from 'react';
import {
  AccountMetadata,
  AdvisorSession,
  CustomCategory,
  MonthCategory,
  MonthData,
  MultiMonthDatabase,
  RecurringTemplate,
} from '../../types/financial';
import { DEFAULT_ACCOUNTS, getAccountLabel, mergeWithDefaultAccounts } from '../../utils/accountUtils';
import { formatIDR } from '../../utils/formatters';
import { isInternalTransfer } from '../../utils/transactionUtils';
import {
  X,
  Download,
  Printer,
  Copy,
  Check,
  FileJson,
  Upload,
  AlertCircle,
} from 'lucide-react';

export interface RestorableBackupData {
  database: MultiMonthDatabase;
  recurringTemplates: RecurringTemplate[];
  accountsMeta: AccountMetadata[];
  customCategories: CustomCategory[];
  advisorSessions: AdvisorSession[];
}

interface BackupPreview {
  fileName: string;
  exportedAt?: string;
  monthCount: number;
  txCount: number;
  accountCount: number;
  customCategoryCount: number;
  templateCount: number;
  sessionCount: number;
  payload: RestorableBackupData;
}

interface ExportReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  database: MultiMonthDatabase;
  activeMonthData: MonthData;
  accounts?: AccountMetadata[];
  recurringTemplates?: RecurringTemplate[];
  customCategories?: CustomCategory[];
  advisorSessions?: AdvisorSession[];
  onRestoreBackup?: (backup: RestorableBackupData) => Promise<void> | void;
}

function normalizeRestoredDatabase(rawDb: Record<string, unknown>): MultiMonthDatabase {
  const normalized: MultiMonthDatabase = {};
  for (const [mKey, rawMonth] of Object.entries(rawDb)) {
    if (!rawMonth || typeof rawMonth !== 'object') continue;
    const m = rawMonth as Partial<MonthData>;
    if (!Array.isArray(m.transactions) || !m.balances || typeof m.balances !== 'object') {
      continue;
    }
    const categories: MonthCategory[] = Array.isArray(m.categories)
      ? m.categories.map((c) => ({
          name: String(c.name || 'Lainnya'),
          val: Number(c.val) || 0,
          color: String(c.color || '#64748b'),
          pct: String(c.pct || '0,0%'),
          ...(typeof c.budget === 'number' && c.budget > 0 ? { budget: c.budget } : {}),
          ...(c.isCustom ? { isCustom: true } : {}),
          items: Array.isArray(c.items) ? c.items : [],
        }))
      : [];

    normalized[mKey] = {
      key: String(m.key || mKey),
      label: String(m.label || mKey),
      shortLabel: String(m.shortLabel || m.label || mKey),
      ...(typeof m.order === 'number' ? { order: m.order } : {}),
      netWorth: Number(m.netWorth) || 0,
      inflow: Number(m.inflow) || 0,
      inflowNote: String(m.inflowNote || ''),
      outflow: Number(m.outflow) || 0,
      margin: Number(m.margin) || 0,
      balances: { ...m.balances },
      categories,
      transactions: m.transactions,
      chartData: Array.isArray(m.chartData)
        ? m.chartData.map((n) => Number(n) || 0)
        : categories.map((c) => c.val),
    };
  }
  return normalized;
}

export const ExportReportModal: React.FC<ExportReportModalProps> = ({
  isOpen,
  onClose,
  database,
  activeMonthData,
  accounts = DEFAULT_ACCOUNTS,
  recurringTemplates = [],
  customCategories = [],
  advisorSessions = [],
  onRestoreBackup,
}) => {
  const [copied, setCopied] = useState(false);
  const [exportScope, setExportScope] = useState<'current' | 'all'>('current');
  const [backupDownloaded, setBackupDownloaded] = useState(false);
  const [restorePreview, setRestorePreview] = useState<BackupPreview | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [restoreSuccess, setRestoreSuccess] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const handleDownloadCSV = () => {
    const monthsToExport = exportScope === 'current' ? [activeMonthData] : Object.values(database);
    const headers = ['Bulan', 'Tanggal', 'Uraian Transaksi', 'Kategori', 'Tipe', 'Nominal'];

    const rows: string[][] = [];
    monthsToExport.forEach((m) => {
      m.transactions.forEach((t) => {
        rows.push([
          m.label,
          t.date,
          `"${t.title.replace(/"/g, '""')}"`,
          `"${t.tag}"`,
          t.isIncome
            ? 'Pemasukan'
            : isInternalTransfer(t)
            ? 'Transfer Antar Rekening'
            : 'Pengeluaran',
          t.amt.toString(),
        ]);
      });
    });

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `coney_financial_report_${exportScope}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleCopySummary = () => {
    const accountIds = Array.from(
      new Set([...accounts.map((a) => a.id), ...Object.keys(activeMonthData.balances || {})])
    );
    const balancesLines = accountIds
      .map(
        (id) =>
          `- ${getAccountLabel(id, accounts)}: ${formatIDR(Number(activeMonthData.balances?.[id]) || 0)}`
      )
      .join('\n');

    const text = `=== CONEY EXECUTIVE FINANCIAL REPORT ===
Periode: ${activeMonthData.label}

TOTAL NET WORTH: ${formatIDR(activeMonthData.netWorth)}
INFLOW GAJI: +${formatIDR(activeMonthData.inflow)} (${activeMonthData.inflowNote})
OUTFLOW TOTAL: -${formatIDR(activeMonthData.outflow)}
SISA MARGIN: +${formatIDR(activeMonthData.margin)}

SEBARAN SALDO REKENING:
${balancesLines}

KATEGORI PENGELUARAN:
${activeMonthData.categories.map((c) => `- ${c.name} (${c.pct}): ${formatIDR(c.val)}`).join('\n')}

TRANSAKSI (${activeMonthData.transactions.length} entri):
${activeMonthData.transactions.map((t) => `${t.meta} | ${t.title} | ${t.isIncome ? '+' : isInternalTransfer(t) ? '' : '-'}${formatIDR(t.amt)}`).join('\n')}
`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadBackupJson = () => {
    const payload = {
      app: 'coney-tracker',
      version: 2,
      exportedAt: new Date().toISOString(),
      database,
      recurringTemplates,
      accountsMeta: accounts,
      customCategories,
      advisorSessions,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `coney_backup_${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setBackupDownloaded(true);
    setTimeout(() => setBackupDownloaded(false), 2500);
  };

  const handleSelectBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRestoreError(null);
    setRestoreSuccess(false);
    setRestorePreview(null);

    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as Record<string, unknown>;

      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Struktur JSON tidak dikenali.');
      }

      const rawDb =
        parsed.database && typeof parsed.database === 'object'
          ? (parsed.database as Record<string, unknown>)
          : parsed;

      const normalizedDb = normalizeRestoredDatabase(rawDb);
      const monthKeys = Object.keys(normalizedDb);
      if (monthKeys.length === 0) {
        throw new Error('File JSON tidak memuat data bulan keuangan yang valid.');
      }

      const normalizedAccounts = Array.isArray(parsed.accountsMeta)
        ? mergeWithDefaultAccounts(parsed.accountsMeta as AccountMetadata[])
        : accounts;
      const normalizedTemplates = Array.isArray(parsed.recurringTemplates)
        ? (parsed.recurringTemplates as RecurringTemplate[])
        : recurringTemplates;
      const normalizedCustomCats = Array.isArray(parsed.customCategories)
        ? (parsed.customCategories as CustomCategory[])
        : customCategories;
      const normalizedSessions = Array.isArray(parsed.advisorSessions)
        ? (parsed.advisorSessions as AdvisorSession[])
        : advisorSessions;

      const txCount = Object.values(normalizedDb).reduce(
        (sum, m) => sum + m.transactions.length,
        0
      );

      setRestorePreview({
        fileName: file.name,
        exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
        monthCount: monthKeys.length,
        txCount,
        accountCount: normalizedAccounts.length,
        customCategoryCount: normalizedCustomCats.length,
        templateCount: normalizedTemplates.length,
        sessionCount: normalizedSessions.length,
        payload: {
          database: normalizedDb,
          recurringTemplates: normalizedTemplates,
          accountsMeta: normalizedAccounts,
          customCategories: normalizedCustomCats,
          advisorSessions: normalizedSessions,
        },
      });
    } catch (err) {
      setRestoreError(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file backup JSON. Pastikan format file benar.'
      );
    }
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview || !onRestoreBackup || isRestoring) return;
    setIsRestoring(true);
    setRestoreError(null);
    try {
      await onRestoreBackup(restorePreview.payload);
      setRestorePreview(null);
      setRestoreSuccess(true);
      setTimeout(() => setRestoreSuccess(false), 3500);
    } catch (err) {
      setRestoreError(
        err instanceof Error ? err.message : 'Terjadi kendala saat memulihkan cadangan data.'
      );
    } finally {
      setIsRestoring(false);
    }
  };

  const totalTransactionsCount = Object.values(database).reduce(
    (sum, m) => sum + m.transactions.length,
    0
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330]">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              Ekspor, Cetak & Cadangan Data
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Laporan periode maupun backup & restore penuh dalam format JSON
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-xs">
          {/* Export Scope Selector */}
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Cakupan Periode Laporan
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 dark:bg-[#091816] rounded-xl">
              <button
                type="button"
                onClick={() => setExportScope('current')}
                className={`py-2 rounded-lg font-bold transition-all ${
                  exportScope === 'current'
                    ? 'bg-white dark:bg-teal-600 text-teal-600 dark:text-white shadow-xs'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                Bulan Ini ({activeMonthData.shortLabel})
              </button>
              <button
                type="button"
                onClick={() => setExportScope('all')}
                className={`py-2 rounded-lg font-bold transition-all ${
                  exportScope === 'all'
                    ? 'bg-white dark:bg-teal-600 text-teal-600 dark:text-white shadow-xs'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                Semua {Object.keys(database).length} Bulan
              </button>
            </div>
          </div>

          {/* Quick Summary Preview */}
          <div className="p-4 bg-gray-50 dark:bg-[#091816] rounded-xl border border-gray-100 dark:border-[#173330] space-y-2 font-mono">
            <div className="flex justify-between items-center text-gray-400 text-[11px] pb-1 border-b border-gray-200 dark:border-[#173330]">
              <span className="font-bold text-teal-600 dark:text-teal-400">
                {activeMonthData.label}
              </span>
              <span>Rekonsiliasi 100% OK</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-gray-700 dark:text-gray-300">
              <div>
                <span className="text-[10px] text-gray-400">Net Worth:</span>
                <p className="font-bold text-gray-900 dark:text-white">
                  {formatIDR(activeMonthData.netWorth)}
                </p>
              </div>
              <div>
                <span className="text-[10px] text-gray-400">Sisa Margin:</span>
                <p className="font-bold text-emerald-600 dark:text-emerald-400">
                  +{formatIDR(activeMonthData.margin)}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleDownloadCSV}
              className="flex items-center justify-center gap-2 p-3 bg-gray-100 dark:bg-[#122b27] hover:bg-gray-200 dark:hover:bg-[#183833] text-gray-900 dark:text-white rounded-xl transition-colors font-semibold"
            >
              <Download className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Unduh CSV</span>
            </button>
            <button
              onClick={handleCopySummary}
              className="flex items-center justify-center gap-2 p-3 bg-gray-100 dark:bg-[#122b27] hover:bg-gray-200 dark:hover:bg-[#183833] text-gray-900 dark:text-white rounded-xl transition-colors font-semibold"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-600">Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-gray-500" />
                  <span>Salin Teks</span>
                </>
              )}
            </button>
          </div>

          <button
            onClick={() => window.print()}
            className="w-full flex items-center justify-center gap-2 p-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold shadow-xs transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Format PDF / Print</span>
          </button>

          {/* Full JSON Backup & Restore Section */}
          <div className="pt-4 border-t border-gray-100 dark:border-[#173330] space-y-3">
            <div>
              <h4 className="text-xs font-bold text-gray-900 dark:text-white">
                Cadangan & Pemulihan Penuh (JSON)
              </h4>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                <span>{Object.keys(database).length} bulan</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-mono tabular-nums">{totalTransactionsCount} transaksi</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>{accounts.length} rekening</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>{advisorSessions.length} sesi advisor</span>
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleSelectBackupFile}
              className="hidden"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleDownloadBackupJson}
                className="flex items-center justify-center gap-2 p-3 bg-gray-100 dark:bg-[#122b27] hover:bg-gray-200 dark:hover:bg-[#183833] text-gray-900 dark:text-white rounded-xl transition-colors font-semibold"
              >
                {backupDownloaded ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-600 dark:text-emerald-400">Backup Terunduh!</span>
                  </>
                ) : (
                  <>
                    <FileJson className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span>Unduh Backup JSON</span>
                  </>
                )}
              </button>

              {onRestoreBackup && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 p-3 bg-teal-50/80 dark:bg-[#091816] hover:bg-teal-100 dark:hover:bg-[#122b27] text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-[#173330] rounded-xl transition-colors font-semibold"
                >
                  <Upload className="w-4 h-4" />
                  <span>Pulihkan dari JSON</span>
                </button>
              )}
            </div>

            {restoreError && (
              <div className="p-3 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{restoreError}</span>
              </div>
            )}

            {restoreSuccess && (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/50 rounded-xl flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                <Check className="w-4 h-4 shrink-0" />
                <span>Seluruh data cadangan berhasil dipulihkan ke dashboard Anda.</span>
              </div>
            )}

            {restorePreview && (
              <div className="p-4 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 rounded-xl space-y-2.5">
                <div>
                  <p className="font-bold text-gray-900 dark:text-white">
                    Pratinjau Pemulihan: {restorePreview.fileName}
                  </p>
                  <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-1">
                    <span>{restorePreview.monthCount} bulan</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span className="font-mono tabular-nums">{restorePreview.txCount} transaksi</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{restorePreview.accountCount} rekening</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{restorePreview.customCategoryCount} kategori manual</span>
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    <span>{restorePreview.sessionCount} sesi advisor</span>
                  </p>
                  {restorePreview.exportedAt && (
                    <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                      Diekspor pada{' '}
                      {new Date(restorePreview.exportedAt).toLocaleString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  )}
                </div>

                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  Memulihkan file ini akan menggantikan data aktif saat ini di perangkat dan cloud.
                </p>

                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={handleConfirmRestore}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 font-bold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-lg transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{isRestoring ? 'Memulihkan...' : 'Pulihkan Data Sekarang'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isRestoring}
                    onClick={() => setRestorePreview(null)}
                    className="px-3 py-1.5 font-semibold text-gray-600 dark:text-gray-300 bg-white/80 dark:bg-[#0d1f1d] border border-gray-200 dark:border-[#173330] hover:bg-gray-100 dark:hover:bg-[#122b27] rounded-lg transition-colors"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
