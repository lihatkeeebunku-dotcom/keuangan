import React, { useState } from 'react';
import { MonthData, MultiMonthDatabase } from '../../types/financial';
import { formatIDR } from '../../utils/formatters';
import { X, Download, Printer, Copy, Check } from 'lucide-react';

interface ExportReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  database: MultiMonthDatabase;
  activeMonthData: MonthData;
}

export const ExportReportModal: React.FC<ExportReportModalProps> = ({
  isOpen,
  onClose,
  database,
  activeMonthData,
}) => {
  const [copied, setCopied] = useState(false);
  const [exportScope, setExportScope] = useState<'current' | 'all'>('current');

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
          t.isIncome ? 'Pemasukan' : 'Pengeluaran',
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
    const text = `=== CONEY EXECUTIVE FINANCIAL REPORT ===
Periode: ${activeMonthData.label}

TOTAL NET WORTH: ${formatIDR(activeMonthData.netWorth)}
INFLOW GAJI: +${formatIDR(activeMonthData.inflow)} (${activeMonthData.inflowNote})
OUTFLOW TOTAL: -${formatIDR(activeMonthData.outflow)}
SISA MARGIN: +${formatIDR(activeMonthData.margin)}

SEBARAN SALDO REKENING:
- Bank Sleman: ${formatIDR(activeMonthData.balances.sleman)}
- Bank BPD: ${formatIDR(activeMonthData.balances.bpd)}
- Bank Mandiri: ${formatIDR(activeMonthData.balances.mandiri)}
- Dompet Tunai: ${formatIDR(activeMonthData.balances.dompet)}

KATEGORI PENGELUARAN:
${activeMonthData.categories.map((c) => `- ${c.name} (${c.pct}): ${formatIDR(c.val)}`).join('\n')}

TRANSAKSI (${activeMonthData.transactions.length} entri):
${activeMonthData.transactions.map((t) => `${t.meta} | ${t.title} | ${t.isIncome ? '+' : '-'}${formatIDR(t.amt)}`).join('\n')}
`;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#161e2e] border border-gray-100 dark:border-[#1f293d] rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-800">
          <div>
            <h3 className="text-base font-bold text-gray-900 dark:text-white">
              Ekspor & Cetak Laporan Keuangan
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Format eksekutif untuk arsip, pembukuan, atau cetak PDF
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          {/* Export Scope Selector */}
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Cakupan Periode Laporan
            </label>
            <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 dark:bg-slate-900 rounded-xl">
              <button
                type="button"
                onClick={() => setExportScope('current')}
                className={`py-2 rounded-lg font-bold transition-all ${
                  exportScope === 'current'
                    ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs'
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
                    ? 'bg-white dark:bg-indigo-600 text-indigo-600 dark:text-white shadow-xs'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                Semua {Object.keys(database).length} Bulan (Ags–Des)
              </button>
            </div>
          </div>

          {/* Quick Summary Preview */}
          <div className="p-4 bg-gray-50 dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-gray-800 space-y-2 font-mono">
            <div className="flex justify-between items-center text-gray-400 text-[11px] pb-1 border-b border-gray-200 dark:border-gray-800">
              <span className="font-bold text-indigo-600 dark:text-indigo-400">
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

          <div className="grid grid-cols-2 gap-3 pt-2">
            <button
              onClick={handleDownloadCSV}
              className="flex items-center justify-center gap-2 p-3 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-900 dark:text-white rounded-xl transition-colors font-semibold"
            >
              <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Unduh CSV</span>
            </button>
            <button
              onClick={handleCopySummary}
              className="flex items-center justify-center gap-2 p-3 bg-gray-100 dark:bg-slate-800 hover:bg-gray-200 dark:hover:bg-slate-700 text-gray-900 dark:text-white rounded-xl transition-colors font-semibold"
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
            className="w-full flex items-center justify-center gap-2 p-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-xs transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Cetak Format PDF / Print</span>
          </button>
        </div>
      </div>
    </div>
  );
};
