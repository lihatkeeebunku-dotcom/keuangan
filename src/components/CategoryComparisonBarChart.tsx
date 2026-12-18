import React, { useMemo, useState } from 'react';
import { MonthKey, MultiMonthDatabase } from '../types/financial';
import { buildCategoryComparisonMatrix } from '../utils/categoryComparison';
import { getMonthColorStyle, getMonthShortCode, getOrderedMonthKeys } from '../utils/monthUtils';
import { BarChart3, TrendingUp, TrendingDown, Award } from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';

interface CategoryComparisonBarChartProps {
  database: MultiMonthDatabase;
  activeMonth: MonthKey;
  onSelectMonth: (month: MonthKey) => void;
}

export const CategoryComparisonBarChart: React.FC<CategoryComparisonBarChartProps> = ({
  database,
  activeMonth,
  onSelectMonth,
}) => {
  const { isPrivacyMode, displayIDR, displayCompactIDR } = usePrivacy();
  const [rangeMode, setRangeMode] = useState<'all' | 'recent3'>('all');
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [inspectedCatId, setInspectedCatId] = useState<string | null>(null);
  const [hoveredBar, setHoveredBar] = useState<{ catId: string; month: MonthKey } | null>(null);

  const allAvailableMonths: MonthKey[] = useMemo(
    () => getOrderedMonthKeys(database),
    [database]
  );

  const monthConfigMap = useMemo(() => {
    const map: Record<string, { bg: string; hex: string; short: string }> = {};
    allAvailableMonths.forEach((mKey, idx) => {
      const style = getMonthColorStyle(idx, mKey);
      map[mKey] = {
        ...style,
        short: getMonthShortCode(mKey, database[mKey]),
      };
    });
    return map;
  }, [allAvailableMonths, database]);

  const visibleMonths: MonthKey[] = useMemo(() => {
    if (rangeMode === 'recent3' && allAvailableMonths.length > 3) {
      const sliced = allAvailableMonths.slice(-3);
      if (!sliced.includes(activeMonth)) {
        return allAvailableMonths;
      }
      return sliced;
    }
    return allAvailableMonths;
  }, [allAvailableMonths, rangeMode, activeMonth]);

  const allRows = useMemo(() => {
    const matrix = buildCategoryComparisonMatrix(database, visibleMonths, activeMonth);
    return matrix.sort((a, b) => b.totalAcrossMonths - a.totalAcrossMonths);
  }, [database, visibleMonths, activeMonth]);

  const displayedRows = useMemo(
    () => (showAllCategories ? allRows : allRows.slice(0, 6)),
    [allRows, showAllCategories]
  );

  const maxBarValue = useMemo(() => {
    let maxVal = 0;
    for (const row of displayedRows) {
      for (const m of visibleMonths) {
        if ((row.valuesByMonth[m] || 0) > maxVal) {
          maxVal = row.valuesByMonth[m] || 0;
        }
      }
    }
    return maxVal > 0 ? Math.ceil(maxVal / 250000) * 250000 : 1000000;
  }, [displayedRows, visibleMonths]);

  const activeCategory = useMemo(() => {
    const targetId = hoveredBar?.catId || inspectedCatId;
    return (
      displayedRows.find((r) => r.id === targetId) ||
      displayedRows[0] ||
      null
    );
  }, [displayedRows, hoveredBar, inspectedCatId]);

  const insights = useMemo(() => {
    if (allRows.length === 0) {
      return { topCumulative: null, highestIncrease: null, highestDecrease: null };
    }
    const topCumulative = allRows[0];

    const withIncrease = [...allRows].filter((r) => r.momDelta > 0).sort((a, b) => b.momDelta - a.momDelta);
    const withDecrease = [...allRows].filter((r) => r.momDelta < 0).sort((a, b) => a.momDelta - b.momDelta);

    return {
      topCumulative,
      highestIncrease: withIncrease[0] || null,
      highestDecrease: withDecrease[0] || null,
    };
  }, [allRows]);

  const yAxisTicks = [1, 0.75, 0.5, 0.25, 0].map((ratio) => Math.round(maxBarValue * ratio));
  const activeIdxInVisible = visibleMonths.indexOf(activeMonth);
  const prevMonthKey = activeIdxInVisible > 0 ? visibleMonths[activeIdxInVisible - 1] : null;

  return (
    <section
      aria-label="Perbandingan Pengeluaran per Kategori Antar Bulan"
      className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl p-5 shadow-xs mb-6 transition-colors"
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>PERBANDINGAN PENGELUARAN PER KATEGORI ANTAR BULAN</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Komparasi nominal tiap pos pengeluaran ({database[visibleMonths[0]]?.shortLabel} –{' '}
            {database[visibleMonths[visibleMonths.length - 1]]?.shortLabel}) · Klik batang atau kategori untuk rincian
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Range Toggle */}
          <div className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-[#091816] rounded-xl text-xs">
            <button
              type="button"
              onClick={() => setRangeMode('all')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                rangeMode === 'all'
                  ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 font-semibold shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              Semua ({allAvailableMonths.length} Bln)
            </button>
            <button
              type="button"
              onClick={() => setRangeMode('recent3')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                rangeMode === 'recent3'
                  ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 font-semibold shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              3 Bln Terakhir
            </button>
          </div>

          {/* Top 6 vs All Toggle */}
          {allRows.length > 6 && (
            <div className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-[#091816] rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setShowAllCategories(false)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  !showAllCategories
                    ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 font-semibold shadow-xs'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                Top 6 Pos
              </button>
              <button
                type="button"
                onClick={() => setShowAllCategories(true)}
                className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                  showAllCategories
                    ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 font-semibold shadow-xs'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                Semua ({allRows.length})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Month Color Legend (Clickable to switch activeMonth) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-4 border-b border-gray-100 dark:border-[#173330] text-xs">
        <div className="flex flex-wrap items-center gap-3">
          {visibleMonths.map((mKey) => {
            const conf = monthConfigMap[mKey] || { bg: 'bg-teal-500', hex: '#14b8a6', short: mKey };
            const isActive = activeMonth === mKey;
            return (
              <button
                key={mKey}
                type="button"
                onClick={() => onSelectMonth(mKey)}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg transition-colors ${
                  isActive
                    ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 font-bold'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-xs ${conf.bg}`} />
                <span>{database[mKey].shortLabel}</span>
              </button>
            );
          })}
        </div>

        <span className="text-[11px] text-gray-400 dark:text-gray-500 font-mono">
          Skala sumbu Y: {isPrivacyMode ? 'Rp ••••' : `0 – ${displayCompactIDR(maxBarValue)}`}
        </span>
      </div>

      {/* Grouped Vertical Bar Chart */}
      <div className="overflow-x-auto pb-2">
        <div className="min-w-[640px]">
          <div className="flex gap-3">
            {/* Y-Axis Labels */}
            <div className="w-16 shrink-0 h-56 flex flex-col justify-between text-right pr-2 text-[10px] font-mono text-gray-400 dark:text-gray-500 tabular-nums select-none">
              {yAxisTicks.map((tick, i) => (
                <span key={i} className="leading-none">
                  {isPrivacyMode ? 'Rp ••••' : tick === 0 ? 'Rp 0' : displayCompactIDR(tick)}
                </span>
              ))}
            </div>

            {/* Chart Area + Gridlines */}
            <div className="flex-1 relative">
              {/* Horizontal Reference Lines */}
              <div className="absolute inset-0 h-56 flex flex-col justify-between pointer-events-none">
                {yAxisTicks.map((_, i) => (
                  <div
                    key={i}
                    className={`w-full border-t ${
                      i === yAxisTicks.length - 1
                        ? 'border-gray-200 dark:border-gray-700'
                        : 'border-dashed border-gray-100 dark:border-gray-800/80'
                    }`}
                  />
                ))}
              </div>

              {/* Category Groups */}
              <div
                className="relative grid gap-2 md:gap-3"
                style={{
                  gridTemplateColumns: `repeat(${displayedRows.length}, minmax(0, 1fr))`,
                }}
              >
                {displayedRows.map((row) => {
                  const isRowFocused = activeCategory?.id === row.id;

                  return (
                    <div
                      key={row.id}
                      onClick={() => setInspectedCatId(row.id)}
                      className={`group cursor-pointer rounded-xl px-1.5 pb-2 transition-colors ${
                        isRowFocused
                          ? 'bg-gray-50/90 dark:bg-slate-800/40'
                          : 'hover:bg-gray-50/50 dark:hover:bg-slate-800/20'
                      }`}
                    >
                      {/* Bars Plot (h-56 matches Y axis) */}
                      <div className="h-56 flex items-end justify-center gap-1 sm:gap-1.5 px-1">
                        {visibleMonths.map((mKey) => {
                          const val = row.valuesByMonth[mKey] || 0;
                          const heightPct = val > 0 ? Math.max(3, (val / maxBarValue) * 100) : 0;
                          const conf = monthConfigMap[mKey] || { bg: 'bg-teal-500', hex: '#14b8a6', short: mKey };
                          const isMonthActive = activeMonth === mKey;
                          const isHovered =
                            hoveredBar?.catId === row.id && hoveredBar?.month === mKey;

                          return (
                            <div
                              key={mKey}
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectedCatId(row.id);
                                onSelectMonth(mKey);
                              }}
                              onMouseEnter={() => setHoveredBar({ catId: row.id, month: mKey })}
                              onMouseLeave={() => setHoveredBar(null)}
                              className="flex-1 h-full flex flex-col justify-end items-center relative max-w-[18px]"
                            >
                              {val > 0 ? (
                                <div
                                  className={`w-full rounded-t-sm transition-all duration-300 relative ${conf.bg} ${
                                    isMonthActive
                                      ? 'opacity-100 ring-2 ring-teal-500/40 dark:ring-teal-400/50'
                                      : isHovered
                                      ? 'opacity-95 scale-y-[1.02]'
                                      : 'opacity-75 hover:opacity-95'
                                  }`}
                                  style={{ height: `${heightPct}%` }}
                                >
                                  {isHovered && (
                                    <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] font-mono px-2 py-0.5 rounded whitespace-nowrap z-20 pointer-events-none shadow-md">
                                      {conf.short}: {displayIDR(val)}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="w-full h-[2px] bg-gray-200 dark:bg-gray-800 rounded-full opacity-60" />
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Category X-Axis Label */}
                      <div className="mt-2.5 text-center px-0.5">
                        <div className="flex items-center justify-center gap-1">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: row.color }}
                          />
                          <p
                            className={`text-[11px] font-semibold truncate ${
                              isRowFocused
                                ? 'text-teal-600 dark:text-teal-400'
                                : 'text-gray-700 dark:text-gray-300'
                            }`}
                            title={row.label}
                          >
                            {row.shortLabel}
                          </p>
                        </div>
                        <p className="text-[10px] font-mono text-gray-400 dark:text-gray-500 tabular-nums mt-0.5">
                          {displayCompactIDR(row.activeMonthValue)}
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

      {/* Selected Category Monthly Breakdown Strip */}
      {activeCategory && (
        <div className="mt-4 p-3.5 rounded-xl bg-gray-50/80 dark:bg-[#091816] border border-gray-100 dark:border-[#173330]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-gray-200/70 dark:border-gray-800">
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: activeCategory.color }}
              />
              <span className="text-xs font-bold text-gray-900 dark:text-white">
                Rincian Tren: {activeCategory.label}
              </span>
            </div>

            {prevMonthKey && (
              <div className="text-xs font-mono tabular-nums">
                <span className="text-gray-500 dark:text-gray-400 mr-1.5">
                  Selisih {(monthConfigMap[activeMonth]?.short || activeMonth)} vs {(monthConfigMap[prevMonthKey]?.short || prevMonthKey)}:
                </span>
                <span
                  className={`font-bold ${
                    activeCategory.momDelta > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : activeCategory.momDelta < 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {activeCategory.momDelta > 0
                    ? `+${displayIDR(activeCategory.momDelta)} (Naik)`
                    : activeCategory.momDelta < 0
                    ? `${displayIDR(activeCategory.momDelta)} (Hemat)`
                    : isPrivacyMode
                    ? 'Stabil (Rp ••••••)'
                    : 'Stabil (Rp 0)'}
                </span>
              </div>
            )}
          </div>

          <div
            className="grid gap-2 text-xs font-mono tabular-nums"
            style={{
              gridTemplateColumns: `repeat(${visibleMonths.length}, minmax(0, 1fr))`,
            }}
          >
            {visibleMonths.map((mKey) => {
              const val = activeCategory.valuesByMonth[mKey] || 0;
              const isCurrent = mKey === activeMonth;
              return (
                <button
                  key={mKey}
                  type="button"
                  onClick={() => onSelectMonth(mKey)}
                  className={`text-left p-2 rounded-lg transition-colors ${
                    isCurrent
                      ? 'bg-white dark:bg-[#122b27] border border-teal-200 dark:border-teal-800 shadow-2xs'
                      : 'hover:bg-white/70 dark:hover:bg-[#102220]'
                  }`}
                >
                  <span className="text-[10px] text-gray-400 block font-sans">
                    {database[mKey].shortLabel}
                  </span>
                  <span
                    className={`font-bold text-xs ${
                      val === 0
                        ? 'text-gray-400 dark:text-gray-600'
                        : isCurrent
                        ? 'text-teal-600 dark:text-teal-400'
                        : 'text-gray-800 dark:text-gray-200'
                    }`}
                  >
                    {isPrivacyMode
                      ? 'Rp ••••••'
                      : val === 0
                      ? 'Rp 0'
                      : displayIDR(val)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3-Metric Category Trend Summary Footer */}
      <div className="mt-4 pt-3 border-t border-gray-100 dark:border-[#173330] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400">
            <Award className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] text-gray-400 uppercase font-semibold">
              Pos Terbesar ({visibleMonths.length} Bln)
            </p>
            <p className="font-bold text-gray-800 dark:text-gray-200 font-mono truncate">
              {insights.topCumulative
                ? `${insights.topCumulative.shortLabel} (${displayCompactIDR(insights.topCumulative.totalAcrossMonths)})`
                : '-'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-500 dark:text-rose-400">
            <TrendingUp className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] text-gray-400 uppercase font-semibold">
              Kenaikan Terbesar ({database[activeMonth].shortLabel})
            </p>
            <p className="font-bold text-rose-600 dark:text-rose-400 font-mono truncate">
              {insights.highestIncrease
                ? `${insights.highestIncrease.shortLabel} (+${displayCompactIDR(insights.highestIncrease.momDelta)})`
                : 'Tidak ada kenaikan'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400">
            <TrendingDown className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] text-gray-400 uppercase font-semibold">
              Penghematan Terbesar ({database[activeMonth].shortLabel})
            </p>
            <p className="font-bold text-emerald-600 dark:text-emerald-400 font-mono truncate">
              {insights.highestDecrease
                ? `${insights.highestDecrease.shortLabel} (${displayCompactIDR(insights.highestDecrease.momDelta)})`
                : 'Tidak ada penurunan'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
