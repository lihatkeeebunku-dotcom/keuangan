import React, { useState, useRef } from 'react';
import {
  AdvisorAnalysisResult,
  AdvisorFocus,
  MonthData,
  MonthKey,
  MultiMonthDatabase,
} from '../types/financial';
import { formatIDR } from '../utils/formatters';
import {
  TrendingDown,
  Send,
  RefreshCw,
  AlertCircle,
  Compass,
  Wallet,
  MessageSquare,
} from 'lucide-react';

interface AiFinancialAdvisorProps {
  database: MultiMonthDatabase;
  activeMonth: MonthKey;
  activeMonthData: MonthData;
  sectionRef?: React.RefObject<HTMLDivElement | null>;
}

interface QaMessage {
  id: string;
  role: 'user' | 'advisor';
  text: string;
}

const FOCUS_OPTIONS: { id: AdvisorFocus; label: string }[] = [
  { id: 'comprehensive', label: 'Analisis Lengkap' },
  { id: 'savings', label: 'Tekan Pengeluaran' },
  { id: 'cashflow', label: 'Arus Kas & Rekening' },
];

const QUICK_QUESTIONS = [
  'Pos mana yang paling bisa dihemat bulan ini?',
  'Bagaimana strategi menaikkan saldo Bank Sleman?',
  'Bandingkan pola pengeluaran bulan ini vs bulan lalu.',
];

export const AiFinancialAdvisor: React.FC<AiFinancialAdvisorProps> = ({
  database,
  activeMonth,
  activeMonthData,
  sectionRef,
}) => {
  const [focus, setFocus] = useState<AdvisorFocus>('comprehensive');
  const [analysesCache, setAnalysesCache] = useState<
    Record<string, { result: AdvisorAnalysisResult; txCount: number; outflow: number }>
  >({});
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [qaThreads, setQaThreads] = useState<Record<string, QaMessage[]>>({});
  const [questionInput, setQuestionInput] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const questionInputRef = useRef<HTMLInputElement | null>(null);

  const cacheKey = `${activeMonth}:${focus}`;
  const cachedEntry = analysesCache[cacheKey];
  const currentAnalysis = cachedEntry?.result || null;
  const isStale =
    !!cachedEntry &&
    (cachedEntry.txCount !== activeMonthData.transactions.length ||
      cachedEntry.outflow !== activeMonthData.outflow);

  const currentThread = qaThreads[activeMonth] || [];

  const buildPayload = () => {
    const orderedKeys: MonthKey[] = (
      ['august', 'september', 'october', 'november', 'december'] as MonthKey[]
    ).filter((k) => !!database[k]);

    const history = orderedKeys.map((k) => ({
      label: database[k].label,
      netWorth: database[k].netWorth,
      inflow: database[k].inflow,
      outflow: database[k].outflow,
      margin: database[k].margin,
    }));

    return {
      activeMonthData: {
        key: activeMonthData.key,
        label: activeMonthData.label,
        netWorth: activeMonthData.netWorth,
        inflow: activeMonthData.inflow,
        inflowNote: activeMonthData.inflowNote,
        outflow: activeMonthData.outflow,
        margin: activeMonthData.margin,
        balances: activeMonthData.balances,
        categories: activeMonthData.categories,
        transactions: activeMonthData.transactions,
      },
      history,
    };
  };

  const handleAnalyze = async (overrideFocus?: AdvisorFocus) => {
    const targetFocus = overrideFocus || focus;
    setIsAnalyzing(true);
    setAnalyzeError(null);

    try {
      const payload = buildPayload();
      const res = await fetch('/api/advisor/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, focus: targetFocus }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Gagal menganalisis (HTTP ${res.status}).`);
      }

      if (!data.analysis) {
        throw new Error('Format respons analisis tidak lengkap.');
      }

      const targetKey = `${activeMonth}:${targetFocus}`;
      setAnalysesCache((prev) => ({
        ...prev,
        [targetKey]: {
          result: data.analysis as AdvisorAnalysisResult,
          txCount: activeMonthData.transactions.length,
          outflow: activeMonthData.outflow,
        },
      }));
    } catch (err) {
      setAnalyzeError(
        err instanceof Error ? err.message : 'Terjadi kendala saat menghubungi layanan analisis.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleAskQuestion = async (rawQuestion?: string) => {
    const q = (rawQuestion ?? questionInput).trim();
    if (!q || isAsking) return;

    setAskError(null);
    const userMsg: QaMessage = {
      id: `q-${Date.now()}`,
      role: 'user',
      text: q,
    };

    const existingThread = qaThreads[activeMonth] || [];
    const nextThread = [...existingThread, userMsg];
    setQaThreads((prev) => ({ ...prev, [activeMonth]: nextThread }));
    if (!rawQuestion) setQuestionInput('');
    setIsAsking(true);

    try {
      const payload = buildPayload();
      const res = await fetch('/api/advisor/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          question: q,
          chatHistory: existingThread.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Gagal memproses pertanyaan (HTTP ${res.status}).`);
      }

      const advisorMsg: QaMessage = {
        id: `a-${Date.now()}`,
        role: 'advisor',
        text: data.answer,
      };
      setQaThreads((prev) => ({
        ...prev,
        [activeMonth]: [...(prev[activeMonth] || []), advisorMsg],
      }));
    } catch (err) {
      setAskError(
        err instanceof Error ? err.message : 'Terjadi kendala saat menjawab pertanyaan.'
      );
    } finally {
      setIsAsking(false);
    }
  };

  const totalEstimatedSavings = currentAnalysis
    ? currentAnalysis.savingRecommendations.reduce(
        (sum, rec) => sum + (Number(rec.estimatedMonthlySavings) || 0),
        0
      )
    : 0;

  const getImpactStyle = (impact: string) => {
    const norm = impact.toLowerCase();
    if (norm.includes('positif')) {
      return {
        label: 'Positif',
        textClass: 'text-emerald-600 dark:text-emerald-400',
      };
    }
    if (norm.includes('waspada')) {
      return {
        label: 'Perlu Pengendalian',
        textClass: 'text-rose-600 dark:text-rose-400',
      };
    }
    return {
      label: 'Perhatian',
      textClass: 'text-amber-600 dark:text-amber-400',
    };
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Penasihat Keuangan Personal"
      className="bg-white dark:bg-[#161e2e] border border-gray-100 dark:border-[#1f293d] rounded-2xl p-6 shadow-xs mb-6 transition-colors"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-gray-800">
        <div>
          <h2 className="text-base font-bold text-gray-900 dark:text-white tracking-tight">
            AI Financial Advisor
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            <span>Analisis pola pengeluaran & rencana penghematan personal</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span>Periode {activeMonthData.label}</span>
            <span aria-hidden="true" className="mx-1.5">·</span>
            <span className="font-mono tabular-nums">
              {activeMonthData.transactions.length} transaksi tercatat
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented Focus Selector */}
          <div
            role="group"
            aria-label="Fokus Analisis"
            className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-slate-900 rounded-xl text-xs"
          >
            {FOCUS_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFocus(opt.id)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                  focus === opt.id
                    ? 'bg-white dark:bg-[#161e2e] text-indigo-600 dark:text-indigo-400 font-semibold shadow-xs'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleAnalyze()}
            disabled={isAnalyzing}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-xl shadow-xs transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
            <span>
              {isAnalyzing
                ? 'Menganalisis...'
                : currentAnalysis
                ? 'Perbarui Analisis'
                : `Analisis ${activeMonthData.shortLabel}`}
            </span>
          </button>
        </div>
      </div>

      {/* Stale Notice */}
      {isStale && !isAnalyzing && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 py-2 px-3 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 rounded-xl text-xs text-amber-800 dark:text-amber-300">
          <span>
            Ada perubahan transaksi pada {activeMonthData.label} sejak analisis terakhir.
          </span>
          <button
            type="button"
            onClick={() => handleAnalyze()}
            className="font-bold underline hover:text-amber-900 dark:hover:text-amber-200"
          >
            Analisis Ulang
          </button>
        </div>
      )}

      {/* Error State */}
      {analyzeError && (
        <div className="mt-4 p-4 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl flex items-start justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5 text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Analisis belum dapat dijalankan</p>
              <p className="mt-0.5 text-rose-600 dark:text-rose-400">{analyzeError}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleAnalyze()}
            className="px-3 py-1.5 font-semibold text-rose-700 dark:text-rose-200 bg-rose-100 dark:bg-rose-900/50 hover:bg-rose-200 dark:hover:bg-rose-900 rounded-lg shrink-0"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isAnalyzing && (
        <div className="mt-5 space-y-4 animate-pulse" aria-live="polite">
          <div className="h-5 bg-gray-100 dark:bg-slate-800 rounded w-1/2" />
          <div className="h-14 bg-gray-100 dark:bg-slate-800 rounded-xl" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="h-36 bg-gray-100 dark:bg-slate-800 rounded-xl" />
            <div className="h-36 bg-gray-100 dark:bg-slate-800 rounded-xl" />
          </div>
        </div>
      )}

      {/* Empty Initial Prompt */}
      {!currentAnalysis && !isAnalyzing && !analyzeError && (
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-2">
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
              Siap meninjau pola pengeluaran {activeMonthData.label}
            </p>
            <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400 max-w-2xl">
              Klik <strong className="text-gray-700 dark:text-gray-200">Analisis {activeMonthData.shortLabel}</strong> untuk
              mengevaluasi distribusi outflow {formatIDR(activeMonthData.outflow)}, perbandingan tren 5 bulan
              (Agustus–Desember 2026), serta strategi penghematan yang disesuaikan dengan saldo Bank Sleman, BPD,
              Mandiri, dan Dompet Tunai Anda.
            </p>
          </div>
          <div className="lg:col-span-5 flex flex-wrap gap-2 lg:justify-end">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleAskQuestion(q)}
                className="text-left px-3 py-2 text-xs text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 hover:text-indigo-700 dark:hover:text-indigo-300 border border-gray-200/80 dark:border-gray-800 rounded-xl transition-colors"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Structured Analysis Output */}
      {currentAnalysis && !isAnalyzing && (
        <div className="mt-5 space-y-6">
          {/* Executive Summary + Savings Potential */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pb-5 border-b border-gray-100 dark:border-gray-800">
            <div className="lg:col-span-8 space-y-1.5">
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                {currentAnalysis.headline}
              </h3>
              <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                {currentAnalysis.executiveSummary}
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-col justify-center lg:items-end lg:text-right pt-2 lg:pt-0 lg:pl-5 lg:border-l border-gray-100 dark:border-gray-800">
              <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                Potensi Penghematan / Bulan
              </span>
              <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-1">
                {formatIDR(totalEstimatedSavings)}
              </span>
              <span className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                Dari {currentAnalysis.savingRecommendations.length} langkah prioritas
              </span>
            </div>
          </div>

          {/* Two-Column Patterns & Recommendations */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Patterns */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-tight">
                <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>Pola Pengeluaran Terdeteksi</span>
              </div>

              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {currentAnalysis.spendingPatterns.map((pattern, idx) => {
                  const style = getImpactStyle(pattern.impact);
                  return (
                    <div key={idx} className="py-3 first:pt-1 last:pb-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                          {pattern.title}
                        </h4>
                        <span className={`text-xs font-semibold shrink-0 ${style.textClass}`}>
                          {style.label}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-400 mt-1">
                        {pattern.detail}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Cash Allocation Tip */}
              <div className="pt-3 border-t border-gray-100 dark:border-gray-800">
                <div className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-tight mb-1.5">
                  <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Strategi Alokasi Rekening</span>
                </div>
                <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                  {currentAnalysis.cashAllocationTip}
                </p>
              </div>
            </div>

            {/* Recommendations */}
            <div className="lg:col-span-7 space-y-3 lg:pl-6 lg:border-l border-gray-100 dark:border-gray-800">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-tight">
                <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Rekomendasi Penghematan Personal</span>
              </div>

              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {currentAnalysis.savingRecommendations.map((rec, idx) => (
                  <div key={idx} className="py-3 first:pt-1 last:pb-1 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white">
                        {idx + 1}. {rec.action}
                      </p>
                      <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-400 mt-1">
                        {rec.rationale}
                      </p>
                      <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                        Pos terkait: {rec.targetCategory}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs text-gray-400 block">Estimasi hemat</span>
                      <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                        +{formatIDR(rec.estimatedMonthlySavings)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Follow-up Q&A */}
      <div className="mt-6 pt-5 border-t border-gray-100 dark:border-gray-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-tight">
            <MessageSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>Konsultasi Keuangan ({activeMonthData.shortLabel})</span>
          </div>

          {currentAnalysis && (
            <div className="flex flex-wrap gap-1.5">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={isAsking}
                  onClick={() => handleAskQuestion(q)}
                  className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Thread History */}
        {currentThread.length > 0 && (
          <div className="mb-3 space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {currentThread.map((msg) => (
              <div
                key={msg.id}
                className={`p-3.5 rounded-xl text-xs leading-relaxed ${
                  msg.role === 'user'
                    ? 'bg-indigo-50/70 dark:bg-indigo-950/40 text-gray-900 dark:text-gray-100 ml-8'
                    : 'bg-gray-50 dark:bg-slate-900/70 text-gray-700 dark:text-gray-200 mr-4 whitespace-pre-line'
                }`}
              >
                <span className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 mb-1">
                  {msg.role === 'user' ? 'Pertanyaan Anda' : 'Saran Penasihat'}
                </span>
                {msg.text}
              </div>
            ))}
            {isAsking && (
              <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-slate-900/70 text-xs text-gray-500 dark:text-gray-400 mr-4">
                Menyusun rekomendasi berdasarkan transaksi {activeMonthData.label}...
              </div>
            )}
          </div>
        )}

        {askError && (
          <p className="mb-2.5 text-xs text-rose-600 dark:text-rose-400">
            {askError}
          </p>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAskQuestion();
          }}
          className="flex gap-2"
        >
          <input
            ref={questionInputRef}
            type="text"
            value={questionInput}
            onChange={(e) => setQuestionInput(e.target.value)}
            placeholder={`Tanya strategi hemat atau target tabungan untuk ${activeMonthData.label}...`}
            disabled={isAsking}
            className="flex-1 px-3.5 py-2.5 text-xs bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-gray-800 rounded-xl text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:border-indigo-500"
          />
          <button
            type="submit"
            disabled={isAsking || !questionInput.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-xl transition-colors shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{isAsking ? 'Mengirim...' : 'Tanya'}</span>
          </button>
        </form>
      </div>
    </section>
  );
};
