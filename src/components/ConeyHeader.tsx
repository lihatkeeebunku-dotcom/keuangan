import React from 'react';
import { MonthKey } from '../types/financial';
import { Sun, Moon, Download, ShieldCheck, RefreshCw, Compass } from 'lucide-react';

interface ConeyHeaderProps {
  activeMonth: MonthKey;
  onSelectMonth: (month: MonthKey) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenReconciliation: () => void;
  onJumpToAdvisor: () => void;
  onOpenExport: () => void;
  onResetData: () => void;
}

export const ConeyHeader: React.FC<ConeyHeaderProps> = ({
  activeMonth,
  onSelectMonth,
  isDark,
  onToggleTheme,
  onOpenReconciliation,
  onJumpToAdvisor,
  onOpenExport,
  onResetData,
}) => {
  return (
    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6 bg-white dark:bg-[#161e2e] p-4 rounded-2xl shadow-xs border border-gray-100 dark:border-[#1f293d] transition-colors">
      {/* Brand Zone */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-indigo-600 text-white font-bold flex items-center justify-center text-base shadow-sm shrink-0">
          C
        </div>
        <div>
          <h1 className="text-lg font-bold text-gray-900 dark:text-white tracking-tight">
            Coney Executive Dashboard
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Histori & Rekonsiliasi Keuangan Personal
          </p>
        </div>
      </div>

      {/* Month Selector Tabs matching prompt */}
      <div className="flex flex-wrap items-center gap-2 w-full md:w-auto justify-between md:justify-end">
        <div className="flex flex-wrap items-center gap-1 bg-gray-100 dark:bg-gray-800/80 p-1.5 rounded-xl text-xs w-full sm:w-auto justify-center">
          <button
            onClick={() => onSelectMonth('august')}
            className={`px-3 py-2 rounded-lg font-medium transition-all ${
              activeMonth === 'august'
                ? 'bg-indigo-600 text-white font-bold shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            Agustus 2026
          </button>
          <button
            onClick={() => onSelectMonth('september')}
            className={`px-3 py-2 rounded-lg font-medium transition-all ${
              activeMonth === 'september'
                ? 'bg-indigo-600 text-white font-bold shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            September 2026
          </button>
          <button
            onClick={() => onSelectMonth('october')}
            className={`px-3 py-2 rounded-lg font-medium transition-all ${
              activeMonth === 'october'
                ? 'bg-indigo-600 text-white font-bold shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            Oktober 2026
          </button>
          <button
            onClick={() => onSelectMonth('november')}
            className={`px-3 py-2 rounded-lg font-medium transition-all ${
              activeMonth === 'november'
                ? 'bg-indigo-600 text-white font-bold shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            November 2026
          </button>
          <button
            onClick={() => onSelectMonth('december')}
            className={`px-3 py-2 rounded-lg font-medium transition-all ${
              activeMonth === 'december'
                ? 'bg-indigo-600 text-white font-bold shadow-xs'
                : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            Desember 2026
          </button>
        </div>

        {/* Quick Toolbar */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={onJumpToAdvisor}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors"
            title="Buka AI Financial Advisor"
          >
            <Compass className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">AI Advisor</span>
          </button>

          <button
            onClick={onOpenReconciliation}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
            title="Rekonsiliasi Buku Bank 100%"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Audit 100%</span>
          </button>

          <button
            onClick={onOpenExport}
            className="p-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            title="Ekspor CSV / Cetak Laporan"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            onClick={onToggleTheme}
            className="p-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            title={isDark ? 'Ganti ke Mode Terang (Coney Light)' : 'Ganti ke Mode Gelap (Executive Dark)'}
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>

          <button
            onClick={onResetData}
            className="p-2 text-gray-400 hover:text-rose-600 bg-gray-100 dark:bg-gray-800 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
            title="Reset Data Awal"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
