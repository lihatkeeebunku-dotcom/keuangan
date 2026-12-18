import React, { useMemo } from 'react';
import { MultiMonthDatabase, MonthKey } from '../types/financial';
import { aggregateDailyCashflow } from '../utils/dailyCashflow';
import { getOrderedMonthKeys } from '../utils/monthUtils';
import { usePrivacy } from '../context/PrivacyContext';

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
  const { displayIDR, maskRupiahText } = usePrivacy();
  const dailySummary = useMemo(() => {
    if (!database || !activeMonth || !database[activeMonth]) return null;
    return aggregateDailyCashflow(database[activeMonth].transactions, activeMonth);
  }, [database, activeMonth]);

  const { prevNetWorth, netWorthDelta, netWorthDeltaPct, activeLabel } = useMemo(() => {
    if (!database || !activeMonth) {
      return {
        prevNetWorth: null as number | null,
        netWorthDelta: 0,
        netWorthDeltaPct: 0,
        activeLabel: '',
      };
    }
    const months = getOrderedMonthKeys(database);
    const idx = months.indexOf(activeMonth);
    const prevKey = idx > 0 ? months[idx - 1] : null;
    const prevVal = prevKey ? database[prevKey].netWorth : null;
    const delta = prevVal !== null ? netWorth - prevVal : 0;
    const pct = prevVal && prevVal > 0 ? (delta / prevVal) * 100 : 0;
    return {
      prevNetWorth: prevVal,
      netWorthDelta: delta,
      netWorthDeltaPct: pct,
      activeLabel: database[activeMonth]?.shortLabel || '',
    };
  }, [database, activeMonth, netWorth]);

  // Sparkline calculations if database is available
  let sparklinePoints: { x: number; y: number; val: number; key: string }[] = [];
  let sparklinePath = '';
  let sparklineArea = '';
  let monthsCount = 0;

  if (database) {
    const months: MonthKey[] = getOrderedMonthKeys(database);
    monthsCount = months.length;
    const vals = months.map((m) => database[m].netWorth);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const range = max - min || 1;

    const w = 110;
    const h = 32;
    const pad = 4;

    sparklinePoints = months.map((m, i) => {
      const denom = Math.max(1, months.length - 1);
      const x = months.length === 1 ? w / 2 : pad + (i / denom) * (w - pad * 2);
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
    <section
      aria-label="Ringkasan Aset dan Arus Kas"
      className="bg-gradient-to-br from-[#0b2422] via-[#0d2b27] to-[#081a19] border border-[#193b37] rounded-2xl p-5 md:p-6 shadow-sm text-white mb-6"
    >
      {/* Hero Net Worth Block */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
        <div>
          <p className="text-[11px] font-bold text-[#5eead4] uppercase tracking-wider">
            Total Aset Bersih (Net Worth)
          </p>
          <p className="text-3xl md:text-4xl font-extrabold text-white font-mono tabular-nums mt-1 tracking-tight">
            {displayIDR(netWorth)}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 mt-2 text-xs">
            {prevNetWorth !== null ? (
              <>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md font-mono font-semibold ${
                    netWorthDelta >= 0
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/20'
                      : 'bg-rose-500/15 text-rose-300 border border-rose-400/20'
                  }`}
                >
                  <span>{netWorthDelta >= 0 ? '▲' : '▼'}</span>
                  <span>
                    {netWorthDelta >= 0 ? '+' : ''}
                    {displayIDR(netWorthDelta)} ({netWorthDelta >= 0 ? '+' : ''}
                    {netWorthDeltaPct.toFixed(2).replace('.', ',')}%)
                  </span>
                </span>
                <span className="text-[#8cb3ac] font-mono">
                  dari {displayIDR(prevNetWorth)}
                </span>
              </>
            ) : (
              <span className="text-emerald-300 font-medium">
                Saldo Bank &amp; Kas Real-Time · {activeLabel}
              </span>
            )}
          </div>
        </div>

        {/* Right Sparkline Preview */}
        {database && sparklinePoints.length > 0 && (
          <div className="flex items-center gap-3 bg-white/[0.05] border border-white/[0.08] rounded-xl px-3.5 py-2.5 self-start md:self-auto">
            <div>
              <p className="text-[10px] font-semibold text-[#8cb3ac] uppercase tracking-wider">
                Tren {monthsCount}-Bulan
              </p>
              <p className="text-xs font-mono font-bold text-teal-300 mt-0.5">
                {activeLabel || 'Aktif'}
              </p>
            </div>
            <div className="w-[110px] h-[32px] shrink-0">
              <svg viewBox="0 0 110 32" className="w-full h-full overflow-visible">
                <defs>
                  <linearGradient id="miniSparkGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#14b8a6" stopOpacity="0.38" />
                    <stop offset="100%" stopColor="#14b8a6" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={sparklineArea} fill="url(#miniSparkGradient)" />
                <path
                  d={sparklinePath}
                  fill="none"
                  stroke="#2dd4bf"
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
                      fill={isNodeActive ? '#2dd4bf' : '#0b2422'}
                      stroke="#2dd4bf"
                      strokeWidth={isNodeActive ? '2' : '1.5'}
                    />
                  );
                })}
              </svg>
            </div>
          </div>
        )}
      </div>

      {/* 3 Translucent Glass KPI Sub-Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4">
        {/* Pemasukan */}
        <div className="bg-white/[0.06] border border-white/[0.09] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#9fc2bc]">
            Pemasukan
          </p>
          <p className="text-xl md:text-2xl font-extrabold text-emerald-400 mt-1 font-mono tabular-nums">
            +{displayIDR(inflow)}
          </p>
          <p className="text-[11px] text-[#8cb3ac] mt-1 truncate">
            {maskRupiahText(inflowNote)}
          </p>
        </div>

        {/* Pengeluaran */}
        <div className="bg-white/[0.06] border border-white/[0.09] rounded-xl p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[#9fc2bc]">
              Pengeluaran
            </p>
            {dailySummary && dailySummary.expenseDaysCount > 0 && (
              <span className="text-[10px] font-mono text-rose-300">
                ~{displayIDR(dailySummary.avgOutflowPerActiveDay)}/hr
              </span>
            )}
          </div>
          <p className="text-xl md:text-2xl font-extrabold text-rose-400 mt-1 font-mono tabular-nums">
            -{displayIDR(outflow)}
          </p>
          <p className="text-[11px] text-[#8cb3ac] mt-1">
            {activeLabel || 'Periode aktif'} · Non-transfer internal
          </p>
        </div>

        {/* Selisih / Margin */}
        <div className="bg-white/[0.06] border border-white/[0.09] rounded-xl p-4">
          <p className="text-xs font-semibold text-[#9fc2bc]">
            Selisih
          </p>
          <p
            className={`text-xl md:text-2xl font-extrabold mt-1 font-mono tabular-nums ${
              margin >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {margin >= 0 ? `+${displayIDR(margin)}` : displayIDR(margin)}
          </p>
          <p className="text-[11px] text-[#8cb3ac] mt-1">
            {margin >= 0 ? 'Arus Kas Surplus' : 'Arus Kas Defisit'}
          </p>
        </div>
      </div>
    </section>
  );
};
