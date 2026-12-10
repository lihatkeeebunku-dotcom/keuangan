import React, { useState } from 'react';
import { MonthKey, MultiMonthDatabase } from '../types/financial';
import { formatIDR } from '../utils/formatters';
import { TrendingUp } from 'lucide-react';

interface ConeyTrendBarChartProps {
  database: MultiMonthDatabase;
  activeMonth: MonthKey;
  onSelectMonth: (month: MonthKey) => void;
}

export const ConeyTrendBarChart: React.FC<ConeyTrendBarChartProps> = ({
  database,
  activeMonth,
  onSelectMonth,
}) => {
  const [hoveredMonth, setHoveredMonth] = useState<MonthKey | null>(null);

  const months: MonthKey[] = (['august', 'september', 'october', 'november', 'december'] as MonthKey[]).filter((m) => !!database[m]);
  const allValues = months.flatMap((m) => [database[m].inflow, database[m].outflow]);
  const maxVal = Math.max(...allValues) * 1.1; // dynamic max scale benchmark

  return (
    <div className="bg-white dark:bg-[#161e2e] border border-gray-100 dark:border-[#1f293d] rounded-2xl p-5 shadow-xs mb-6 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>TREN ARUS KAS BULANAN (CASHFLOW TREND)</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Komparasi Inflow Payroll vs Realisasi Outflow ({database[months[0]]?.label.split(' ')[0]} – {database[months[months.length - 1]]?.label})
          </p>
        </div>

        {/* Legend */}
        <div className="flex items-center gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-emerald-500" />
            <span className="text-gray-600 dark:text-gray-300 font-medium">Gaji Masuk (Inflow)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-sm bg-rose-500" />
            <span className="text-gray-600 dark:text-gray-300 font-medium">Pengeluaran (Outflow)</span>
          </div>
        </div>
      </div>

      {/* Interactive Bar Chart Graphic */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 md:gap-4 pt-4 pb-2 border-b border-gray-100 dark:border-gray-800">
        {months.map((mKey) => {
          const d = database[mKey];
          const isActive = activeMonth === mKey;
          const isHovered = hoveredMonth === mKey;

          const inflowHeight = Math.min(100, (d.inflow / maxVal) * 100);
          const outflowHeight = Math.min(100, (d.outflow / maxVal) * 100);
          const margin = d.inflow - d.outflow;

          return (
            <div
              key={mKey}
              onClick={() => onSelectMonth(mKey)}
              onMouseEnter={() => setHoveredMonth(mKey)}
              onMouseLeave={() => setHoveredMonth(null)}
              className={`p-3 rounded-xl cursor-pointer transition-all flex flex-col justify-end ${
                isActive
                  ? 'bg-indigo-50/70 dark:bg-indigo-950/40 ring-2 ring-indigo-500/50 shadow-xs'
                  : isHovered
                  ? 'bg-gray-50 dark:bg-slate-800/60'
                  : 'hover:bg-gray-50/60 dark:hover:bg-slate-800/40'
              }`}
            >
              {/* Bar Columns Container */}
              <div className="h-32 flex items-end justify-center gap-2 md:gap-4 relative px-2">
                {/* Inflow Bar */}
                <div className="flex-1 flex flex-col items-center h-full justify-end group">
                  <div
                    className="w-full max-w-[28px] bg-emerald-500 hover:bg-emerald-400 rounded-t-md transition-all duration-300 relative"
                    style={{ height: `${inflowHeight}%` }}
                  >
                    <div className="opacity-0 group-hover:opacity-100 absolute -top-7 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] font-mono px-1.5 py-0.5 rounded whitespace-nowrap z-10 pointer-events-none transition-opacity">
                      +{formatIDR(d.inflow)}
                    </div>
                  </div>
                </div>

                {/* Outflow Bar */}
                <div className="flex-1 flex flex-col items-center h-full justify-end group">
                  <div
                    className="w-full max-w-[28px] bg-rose-500 hover:bg-rose-400 rounded-t-md transition-all duration-300 relative"
                    style={{ height: `${outflowHeight}%` }}
                  >
                    <div className="opacity-0 group-hover:opacity-100 absolute -top-7 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] font-mono px-1.5 py-0.5 rounded whitespace-nowrap z-10 pointer-events-none transition-opacity">
                      -{formatIDR(d.outflow)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Month Label & Net Margin */}
              <div className="mt-3 text-center">
                <p className={`text-xs font-bold ${isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-800 dark:text-gray-200'}`}>
                  {d.label}
                </p>
                <div className={`text-[11px] font-mono font-medium mt-0.5 tabular-nums ${margin >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  Margin: {margin >= 0 ? `+${formatIDR(margin)}` : formatIDR(margin)}
                </div>
                {isActive && (
                  <span className="inline-block mt-1 text-[9px] font-bold uppercase tracking-wider bg-indigo-600 text-white px-2 py-0.5 rounded-full">
                    Bulan Aktif
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Multi-Month Quick Summary Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between text-xs text-gray-500 dark:text-gray-400 gap-2 font-mono">
        <div>
          Total Surplus {months.length} Bulan: <span className="text-emerald-600 dark:text-emerald-400 font-bold">+{formatIDR(months.reduce((sum, m) => sum + (database[m].inflow - database[m].outflow), 0))}</span>
        </div>
        <div>
          Rata-rata Outflow: <span className="text-rose-500 dark:text-rose-400 font-bold">{formatIDR(Math.round(months.reduce((sum, m) => sum + database[m].outflow, 0) / months.length))} / bulan</span>
        </div>
      </div>
    </div>
  );
};
