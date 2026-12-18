import React, { useMemo, useState } from 'react';
import { MonthKey, MonthTransaction } from '../types/financial';
import { aggregateDailyCashflow } from '../utils/dailyCashflow';
import { CalendarDays, BarChart2, List, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import { usePrivacy } from '../context/PrivacyContext';

interface DailyCashflowCardProps {
  transactions: MonthTransaction[];
  monthKey: MonthKey;
  monthLabel: string;
  onSelectDate?: (isoDate: string) => void;
}

export const DailyCashflowCard: React.FC<DailyCashflowCardProps> = ({
  transactions,
  monthKey,
  monthLabel,
  onSelectDate,
}) => {
  const { isPrivacyMode, displayIDR, displayCompactIDR } = usePrivacy();
  const [viewMode, setViewMode] = useState<'chart' | 'table'>('chart');
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  const summary = useMemo(
    () => aggregateDailyCashflow(transactions, monthKey),
    [transactions, monthKey]
  );

  const dayMap = useMemo(() => {
    const m = new Map(summary.daysAsc.map((d) => [d.date, d]));
    return m;
  }, [summary.daysAsc]);

  const calendarDays = useMemo(() => {
    const items: {
      dayNum: number;
      isoDate: string;
      inflow: number;
      outflow: number;
      net: number;
      txCount: number;
      transferTotal: number;
    }[] = [];

    for (let d = 1; d <= summary.daysInMonth; d++) {
      const isoDate = `${summary.monthIsoPrefix}-${String(d).padStart(2, '0')}`;
      const row = dayMap.get(isoDate);
      items.push({
        dayNum: d,
        isoDate,
        inflow: row?.inflow || 0,
        outflow: row?.outflow || 0,
        net: row?.net || 0,
        txCount: row?.txCount || 0,
        transferTotal: row?.transferTotal || 0,
      });
    }
    return items;
  }, [summary.daysInMonth, summary.monthIsoPrefix, dayMap]);

  const maxDailyVal = useMemo(() => {
    const vals = summary.daysAsc.flatMap((d) => [d.inflow, d.outflow]);
    const rawMax = Math.max(...vals, 100_000);
    if (rawMax <= 500_000) return Math.ceil(rawMax / 100_000) * 100_000;
    return Math.ceil(rawMax / 500_000) * 500_000;
  }, [summary.daysAsc]);

  const latestActiveDay = summary.daysDesc[0] || null;
  const focusDayRow =
    (hoveredDate ? dayMap.get(hoveredDate) : null) || summary.todayRow || latestActiveDay;

  const yTicks = [1, 0.5, 0].map((r) => Math.round(maxDailyVal * r));

  return (
    <section
      aria-label="Arus Kas Harian"
      className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl p-5 shadow-xs mt-6 transition-colors"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white uppercase tracking-tight flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>PENGELUARAN & PEMASUKAN HARIAN ({monthLabel})</span>
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            Rekap kas harian per tanggal (tidak termasuk transfer antar rekening)
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-[#091816] rounded-xl text-xs self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('chart')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
              viewMode === 'chart'
                ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 font-semibold shadow-xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Grafik Harian</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-colors ${
              viewMode === 'table'
                ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 font-semibold shadow-xs'
                : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:text-white'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>Daftar Harian</span>
          </button>
        </div>
      </div>

      {/* 4 Daily KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5 text-xs">
        <div className="p-3.5 rounded-xl bg-gray-50/90 dark:bg-[#091816] border border-gray-100 dark:border-[#173330]">
          <span className="text-[11px] text-gray-400 block">
            {summary.todayRow
              ? `Hari Ini (${summary.todayRow.shortDateLabel})`
              : latestActiveDay
              ? `Hari Terakhir (${latestActiveDay.shortDateLabel})`
              : 'Aktivitas Harian'}
          </span>
          {focusDayRow ? (
            <div className="mt-1 space-y-0.5 font-mono tabular-nums">
              <p className="text-xs font-extrabold text-rose-500 dark:text-rose-400">
                Keluar: -{displayIDR(focusDayRow.outflow)}
              </p>
              <p className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                Masuk: +{displayIDR(focusDayRow.inflow)}
              </p>
            </div>
          ) : (
            <p className="text-xs text-gray-500 mt-1">Belum ada transaksi</p>
          )}
        </div>

        <div className="p-3.5 rounded-xl bg-gray-50/90 dark:bg-[#091816] border border-gray-100 dark:border-[#173330]">
          <span className="text-[11px] text-gray-400 block">Rata-rata Keluar / Hari Aktif</span>
          <p className="text-sm font-extrabold text-rose-500 dark:text-rose-400 font-mono tabular-nums mt-1">
            -{displayIDR(summary.avgOutflowPerActiveDay)}
          </p>
          <span className="text-[11px] text-gray-500 dark:text-gray-400 block mt-0.5">
            {summary.expenseDaysCount} hari ada pengeluaran
          </span>
        </div>

        <div className="p-3.5 rounded-xl bg-gray-50/90 dark:bg-[#091816] border border-gray-100 dark:border-[#173330]">
          <span className="text-[11px] text-gray-400 block">Pengeluaran Terbesar</span>
          {summary.highestExpenseDay ? (
            <>
              <p className="text-sm font-extrabold text-rose-500 dark:text-rose-400 font-mono tabular-nums mt-1">
                -{displayIDR(summary.highestExpenseDay.outflow)}
              </p>
              <span className="text-[11px] text-gray-500 dark:text-gray-400 block mt-0.5">
                {summary.highestExpenseDay.weekdayShort}, {summary.highestExpenseDay.shortDateLabel}
              </span>
            </>
          ) : (
            <p className="text-xs text-gray-500 mt-1">-</p>
          )}
        </div>

        <div className="p-3.5 rounded-xl bg-gray-50/90 dark:bg-[#091816] border border-gray-100 dark:border-[#173330]">
          <span className="text-[11px] text-gray-400 block">Pemasukan Terbesar</span>
          {summary.highestIncomeDay ? (
            <>
              <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-1">
                +{displayIDR(summary.highestIncomeDay.inflow)}
              </p>
              <span className="text-[11px] text-gray-500 dark:text-gray-400 block mt-0.5">
                {summary.highestIncomeDay.weekdayShort}, {summary.highestIncomeDay.shortDateLabel}
              </span>
            </>
          ) : (
            <p className="text-xs text-gray-500 mt-1">Belum ada inflow</p>
          )}
        </div>
      </div>

      {summary.daysDesc.length === 0 ? (
        <div className="py-10 text-center text-xs text-gray-400">
          Belum ada catatan pemasukan atau pengeluaran pada periode {monthLabel}.
        </div>
      ) : viewMode === 'chart' ? (
        <>
          {/* Hover / Inspected Date Bar */}
          {focusDayRow && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 mb-3 rounded-xl bg-teal-50/60 dark:bg-teal-950/30 border border-teal-100 dark:border-teal-900/40 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-gray-900 dark:text-white">
                  {focusDayRow.weekdayFull}, {focusDayRow.dayLabel}
                </span>
                <span className="text-[11px] text-gray-500 dark:text-gray-400">
                  ({focusDayRow.txCount} entri)
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[11px]">
                <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                  +{displayIDR(focusDayRow.inflow)}
                </span>
                <span className="text-rose-500 dark:text-rose-400 font-bold">
                  -{displayIDR(focusDayRow.outflow)}
                </span>
                <span
                  className={`font-bold ${
                    focusDayRow.net >= 0
                      ? 'text-teal-600 dark:text-teal-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  Bersih: {focusDayRow.net >= 0 ? '+' : ''}
                  {displayIDR(focusDayRow.net)}
                </span>
                {onSelectDate && (
                  <button
                    type="button"
                    onClick={() => onSelectDate(focusDayRow.date)}
                    className="font-sans font-bold text-teal-600 dark:text-teal-400 hover:underline"
                  >
                    Lihat Transaksi →
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-[11px] text-gray-500 dark:text-gray-400">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                Pemasukan Harian
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                Pengeluaran Harian
              </span>
            </div>
            {onSelectDate && <span>Klik tanggal untuk membuka daftar transaksi hari tsb</span>}
          </div>

          {/* Calendar Day Columns 1..daysInMonth */}
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[660px] flex gap-2">
              <div className="w-14 shrink-0 h-40 flex flex-col justify-between text-right pr-1.5 text-[10px] font-mono text-gray-400 select-none">
                {yTicks.map((t, i) => (
                  <span key={i}>
                    {isPrivacyMode ? 'Rp ••••' : t === 0 ? 'Rp 0' : displayCompactIDR(t)}
                  </span>
                ))}
              </div>

              <div className="flex-1 relative">
                <div className="absolute inset-x-0 top-0 h-40 flex flex-col justify-between pointer-events-none">
                  {yTicks.map((_, i) => (
                    <div
                      key={i}
                      className={`w-full border-t ${
                        i === yTicks.length - 1
                          ? 'border-gray-200 dark:border-gray-700'
                          : 'border-dashed border-gray-100 dark:border-gray-800/80'
                      }`}
                    />
                  ))}
                </div>

                <div
                  className="relative grid gap-1"
                  style={{
                    gridTemplateColumns: `repeat(${calendarDays.length}, minmax(0, 1fr))`,
                  }}
                >
                  {calendarDays.map((day) => {
                    const hasActivity = day.inflow > 0 || day.outflow > 0;
                    const isFocused = focusDayRow?.date === day.isoDate;
                    const inPct =
                      day.inflow > 0
                        ? Math.max(5, Math.min(100, (day.inflow / maxDailyVal) * 100))
                        : 0;
                    const outPct =
                      day.outflow > 0
                        ? Math.max(5, Math.min(100, (day.outflow / maxDailyVal) * 100))
                        : 0;

                    return (
                      <button
                        key={day.isoDate}
                        type="button"
                        onMouseEnter={() => setHoveredDate(day.isoDate)}
                        onMouseLeave={() => setHoveredDate(null)}
                        onClick={() => {
                          if (hasActivity && onSelectDate) {
                            onSelectDate(day.isoDate);
                          }
                        }}
                        className={`flex flex-col items-center rounded-md py-0.5 transition-colors ${
                          isFocused
                            ? 'bg-teal-50/80 dark:bg-teal-950/40 ring-1 ring-teal-300 dark:ring-teal-700'
                            : hasActivity
                            ? 'hover:bg-gray-100/80 dark:hover:bg-[#132926] cursor-pointer'
                            : 'cursor-default opacity-60'
                        }`}
                        title={
                          hasActivity
                            ? `Tgl ${day.dayNum}: Masuk +${displayIDR(day.inflow)} | Keluar -${displayIDR(day.outflow)}`
                            : `Tgl ${day.dayNum}: Tidak ada transaksi`
                        }
                      >
                        <div className="h-40 w-full flex items-end justify-center gap-0.5 px-0.5">
                          {inPct > 0 && (
                            <div
                              className="w-1.5 sm:w-2 bg-emerald-500 rounded-t-xs transition-all"
                              style={{ height: `${inPct}%` }}
                            />
                          )}
                          {outPct > 0 && (
                            <div
                              className="w-1.5 sm:w-2 bg-rose-500 rounded-t-xs transition-all"
                              style={{ height: `${outPct}%` }}
                            />
                          )}
                        </div>
                        <span
                          className={`mt-1 text-[10px] font-mono tabular-nums ${
                            isFocused
                              ? 'font-bold text-teal-600 dark:text-teal-400'
                              : hasActivity
                              ? 'font-semibold text-gray-700 dark:text-gray-300'
                              : 'text-gray-400 dark:text-gray-600'
                          }`}
                        >
                          {day.dayNum}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      ) : (
        /* Table View: 1 Row per Active Date */
        <div className="overflow-x-auto border border-gray-100 dark:border-[#173330] rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-gray-50 dark:bg-[#091816] text-[11px] uppercase text-gray-500 dark:text-gray-400">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Tanggal</th>
                <th className="py-2.5 px-3 font-semibold text-right">Pemasukan</th>
                <th className="py-2.5 px-3 font-semibold text-right">Pengeluaran</th>
                <th className="py-2.5 px-3 font-semibold text-right">Selisih Harian</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-[#173330]">
              {summary.daysDesc.map((row) => (
                <tr
                  key={row.date}
                  onClick={() => onSelectDate?.(row.date)}
                  className={`${
                    onSelectDate
                      ? 'cursor-pointer hover:bg-teal-50/50 dark:hover:bg-teal-950/20'
                      : ''
                  } transition-colors`}
                >
                  <td className="py-2.5 px-3">
                    <p className="font-semibold text-gray-800 dark:text-gray-100">
                      {row.weekdayFull}, {row.dayLabel}
                    </p>
                    <p className="text-[10px] text-gray-400">
                      {row.txCount} transaksi
                      {row.transferTotal > 0 && ` · Transfer ${displayIDR(row.transferTotal)}`}
                    </p>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                    {row.inflow > 0 ? (
                      <span className="inline-flex items-center gap-0.5">
                        <ArrowDownLeft className="w-3 h-3" />+{displayIDR(row.inflow)}
                      </span>
                    ) : (
                      <span className="text-gray-300 dark:text-gray-600 font-normal">-</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-rose-500 dark:text-rose-400">
                    {row.outflow > 0 ? (
                      <span className="inline-flex items-center gap-0.5">
                        <ArrowUpRight className="w-3 h-3" />-{displayIDR(row.outflow)}
                      </span>
                    ) : (
                      <span className="text-gray-300 dark:text-gray-600 font-normal">-</span>
                    )}
                  </td>
                  <td
                    className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                      row.net > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : row.net < 0
                        ? 'text-rose-500 dark:text-rose-400'
                        : 'text-gray-400'
                    }`}
                  >
                    {row.net > 0
                      ? `+${displayIDR(row.net)}`
                      : row.net < 0
                      ? displayIDR(row.net)
                      : isPrivacyMode
                      ? 'Rp ••••••'
                      : 'Rp 0'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
