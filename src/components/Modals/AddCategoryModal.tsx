import React, { useEffect, useState } from 'react';
import { CustomCategory } from '../../types/financial';
import {
  ALL_EXPENSE_CATEGORIES,
  buildCustomCategoryId,
  CATEGORY_COLOR_PRESETS,
} from '../../utils/autoCategorizer';
import { Check, FolderPlus, X } from 'lucide-react';

interface AddCategoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthLabel: string;
  existingCategoryNames: string[];
  onCreateCategory: (category: CustomCategory) => void;
}

export const AddCategoryModal: React.FC<AddCategoryModalProps> = ({
  isOpen,
  onClose,
  monthLabel,
  existingCategoryNames,
  onCreateCategory,
}) => {
  const [name, setName] = useState('');
  const [budgetStr, setBudgetStr] = useState('');
  const [selectedPreset, setSelectedPreset] = useState(CATEGORY_COLOR_PRESETS[0]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setBudgetStr('');
      setSelectedPreset(
        CATEGORY_COLOR_PRESETS[existingCategoryNames.length % CATEGORY_COLOR_PRESETS.length]
      );
      setError(null);
    }
  }, [isOpen, existingCategoryNames.length]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (cleaned.length < 2) {
      setError('Masukkan nama kategori minimal 2 karakter.');
      return;
    }

    const allKnown = new Set(
      [...existingCategoryNames, ...ALL_EXPENSE_CATEGORIES].map((n) => n.trim().toLowerCase())
    );
    if (allKnown.has(cleaned.toLowerCase())) {
      setError(`Kategori "${cleaned}" sudah tersedia.`);
      return;
    }

    const numericBudget = Number(budgetStr.replace(/[^0-9]/g, '')) || 0;
    onCreateCategory({
      id: buildCustomCategoryId(cleaned),
      name: cleaned,
      color: selectedPreset.hex,
      tagBg: selectedPreset.tagBg,
      ...(numericBudget > 0 ? { budget: numericBudget } : {}),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400">
              <FolderPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Tambah Kategori Pengeluaran Manual
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Kategori otomatis tetap aktif; tambah pos khusus untuk {monthLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors"
            aria-label="Tutup modal tambah kategori"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Nama Kategori Pengeluaran
            </label>
            <input
              type="text"
              required
              autoFocus
              maxLength={60}
              placeholder="Contoh: Cicilan Kendaraan, Liburan, Perawatan Hewan..."
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
            />
          </div>

          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Batas Anggaran Bulanan (Opsional)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-400 text-sm">
                Rp
              </span>
              <input
                type="text"
                placeholder="Kosongkan jika tanpa limit"
                value={budgetStr}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '');
                  setBudgetStr(val ? new Intl.NumberFormat('id-ID').format(Number(val)) : '');
                }}
                className="w-full pl-11 pr-3 py-2 font-bold font-mono bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Warna Grafik & Label Kategori
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLOR_PRESETS.map((preset) => {
                const selected = selectedPreset.hex === preset.hex;
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    onClick={() => setSelectedPreset(preset)}
                    title={preset.label}
                    aria-label={`Pilih warna ${preset.label}`}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-transform ${
                      selected
                        ? 'ring-2 ring-offset-2 ring-teal-500 dark:ring-offset-[#0d1f1d] scale-105'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && <Check className="w-3.5 h-3.5 text-white" />}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <p className="text-rose-500 dark:text-rose-400 font-semibold">{error}</p>
          )}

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
              disabled={name.trim().length < 2}
              className="px-5 py-2 font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-xs transition-colors disabled:opacity-50"
            >
              Simpan Kategori
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
