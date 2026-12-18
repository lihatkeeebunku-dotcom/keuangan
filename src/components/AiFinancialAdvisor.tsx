import React, { useState, useRef, useEffect } from 'react';
import {
  AccountMetadata,
  AdvisorAnalysisResult,
  AdvisorFocus,
  AdvisorMessage,
  AdvisorSession,
  MonthData,
  MonthKey,
  MultiMonthDatabase,
} from '../types/financial';
import { DEFAULT_ACCOUNTS } from '../utils/accountUtils';
import { getOrderedMonthKeys } from '../utils/monthUtils';
import { matchesCategoryName } from '../utils/autoCategorizer';
import { postJsonApi } from '../utils/apiFetch';
import { usePrivacy } from '../context/PrivacyContext';
import {
  TrendingDown,
  Send,
  RefreshCw,
  AlertCircle,
  Compass,
  Wallet,
  MessageSquare,
  MessageSquarePlus,
  History,
  Trash2,
  Check,
  X,
} from 'lucide-react';

interface AiFinancialAdvisorProps {
  database: MultiMonthDatabase;
  activeMonth: MonthKey;
  activeMonthData: MonthData;
  accounts?: AccountMetadata[];
  sessions: AdvisorSession[];
  activeSessionId: string | null;
  onSelectSession: (sessionId: string | null) => void;
  onSaveSession: (session: AdvisorSession) => void;
  onDeleteSession: (sessionId: string) => void;
  onApplyBudget?: (monthKey: MonthKey, categoryName: string, budgetAmount: number) => void;
  sectionRef?: React.RefObject<HTMLDivElement | null>;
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

function createSessionId(): string {
  return `adv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function deriveSessionTitle(
  question?: string,
  analysis?: AdvisorAnalysisResult,
  monthLabel?: string
): string {
  const cleanQ = (question || '').trim().replace(/\s+/g, ' ');
  if (cleanQ) {
    return cleanQ.length > 56 ? `${cleanQ.slice(0, 53)}...` : cleanQ;
  }
  const cleanHeadline = (analysis?.headline || '').trim().replace(/\s+/g, ' ');
  if (cleanHeadline) {
    return cleanHeadline.length > 56 ? `${cleanHeadline.slice(0, 53)}...` : cleanHeadline;
  }
  return `Konsultasi ${monthLabel || 'Keuangan'}`;
}

function formatSessionTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export const AiFinancialAdvisor: React.FC<AiFinancialAdvisorProps> = ({
  database,
  activeMonth,
  activeMonthData,
  accounts = DEFAULT_ACCOUNTS,
  sessions,
  activeSessionId,
  onSelectSession,
  onSaveSession,
  onDeleteSession,
  onApplyBudget,
  sectionRef,
}) => {
  const activeSession = sessions.find((s) => s.id === activeSessionId) || null;
  const targetMonthData =
    (activeSession && database[activeSession.monthKey]) || activeMonthData;

  const { displayIDR, maskRupiahText } = usePrivacy();
  const [focus, setFocus] = useState<AdvisorFocus>(activeSession?.focus || 'comprehensive');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  const [questionInput, setQuestionInput] = useState('');
  const [isAsking, setIsAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [justAppliedBudgetKey, setJustAppliedBudgetKey] = useState<string | null>(null);

  const questionInputRef = useRef<HTMLInputElement | null>(null);
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeSession?.focus) {
      setFocus(activeSession.focus);
    }
  }, [activeSession?.id, activeSession?.focus]);

  const currentAnalysis = activeSession?.analysis || null;
  const currentThread = activeSession?.messages || [];

  useEffect(() => {
    if (currentThread.length > 0 || isAsking) {
      threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [currentThread.length, isAsking, activeSession?.id]);

  const buildPayload = (monthScope: MonthData) => {
    const orderedKeys = getOrderedMonthKeys(database);

    const history = orderedKeys.map((k) => ({
      label: database[k].label,
      netWorth: database[k].netWorth,
      inflow: database[k].inflow,
      outflow: database[k].outflow,
      margin: database[k].margin,
    }));

    const accountLabels: Record<string, string> = {};
    accounts.forEach((acc) => {
      accountLabels[acc.id] = acc.name;
    });

    return {
      activeMonthData: {
        key: monthScope.key,
        label: monthScope.label,
        netWorth: monthScope.netWorth,
        inflow: monthScope.inflow,
        inflowNote: monthScope.inflowNote,
        outflow: monthScope.outflow,
        margin: monthScope.margin,
        balances: monthScope.balances,
        accountLabels,
        categories: monthScope.categories,
        transactions: monthScope.transactions,
      },
      history,
    };
  };

  const handleStartNewConversation = () => {
    setAnalyzeError(null);
    setAskError(null);
    setConfirmDeleteId(null);
    setQuestionInput('');
    onSelectSession(null);
    setShowMobileHistory(false);
    setTimeout(() => {
      questionInputRef.current?.focus();
    }, 50);
  };

  const handleSelectHistorySession = (sessionId: string) => {
    setAnalyzeError(null);
    setAskError(null);
    setConfirmDeleteId(null);
    onSelectSession(sessionId);
    setShowMobileHistory(false);
  };

  const handleConfirmDelete = (sessionId: string) => {
    setConfirmDeleteId(null);
    onDeleteSession(sessionId);
  };

  const handleAnalyze = async (overrideFocus?: AdvisorFocus) => {
    const targetFocus = overrideFocus || focus;
    const monthScope = activeSession ? targetMonthData : activeMonthData;
    const sessionSnapshot = activeSession;

    setIsAnalyzing(true);
    setAnalyzeError(null);

    try {
      const payload = buildPayload(monthScope);
      const data = await postJsonApi<{ analysis?: AdvisorAnalysisResult; error?: string }>(
        '/api/advisor/analyze',
        { ...payload, focus: targetFocus }
      );

      if (!data.analysis) {
        throw new Error(data.error || 'Format respons analisis tidak lengkap.');
      }

      const nowIso = new Date().toISOString();
      const analysisResult = data.analysis;

      if (sessionSnapshot) {
        const updatedTitle =
          sessionSnapshot.messages.length === 0
            ? deriveSessionTitle(undefined, analysisResult, monthScope.label)
            : sessionSnapshot.title;
        const updatedSession: AdvisorSession = {
          ...sessionSnapshot,
          title: updatedTitle,
          monthKey: monthScope.key,
          monthLabel: monthScope.label,
          focus: targetFocus,
          analysis: analysisResult,
          updatedAt: nowIso,
        };
        onSaveSession(updatedSession);
      } else {
        const newSession: AdvisorSession = {
          id: createSessionId(),
          title: deriveSessionTitle(undefined, analysisResult, monthScope.label),
          monthKey: monthScope.key,
          monthLabel: monthScope.label,
          focus: targetFocus,
          messages: [],
          analysis: analysisResult,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        onSaveSession(newSession);
        onSelectSession(newSession.id);
      }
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

    const monthScope = activeSession ? targetMonthData : activeMonthData;
    const priorMessages = activeSession?.messages || [];
    const nowIso = new Date().toISOString();

    setAskError(null);
    const userMsg: AdvisorMessage = {
      id: `q-${Date.now()}`,
      role: 'user',
      text: q,
      createdAt: nowIso,
    };

    const baseSession: AdvisorSession = activeSession
      ? {
          ...activeSession,
          focus,
          messages: [...activeSession.messages, userMsg],
          updatedAt: nowIso,
        }
      : {
          id: createSessionId(),
          title: deriveSessionTitle(q, undefined, monthScope.label),
          monthKey: monthScope.key,
          monthLabel: monthScope.label,
          focus,
          messages: [userMsg],
          createdAt: nowIso,
          updatedAt: nowIso,
        };

    onSaveSession(baseSession);
    if (!activeSession) {
      onSelectSession(baseSession.id);
    }
    if (!rawQuestion) setQuestionInput('');
    setIsAsking(true);

    try {
      const payload = buildPayload(monthScope);
      const analysisSummary = baseSession.analysis
        ? `Headline: ${baseSession.analysis.headline}\nRingkasan: ${baseSession.analysis.executiveSummary}\nAlokasi Rekening: ${baseSession.analysis.cashAllocationTip}`
        : undefined;

      const data = await postJsonApi<{ answer?: string; error?: string }>('/api/advisor/ask', {
        ...payload,
        question: q,
        chatHistory: priorMessages.map((m) => ({ role: m.role, text: m.text })),
        ...(analysisSummary ? { analysisSummary } : {}),
      });

      if (!data.answer) {
        throw new Error(data.error || 'Jawaban penasihat tidak tersedia.');
      }

      const replyIso = new Date().toISOString();
      const advisorMsg: AdvisorMessage = {
        id: `a-${Date.now()}`,
        role: 'advisor',
        text: data.answer,
        createdAt: replyIso,
      };

      onSaveSession({
        ...baseSession,
        messages: [...baseSession.messages, advisorMsg],
        updatedAt: replyIso,
      });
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

  const displayedMonthLabel = activeSession ? activeSession.monthLabel : activeMonthData.label;
  const displayedMonthShortLabel = activeSession
    ? targetMonthData.shortLabel
    : activeMonthData.shortLabel;
  const isBlankDraft = !activeSession;

  return (
    <section
      ref={sectionRef}
      aria-label="Penasihat Keuangan Personal"
      className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl shadow-xs mb-6 transition-colors overflow-hidden"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Sidebar: Riwayat Konsultasi */}
        <aside
          aria-label="Riwayat Konsultasi AI Advisor"
          className={`lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-slate-200/80 dark:border-[#173330] bg-slate-50/60 dark:bg-[#091816] flex flex-col ${
            showMobileHistory ? 'block' : 'hidden lg:flex'
          }`}
        >
          <div className="p-4 border-b border-slate-200/70 dark:border-[#173330] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <History className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200 truncate">
                Riwayat Konsultasi
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                ({sessions.length})
              </span>
            </div>

            <button
              type="button"
              onClick={handleStartNewConversation}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200/80 dark:border-teal-800/70 rounded-lg transition-colors shrink-0"
              title="Mulai Percakapan Baru"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              <span>Baru</span>
            </button>
          </div>

          <div className="flex-1 max-h-64 lg:max-h-[620px] overflow-y-auto divide-y divide-slate-200/60 dark:divide-[#173330]">
            {sessions.length === 0 ? (
              <div className="p-5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Belum ada riwayat konsultasi tersimpan. Mulai analisis atau ajukan pertanyaan
                untuk menyimpan sesi secara otomatis.
              </div>
            ) : (
              sessions.map((sess) => {
                const isActive = sess.id === activeSession?.id;
                const isConfirmingDelete = confirmDeleteId === sess.id;
                const timeStr = formatSessionTime(sess.updatedAt);

                return (
                  <div
                    key={sess.id}
                    className={`group px-4 py-3 transition-colors ${
                      isActive
                        ? 'bg-white dark:bg-[#0d1f1d] border-l-2 border-l-teal-600'
                        : 'hover:bg-white/70 dark:hover:bg-[#0d1f1d]/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectHistorySession(sess.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <p
                          className={`text-xs font-semibold line-clamp-2 leading-snug ${
                            isActive
                              ? 'text-teal-700 dark:text-teal-300'
                              : 'text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          {sess.title}
                        </p>
                        <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 truncate">
                          <span>{sess.monthLabel}</span>
                          <span aria-hidden="true" className="mx-1">·</span>
                          <span className="font-mono tabular-nums">
                            {sess.messages.length} pesan
                          </span>
                          {sess.analysis && (
                            <>
                              <span aria-hidden="true" className="mx-1">·</span>
                              <span>Analisis</span>
                            </>
                          )}
                          {timeStr && (
                            <>
                              <span aria-hidden="true" className="mx-1">·</span>
                              <span>{timeStr}</span>
                            </>
                          )}
                        </p>
                      </button>

                      {!isConfirmingDelete && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setConfirmDeleteId(sess.id);
                          }}
                          aria-label={`Hapus konsultasi ${sess.title}`}
                          title="Hapus konsultasi ini"
                          className="p-1 text-slate-400 hover:text-rose-600 dark:text-slate-500 dark:hover:text-rose-400 rounded-md opacity-80 lg:opacity-0 lg:group-hover:opacity-100 focus:opacity-100 transition-all shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {isConfirmingDelete && (
                      <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-[#173330] flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-rose-600 dark:text-rose-400 font-medium">
                          Hapus sesi ini?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleConfirmDelete(sess.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded transition-colors"
                          >
                            <Check className="w-3 h-3" />
                            <span>Hapus</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 font-medium text-slate-600 dark:text-slate-300 bg-slate-200/70 dark:bg-[#173330] hover:bg-slate-200 dark:hover:bg-[#1f4440] rounded transition-colors"
                          >
                            <X className="w-3 h-3" />
                            <span>Batal</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Workspace: Analysis + Continuous Multi-turn Consultation */}
        <div className="lg:col-span-8 xl:col-span-9 p-5 md:p-6">
          {/* Header Row */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-[#173330]">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-gray-900 dark:text-white tracking-tight">
                  AI Financial Advisor
                </h2>
                <button
                  type="button"
                  onClick={() => setShowMobileHistory((v) => !v)}
                  className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#091816] border border-slate-200/80 dark:border-[#173330] rounded-lg"
                >
                  <History className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>Riwayat ({sessions.length})</span>
                </button>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                <span>
                  {activeSession ? activeSession.title : 'Percakapan Baru'}
                </span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span>Periode {displayedMonthLabel}</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-mono tabular-nums">
                  {targetMonthData.transactions.length} transaksi tercatat
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Segmented Focus Selector */}
              <div
                role="group"
                aria-label="Fokus Analisis"
                className="flex items-center gap-1 p-1 bg-gray-100 dark:bg-[#091816] rounded-xl text-xs"
              >
                {FOCUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFocus(opt.id)}
                    className={`px-3 py-1.5 rounded-lg font-medium transition-colors ${
                      focus === opt.id
                        ? 'bg-white dark:bg-[#122b27] text-teal-600 dark:text-teal-400 font-semibold shadow-xs'
                        : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleStartNewConversation}
                disabled={isBlankDraft && !questionInput && !analyzeError && !askError}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50/80 dark:bg-[#091816] hover:bg-teal-100 dark:hover:bg-[#122b27] border border-teal-200/80 dark:border-[#173330] disabled:opacity-50 rounded-xl transition-colors"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                <span>Percakapan Baru</span>
              </button>

              <button
                type="button"
                onClick={() => handleAnalyze()}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-xl shadow-xs transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
                <span>
                  {isAnalyzing
                    ? 'Menganalisis...'
                    : currentAnalysis
                    ? 'Perbarui Analisis'
                    : `Analisis ${displayedMonthShortLabel}`}
                </span>
              </button>
            </div>
          </div>

          {/* Active Month Mismatch Info when resuming historical month session */}
          {activeSession && activeSession.monthKey !== activeMonth && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 py-2 px-3 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-900/50 rounded-xl text-xs text-teal-800 dark:text-teal-300">
              <span>
                Melanjutkan konsultasi periode <strong>{activeSession.monthLabel}</strong> (dashboard
                saat ini menampilkan {activeMonthData.label}).
              </span>
              <button
                type="button"
                onClick={handleStartNewConversation}
                className="font-bold underline hover:text-teal-900 dark:hover:text-teal-200"
              >
                Buat Sesi {activeMonthData.shortLabel}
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
          {!currentAnalysis && !isAnalyzing && !analyzeError && currentThread.length === 0 && (
            <div className="mt-5 grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
              <div className="xl:col-span-7 space-y-2">
                <p className="text-sm font-semibold text-gray-900 dark:text-white">
                  {isBlankDraft
                    ? `Mulai konsultasi baru untuk ${activeMonthData.label}`
                    : `Siap meninjau pola pengeluaran ${displayedMonthLabel}`}
                </p>
                <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400 max-w-2xl">
                  Klik <strong className="text-gray-700 dark:text-gray-200">Analisis {displayedMonthShortLabel}</strong> untuk
                  mengevaluasi distribusi outflow {displayIDR(targetMonthData.outflow)}, atau langsung ketik
                  pertanyaan di bawah. Setiap konsultasi tersimpan otomatis di riwayat agar bisa
                  dilanjutkan kapan saja.
                </p>
              </div>
              <div className="xl:col-span-5 flex flex-wrap gap-2 xl:justify-end">
                {QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleAskQuestion(q)}
                    className="text-left px-3 py-2 text-xs text-gray-700 dark:text-gray-300 bg-gray-50 dark:bg-[#091816] hover:bg-teal-50 dark:hover:bg-teal-950/50 hover:text-teal-700 dark:hover:text-teal-300 border border-gray-200/80 dark:border-[#173330] rounded-xl transition-colors"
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
                    {maskRupiahText(currentAnalysis.headline)}
                  </h3>
                  <p className="text-sm leading-relaxed text-gray-600 dark:text-gray-300">
                    {maskRupiahText(currentAnalysis.executiveSummary)}
                  </p>
                </div>

                <div className="lg:col-span-4 flex flex-col justify-center lg:items-end lg:text-right pt-2 lg:pt-0 lg:pl-5 lg:border-l border-gray-100 dark:border-gray-800">
                  <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
                    Potensi Penghematan / Bulan
                  </span>
                  <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-1">
                    {displayIDR(totalEstimatedSavings)}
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
                    <Compass className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span>Pola Pengeluaran Terdeteksi</span>
                  </div>

                  <div className="divide-y divide-gray-100 dark:divide-gray-800">
                    {currentAnalysis.spendingPatterns.map((pattern, idx) => {
                      const style = getImpactStyle(pattern.impact);
                      return (
                        <div key={idx} className="py-3 first:pt-1 last:pb-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                              {maskRupiahText(pattern.title)}
                            </h4>
                            <span className={`text-xs font-semibold shrink-0 ${style.textClass}`}>
                              {style.label}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-400 mt-1">
                            {maskRupiahText(pattern.detail)}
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
                      {maskRupiahText(currentAnalysis.cashAllocationTip)}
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
                    {currentAnalysis.savingRecommendations.map((rec, idx) => {
                      const matchedCat = targetMonthData.categories.find((c) =>
                        matchesCategoryName(c.name, rec.targetCategory)
                      );
                      const resolvedCategoryName = matchedCat?.name || rec.targetCategory;
                      const currentSpend = matchedCat?.val || 0;
                      const estimatedSave = Math.max(
                        0,
                        Math.round(Number(rec.estimatedMonthlySavings) || 0)
                      );
                      const rawSuggested =
                        currentSpend > 0
                          ? currentSpend > estimatedSave
                            ? currentSpend - estimatedSave
                            : Math.round(currentSpend * 0.8)
                          : estimatedSave > 0
                          ? estimatedSave
                          : 500000;
                      const suggestedBudget = Math.max(10000, Math.round(rawSuggested / 1000) * 1000);
                      const existingBudget = matchedCat?.budget;
                      const isAlreadyMatched =
                        typeof existingBudget === 'number' && existingBudget === suggestedBudget;
                      const recBudgetKey = `${targetMonthData.key}:${idx}:${resolvedCategoryName}`;
                      const isJustApplied = justAppliedBudgetKey === recBudgetKey;

                      return (
                        <div
                          key={idx}
                          className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-gray-900 dark:text-white">
                              {idx + 1}. {maskRupiahText(rec.action)}
                            </p>
                            <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-400 mt-1">
                              {maskRupiahText(rec.rationale)}
                            </p>
                            <p className="text-xs text-gray-400 dark:text-gray-500 mt-1.5">
                              <span>Pos terkait: {resolvedCategoryName}</span>
                              {typeof existingBudget === 'number' && existingBudget > 0 && (
                                <>
                                  <span aria-hidden="true" className="mx-1.5">·</span>
                                  <span className="font-mono tabular-nums text-teal-600 dark:text-teal-400">
                                    Anggaran aktif: {displayIDR(existingBudget)}
                                  </span>
                                </>
                              )}
                            </p>

                            {onApplyBudget && (
                              <div className="mt-2">
                                {isAlreadyMatched || isJustApplied ? (
                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                                    <Check className="w-3.5 h-3.5" />
                                    <span>
                                      Anggaran diterapkan ({displayIDR(suggestedBudget)} / {targetMonthData.shortLabel})
                                    </span>
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onApplyBudget(
                                        targetMonthData.key,
                                        resolvedCategoryName,
                                        suggestedBudget
                                      );
                                      setJustAppliedBudgetKey(recBudgetKey);
                                      setTimeout(() => {
                                        setJustAppliedBudgetKey((curr) =>
                                          curr === recBudgetKey ? null : curr
                                        );
                                      }, 2500);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200/80 dark:border-teal-800/70 rounded-lg transition-colors"
                                  >
                                    <Wallet className="w-3.5 h-3.5" />
                                    <span>
                                      Terapkan ke Anggaran ({displayIDR(suggestedBudget)})
                                    </span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="sm:text-right shrink-0">
                            <span className="text-xs text-gray-400 block">Estimasi hemat</span>
                            <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                              +{displayIDR(rec.estimatedMonthlySavings)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Follow-up Q&A */}
          <div className="mt-6 pt-5 border-t border-gray-100 dark:border-[#173330]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-xs font-bold text-gray-800 dark:text-gray-200 uppercase tracking-tight">
                <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <span>Konsultasi Berkelanjutan ({displayedMonthShortLabel})</span>
              </div>

              {(currentAnalysis || currentThread.length > 0) && (
                <div className="flex flex-wrap gap-2">
                  {QUICK_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={isAsking}
                      onClick={() => handleAskQuestion(q)}
                      className="text-xs text-teal-600 dark:text-teal-400 hover:underline disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Thread History */}
            {(currentThread.length > 0 || isAsking) && (
              <div className="mb-3 space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {currentThread.map((msg) => {
                  const msgTime = formatMessageTime(msg.createdAt);
                  return (
                    <div
                      key={msg.id}
                      className={`p-3.5 rounded-xl text-xs leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-teal-50/80 dark:bg-teal-950/40 text-gray-900 dark:text-gray-100 ml-8'
                          : 'bg-gray-50 dark:bg-[#091816] text-gray-700 dark:text-gray-200 mr-4 whitespace-pre-line'
                      }`}
                    >
                      <span className="block text-[11px] font-semibold text-gray-400 dark:text-gray-500 mb-1">
                        <span>{msg.role === 'user' ? 'Pertanyaan Anda' : 'Saran Penasihat'}</span>
                        {msgTime && (
                          <>
                            <span aria-hidden="true" className="mx-1">·</span>
                            <span className="font-mono tabular-nums">{msgTime}</span>
                          </>
                        )}
                      </span>
                      {maskRupiahText(msg.text)}
                    </div>
                  );
                })}
                {isAsking && (
                  <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-[#091816] text-xs text-gray-500 dark:text-gray-400 mr-4">
                    Menyusun jawaban lanjutan berdasarkan data {displayedMonthLabel}...
                  </div>
                )}
                <div ref={threadEndRef} />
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
                placeholder={
                  currentThread.length > 0
                    ? 'Lanjutkan konsultasi atau tanyakan detail tindak lanjut...'
                    : `Tanya strategi hemat atau target tabungan untuk ${displayedMonthLabel}...`
                }
                disabled={isAsking}
                className="flex-1 px-3.5 py-2.5 text-xs bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={isAsking || !questionInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-xl transition-colors shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isAsking ? 'Mengirim...' : 'Kirim'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
};
