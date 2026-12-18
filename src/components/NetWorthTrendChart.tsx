import React, { useState } from 'react';
import { MonthKey, MultiMonthDatabase } from '../types/financial';
import { getOrderedMonthKeys } from '../utils/monthUtils';
import { TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight, Compass } from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';

interface NetWorthTrendChartProps {
  database: MultiMonthDatabase;
  activeMonth: MonthKey;
  onSelectMonth: (month: MonthKey) => void;
}

export const NetWorthTrendChart: React.FC<NetWorthTrendChartProps> = ({
  database,
  activeMonth,
  onSelectMonth,
}) => {
  const { displayIDR } = usePrivacy();
  const [hoveredMonth, setHoveredMonth] = useState<MonthKey | null>(null);

  const months: MonthKey[] = getOrderedMonthKeys(database);
  const dataPoints = months.map((m) => ({
    key: m,
    label: database[m].label,
    shortLabel: database[m].shortLabel,
    netWorth: database[m].netWorth,
  }));

  const values = dataPoints.map((d) => d.netWorth);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const padding = (maxVal - minVal) * 0.25 || 200000;
  const yMin = minVal - padding;
  const yMax = maxVal + padding;
  const yRange = yMax - yMin;

  // SVG dimensions
  const svgWidth = 600;
  const svgHeight = 140;
  const padX = 60;
  const padY = 25;
  const plotWidth = svgWidth - padX * 2;
  const plotHeight = svgHeight - padY * 2;

  // Calculate coordinates for points
  const points = dataPoints.map((d, index) => {
    const x =
      dataPoints.length <= 1
        ? svgWidth / 2
        : padX + (index / (dataPoints.length - 1)) * plotWidth;
    const y = padY + plotHeight - ((d.netWorth - yMin) / yRange) * plotHeight;
    return { ...d, x, y, index };
  });

  // Smooth bezier curve generator
  const createSmoothPath = (pts: { x: number; y: number }[]) => {
    if (pts.length < 2) return '';
    let d = `M ${pts[0].x},${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx1 = p0.x + (p1.x - p0.x) / 2;
      const cy1 = p0.y;
      const cx2 = p0.x + (p1.x - p0.x) / 2;
      const cy2 = p1.y;
      d += ` C ${cx1},${cy1} ${cx2},${cy2} ${p1.x},${p1.y}`;
    }
    return d;
  };

  const linePath = createSmoothPath(points);
  const areaPath = `${linePath} L ${points[points.length - 1].x},${svgHeight - 10} L ${points[0].x},${svgHeight - 10} Z`;

  // Average net worth
  const avgNetWorth = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
  const avgY = padY + plotHeight - ((avgNetWorth - yMin) / yRange) * plotHeight;

  // Month-over-month deltas
  const deltas = dataPoints.map((d, i) => {
    if (i === 0) return { change: 0, pct: 0 };
    const prev = values[i - 1];
    const diff = d.netWorth - prev;
    return {
      change: diff,
      pct: (diff / prev) * 100,
    };
  });

  const peakDataPoint = dataPoints.reduce(
    (max, curr) => (curr.netWorth > max.netWorth ? curr : max),
    dataPoints[0]
  );
  const netChange = values[values.length - 1] - values[0];
  const netChangePct = values[0] ? ((netChange / values[0]) * 100).toFixed(1).replace('.', ',') : '0';

  const activeIndex = dataPoints.findIndex((d) => d.key === (hoveredMonth || activeMonth));
  const activePt = points[activeIndex >= 0 ? activeIndex : points.length - 1];
  const activeDelta = deltas[activeIndex >= 0 ? activeIndex : deltas.length - 1];

  return (
    <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl p-5 shadow-xs mb-6 transition-colors">
      {/* Header of Trend Chart */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
              <Compass className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Tren Pertumbuhan Aset Bersih (Net Worth)</span>
            </h2>
            <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              · {dataPoints.length} Bulan
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Historis akumulasi portofolio kas &amp; tabungan dari {dataPoints[0]?.label} hingga {dataPoints[dataPoints.length - 1]?.label}
          </p>
        </div>

        {/* Current Inspect Box */}
        <div className="flex items-center gap-3 bg-[#f8faf9] dark:bg-[#112623] px-3.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-[#1b3a36] text-xs self-start sm:self-auto font-mono">
          <div>
            <span className="text-slate-400 text-[10px] block">
              Posisi {activePt.shortLabel}:
            </span>
            <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {displayIDR(activePt.netWorth)}
            </span>
          </div>

          {activePt.index > 0 && (
            <div className="pl-3 border-l border-gray-200 dark:border-gray-800">
              <span className="text-gray-400 text-[10px] block">MoM Delta:</span>
              <span
                className={`font-bold inline-flex items-center gap-0.5 tabular-nums ${
                  activeDelta.change >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-500 dark:text-rose-400'
                }`}
              >
                {activeDelta.change >= 0 ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {activeDelta.change >= 0 ? '+' : ''}
                {displayIDR(activeDelta.change)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Interactive SVG Trend Line Chart */}
      <div className="relative w-full overflow-hidden">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto overflow-visible select-none"
        >
          <defs>
            {/* Area Gradient */}
            <linearGradient id="netWorthGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.28" />
              <stop offset="80%" stopColor="#14b8a6" stopOpacity="0.03" />
              <stop offset="100%" stopColor="#14b8a6" stopOpacity="0" />
            </linearGradient>

            {/* Line Glow Filter */}
            <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#14b8a6" floodOpacity="0.3" />
            </filter>
          </defs>

          {/* Average Reference Line */}
          <line
            x1={padX}
            y1={avgY}
            x2={svgWidth - padX}
            y2={avgY}
            stroke="#94a3b8"
            strokeDasharray="4 4"
            strokeWidth="1"
            className="opacity-40"
          />
          <text
            x={svgWidth - padX + 6}
            y={avgY + 3}
            fill="#94a3b8"
            fontSize="9"
            fontFamily="monospace"
            className="select-none opacity-60"
          >
            Rerata: {displayIDR(avgNetWorth)}
          </text>

          {/* Gradient Fill Under Curve */}
          <path d={areaPath} fill="url(#netWorthGradient)" />

          {/* The Main Net Worth Trend Line */}
          <path
            d={linePath}
            fill="none"
            stroke="#0d9488"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#glow)"
          />

          {/* Horizontal Reference Line at bottom */}
          <line
            x1={padX}
            y1={svgHeight - 10}
            x2={svgWidth - padX}
            y2={svgHeight - 10}
            stroke="#e2e8f0"
            strokeWidth="1"
            className="dark:stroke-gray-800"
          />

          {/* Interactive Data Nodes */}
          {points.map((pt) => {
            const isCurrentActive = pt.key === activeMonth;
            const isHovered = pt.key === hoveredMonth;

            return (
              <g
                key={pt.key}
                className="cursor-pointer group"
                onClick={() => onSelectMonth(pt.key)}
                onMouseEnter={() => setHoveredMonth(pt.key)}
                onMouseLeave={() => setHoveredMonth(null)}
              >
                {/* Vertical Guide dashed line */}
                <line
                  x1={pt.x}
                  y1={pt.y}
                  x2={pt.x}
                  y2={svgHeight - 10}
                  stroke={isCurrentActive ? '#14b8a6' : '#cbd5e1'}
                  strokeDasharray={isCurrentActive ? '2 2' : '3 3'}
                  strokeWidth={isCurrentActive ? '1.5' : '1'}
                  className="transition-all dark:stroke-[#234d47]"
                />

                {/* Outer halo circle for active/hover */}
                {(isCurrentActive || isHovered) && (
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="10"
                    fill="#14b8a6"
                    fillOpacity="0.2"
                  />
                )}

                {/* Outer dot */}
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isCurrentActive ? '6' : '4.5'}
                  fill={isCurrentActive ? '#0d9488' : '#ffffff'}
                  stroke="#0d9488"
                  strokeWidth={isCurrentActive ? '3' : '2.5'}
                  className="transition-all group-hover:scale-125 dark:fill-[#0d1f1d]"
                />

                {/* Floating Value Pill above node */}
                <g transform={`translate(${pt.x}, ${pt.y - 12})`}>
                  <rect
                    x="-42"
                    y="-18"
                    width="84"
                    height="18"
                    rx="4"
                    fill={isCurrentActive ? '#0b2422' : '#0f2926'}
                    className="opacity-90 dark:opacity-95"
                  />
                  <text
                    x="0"
                    y="-6"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="9.5"
                    fontWeight="bold"
                    fontFamily="monospace"
                    className="select-none"
                  >
                    {displayIDR(pt.netWorth)}
                  </text>
                </g>

                {/* Month label under horizontal line */}
                <text
                  x={pt.x}
                  y={svgHeight + 8}
                  textAnchor="middle"
                  fill={isCurrentActive ? '#0d9488' : '#64748b'}
                  fontSize="11"
                  fontWeight={isCurrentActive ? 'bold' : '500'}
                  className="transition-colors dark:fill-slate-300"
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Trajectory Insight Footer */}
      <div className="mt-5 pt-3 border-t border-slate-100 dark:border-[#173330] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
            <TrendingUp className="w-3.5 h-3.5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-semibold">Puncak Portofolio</p>
            <p className="font-bold text-slate-800 dark:text-slate-200 font-mono">
              {peakDataPoint.label} ({displayIDR(peakDataPoint.netWorth)})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400">
            <Compass className="w-3.5 h-3.5" />
          </div>
          <div>
            <p className="text-[10px] text-slate-400 uppercase font-semibold">Rerata Aset {dataPoints.length} Bulan</p>
            <p className="font-bold text-slate-800 dark:text-slate-200 font-mono">
              {displayIDR(avgNetWorth)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className={`p-1.5 rounded-lg ${netChange >= 0 ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400' : 'bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400'}`}>
            {netChange >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
          </div>
          <div>
            <p className="text-[10px] text-gray-400 uppercase font-semibold">Perubahan Bersih {dataPoints[0]?.shortLabel.slice(0, 3)}–{dataPoints[dataPoints.length - 1]?.shortLabel.slice(0, 3)}</p>
            <p className={`font-bold font-mono ${netChange >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500 dark:text-rose-400'}`}>
              {netChange >= 0 ? '+' : ''}{displayIDR(netChange)} ({netChange >= 0 ? '+' : ''}{netChangePct}%)
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
