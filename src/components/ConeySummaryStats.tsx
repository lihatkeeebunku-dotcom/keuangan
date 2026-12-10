import React from 'react';
import { MultiMonthDatabase, MonthKey } from '../types/financial';
import { formatIDR } from '../utils/formatters';

interface ConeySummaryStatsProps {
  netWorth: number;
  inflow: number;
  inflowNote: string;
  outflow: number;
  margin: number;
  database?: MultiMonthDatabase;
  activeMonth?: MonthKey;
}

export const ConeySummaryStats: React.FC<ConeySummaryStatsProps> = ({
  netWorth,
  inflow,
  inflowNote,
  outflow,
  margin,
  database,
  activeMonth,
}) => {
  // Sparkline calculations if database is available
  let sparklinePoints: { x: number; y: number; val: number; key: string }[] = [];
  let sparklinePath = '';
  let sparklineArea = '';

  let monthsCount = 0;
  if (database) {
    const months: MonthKey[] = (['august', 'september', 'october', 'november', 'december'] as MonthKey[]).filter((m) => !!database[m]);
    monthsCount = months.length;
    const vals = months.map((m) => database[m].netWorth);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = max - min || 1;

    const w = 90;
    const h = 28;
    const pad = 4;

    sparklinePoints = months.map((m, i) => {
      const x = pad + (i / (months.length - 1)) * (w - pad * 2);
      const y = h - pad - ((database[m].netWorth - min) / range) * (h - pad * 2);
      return { x, y, val: database[m].netWorth, key: m };
    });

    if (sparklinePoints.length >= 2) {
      let d = `M ${sparklinePoints[0].x},${sparklinePoints[0].y}`;
      for (let i = 0; i < sparklinePoints.length - 1; i++) {
        const p0 = sparklinePoints[i];
        const p1 = sparklinePoints[i + 1];
        const cx1 = p0.x + (p1.x - p0.x) / 2;
        const cy1 = p0.y;
        const cx2 = p0.x + (p1.x - p0.x) / 2;
        const cy2 = p1.y;
        d += ` C ${cx1},${cy1} ${cx2},${cy2} ${p1.x},${p1.y}`;
      }
      sparklinePath = d;
      sparklineArea = `${sparklinePath} L ${sparklinePoints[sparklinePoints.length - 1].x},${h} L ${sparklinePoints[0].x},${h} Z`;
    }
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
      {/* Total Net Worth */}
      <div className="bg-white dark:bg-[#161e2e] p-5 rounded-2xl border border-gray-100 dark:border-[#1f293d] border-l-4 border-l-indigo-500 shadow-xs transition-colors flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-gray-400 dark:text-gray-400 uppercase tracking-wider">
              Total Net Worth
            </p>
            {database && (
              <span className="text-[10px] font-mono text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-1.5 py-0.5 rounded">
                Trend {monthsCount}-Bulan
              </span>
            )}
          </div>

          <div className="flex items-baseline justify-between mt-1 gap-2">
            <p className="text-2xl md:text-3xl font-extrabold text-gray-900 dark:text-white font-mono tabular-nums">
              {formatIDR(netWorth)}
            </p>

            {/* Mini Sparkline in Net Worth Card */}
            {database && sparklinePoints.length > 0 && (
              <div className="shrink-0 w-[90px] h-[28px] relative opacity-90">
                <svg viewBox="0 0 90 28" className="w-full h-full overflow-visible">
                  <defs>
                    <linearGradient id="miniSparkGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path d={sparklineArea} fill="url(#miniSparkGradient)" />
                  <path
                    d={sparklinePath}
                    fill="none"
                    stroke="#4f46e5"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  {sparklinePoints.map((pt) => {
                    const isNodeActive = pt.key === activeMonth;
                    return (
                      <circle
                        key={pt.key}
                        cx={pt.x}
                        cy={pt.y}
                        r={isNodeActive ? '3.5' : '2'}
                        fill={isNodeActive ? '#4f46e5' : '#ffffff'}
                        stroke="#4f46e5"
                        strokeWidth={isNodeActive ? '2' : '1.5'}
                      />
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        </div>

        <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium mt-1">
          ▲ Saldo Bank & Kas Real-Time
        </p>
      </div>

      {/* Inflow Bulan Ini */}
      <div className="bg-white dark:bg-[#161e2e] p-5 rounded-2xl border border-gray-100 dark:border-[#1f293d] border-l-4 border-l-emerald-500 shadow-xs transition-colors">
        <p className="text-xs font-semibold text-gray-400 dark:text-gray-400 uppercase tracking-wider">
          Inflow Bulan Ini
        </p>
        <p className="text-2xl md:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1 font-mono tabular-nums">
          +{formatIDR(inflow)}
        </p>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
          {inflowNote}
        </p>
      </div>

      {/* Outflow Bulan Ini */}
      <div className="bg-white dark:bg-[#161e2e] p-5 rounded-2xl border border-gray-100 dark:border-[#1f293d] border-l-4 border-l-rose-500 shadow-xs transition-colors">
        <p className="text-xs font-semibold text-gray-400 dark:text-gray-400 uppercase tracking-wider">
          Outflow Bulan Ini
        </p>
        <p className="text-2xl md:text-3xl font-extrabold text-rose-500 dark:text-rose-400 mt-1 font-mono tabular-nums">
          -{formatIDR(outflow)}
        </p>
        <p
          className={`text-xs font-semibold mt-1 font-mono tabular-nums ${
            margin >= 0
              ? 'text-indigo-600 dark:text-indigo-400'
              : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {margin >= 0 ? `Sisa Margin: +${formatIDR(margin)}` : `Defisit Margin: ${formatIDR(margin)}`}
        </p>
      </div>
    </div>
  );
};
