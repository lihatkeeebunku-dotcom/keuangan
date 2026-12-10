import React, { useState } from 'react';
import { MonthCategory } from '../types/financial';
import { formatIDR } from '../utils/formatters';

interface ConeyDonutChartProps {
  categories: MonthCategory[];
  totalOutflow: number;
  selectedCategoryName: string | null;
  onSelectCategory: (categoryName: string | null) => void;
}

export const ConeyDonutChart: React.FC<ConeyDonutChartProps> = ({
  categories,
  totalOutflow,
  selectedCategoryName,
  onSelectCategory,
}) => {
  const [hoveredName, setHoveredName] = useState<string | null>(null);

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
      pctNumber,
      strokeDasharray,
      strokeDashoffset,
    };
  });

  const activeCategory = categories.find(
    (c) => c.name === (hoveredName || selectedCategoryName)
  );

  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});

  const toggleExpand = (catName: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedCategories((prev) => ({
      ...prev,
      [catName]: !prev[catName],
    }));
  };

  return (
    <div className="bg-white dark:bg-[#161e2e] border border-gray-100 dark:border-[#1f293d] rounded-2xl p-6 shadow-xs transition-colors">
      <div className="text-center mb-4">
        <h2 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
          REKAPITULASI KATEGORI (KLIK UNTUK RINCIAN)
        </h2>
        <p className="text-xs text-gray-400 dark:text-gray-500 font-mono mt-0.5">
          Total Outflow: {formatIDR(totalOutflow)}
        </p>
      </div>

      {/* SVG Donut */}
      <div className="relative w-44 h-44 mx-auto mb-6 flex items-center justify-center">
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
            className="dark:stroke-slate-800"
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
                stroke={seg.color}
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
                {formatIDR(activeCategory.val)}
              </span>
            </>
          ) : (
            <>
              <span className="text-[10px] text-gray-400 uppercase font-semibold">
                Outflow
              </span>
              <span className="text-sm font-extrabold text-gray-900 dark:text-white font-mono tabular-nums">
                {formatIDR(totalOutflow)}
              </span>
              <span className="text-[10px] text-gray-400">
                {categories.length} Pos
              </span>
            </>
          )}
        </div>
      </div>

      {/* Expandable Category List */}
      <div className="space-y-2 text-xs max-h-[460px] overflow-y-auto pr-1">
        {categories.map((c) => {
          const isSelected = selectedCategoryName === c.name;
          const isHovered = hoveredName === c.name;
          const isExpanded = !!expandedCategories[c.name];
          const hasItems = c.items && c.items.length > 0;

          return (
            <div
              key={c.name}
              className={`rounded-xl border transition-all duration-200 overflow-hidden ${
                isSelected
                  ? 'bg-indigo-50/70 border-indigo-200 dark:bg-indigo-950/40 dark:border-indigo-800 shadow-xs'
                  : isHovered
                  ? 'bg-gray-100/80 border-gray-200 dark:bg-slate-800 dark:border-slate-700'
                  : 'bg-gray-50/70 border-gray-100 dark:bg-gray-800/40 dark:border-gray-800'
              }`}
            >
              {/* Category Header Bar */}
              <div
                onClick={() => {
                  onSelectCategory(isSelected ? null : c.name);
                  // also expand on click
                  if (hasItems) {
                    setExpandedCategories((prev) => ({
                      ...prev,
                      [c.name]: !prev[c.name],
                    }));
                  }
                }}
                onMouseEnter={() => setHoveredName(c.name)}
                onMouseLeave={() => setHoveredName(null)}
                className="flex justify-between items-center p-2.5 cursor-pointer select-none"
              >
                <div className="flex items-center gap-2 truncate min-w-0 pr-2">
                  <span
                    className="w-3 h-3 rounded-full shrink-0 shadow-xs"
                    style={{ backgroundColor: c.color }}
                  />
                  <span className="text-gray-800 dark:text-gray-100 font-semibold truncate text-[13px]">
                    {c.name}
                  </span>
                  <span className="text-[11px] font-medium text-gray-400 dark:text-gray-400 shrink-0">
                    ({c.pct})
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-bold text-gray-900 dark:text-white font-mono tabular-nums text-[13px]">
                    {formatIDR(c.val)}
                  </span>
                  {hasItems && (
                    <button
                      type="button"
                      onClick={(e) => toggleExpand(c.name, e)}
                      aria-label={`Toggle rincian ${c.name}`}
                      className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded-md transition-transform duration-200"
                    >
                      <svg
                        className={`w-3.5 h-3.5 transform transition-transform duration-200 ${
                          isExpanded ? 'rotate-180 text-indigo-600 dark:text-indigo-400' : ''
                        }`}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                  )}
                </div>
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
                        {it.amt}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {selectedCategoryName && (
        <div className="mt-3 text-center">
          <button
            onClick={() => onSelectCategory(null)}
            className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
          >
            Bersihkan Filter ({selectedCategoryName})
          </button>
        </div>
      )}
    </div>
  );
};
