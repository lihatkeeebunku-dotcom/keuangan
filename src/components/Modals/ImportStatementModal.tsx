import React, { useMemo, useRef, useState } from 'react';
import {
  AccountMetadata,
  CustomCategory,
  MonthCategory,
  MonthKey,
  MonthTransaction,
} from '../../types/financial';
import { DEFAULT_ACCOUNTS } from '../../utils/accountUtils';
import { formatIDR } from '../../utils/formatters';
import { formatMonthDayMeta } from '../../utils/quickParser';
import { ALL_EXPENSE_CATEGORIES, getCategoryVisuals } from '../../utils/autoCategorizer';
import { INTERNAL_TRANSFER_TAG } from '../../utils/transactionUtils';
import { ParsedStatementRow, parseBankStatementInput } from '../../utils/statementParser';
import { FileSpreadsheet, Upload, CheckCircle2, X } from 'lucide-react';

interface ImportStatementModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeMonth: MonthKey;
  monthLabel: string;
  categories: MonthCategory[];
  accounts?: AccountMetadata[];
  customCategories?: CustomCategory[];
  onImportBatch: (entries: { tx: Omit<MonthTransaction, 'id'>; accountId: string }[]) => void;
}

export const ImportStatementModal: React.FC<ImportStatementModalProps> = ({
  isOpen,
  onClose,
  activeMonth,
  monthLabel,
  categories,
  accounts = DEFAULT_ACCOUNTS,
  customCategories = [],
  onImportBatch,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [accountId, setAccountId] = useState<string>(
    accounts.find((a) => a.id === 'mandiri')?.id || accounts[0]?.id || 'mandiri'
  );
  const [rawText, setRawText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedStatementRow[]>([]);

  const selectedRows = useMemo(() => parsedRows.filter((r) => r.selected), [parsedRows]);

  const summary = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    let totalTransfer = 0;
    for (const r of selectedRows) {
      if (r.isIncome) totalIn += r.amount;
      else if (r.isTransfer) totalTransfer += r.amount;
      else totalOut += r.amount;
    }
    return { totalIn, totalOut, totalTransfer };
  }, [selectedRows]);

  if (!isOpen) return null;

  const handleParseText = (text: string, targetAcc: string = accountId) => {
    setRawText(text);
    const rows = parseBankStatementInput(text, activeMonth, categories, targetAcc);
    setParsedRows(rows);
  };

  const handleCsvUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      handleParseText(content, accountId);
    };
    reader.readAsText(file);
  };

  const toggleRow = (tempId: string) => {
    setParsedRows((prev) =>
      prev.map((r) => (r.tempId === tempId ? { ...r, selected: !r.selected } : r))
    );
  };

  const toggleRowType = (tempId: string) => {
    setParsedRows((prev) =>
      prev.map((r) => {
        if (r.tempId !== tempId) return r;
        // Cycle: Keluar -> Masuk -> Transfer -> Keluar
        if (!r.isIncome && !r.isTransfer) {
          return {
            ...r,
            isIncome: true,
            isTransfer: false,
            tag: 'Payroll',
            tagBg: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
          };
        }
        if (r.isIncome) {
          return {
            ...r,
            isIncome: false,
            isTransfer: true,
            tag: INTERNAL_TRANSFER_TAG,
            tagBg: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
          };
        }
        const visuals = getCategoryVisuals('Lainnya', false, customCategories);
        return {
          ...r,
          isIncome: false,
          isTransfer: false,
          tag: 'Lainnya',
          tagBg: visuals.tagBg,
        };
      })
    );
  };

  const changeRowCategory = (tempId: string, nextTag: string) => {
    setParsedRows((prev) =>
      prev.map((r) => {
        if (r.tempId !== tempId) return r;
        if (nextTag === INTERNAL_TRANSFER_TAG) {
          return {
            ...r,
            isIncome: false,
            isTransfer: true,
            tag: INTERNAL_TRANSFER_TAG,
            tagBg: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
          };
        }
        const visuals = getCategoryVisuals(nextTag, false, customCategories);
        return {
          ...r,
          isIncome: false,
          isTransfer: false,
          tag: nextTag,
          tagBg: visuals.tagBg,
        };
      })
    );
  };

  const categoryChoices = Array.from(
    new Set([
      ...categories.map((c) => c.name),
      ...customCategories.map((c) => c.name),
      ...ALL_EXPENSE_CATEGORIES,
      INTERNAL_TRANSFER_TAG,
    ].filter(Boolean))
  );

  const handleImportConfirm = () => {
    if (selectedRows.length === 0) return;

    const batch = selectedRows.map((row) => ({
      accountId,
      tx: {
        title: row.title,
        meta: formatMonthDayMeta(row.date, accountId, accounts),
        tag: row.isIncome ? 'Payroll' : row.isTransfer ? INTERNAL_TRANSFER_TAG : row.tag,
        tagBg: row.tagBg,
        amt: row.amount,
        isIncome: row.isIncome,
        date: row.date,
        accountId,
        notes: row.isTransfer
          ? 'Transfer antar rekening (impor mutasi)'
          : 'Impor mutasi rekening',
      },
    }));

    onImportBatch(batch);
    setRawText('');
    setParsedRows([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Impor Mutasi Rekening & CSV ({monthLabel})
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Unggah CSV mutasi bank atau tempel teks mutasi m-banking sekaligus
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto text-xs flex-1">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
                Rekening Tujuan Impor
              </label>
              <select
                value={accountId}
                onChange={(e) => {
                  const nextAcc = e.target.value;
                  setAccountId(nextAcc);
                  if (rawText.trim()) handleParseText(rawText, nextAcc);
                }}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt"
              className="hidden"
              onChange={(e) => {
                handleCsvUpload(e.target.files?.[0]);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-[#122b27] dark:hover:bg-[#183833] text-gray-800 dark:text-gray-100 font-semibold transition-colors"
            >
              <Upload className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Pilih File CSV / TXT</span>
            </button>
          </div>

          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Tempel Teks Mutasi M-Banking atau Isi CSV
            </label>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => handleParseText(e.target.value)}
              placeholder={'Contoh baris mutasi:\n01/12 QRIS WARUNG BU TINI 25.000 DB\n02/12 TRF MASUK GAJI BPD +5.150.000 CR\n03/12 INDOMARET SLEMAN 48.500 DB'}
              className="w-full p-3 rounded-xl bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] text-gray-800 dark:text-gray-200 font-mono text-[11px] focus:outline-none focus:border-teal-500"
            />
          </div>

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-gray-800 dark:text-gray-200">
                  Terdeteksi {parsedRows.length} baris ({selectedRows.length} dipilih)
                </span>
                <div className="flex items-center gap-3 font-mono">
                  <span className="text-emerald-600 dark:text-emerald-400">
                    +{formatIDR(summary.totalIn)}
                  </span>
                  <span className="text-rose-500 dark:text-rose-400">
                    -{formatIDR(summary.totalOut)}
                  </span>
                  {summary.totalTransfer > 0 && (
                    <span className="text-teal-600 dark:text-teal-400">
                      ⇄{formatIDR(summary.totalTransfer)}
                    </span>
                  )}
                </div>
              </div>

              <div className="max-h-56 overflow-y-auto border border-gray-200 dark:border-[#173330] rounded-xl divide-y divide-gray-100 dark:divide-[#173330]">
                {parsedRows.map((row) => (
                  <div
                    key={row.tempId}
                    className={`flex items-center justify-between gap-2 p-2.5 ${
                      row.selected
                        ? 'bg-white dark:bg-[#0d1f1d]'
                        : 'bg-gray-50/70 dark:bg-[#091816] opacity-50'
                    }`}
                  >
                    <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={() => toggleRow(row.tempId)}
                        className="rounded border-gray-300 text-teal-600 focus:ring-teal-500"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-gray-800 dark:text-gray-100 truncate">
                          {row.title}
                        </p>
                        <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mt-0.5">
                          <span>{row.date}</span>
                          <span>·</span>
                          {row.isIncome ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Payroll
                            </span>
                          ) : (
                            <select
                              value={row.tag}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => changeRowCategory(row.tempId, e.target.value)}
                              className="bg-transparent text-[10px] font-semibold text-gray-600 dark:text-gray-300 border-b border-dashed border-gray-300 dark:border-gray-700 focus:outline-none focus:border-teal-500 max-w-[155px] truncate"
                            >
                              {categoryChoices.map((cat) => (
                                <option key={cat} value={cat} className="bg-white dark:bg-[#0d1f1d]">
                                  {cat}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      </div>
                    </label>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleRowType(row.tempId)}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          row.isIncome
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : row.isTransfer
                            ? 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                            : 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                        title="Klik untuk tukar Keluar / Masuk / Transfer"
                      >
                        {row.isIncome ? 'Masuk' : row.isTransfer ? 'Transfer' : 'Keluar'}
                      </button>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          row.isIncome
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : row.isTransfer
                            ? 'text-teal-600 dark:text-teal-400'
                            : 'text-rose-500 dark:text-rose-400'
                        }`}
                      >
                        {row.isIncome ? '+' : row.isTransfer ? '' : '-'}
                        {formatIDR(row.amount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100 dark:border-[#173330] bg-gray-50/50 dark:bg-[#091816]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={selectedRows.length === 0}
            onClick={handleImportConfirm}
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-xs transition-colors disabled:opacity-50"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Impor ({selectedRows.length}) Transaksi</span>
          </button>
        </div>
      </div>
    </div>
  );
};
