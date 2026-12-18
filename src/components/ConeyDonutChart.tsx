import React, { useMemo, useState } from 'react';
import { MonthCategory } from '../types/financial';
import { resolveDistinctCategoryColors } from '../utils/autoCategorizer';
import { AlertTriangle, Check, Pencil, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';

interface ConeyDonutChartProps {
  categories: MonthCategory[];
  totalOutflow: number;
  selectedCategoryName: string | null;
  customCategoryNames?: string[];
  onSelectCategory: (categoryName: string | null) => void;
  onUpdateCategoryBudget?: (categoryName: string, newBudget: number) => void;
  onOpenAddCategory?: () => void;
  onDeleteCustomCategory?: (categoryName: string) => void;
}

export const ConeyDonutChart: React.FC<ConeyDonutChartProps> = ({
  categories,
  totalOutflow,
  selectedCategoryName,
  customCategoryNames = [],
  onSelectCategory,
  onUpdateCategoryBudget,
  onOpenAddCategory,
  onDeleteCustomCategory,
}) => {
  const { displayIDR, maskRupiahText } = usePrivacy();
  const [hoveredName, setHoveredName] = useState<string | null>(null);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [editingBudgetCat, setEditingBudgetCat] = useState<string | null>(null);
  const [budgetInputStr, setBudgetInputStr] = useState('');

  const customNameSet = useMemo(
    () => new Set(customCategoryNames.map((n) => n.trim().toLowerCase())),
    [customCategoryNames]
  );

  const distinctColorMap = useMemo(
    () => resolveDistinctCategoryColors(categories),
    [categories]
  );

  // Budget status summary
  const budgetAlerts = useMemo(() => {
    const overLimit: { name: string; pct: number }[] = [];
    const nearLimit: { name: string; pct: number }[] = [];
    let totalBudgeted = 0;
    let totalSpentWithBudget = 0;

    for (const c of categories) {
      if (c.budget && c.budget > 0) {
        totalBudgeted += c.budget;
        totalSpentWithBudget += c.val;
        const ratio = (c.val / c.budget) * 100;
        if (ratio >= 100) {
          overLimit.push({ name: c.name, pct: Math.round(ratio) });
        } else if (ratio >= 80) {
          nearLimit.push({ name: c.name, pct: Math.round(ratio) });
        }
      }
    }

    return { overLimit, nearLimit, totalBudgeted, totalSpentWithBudget };
  }, [categories]);

  // SVG Donut calculation
  const size = 180;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  let accumulatedPercent = 0;
  const segments = categories.map((cat) => {
    const pctNumber = totalOutflow > 0 ? (cat.val / totalOutflow) * 100 : 0;
    const strokeDasharray = `${(pctNumber / 100) * circumference} ${circumference}`;
    const strokeDashoffset = -((accumulatedPercent / 100) * circumference);
    accumulatedPercent += pctNumber;

    return {
      ...cat,
      resolvedColor: distinctColorMap.get(cat.name) || cat.color,
      pctNumber,
      strokeDasharray,
      strokeDashoffset,
    };
  });

  const activeCategory = categories.find(
    (c) => c.name === (hoveredName || selectedCategoryName)
  );

  const toggleExpand = (catName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedCategories((prev) => ({
      ...prev,
      [catName]: !prev[catName],
    }));
  };

  const openBudgetEditor = (cat: MonthCategory, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingBudgetCat(cat.name);
    setBudgetInputStr(
      cat.budget && cat.budget > 0
        ? new Intl.NumberFormat('id-ID').format(cat.budget)
        : ''
    );
  };

  const saveBudgetEdit = (catName: string, e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onUpdateCategoryBudget) return;
    const numeric = Number(budgetInputStr.replace(/[^0-9]/g, '')) || 0;
    onUpdateCategoryBudget(catName, numeric);
    setEditingBudgetCat(null);
  };

  return (
    <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl p-6 shadow-xs transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h2 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
            REKAPITULASI KATEGORI & ANGGARAN
          </h2>
          <p className="text-xs text-gray-400 dark:text-gray-500 font-mono mt-0.5">
            Total Outflow: {displayIDR(totalOutflow)}
          </p>
        </div>
        {onOpenAddCategory && (
          <button
            type="button"
            onClick={onOpenAddCategory}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200/80 dark:border-teal-800/70 px-2.5 py-1 rounded-lg transition-colors shrink-0"
            title="Tambah kategori pengeluaran manual (deteksi otomatis tetap aktif)"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Kategori Manual</span>
          </button>
        )}
      </div>

      {/* Budget Alert Banner */}
      {(budgetAlerts.overLimit.length > 0 || budgetAlerts.nearLimit.length > 0) && (
        <div
          className={`mb-4 p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
            budgetAlerts.overLimit.length > 0
              ? 'bg-rose-50/90 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-900/60 dark:text-rose-200'
              : 'bg-amber-50/90 border-amber-200 text-amber-800 dark:bg-amber-950/40 dark:border-amber-900/60 dark:text-amber-200'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-relaxed">
            {budgetAlerts.overLimit.length > 0 && (
              <p className="font-semibold">
                Melebihi Limit:{' '}
                {budgetAlerts.overLimit.map((x) => `${x.name} (${x.pct}%)`).join(', ')}
              </p>
            )}
            {budgetAlerts.nearLimit.length > 0 && (
              <p className="font-medium">
                Mendekati Limit (≥80%):{' '}
                {budgetAlerts.nearLimit.map((x) => `${x.name} (${x.pct}%)`).join(', ')}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Overall Budget Progress Strip */}
      {budgetAlerts.totalBudgeted > 0 && (
        <div className="mb-4 px-3 py-2 rounded-xl bg-gray-50 dark:bg-[#0a1816] border border-gray-100 dark:border-[#173330] text-[11px]">
          <div className="flex justify-between items-center mb-1">
            <span className="text-gray-500 dark:text-gray-400 font-medium flex items-center gap-1">
              <SlidersHorizontal className="w-3 h-3 text-teal-600 dark:text-teal-400" />
              Serapan Anggaran Bulanan
            </span>
            <span className="font-mono font-bold text-gray-800 dark:text-gray-200 tabular-nums">
              {displayIDR(budgetAlerts.totalSpentWithBudget)} / {displayIDR(budgetAlerts.totalBudgeted)}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                budgetAlerts.totalSpentWithBudget >= budgetAlerts.totalBudgeted
                  ? 'bg-rose-500'
                  : budgetAlerts.totalSpentWithBudget / budgetAlerts.totalBudgeted >= 0.8
                  ? 'bg-amber-500'
                  : 'bg-emerald-500'
              }`}
              style={{
                width: `${Math.min(
                  100,
                  Math.round((budgetAlerts.totalSpentWithBudget / budgetAlerts.totalBudgeted) * 100)
                )}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Donut + Category Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* SVG Donut */}
        <div className="lg:col-span-4 flex justify-center">
          <div className="relative w-44 h-44 mx-auto flex items-center justify-center">
        <svg
          className="w-full h-full -rotate-90 transform"
          viewBox={`0 0 ${size} ${size}`}
        >
          {/* Base background track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            stroke="#f3f4f6"
            strokeWidth={strokeWidth}
            className="dark:stroke-[#152a27]"
          />

          {/* Slices */}
          {segments.map((seg) => {
            const isHovered = hoveredName === seg.name;
            const isSelected = selectedCategoryName === seg.name;
            const opacity =
              (hoveredName && !isHovered) || (selectedCategoryName && !isSelected)
                ? '0.35'
                : '1';

            return (
              <circle
                key={seg.name}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="transparent"
                stroke={seg.resolvedColor}
                strokeWidth={isHovered || isSelected ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={seg.strokeDasharray}
                strokeDashoffset={seg.strokeDashoffset}
                strokeLinecap="butt"
                style={{
                  opacity,
                  transition: 'all 0.2s cubic-bezier(0.16, 1, 0.3, 1)',
                  cursor: 'pointer',
                }}
                onMouseEnter={() => setHoveredName(seg.name)}
                onMouseLeave={() => setHoveredName(null)}
                onClick={() =>
                  onSelectCategory(seg.name === selectedCategoryName ? null : seg.name)
                }
              />
            );
          })}
        </svg>

        {/* Center Text Indicator */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
          {activeCategory ? (
            <>
              <span className="text-[11px] font-medium text-gray-500 dark:text-gray-400 truncate max-w-[110px]">
                {activeCategory.name}
              </span>
              <span className="text-sm font-bold text-gray-900 dark:text-white font-mono tabular-nums">
                {activeCategory.pct}
              </span>
              <span className="text-[10px] text-gray-400 font-mono">
                {displayIDR(activeCategory.val)}
              </span>
            </>
          ) : (
            <>
              <span className="text-[10px] text-gray-400 uppercase font-semibold">
                Outflow
              </span>
              <span className="text-sm font-extrabold text-gray-900 dark:text-white font-mono tabular-nums">
                {displayIDR(totalOutflow)}
              </span>
              <span className="text-[10px] text-gray-400">
                {categories.length} Pos
              </span>
            </>
          )}
        </div>
          </div>
        </div>

        {/* Expandable Category List with Budget Progress & Inline Limit Edit */}
        <div className="lg:col-span-8 space-y-2 text-xs max-h-[420px] overflow-y-auto pr-1">
        {categories.length === 0 ? (
          <p className="text-center text-gray-400 py-4">
            Belum ada pengeluaran di periode ini.
          </p>
        ) : (
          categories.map((c) => {
            const isSelected = selectedCategoryName === c.name;
            const isHovered = hoveredName === c.name;
            const isExpanded = !!expandedCategories[c.name];
            const hasItems = c.items && c.items.length > 0;
            const isEditingBudget = editingBudgetCat === c.name;

            const hasBudget = typeof c.budget === 'number' && c.budget > 0;
            const budgetPct = hasBudget ? Math.round((c.val / c.budget!) * 100) : 0;
            const isOverBudget = hasBudget && c.val >= c.budget!;
            const isNearBudget = hasBudget && !isOverBudget && budgetPct >= 80;
            const diffBudget = hasBudget ? c.budget! - c.val : 0;

            return (
              <div
                key={c.name}
                className={`rounded-xl border transition-all duration-200 overflow-hidden ${
                  isSelected
                    ? 'bg-teal-50/80 border-teal-200 dark:bg-teal-950/40 dark:border-teal-800 shadow-xs'
                    : isOverBudget
                    ? 'bg-rose-50/40 border-rose-200/80 dark:bg-rose-950/20 dark:border-rose-900/50'
                    : isHovered
                    ? 'bg-gray-100/80 border-gray-200 dark:bg-[#132926] dark:border-[#1f403b]'
                    : 'bg-gray-50/70 border-gray-100 dark:bg-[#102220] dark:border-[#173330]'
                }`}
              >
                {/* Category Header Bar */}
                <div
                  onClick={() => {
                    onSelectCategory(isSelected ? null : c.name);
                    if (hasItems) {
                      setExpandedCategories((prev) => ({
                        ...prev,
                        [c.name]: !prev[c.name],
                      }));
                    }
                  }}
                  onMouseEnter={() => setHoveredName(c.name)}
                  onMouseLeave={() => setHoveredName(null)}
                  className="p-2.5 cursor-pointer select-none"
                >
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-2 truncate min-w-0 pr-2">
                      <span
                        className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                        style={{ backgroundColor: distinctColorMap.get(c.name) || c.color }}
                      />
                      <span className="text-gray-800 dark:text-gray-100 font-semibold truncate text-[13px]">
                        {c.name}
                      </span>
                      <span className="text-[11px] font-medium text-gray-400 dark:text-gray-400 shrink-0">
                        ({c.pct})
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="font-bold text-gray-900 dark:text-white font-mono tabular-nums text-[13px]">
                        {displayIDR(c.val)}
                      </span>
                      {onUpdateCategoryBudget && (
                        <button
                          type="button"
                          onClick={(e) => openBudgetEditor(c, e)}
                          title="Atur Batas Anggaran Kategori"
                          className="p-1 text-gray-400 hover:text-teal-600 dark:hover:text-teal-400 rounded-md transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      {onDeleteCustomCategory &&
                        c.val === 0 &&
                        customNameSet.has(c.name.trim().toLowerCase()) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteCustomCategory(c.name);
                            }}
                            title="Hapus Kategori Manual"
                            aria-label={`Hapus kategori ${c.name}`}
                            className="p-1 text-gray-400 hover:text-rose-500 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      {hasItems && (
                        <button
                          type="button"
                          onClick={(e) => toggleExpand(c.name, e)}
                          aria-label={`Toggle rincian ${c.name}`}
                          className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-md transition-transform duration-200"
                        >
                          <svg
                            className={`w-3.5 h-3.5 transform transition-transform duration-200 ${
                              isExpanded ? 'rotate-180 text-teal-600 dark:text-teal-400' : ''
                            }`}
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2.5"
                              d="M19 9l-7 7-7-7"
                            />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Budget Progress Bar */}
                  {hasBudget && !isEditingBudget && (
                    <div className="mt-2 space-y-1">
                      <div className="w-full h-1.5 rounded-full bg-gray-200/90 dark:bg-gray-700/80 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isOverBudget
                              ? 'bg-rose-500'
                              : isNearBudget
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, budgetPct)}%` }}
                        />
                      </div>
                      <div className="flex justify-between items-center text-[10px] font-mono tabular-nums">
                        <span
                          className={
                            isOverBudget
                              ? 'text-rose-600 dark:text-rose-400 font-bold'
                              : isNearBudget
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-gray-400 dark:text-gray-400'
                          }
                        >
                          Limit: {displayIDR(c.budget!)} ({budgetPct}%)
                        </span>
                        <span
                          className={
                            isOverBudget
                              ? 'text-rose-600 dark:text-rose-400 font-bold'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }
                        >
                          {diffBudget >= 0
                            ? `Sisa ${displayIDR(diffBudget)}`
                            : `Lebih ${displayIDR(Math.abs(diffBudget))}`}
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Inline Budget Editor */}
                  {isEditingBudget && (
                    <form
                      onSubmit={(e) => saveBudgetEdit(c.name, e)}
                      onClick={(e) => e.stopPropagation()}
                      className="mt-2 flex items-center gap-1.5"
                    >
                      <span className="text-[11px] text-gray-500 font-medium">Limit Rp</span>
                      <input
                        type="text"
                        autoFocus
                        placeholder="Contoh: 500.000 (0 = hapus)"
                        value={budgetInputStr}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^0-9]/g, '');
                          setBudgetInputStr(
                            v ? new Intl.NumberFormat('id-ID').format(Number(v)) : ''
                          );
                        }}
                        className="flex-1 min-w-0 px-2 py-1 text-[11px] font-mono bg-white dark:bg-[#091816] border border-teal-300 dark:border-teal-700 rounded-lg text-gray-900 dark:text-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="p-1 bg-teal-600 hover:bg-teal-700 text-white rounded-md"
                        title="Simpan Anggaran"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingBudgetCat(null);
                        }}
                        className="p-1 bg-gray-200 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-md"
                        title="Batal"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  )}
                </div>

                {/* Sub-item / Breakdown List (Expandable) */}
                {hasItems && isExpanded && (
                  <div className="border-t border-gray-100 dark:border-gray-800/80 bg-white/70 dark:bg-black/20 px-3 py-2 space-y-1.5 animate-fadeIn">
                    {c.items!.map((it, idx) => (
                      <div
                        key={idx}
                        className="flex justify-between items-center text-[11px] text-gray-600 dark:text-gray-300 py-0.5 border-b border-gray-50 dark:border-gray-800/40 last:border-b-0"
                      >
                        <div className="flex flex-col min-w-0 pr-2">
                          <span className="font-medium text-gray-800 dark:text-gray-200 truncate">
                            {it.title}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {it.meta}
                          </span>
                        </div>
                        <span className="font-mono font-semibold text-rose-600 dark:text-rose-400 shrink-0 text-[11px]">
                          {maskRupiahText(it.amt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
        </div>
      </div>

      {selectedCategoryName && (
        <div className="mt-3 text-center">
          <button
            onClick={() => onSelectCategory(null)}
            className="text-[11px] text-teal-600 dark:text-teal-400 hover:underline font-semibold"
          >
            Bersihkan Filter ({selectedCategoryName})
          </button>
        </div>
      )}
    </div>
  );
};
