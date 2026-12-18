import React, { useMemo, useState } from 'react';
import { MonthKey, MultiMonthDatabase } from '../types/financial';
import { getOrderedMonthKeys } from '../utils/monthUtils';
import { TrendingUp, ArrowUpRight, ArrowDownRight, Scale, BarChart2 } from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';

interface ConeyTrendBarChartProps {
  database: MultiMonthDatabase;
  activeMonth: MonthKey;
  onSelectMonth: (month: MonthKey) => void;
}

type ChartViewMode = 'comparison' | 'netflow';

export const ConeyTrendBarChart: React.FC<ConeyTrendBarChartProps> = ({
  database,
  activeMonth,
  onSelectMonth,
}) => {
  const { isPrivacyMode, displayIDR, displayCompactIDR, maskRupiahText } = usePrivacy();
  const [hoveredMonth, setHoveredMonth] = useState<MonthKey | null>(null);
  const [viewMode, setViewMode] = useState<ChartViewMode>('comparison');

  const months: MonthKey[] = useMemo(() => getOrderedMonthKeys(database), [database]);

  const monthRows = useMemo(() => {
    return months.map((mKey, index) => {
      const d = database[mKey];
      const net = d.inflow - d.outflow;
      const savingsRate = d.inflow > 0 ? (net / d.inflow) * 100 : null;
      const expenseRatio = d.inflow > 0 ? (d.outflow / d.inflow) * 100 : null;
      const prev = index > 0 ? database[months[index - 1]] : null;
      const prevNet = prev ? prev.inflow - prev.outflow : null;
      const netMomDelta = prevNet !== null ? net - prevNet : null;

      return {
        key: mKey,
        label: d.label,
        shortLabel: d.shortLabel,
        inflow: d.inflow,
        inflowNote: d.inflowNote,
        outflow: d.outflow,
        net,
        savingsRate,
        expenseRatio,
        netMomDelta,
      };
    });
  }, [database, months]);

  const maxComparisonVal = useMemo(() => {
    const allValues = monthRows.flatMap((r) => [r.inflow, r.outflow]);
    const rawMax = Math.max(...allValues, 1000000);
    return Math.ceil(rawMax / 1_000_000) * 1_000_000;
  }, [monthRows]);

  const maxAbsNetVal = useMemo(() => {
    const absNets = monthRows.map((r) => Math.abs(r.net));
    const rawMax = Math.max(...absNets, 500000);
    return Math.ceil(rawMax / 500_000) * 500_000;
  }, [monthRows]);

  const totals = useMemo(() => {
    const totalInflow = monthRows.reduce((s, r) => s + r.inflow, 0);
    const totalOutflow = monthRows.reduce((s, r) => s + r.outflow, 0);
    const totalNet = totalInflow - totalOutflow;
    const avgSavingsRate =
      totalInflow > 0 ? ((totalNet / totalInflow) * 100).toFixed(1).replace('.', ',') : '0,0';
    return {
      totalInflow,
      totalOutflow,
      totalNet,
      avgInflow: monthRows.length ? Math.round(totalInflow / monthRows.length) : 0,
      avgOutflow: monthRows.length ? Math.round(totalOutflow / monthRows.length) : 0,
      avgSavingsRate,
    };
  }, [monthRows]);

  const inspectedRow = useMemo(() => {
    const key = hoveredMonth || activeMonth;
    return monthRows.find((r) => r.key === key) || monthRows[monthRows.length - 1];
  }, [monthRows, hoveredMonth, activeMonth]);

  const yTicksComparison = [1, 0.75, 0.5, 0.25, 0].map((ratio) =>
    Math.round(maxComparisonVal * ratio)
  );

  // SVG overlay polyline coordinates (in percentages) for Net Margin on Comparison view
  const svgW = 500;
  const svgH = 180;
  const netOverlayPoints = useMemo(() => {
    if (monthRows.length === 0) return [];
    const minNet = Math.min(...monthRows.map((r) => r.net), 0);
    const maxNet = Math.max(...monthRows.map((r) => r.net), maxComparisonVal * 0.4);
    const range = maxNet - minNet || 1;
    return monthRows.map((r, i) => {
      const x = ((i + 0.5) / monthRows.length) * svgW;
      const normalized = (r.net - minNet) / range;
      const y = svgH - 18 - normalized * (svgH - 36);
      return { x, y, net: r.net, key: r.key };
    });
  }, [monthRows, maxComparisonVal]);

  const netLinePath = useMemo(() => {
    if (netOverlayPoints.length < 2) return '';
    return netOverlayPoints
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
      .join(' ');
  }, [netOverlayPoints]);

  return (
    <section
      aria-label="Visualisasi Cash Flow Pemasukan vs Pengeluaran"
      className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl p-5 shadow-xs mb-6 transition-colors"
    >
      {/* Header & View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>ANALISIS ARUS KAS BULANAN (PEMASUKAN VS PENGELUARAN)</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Komparasi realisasi inflow, outflow, margin bersih, dan rasio tabungan ({monthRows[0]?.shortLabel} –{' '}
            {monthRows[monthRows.length - 1]?.shortLabel})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Segmented Mode Control */}
          <div
            role="group"
            aria-label="Mode Grafik Cash Flow"
            className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-[#091816] rounded-xl text-xs"
          >
            <button
              type="button"
              onClick={() => setViewMode('comparison')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                viewMode === 'comparison'
                  ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 font-semibold shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>Inflow vs Outflow</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('netflow')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
                viewMode === 'netflow'
                  ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 font-semibold shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Surplus & Rasio</span>
            </button>
          </div>
        </div>
      </div>

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-gray-100 dark:border-[#173330] text-xs">
        {viewMode === 'comparison' ? (
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-emerald-500" />
              <span className="text-gray-600 dark:text-gray-300 font-medium">Pemasukan (Inflow)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-rose-500" />
              <span className="text-gray-600 dark:text-gray-300 font-medium">Pengeluaran (Outflow)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-4 h-0.5 bg-teal-500 inline-block" />
              <span className="text-gray-600 dark:text-gray-300 font-medium">Garis Tren Margin Bersih</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-emerald-500" />
              <span className="text-gray-600 dark:text-gray-300 font-medium">Surplus Kas (+)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-rose-500" />
              <span className="text-gray-600 dark:text-gray-300 font-medium">Defisit Kas (-)</span>
            </div>
          </div>
        )}

        <span className="text-[11px] font-mono text-gray-400 dark:text-gray-500">
          Klik bulan pada grafik untuk memeriksa rincian transaksi
        </span>
      </div>

      {/* Inspected Month Live Telemetry Strip */}
      {inspectedRow && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5 p-3.5 rounded-xl bg-gray-50/90 dark:bg-[#091816] border border-gray-100 dark:border-[#173330] text-xs">
          <div>
            <span className="text-[11px] text-gray-400 block">
              Pemasukan ({inspectedRow.shortLabel})
            </span>
            <span className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5 block">
              +{displayIDR(inspectedRow.inflow)}
            </span>
            <span className="text-[11px] text-gray-500 dark:text-gray-400 truncate block">
              {maskRupiahText(inspectedRow.inflowNote)}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-gray-400 block">
              Pengeluaran ({inspectedRow.shortLabel})
            </span>
            <span className="text-sm font-extrabold text-rose-500 dark:text-rose-400 font-mono tabular-nums mt-0.5 block">
              -{displayIDR(inspectedRow.outflow)}
            </span>
            <span className="text-[11px] text-gray-500 dark:text-gray-400 font-mono tabular-nums block">
              {inspectedRow.expenseRatio !== null
                ? `${inspectedRow.expenseRatio.toFixed(1).replace('.', ',')}% dari pemasukan`
                : 'Belum ada inflow'}
            </span>
          </div>

          <div>
            <span className="text-[11px] text-gray-400 block">Arus Kas Bersih</span>
            <span
              className={`text-sm font-extrabold font-mono tabular-nums mt-0.5 block ${
                inspectedRow.net >= 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-500 dark:text-rose-400'
              }`}
            >
              {inspectedRow.net >= 0 ? `+${displayIDR(inspectedRow.net)}` : displayIDR(inspectedRow.net)}
            </span>
            {inspectedRow.netMomDelta !== null ? (
              <span
                className={`inline-flex items-center gap-0.5 text-[11px] font-mono tabular-nums ${
                  inspectedRow.netMomDelta >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-500 dark:text-rose-400'
                }`}
              >
                {inspectedRow.netMomDelta >= 0 ? (
                  <ArrowUpRight className="w-3 h-3" />
                ) : (
                  <ArrowDownRight className="w-3 h-3" />
                )}
                {inspectedRow.netMomDelta >= 0 ? '+' : ''}
                {displayCompactIDR(inspectedRow.netMomDelta)} MoM
              </span>
            ) : (
              <span className="text-[11px] text-gray-400 block">Periode dasar</span>
            )}
          </div>

          <div>
            <span className="text-[11px] text-gray-400 block">Rasio Tabungan (Saving Rate)</span>
            <span
              className={`text-sm font-extrabold font-mono tabular-nums mt-0.5 block ${
                inspectedRow.savingsRate === null
                  ? 'text-gray-500 dark:text-gray-400'
                  : inspectedRow.savingsRate >= 0
                  ? 'text-teal-600 dark:text-teal-400'
                  : 'text-rose-500 dark:text-rose-400'
              }`}
            >
              {inspectedRow.savingsRate !== null
                ? `${inspectedRow.savingsRate.toFixed(1).replace('.', ',')}%`
                : 'N/A'}
            </span>
            <span className="text-[11px] text-gray-500 dark:text-gray-400 block">
              {inspectedRow.savingsRate === null
                ? 'Menunggu payroll masuk'
                : inspectedRow.savingsRate >= 20
                ? 'Ideal (≥ 20% target)'
                : inspectedRow.savingsRate >= 0
                ? 'Surplus tipis'
                : 'Pengeluaran melampaui inflow'}
            </span>
          </div>
        </div>
      )}

      {/* VIEW 1: Paired Inflow vs Outflow Bars + Net Margin Line Overlay */}
      {viewMode === 'comparison' ? (
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[540px]">
            <div className="flex gap-3">
              {/* Y-Axis Scale */}
              <div className="w-16 shrink-0 h-48 flex flex-col justify-between text-right pr-2 text-[10px] font-mono text-gray-400 dark:text-gray-500 tabular-nums select-none">
                {yTicksComparison.map((tick, i) => (
                  <span key={i} className="leading-none">
                    {isPrivacyMode ? 'Rp ••••' : tick === 0 ? 'Rp 0' : displayCompactIDR(tick)}
                  </span>
                ))}
              </div>

              {/* Plot Area */}
              <div className="flex-1 relative">
                {/* Gridlines */}
                <div className="absolute inset-x-0 top-0 h-48 flex flex-col justify-between pointer-events-none">
                  {yTicksComparison.map((_, i) => (
                    <div
                      key={i}
                      className={`w-full border-t ${
                        i === yTicksComparison.length - 1
                          ? 'border-gray-200 dark:border-gray-700'
                          : 'border-dashed border-gray-100 dark:border-gray-800/80'
                      }`}
                    />
                  ))}
                </div>

                {/* SVG Net Margin Trend Overlay */}
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  preserveAspectRatio="none"
                  className="absolute inset-x-0 top-0 w-full h-48 pointer-events-none z-10 overflow-visible"
                >
                  {netLinePath && (
                    <path
                      d={netLinePath}
                      fill="none"
                      stroke="#0d9488"
                      strokeWidth="2.5"
                      strokeDasharray="5 3"
                      strokeLinecap="round"
                      vectorEffect="non-scaling-stroke"
                      opacity="0.85"
                    />
                  )}
                  {netOverlayPoints.map((pt) => (
                    <circle
                      key={pt.key}
                      cx={pt.x}
                      cy={pt.y}
                      r={pt.key === activeMonth ? 5 : 3.5}
                      fill={pt.net >= 0 ? '#0d9488' : '#e11d48'}
                      stroke="#ffffff"
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>

                {/* Monthly Columns */}
                <div
                  className="relative grid gap-2 md:gap-4"
                  style={{
                    gridTemplateColumns: `repeat(${monthRows.length}, minmax(0, 1fr))`,
                  }}
                >
                  {monthRows.map((r) => {
                    const isActive = activeMonth === r.key;
                    const isHovered = hoveredMonth === r.key;
                    const inflowHeight =
                      r.inflow > 0 ? Math.max(4, Math.min(100, (r.inflow / maxComparisonVal) * 100)) : 0;
                    const outflowHeight =
                      r.outflow > 0 ? Math.max(4, Math.min(100, (r.outflow / maxComparisonVal) * 100)) : 0;

                    return (
                      <div
                        key={r.key}
                        onClick={() => onSelectMonth(r.key)}
                        onMouseEnter={() => setHoveredMonth(r.key)}
                        onMouseLeave={() => setHoveredMonth(null)}
                        className={`px-2 pt-0 pb-2.5 rounded-xl cursor-pointer transition-all flex flex-col justify-end ${
                          isActive
                            ? 'bg-teal-50/75 dark:bg-teal-950/35 ring-1 ring-teal-300 dark:ring-teal-700'
                            : isHovered
                            ? 'bg-gray-50 dark:bg-[#132926]'
                            : 'hover:bg-gray-50/60 dark:hover:bg-[#102220]'
                        }`}
                      >
                        {/* Bars (h-48 matches gridlines) */}
                        <div className="h-48 flex items-end justify-center gap-2 md:gap-3 px-1 relative z-0">
                          {/* Inflow Bar */}
                          <div className="flex-1 flex flex-col items-center h-full justify-end group max-w-[30px]">
                            <div
                              className="w-full bg-emerald-500 hover:bg-emerald-400 rounded-t-md transition-all duration-300 relative"
                              style={{ height: `${inflowHeight}%` }}
                            >
                              {inflowHeight > 0 && (
                                <div className="opacity-0 group-hover:opacity-100 absolute -top-7 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] font-mono px-1.5 py-0.5 rounded whitespace-nowrap z-20 pointer-events-none transition-opacity">
                                  +{displayIDR(r.inflow)}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Outflow Bar */}
                          <div className="flex-1 flex flex-col items-center h-full justify-end group max-w-[30px]">
                            <div
                              className="w-full bg-rose-500 hover:bg-rose-400 rounded-t-md transition-all duration-300 relative"
                              style={{ height: `${outflowHeight}%` }}
                            >
                              {outflowHeight > 0 && (
                                <div className="opacity-0 group-hover:opacity-100 absolute -top-7 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] font-mono px-1.5 py-0.5 rounded whitespace-nowrap z-20 pointer-events-none transition-opacity">
                                  -{displayIDR(r.outflow)}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Month Label & Metrics */}
                        <div className="mt-2.5 text-center space-y-0.5">
                          <p
                            className={`text-xs font-bold ${
                              isActive
                                ? 'text-teal-600 dark:text-teal-400'
                                : 'text-gray-800 dark:text-gray-200'
                            }`}
                          >
                            {r.shortLabel}
                          </p>
                          <p className="text-[10px] font-mono text-gray-500 dark:text-gray-400 tabular-nums">
                            {displayCompactIDR(r.inflow)} / {displayCompactIDR(r.outflow)}
                          </p>
                          <p
                            className={`text-[11px] font-mono font-bold tabular-nums ${
                              r.net >= 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-500 dark:text-rose-400'
                            }`}
                          >
                            {r.net >= 0 ? `+${displayCompactIDR(r.net)}` : displayCompactIDR(r.net)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* VIEW 2: Diverging Net Surplus/Deficit + Savings Rate Chart */
        <div className="overflow-x-auto pb-2">
          <div className="min-w-[540px]">
            <div className="flex gap-3">
              {/* Y-Axis Diverging Scale */}
              <div className="w-16 shrink-0 h-52 flex flex-col justify-between text-right pr-2 text-[10px] font-mono text-gray-400 dark:text-gray-500 tabular-nums select-none">
                <span>+{displayCompactIDR(maxAbsNetVal)}</span>
                <span>+{displayCompactIDR(Math.round(maxAbsNetVal / 2))}</span>
                <span className="font-bold text-gray-600 dark:text-gray-300">
                  {isPrivacyMode ? 'Rp ••••' : 'Rp 0'}
                </span>
                <span>-{displayCompactIDR(Math.round(maxAbsNetVal / 2))}</span>
                <span>-{displayCompactIDR(maxAbsNetVal)}</span>
              </div>

              {/* Diverging Bars Plot */}
              <div className="flex-1 relative">
                {/* Zero baseline + guides */}
                <div className="absolute inset-x-0 top-0 h-52 flex flex-col justify-between pointer-events-none">
                  <div className="border-t border-dashed border-gray-100 dark:border-gray-800/80" />
                  <div className="border-t border-dashed border-gray-100 dark:border-gray-800/80" />
                  <div className="border-t-2 border-gray-300 dark:border-gray-600" />
                  <div className="border-t border-dashed border-gray-100 dark:border-gray-800/80" />
                  <div className="border-t border-dashed border-gray-100 dark:border-gray-800/80" />
                </div>

                <div
                  className="relative grid gap-2 md:gap-4"
                  style={{
                    gridTemplateColumns: `repeat(${monthRows.length}, minmax(0, 1fr))`,
                  }}
                >
                  {monthRows.map((r) => {
                    const isActive = activeMonth === r.key;
                    const isPositive = r.net >= 0;
                    const barPct = Math.max(6, Math.min(100, (Math.abs(r.net) / maxAbsNetVal) * 100));

                    return (
                      <div
                        key={r.key}
                        onClick={() => onSelectMonth(r.key)}
                        onMouseEnter={() => setHoveredMonth(r.key)}
                        onMouseLeave={() => setHoveredMonth(null)}
                        className={`px-2 pb-2.5 rounded-xl cursor-pointer transition-all ${
                          isActive
                            ? 'bg-teal-50/75 dark:bg-teal-950/35 ring-1 ring-teal-300 dark:ring-teal-700'
                            : 'hover:bg-gray-50/60 dark:hover:bg-[#102220]'
                        }`}
                      >
                        <div className="h-52 flex flex-col items-center justify-center">
                          {/* Top Positive Half */}
                          <div className="h-1/2 w-full flex items-end justify-center">
                            {isPositive && (
                              <div
                                className="w-10 bg-emerald-500 hover:bg-emerald-400 rounded-t-md transition-all duration-300 flex items-start justify-center pt-1"
                                style={{ height: `${barPct}%` }}
                              />
                            )}
                          </div>
                          {/* Bottom Negative Half */}
                          <div className="h-1/2 w-full flex items-start justify-center">
                            {!isPositive && (
                              <div
                                className="w-10 bg-rose-500 hover:bg-rose-400 rounded-b-md transition-all duration-300"
                                style={{ height: `${barPct}%` }}
                              />
                            )}
                          </div>
                        </div>

                        <div className="mt-2.5 text-center space-y-0.5">
                          <p
                            className={`text-xs font-bold ${
                              isActive
                                ? 'text-teal-600 dark:text-teal-400'
                                : 'text-gray-800 dark:text-gray-200'
                            }`}
                          >
                            {r.shortLabel}
                          </p>
                          <p
                            className={`text-[11px] font-mono font-bold tabular-nums ${
                              isPositive
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-500 dark:text-rose-400'
                            }`}
                          >
                            {isPositive ? `+${displayIDR(r.net)}` : displayIDR(r.net)}
                          </p>
                          <p className="text-[10px] font-mono text-gray-500 dark:text-gray-400 tabular-nums">
                            {r.savingsRate !== null
                              ? `Saving: ${r.savingsRate.toFixed(1).replace('.', ',')}%`
                              : 'Menunggu inflow'}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Month Executive Cashflow Summary Footer */}
      <div className="mt-4 pt-3 border-t border-gray-100 dark:border-gray-800 grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs font-mono">
        <div>
          <span className="text-[10px] font-sans uppercase font-semibold text-gray-400 block">
            Total Pemasukan ({monthRows.length} Bln)
          </span>
          <span className="text-emerald-600 dark:text-emerald-400 font-bold tabular-nums">
            +{displayIDR(totals.totalInflow)}
          </span>
        </div>

        <div>
          <span className="text-[10px] font-sans uppercase font-semibold text-gray-400 block">
            Total Pengeluaran ({monthRows.length} Bln)
          </span>
          <span className="text-rose-500 dark:text-rose-400 font-bold tabular-nums">
            -{displayIDR(totals.totalOutflow)}
          </span>
        </div>

        <div>
          <span className="text-[10px] font-sans uppercase font-semibold text-gray-400 block">
            Akumulasi Surplus Bersih
          </span>
          <span
            className={`font-bold tabular-nums ${
              totals.totalNet >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-500 dark:text-rose-400'
            }`}
          >
            {totals.totalNet >= 0 ? `+${displayIDR(totals.totalNet)}` : displayIDR(totals.totalNet)}
          </span>
        </div>

        <div>
          <span className="text-[10px] font-sans uppercase font-semibold text-gray-400 block">
            Rerata Outflow & Saving Rate
          </span>
          <span className="text-gray-800 dark:text-gray-200 font-bold tabular-nums">
            {displayCompactIDR(totals.avgOutflow)}/bln · {totals.avgSavingsRate}%
          </span>
        </div>
      </div>
    </section>
  );
};
