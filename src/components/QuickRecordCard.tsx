import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccountBalances,
  AccountMetadata,
  CustomCategory,
  MonthCategory,
  MonthKey,
  MonthTransaction,
} from '../types/financial';
import { DEFAULT_ACCOUNTS, getAccountLabel } from '../utils/accountUtils';
import { formatIDR } from '../utils/formatters';
import { getDefaultDateForMonth, parseQuickActions, QuickAction } from '../utils/quickParser';
import { usePrivacy } from '../context/PrivacyContext';
import {
  Zap,
  ArrowLeftRight,
  Scale,
  Camera,
  FileSpreadsheet,
  Plus,
  Check,
  X,
} from 'lucide-react';

interface QuickRecordCardProps {
  activeMonth: MonthKey;
  monthLabel: string;
  categories?: MonthCategory[];
  balances?: AccountBalances;
  accounts?: AccountMetadata[];
  customCategories?: CustomCategory[];
  onExecuteQuickActions?: (actions: QuickAction[]) => void;
  onAddTransaction?: (tx: Omit<MonthTransaction, 'id'>, targetAccountId: string) => void;
  onAddTransactionsBatch?: (entries: { tx: Omit<MonthTransaction, 'id'>; accountId: string }[]) => void;
  onOpenAddModal?: () => void;
  onOpenScanReceipt?: () => void;
  onOpenImportStatement?: () => void;
  variant?: 'standalone' | 'embedded';
}

function parseNominalInput(raw: string): number | null {
  const cleaned = raw.trim().toLowerCase().replace(/^rp\.?\s*/, '');
  if (!cleaned) return null;

  const unitMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)$/);
  if (unitMatch) {
    const num = parseFloat(unitMatch[1].replace(',', '.'));
    if (!Number.isFinite(num)) return null;
    const mult = unitMatch[2] === 'jt' || unitMatch[2] === 'juta' ? 1000000 : 1000;
    return Math.round(num * mult);
  }

  const digitsOnly = cleaned.replace(/[^0-9]/g, '');
  if (!digitsOnly) return null;
  const val = parseInt(digitsOnly, 10);
  return Number.isFinite(val) ? val : null;
}

export const QuickRecordCard: React.FC<QuickRecordCardProps> = ({
  activeMonth,
  monthLabel,
  categories = [],
  balances,
  accounts = DEFAULT_ACCOUNTS,
  customCategories = [],
  onExecuteQuickActions,
  onAddTransaction,
  onAddTransactionsBatch,
  onOpenAddModal,
  onOpenScanReceipt,
  onOpenImportStatement,
  variant = 'standalone',
}) => {
  const { isPrivacyMode, displayIDR } = usePrivacy();
  const [quickInput, setQuickInput] = useState('');
  const [quickFeedback, setQuickFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

  // Tap-to-correct inline balance panel state
  const [isCorrectionOpen, setIsCorrectionOpen] = useState(false);
  const [selectedCorrectionAccId, setSelectedCorrectionAccId] = useState<string | null>(null);
  const [correctionMode, setCorrectionMode] = useState<'set' | 'delta'>('set');
  const [deltaSign, setDeltaSign] = useState<'-' | '+'>('-');
  const [correctionAmountStr, setCorrectionAmountStr] = useState('');
  const [correctionError, setCorrectionError] = useState<string | null>(null);
  const correctionInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isCorrectionOpen && selectedCorrectionAccId) {
      setTimeout(() => correctionInputRef.current?.focus(), 40);
    }
  }, [isCorrectionOpen, selectedCorrectionAccId]);

  const quickPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    return parseQuickActions(quickInput, activeMonth, categories, accounts, customCategories);
  }, [quickInput, activeMonth, categories, accounts, customCategories]);

  const previewSummaries = useMemo(() => {
    if (!quickPreview || !quickPreview.ok) return [];
    const simBalances: AccountBalances = balances
      ? { ...balances }
      : { sleman: 0, bpd: 0, mandiri: 0, dompet: 0 };

    return quickPreview.actions.map((action) => {
      if (action.kind === 'transaction') {
        simBalances[action.accountId] =
          (simBalances[action.accountId] || 0) +
          (action.tx.isIncome ? action.tx.amt : -action.tx.amt);
        return {
          kind: 'transaction' as const,
          label: `${action.tx.title} (${action.tx.isIncome ? '+' : '-'}${formatIDR(action.tx.amt)} · ${action.tx.tag})`,
        };
      }
      if (action.kind === 'transfer') {
        simBalances[action.from] = Math.max(0, (simBalances[action.from] || 0) - action.amount);
        simBalances[action.to] = (simBalances[action.to] || 0) + action.amount;
        return {
          kind: 'transfer' as const,
          label: `Transfer ${getAccountLabel(action.from, accounts)} → ${getAccountLabel(action.to, accounts)} (${formatIDR(action.amount)})`,
        };
      }
      const prevBal = simBalances[action.accountId] || 0;
      const delta = action.mode === 'set' ? action.amount - prevBal : action.amount;
      const targetBal = prevBal + delta;
      simBalances[action.accountId] = targetBal;
      const deltaText =
        delta === 0
          ? 'Selisih Rp 0'
          : `Selisih ${delta > 0 ? '+' : '-'}${formatIDR(Math.abs(delta))}`;
      return {
        kind: 'correction' as const,
        label: `Koreksi ${getAccountLabel(action.accountId, accounts)} → ${formatIDR(targetBal)} (${deltaText})`,
      };
    });
  }, [quickPreview, balances, accounts]);

  const appendTemplate = (snippet: string) => {
    setQuickInput((prev) => (prev.trim() ? `${prev.trimEnd()}\n${snippet}` : snippet));
    if (quickFeedback) setQuickFeedback(null);
  };

  const submitQuickEntries = () => {
    if (!onExecuteQuickActions && !onAddTransaction && !onAddTransactionsBatch) return;
    const parsed = parseQuickActions(quickInput, activeMonth, categories, accounts, customCategories);
    if (!parsed.ok) {
      setQuickFeedback({ type: 'error', text: parsed.error });
      return;
    }

    if (onExecuteQuickActions) {
      onExecuteQuickActions(parsed.actions);
    } else {
      const txOnly = parsed.actions.filter(
        (a): a is Extract<QuickAction, { kind: 'transaction' }> => a.kind === 'transaction'
      );
      if (onAddTransactionsBatch) {
        onAddTransactionsBatch(txOnly.map((t) => ({ tx: t.tx, accountId: t.accountId })));
      } else if (onAddTransaction) {
        txOnly.forEach((t) => onAddTransaction(t.tx, t.accountId));
      }
    }

    const count = parsed.actions.length;
    let feedbackText = `Berhasil mengeksekusi ${count} perintah sekaligus!`;
    if (count === 1) {
      const single = parsed.actions[0];
      if (single.kind === 'transaction') {
        feedbackText = `Tercatat [${single.tx.tag}]: ${single.tx.title} (${single.tx.isIncome ? '+' : '-'}${formatIDR(single.tx.amt)})`;
      } else if (single.kind === 'transfer') {
        feedbackText = `Transfer berhasil: ${getAccountLabel(single.from, accounts)} → ${getAccountLabel(single.to, accounts)} (${formatIDR(single.amount)})`;
      } else {
        feedbackText = `Saldo ${getAccountLabel(single.accountId, accounts)} berhasil dikoreksi!`;
      }
    }

    setQuickInput('');
    setQuickFeedback({ type: 'success', text: feedbackText });
    setTimeout(() => setQuickFeedback(null), 3200);
  };

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuickEntries();
  };

  const toggleCorrectionPanel = () => {
    setIsCorrectionOpen((prev) => {
      const next = !prev;
      if (next) {
        setCorrectionError(null);
        setCorrectionAmountStr('');
        setQuickFeedback(null);
      }
      return next;
    });
  };

  const handleSelectCorrectionAccount = (accId: string) => {
    setSelectedCorrectionAccId(accId);
    setCorrectionError(null);
    setCorrectionAmountStr('');
  };

  const selectedCorrectionAccount = accounts.find((a) => a.id === selectedCorrectionAccId) || null;
  const currentSelectedBalance = selectedCorrectionAccount
    ? Number(balances?.[selectedCorrectionAccount.id]) || 0
    : 0;
  const parsedCorrectionVal = parseNominalInput(correctionAmountStr);

  const computedCorrectionPreview = useMemo(() => {
    if (!selectedCorrectionAccount || parsedCorrectionVal === null) return null;
    if (correctionMode === 'set') {
      const targetBal = parsedCorrectionVal;
      const delta = targetBal - currentSelectedBalance;
      return { targetBal, delta, amountArg: targetBal };
    }
    const signedDelta = deltaSign === '+' ? parsedCorrectionVal : -parsedCorrectionVal;
    const targetBal = currentSelectedBalance + signedDelta;
    return { targetBal, delta: signedDelta, amountArg: signedDelta };
  }, [
    selectedCorrectionAccount,
    parsedCorrectionVal,
    correctionMode,
    currentSelectedBalance,
    deltaSign,
  ]);

  const handleCorrectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCorrectionAccount) {
      setCorrectionError('Pilih rekening yang akan dikoreksi terlebih dahulu.');
      return;
    }
    if (parsedCorrectionVal === null) {
      setCorrectionError('Masukkan nominal koreksi saldo yang valid.');
      return;
    }
    if (!computedCorrectionPreview || computedCorrectionPreview.delta === 0) {
      setCorrectionError('Saldo baru sama dengan saldo saat ini (tidak ada perubahan).');
      return;
    }

    if (onExecuteQuickActions) {
      onExecuteQuickActions([
        {
          kind: 'correction',
          accountId: selectedCorrectionAccount.id,
          mode: correctionMode,
          amount: computedCorrectionPreview.amountArg,
          date: getDefaultDateForMonth(activeMonth),
        },
      ]);
    }

    const diffLabel =
      computedCorrectionPreview.delta > 0
        ? `+${formatIDR(computedCorrectionPreview.delta)}`
        : `-${formatIDR(Math.abs(computedCorrectionPreview.delta))}`;

    setIsCorrectionOpen(false);
    setSelectedCorrectionAccId(null);
    setCorrectionAmountStr('');
    setCorrectionError(null);
    setQuickFeedback({
      type: 'success',
      text: `Saldo ${selectedCorrectionAccount.name} dikoreksi menjadi ${formatIDR(computedCorrectionPreview.targetBal)} (${diffLabel}).`,
    });
    setTimeout(() => setQuickFeedback(null), 3500);
  };

  const formContent = (
    <div>
      <form onSubmit={handleQuickSubmit}>
        <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-start">
          <div className="relative flex-1">
            <Zap className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 absolute left-3 top-2.5" />
            <textarea
              rows={quickInput.includes('\n') ? Math.min(5, quickInput.split('\n').length + 1) : 2}
              placeholder={
                'Catat cepat transaksi atau transfer:\nBensin 20rb dompet\nTrf bpd ke mandiri 500rb'
              }
              value={quickInput}
              onChange={(e) => {
                setQuickInput(e.target.value);
                if (quickFeedback) setQuickFeedback(null);
              }}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault();
                  submitQuickEntries();
                }
              }}
              className="w-full pl-8 pr-3 py-2 text-xs leading-relaxed bg-teal-50/45 dark:bg-[#091816] border border-teal-100 dark:border-[#1b3d38] rounded-lg text-gray-800 dark:text-gray-200 placeholder:text-gray-400 focus:outline-none focus:border-teal-500 resize-y"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 sm:py-2.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors shrink-0 shadow-xs"
          >
            {quickPreview && quickPreview.ok && quickPreview.actions.length > 1
              ? `Catat (${quickPreview.actions.length})`
              : '+ Catat Sekarang'}
          </button>
        </div>

        {/* Quick Command Shortcut Helpers */}
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-gray-400 dark:text-gray-500">Aksi cepat:</span>
            <button
              type="button"
              onClick={() => appendTemplate('Bensin 20rb dompet')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 hover:bg-gray-200 dark:bg-[#122b27] dark:hover:bg-[#183833] text-gray-600 dark:text-gray-300 transition-colors"
            >
              <Zap className="w-2.5 h-2.5 text-amber-500" />
              <span>Transaksi</span>
            </button>
            <button
              type="button"
              onClick={() => appendTemplate('Trf bpd ke mandiri 500rb')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-100 hover:bg-gray-200 dark:bg-[#122b27] dark:hover:bg-[#183833] text-gray-600 dark:text-gray-300 transition-colors"
            >
              <ArrowLeftRight className="w-2.5 h-2.5 text-teal-600 dark:text-teal-400" />
              <span>Transfer Rekening</span>
            </button>
            {onExecuteQuickActions && (
              <button
                type="button"
                onClick={toggleCorrectionPanel}
                aria-expanded={isCorrectionOpen}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md font-semibold transition-colors ${
                  isCorrectionOpen
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60'
                }`}
              >
                <Scale className="w-2.5 h-2.5" />
                <span>Koreksi Saldo</span>
              </button>
            )}
          </div>
          <span className="hidden sm:inline text-gray-400 dark:text-gray-500">
            Ctrl+Enter = Simpan
          </span>
        </div>

        {previewSummaries.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/30 border border-teal-100/80 dark:border-teal-900/40 rounded-lg px-2.5 py-1.5">
            <span className="font-semibold">{previewSummaries.length} terdeteksi:</span>
            {previewSummaries.map((item, idx) => (
              <span key={idx} className="truncate max-w-[320px]">
                {item.label}
              </span>
            ))}
          </div>
        )}
      </form>

      {/* Inline Tap-Account Balance Correction Panel */}
      {isCorrectionOpen && (
        <div className="mt-2.5 p-3.5 rounded-xl bg-gray-50/90 dark:bg-[#091816] border border-teal-200/80 dark:border-[#1b3d38] space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                <Scale className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Koreksi Saldo Rekening</span>
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Tap rekening yang ingin dikoreksi lalu isi nominalnya
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setIsCorrectionOpen(false);
                setCorrectionError(null);
              }}
              aria-label="Tutup panel koreksi saldo"
              className="p-1 text-gray-400 hover:text-gray-700 dark:hover:text-white rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Step 1: Account Tap Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {accounts.map((acc) => {
              const bal = Number(balances?.[acc.id]) || 0;
              const isSelected = selectedCorrectionAccId === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => handleSelectCorrectionAccount(acc.id)}
                  className={`text-left p-2.5 rounded-xl border transition-all ${
                    isSelected
                      ? 'bg-white dark:bg-[#122b27] border-teal-500 ring-1 ring-teal-500/40 shadow-xs'
                      : 'bg-white/70 dark:bg-[#0d1f1d] border-gray-200/80 dark:border-[#173330] hover:border-teal-300 dark:hover:border-teal-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <span
                      className="w-4 h-1 rounded-full shrink-0"
                      style={{ backgroundColor: acc.accentHex || '#0d9488' }}
                    />
                    {isSelected && (
                      <Check className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
                    )}
                  </div>
                  <p className="font-semibold text-gray-900 dark:text-white truncate text-[11px]">
                    {acc.name}
                  </p>
                  <p className="font-mono tabular-nums text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 truncate">
                    {displayIDR(bal)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Step 2: Nominal Input for Selected Account */}
          {selectedCorrectionAccount && (
            <form
              onSubmit={handleCorrectionSubmit}
              className="pt-2.5 border-t border-gray-200/70 dark:border-[#173330] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-gray-600 dark:text-gray-300">
                  Saldo <strong className="text-gray-900 dark:text-white">{selectedCorrectionAccount.name}</strong>{' '}
                  saat ini:{' '}
                  <span className="font-mono font-bold tabular-nums text-gray-900 dark:text-white">
                    {displayIDR(currentSelectedBalance)}
                  </span>
                </span>

                {/* Mode Switcher: Saldo Baru vs Perubahan (+/-) */}
                <div className="inline-flex items-center gap-1 p-0.5 bg-gray-200/70 dark:bg-[#0d1f1d] rounded-lg text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setCorrectionMode('set');
                      setCorrectionError(null);
                    }}
                    className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                      correctionMode === 'set'
                        ? 'bg-white dark:bg-teal-600 text-teal-700 dark:text-white shadow-2xs'
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    Saldo Baru
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCorrectionMode('delta');
                      setCorrectionError(null);
                    }}
                    className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                      correctionMode === 'delta'
                        ? 'bg-white dark:bg-teal-600 text-teal-700 dark:text-white shadow-2xs'
                        : 'text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    Perubahan (+/-)
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                {correctionMode === 'delta' && (
                  <div className="inline-flex rounded-lg border border-gray-200 dark:border-[#173330] overflow-hidden shrink-0 self-start">
                    <button
                      type="button"
                      onClick={() => setDeltaSign('-')}
                      className={`px-3 py-2 font-bold text-xs transition-colors ${
                        deltaSign === '-'
                          ? 'bg-rose-600 text-white'
                          : 'bg-white dark:bg-[#0d1f1d] text-gray-500 dark:text-gray-400'
                      }`}
                    >
                      − Kurang
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeltaSign('+')}
                      className={`px-3 py-2 font-bold text-xs transition-colors ${
                        deltaSign === '+'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white dark:bg-[#0d1f1d] text-gray-500 dark:text-gray-400'
                      }`}
                    >
                      + Tambah
                    </button>
                  </div>
                )}

                <div className="relative flex-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-400">
                    Rp
                  </span>
                  <input
                    ref={correctionInputRef}
                    type="text"
                    inputMode="numeric"
                    value={correctionAmountStr}
                    onChange={(e) => {
                      setCorrectionAmountStr(e.target.value);
                      if (correctionError) setCorrectionError(null);
                    }}
                    placeholder={
                      correctionMode === 'set'
                        ? 'Isi saldo nyata sekarang (cth: 250000 atau 250rb)'
                        : 'Isi nominal selisih (cth: 25000 atau 25rb)'
                    }
                    className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-white dark:bg-[#0d1f1d] border border-gray-200 dark:border-[#173330] rounded-lg text-gray-900 dark:text-white placeholder:font-sans placeholder:text-gray-400 focus:outline-none focus:border-teal-500"
                  />
                </div>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-xs transition-colors shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan Koreksi</span>
                </button>
              </div>

              {computedCorrectionPreview && (
                <p className="text-[11px] text-gray-600 dark:text-gray-300">
                  <span>Saldo akhir menjadi: </span>
                  <strong className="font-mono tabular-nums text-gray-900 dark:text-white">
                    {displayIDR(computedCorrectionPreview.targetBal)}
                  </strong>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      computedCorrectionPreview.delta > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : computedCorrectionPreview.delta < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-gray-400'
                    }`}
                  >
                    Selisih{' '}
                    {computedCorrectionPreview.delta > 0
                      ? `+${displayIDR(computedCorrectionPreview.delta)}`
                      : computedCorrectionPreview.delta < 0
                      ? `-${displayIDR(Math.abs(computedCorrectionPreview.delta))}`
                      : isPrivacyMode
                      ? 'Rp ••••••'
                      : 'Rp 0'}
                  </span>
                </p>
              )}

              {correctionError && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {correctionError}
                </p>
              )}
            </form>
          )}
        </div>
      )}

      {quickFeedback && (
        <p
          className={`mt-1.5 text-[11px] font-medium ${
            quickFeedback.type === 'error'
              ? 'text-rose-500 dark:text-rose-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {quickFeedback.text}
        </p>
      )}
    </div>
  );

  if (variant === 'embedded') {
    return <div className="mb-3.5">{formContent}</div>;
  }

  return (
    <section
      aria-label="Catat Transaksi Cepat"
      className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl p-5 shadow-xs transition-colors"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-teal-500 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-gray-900 dark:text-white tracking-tight">
              Catat Transaksi Cepat
            </h2>
            <p className="text-[11px] text-gray-400 dark:text-gray-500 truncate">
              Periode {monthLabel} · Langsung simpan ke riwayat & saldo rekening
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
          {onOpenScanReceipt && (
            <button
              type="button"
              onClick={onOpenScanReceipt}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Scan Struk</span>
            </button>
          )}

          {onOpenImportStatement && (
            <button
              type="button"
              onClick={onOpenImportStatement}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 dark:bg-[#122b27] dark:text-gray-200 dark:hover:bg-[#183833] rounded-lg transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Impor Mutasi</span>
            </button>
          )}

          {onOpenAddModal && (
            <button
              type="button"
              onClick={onOpenAddModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Manual</span>
            </button>
          )}
        </div>
      </div>

      {formContent}
    </section>
  );
};
