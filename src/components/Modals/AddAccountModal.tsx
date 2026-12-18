import React, { useEffect, useState } from 'react';
import { AccountMetadata } from '../../types/financial';
import { ACCOUNT_ACCENT_PALETTE, buildAccountSlug } from '../../utils/accountUtils';
import { WalletCards, X, Check } from 'lucide-react';

interface AddAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthLabel: string;
  existingAccounts: AccountMetadata[];
  onCreateAccount: (newAccount: AccountMetadata, initialBalance: number) => void;
}

const QUICK_ROLE_PRESETS = [
  'Tabungan / Dana Cadangan',
  'Operasional Harian',
  'E-Wallet / QRIS',
  'Rekening Bisnis',
];

export const AddAccountModal: React.FC<AddAccountModalProps> = ({
  isOpen,
  onClose,
  monthLabel,
  existingAccounts,
  onCreateAccount,
}) => {
  const [name, setName] = useState('');
  const [role, setRole] = useState('Tabungan / Operasional');
  const [balanceStr, setBalanceStr] = useState('');
  const [accentHex, setAccentHex] = useState(ACCOUNT_ACCENT_PALETTE[0].hex);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setRole('Tabungan / Operasional');
      setBalanceStr('');
      setAccentHex(
        ACCOUNT_ACCENT_PALETTE[existingAccounts.length % ACCOUNT_ACCENT_PALETTE.length].hex
      );
      setError(null);
    }
  }, [isOpen, existingAccounts.length]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = name.trim();
    if (cleanedName.length < 2) {
      setError('Masukkan nama rekening minimal 2 karakter.');
      return;
    }
    const duplicate = existingAccounts.some(
      (a) => a.name.trim().toLowerCase() === cleanedName.toLowerCase()
    );
    if (duplicate) {
      setError(`Rekening "${cleanedName}" sudah ada.`);
      return;
    }
    if (existingAccounts.length >= 25) {
      setError('Maksimal 25 rekening yang didukung.');
      return;
    }

    const id = buildAccountSlug(
      cleanedName,
      existingAccounts.map((a) => a.id)
    );
    const initialBalance = Number(balanceStr.replace(/[^0-9]/g, '')) || 0;

    onCreateAccount(
      {
        id,
        name: cleanedName,
        role: role.trim() || 'Rekening Tambahan',
        accentHex,
        isDefault: false,
      },
      initialBalance
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400">
              <WalletCards className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-900 dark:text-white">
                Buat Rekening Baru
              </h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Tambah akun bank, e-wallet, atau kas untuk {monthLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-gray-400 hover:text-gray-900 dark:hover:text-white rounded-lg transition-colors"
            aria-label="Tutup modal buat rekening"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Nama Rekening / Dompet
            </label>
            <input
              type="text"
              required
              autoFocus
              maxLength={40}
              placeholder="Contoh: Bank BCA, SeaBank, GoPay, OVO..."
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
              Peran / Kegunaan Rekening
            </label>
            <input
              type="text"
              maxLength={48}
              placeholder="Contoh: Dana Darurat, E-Wallet Harian..."
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
            />
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {QUICK_ROLE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRole(preset)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-medium transition-colors ${
                    role === preset
                      ? 'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-[#122b27] dark:text-gray-300'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Saldo Awal ({monthLabel})
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-gray-400 text-sm">
                Rp
              </span>
              <input
                type="text"
                placeholder="0"
                value={balanceStr}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '');
                  setBalanceStr(val ? new Intl.NumberFormat('id-ID').format(Number(val)) : '');
                }}
                className="w-full pl-11 pr-3 py-2 text-base font-bold font-mono bg-gray-50 dark:bg-[#091816] border border-gray-200 dark:border-[#173330] rounded-xl text-gray-900 dark:text-white focus:outline-none focus:border-teal-500"
              />
            </div>
            <p className="mt-1 text-[11px] text-gray-400 dark:text-gray-500">
              Bisa diisi Rp 0 jika saldo akan dipindahkan lewat menu Transfer Rekening.
            </p>
          </div>

          <div>
            <label className="block text-gray-600 dark:text-gray-400 mb-1.5 font-medium">
              Warna Penanda Kartu
            </label>
            <div className="flex flex-wrap gap-2">
              {ACCOUNT_ACCENT_PALETTE.map((item) => {
                const selected = accentHex.toLowerCase() === item.hex.toLowerCase();
                return (
                  <button
                    key={item.hex}
                    type="button"
                    onClick={() => setAccentHex(item.hex)}
                    title={item.label}
                    aria-label={`Pilih warna ${item.label}`}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center transition-transform ${
                      selected ? 'ring-2 ring-offset-2 ring-teal-500 dark:ring-offset-[#0d1f1d] scale-105' : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: item.hex }}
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
              Simpan Rekening
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
