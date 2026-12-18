import React, { useEffect, useRef, useState } from 'react';
import {
  AccountMetadata,
  CustomCategory,
  MonthCategory,
  MonthKey,
  MonthTransaction,
  ReceiptScanResult,
} from '../../types/financial';
import { DEFAULT_ACCOUNTS } from '../../utils/accountUtils';
import { formatMonthDayMeta, getDefaultDateForMonth } from '../../utils/quickParser';
import {
  ALL_EXPENSE_CATEGORIES,
  detectTransactionCategory,
  getCategoryVisuals,
} from '../../utils/autoCategorizer';
import { INTERNAL_TRANSFER_TAG } from '../../utils/transactionUtils';
import { postJsonApi } from '../../utils/apiFetch';
import { Camera, Upload, Sparkles, Loader2, CheckCircle2, X, AlertCircle } from 'lucide-react';

interface ScanReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeMonth: MonthKey;
  monthLabel: string;
  categories: MonthCategory[];
  accounts?: AccountMetadata[];
  customCategories?: CustomCategory[];
  onSaveTransaction: (tx: Omit<MonthTransaction, 'id'>, targetAccountId: string) => void;
}

function inferImageMimeType(file: File): string {
  if (file.type && file.type.startsWith('image/')) {
    return file.type === 'image/jpg' ? 'image/jpeg' : file.type.toLowerCase();
  }
  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.heic')) return 'image/heic';
  if (lowerName.endsWith('.heif')) return 'image/heif';
  return 'image/jpeg';
}

function isSupportedReceiptFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

async function compressImageToBase64(file: File): Promise<{ dataUrl: string; mimeType: string }> {
  if (!isSupportedReceiptFile(file)) {
    throw new Error('Format file belum didukung. Gunakan foto JPG, PNG, atau WebP.');
  }

  const inferredMime = inferImageMimeType(file);
  const objectUrl = URL.createObjectURL(file);

  try {
    const loadedImg = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('BROWSER_CANNOT_DECODE'));
      img.src = objectUrl;
    });

    const renderScaledJpeg = (maxDim: number, quality: number) => {
      let { naturalWidth: width, naturalHeight: height } = loadedImg;
      if (!width || !height) {
        width = loadedImg.width || 1024;
        height = loadedImg.height || 1024;
      }
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * ratio));
        height = Math.max(1, Math.round(height * ratio));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      // Fill white background so transparent PNG screenshots don't turn black in JPEG
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(loadedImg, 0, 0, width, height);
      return canvas.toDataURL('image/jpeg', quality);
    };

    let compressed = renderScaledJpeg(1280, 0.8);
    if (compressed && compressed.length > 1_500_000) {
      compressed = renderScaledJpeg(1024, 0.72);
    }
    if (compressed && compressed.length > 1_500_000) {
      compressed = renderScaledJpeg(880, 0.65);
    }

    if (compressed) {
      return { dataUrl: compressed, mimeType: 'image/jpeg' };
    }

    const rawUrl = await readFileAsDataUrl(file);
    return { dataUrl: rawUrl, mimeType: inferredMime };
  } catch (err) {
    if (err instanceof Error && err.message === 'BROWSER_CANNOT_DECODE') {
      if (file.size > 5 * 1024 * 1024) {
        throw new Error(
          'Ukuran foto terlalu besar dan formatnya tidak bisa dikompresi otomatis. Gunakan foto JPG/PNG atau tangkapan layar (screenshot).'
        );
      }
      if (inferredMime === 'image/heic' || inferredMime === 'image/heif') {
        const rawUrl = await readFileAsDataUrl(file);
        return { dataUrl: rawUrl, mimeType: inferredMime };
      }
      throw new Error(
        'Gambar tidak dapat dibuka atau file rusak. Silakan pilih foto JPG/PNG lain.'
      );
    }
    throw err;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const ScanReceiptModal: React.FC<ScanReceiptModalProps> = ({
  isOpen,
  onClose,
  activeMonth,
  monthLabel,
  categories,
  accounts = DEFAULT_ACCOUNTS,
  customCategories = [],
  onSaveTransaction,
}) => {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastFileRef = useRef<File | null>(null);
  const wasOpenRef = useRef(false);
  const lastMonthRef = useRef(activeMonth);

  const defaultAccId =
    accounts.find((a) => a.id === 'mandiri')?.id || accounts[0]?.id || 'mandiri';

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [confidenceNote, setConfidenceNote] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [date, setDate] = useState(() => getDefaultDateForMonth(activeMonth));
  const [isIncome, setIsIncome] = useState(false);
  const [accountId, setAccountId] = useState<string>(defaultAccId);
  const [tag, setTag] = useState('Konsumsi, Kuliner & Jajan');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    const monthChangedWhileOpen = isOpen && lastMonthRef.current !== activeMonth;
    wasOpenRef.current = isOpen;
    lastMonthRef.current = activeMonth;

    if (justOpened || monthChangedWhileOpen) {
      lastFileRef.current = null;
      setPreviewUrl(null);
      setIsScanning(false);
      setScanError(null);
      setConfidenceNote(null);
      setTitle('');
      setAmountStr('');
      setDate(getDefaultDateForMonth(activeMonth));
      setIsIncome(false);
      setAccountId(defaultAccId);
      setTag(categories[0]?.name || 'Konsumsi, Kuliner & Jajan');
      setNotes('');
    }
  }, [isOpen, activeMonth, categories, defaultAccId]);

  if (!isOpen) return null;

  const categoryOptions = Array.from(
    new Set([
      ...categories.map((c) => c.name),
      ...customCategories.map((c) => c.name),
      ...ALL_EXPENSE_CATEGORIES,
      INTERNAL_TRANSFER_TAG,
      tag,
    ].filter(Boolean))
  );

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    lastFileRef.current = file;
    setScanError(null);
    setConfidenceNote(null);
    setIsScanning(true);

    try {
      const { dataUrl, mimeType } = await compressImageToBase64(file);
      setPreviewUrl(dataUrl);

      const mergedCatNames = Array.from(
        new Set([
          ...categories.map((c) => c.name),
          ...customCategories.map((c) => c.name),
          ...ALL_EXPENSE_CATEGORIES,
        ])
      );

      const payload = await postJsonApi<{ result?: ReceiptScanResult; error?: string }>(
        '/api/receipt/scan',
        {
          imageBase64: dataUrl,
          mimeType,
          availableCategories: mergedCatNames,
          availableAccounts: accounts.map((a) => ({ id: a.id, name: a.name })),
          defaultDate: getDefaultDateForMonth(activeMonth),
        }
      );

      if (!payload.result) {
        throw new Error(payload.error || 'Gagal membaca isi struk.');
      }

      const res = payload.result as ReceiptScanResult;
      const fallbackCat = detectTransactionCategory(res.title, categories, res.isIncome, customCategories);
      const matchedOption = mergedCatNames.find(
        (c) => c.toLowerCase() === (res.suggestedCategory || '').trim().toLowerCase()
      );

      setTitle(res.title);
      setAmountStr(
        res.amount > 0 ? new Intl.NumberFormat('id-ID').format(res.amount) : ''
      );
      setDate(res.date || getDefaultDateForMonth(activeMonth));
      setIsIncome(Boolean(res.isIncome));
      const suggestedAcc = res.suggestedAccount && accounts.some((a) => a.id === res.suggestedAccount)
        ? res.suggestedAccount
        : defaultAccId;
      setAccountId(suggestedAcc);
      setTag(res.isIncome ? 'Payroll' : matchedOption || fallbackCat.categoryName);
      setNotes(res.notes || '');
      setConfidenceNote(res.confidenceNote || 'Berhasil dibaca dari gambar');
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal memindai gambar struk.');
    } finally {
      setIsScanning(false);
    }
  };

  const numericAmount = Number(amountStr.replace(/[^0-9]/g, '')) || 0;

  const handleConfirmSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || numericAmount <= 0) return;

    const finalTag = isIncome ? 'Payroll' : tag;
    const isTf = finalTag === INTERNAL_TRANSFER_TAG;
    const { tagBg } = isTf
      ? { tagBg: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300' }
      : getCategoryVisuals(finalTag, isIncome, customCategories);
    const meta = formatMonthDayMeta(date, accountId, accounts);

    onSaveTransaction(
      {
        title: title.trim(),
        meta,
        tag: finalTag,
        tagBg,
        amt: numericAmount,
        isIncome,
        date,
        accountId,
        notes: notes.trim() || undefined,
      },
      accountId
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330] sticky top-0 bg-white dark:bg-[#0d1f1d] z-10">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Scan Struk Belanja AI ({monthLabel})
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Foto struk / bukti transfer, nominal & kategori terisi otomatis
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

        <div className="p-6 space-y-4 text-xs">
          {/* Upload / Camera Triggers */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              void handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void handleFileSelected(e.target.files?.[0]);
              e.target.value = '';
            }}
          />

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => cameraInputRef.current?.click()}
              className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-xs transition-colors disabled:opacity-50"
            >
              <Camera className="w-4 h-4" />
              <span>Buka Kamera HP</span>
            </button>
            <button
              type="button"
              disabled={isScanning}
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center justify-center gap-2 py-3 px-3 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-[#122b27] dark:hover:bg-[#183833] text-gray-800 dark:text-gray-100 font-semibold transition-colors disabled:opacity-50"
            >
              <Upload className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Pilih Foto Struk</span>
            </button>
          </div>

          {/* Preview + Scanning State */}
          {previewUrl && (
            <div className="relative rounded-xl overflow-hidden border border-gray-200 dark:border-[#173330] bg-gray-50 dark:bg-[#091816] max-h-48 flex items-center justify-center">
              <img
                src={previewUrl}
                alt="Preview Struk"
                className="max-h-48 object-contain"
              />
              {isScanning && (
                <div className="absolute inset-0 bg-black/55 backdrop-blur-xs flex flex-col items-center justify-center text-white gap-2">
                  <Loader2 className="w-6 h-6 animate-spin" />
                  <span className="font-semibold">Membaca nominal & pos kategori...</span>
                </div>
              )}
            </div>
          )}

          {scanError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{scanError}</span>
              </div>
              {lastFileRef.current && !isScanning && (
                <button
                  type="button"
                  onClick={() => void handleFileSelected(lastFileRef.current || undefined)}
                  className="shrink-0 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-[11px] transition-colors"
                >
                  Coba Lagi
                </button>
              )}
            </div>
          )}

          {confidenceNote && !scanError && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{confidenceNote} — periksa kembali sebelum disimpan.</span>
            </div>
          )}

          {/* Editable Confirmation Form */}
          <form onSubmit={handleConfirmSave} className="space-y-3 pt-1">
            <div>
              <label className="block text-gray-600 dark:text-gray-400 mb-1 font-medium">
                Merchant / Uraian Transaksi
              </label>
              <input
                type="text"
                required
                placeholder="Terisi otomatis setelah scan struk..."
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-gray-600 dark:text-gray-400 mb-1 font-medium">
                  Nominal (Rp)
                </label>
                <input
                  type="text"
                  required
                  placeholder="0"
                  value={amountStr}
                  onChange={(e) => {
                    const val = e.target.value.replace(/[^0-9]/g, '');
                    setAmountStr(val ? new Intl.NumberFormat('id-ID').format(Number(val)) : '');
                  }}
                  className="w-full px-3 py-2 font-bold font-mono bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label className="block text-gray-600 dark:text-gray-400 mb-1 font-medium">
                  Tanggal
                </label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-gray-600 dark:text-gray-400 mb-1 font-medium">
                  Rekening
                </label>
                <select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
                >
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-gray-600 dark:text-gray-400 mb-1 font-medium">
                  Kategori Pos
                </label>
                <select
                  value={isIncome ? 'Payroll' : tag}
                  disabled={isIncome}
                  onChange={(e) => setTag(e.target.value)}
                  className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500 disabled:opacity-60"
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-gray-600 dark:text-gray-400 mb-1 font-medium">
                Catatan Item Struk (Opsional)
              </label>
              <input
                type="text"
                placeholder="Ringkasan item belanja..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-gray-100 dark:border-[#173330]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isScanning || !title.trim() || numericAmount <= 0}
                className="px-5 py-2 font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-xs transition-colors disabled:opacity-50"
              >
                Simpan ke {monthLabel}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
