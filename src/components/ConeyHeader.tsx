import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { MonthKey } from '../types/financial';
import {
  Sun,
  Moon,
  Download,
  ShieldCheck,
  RefreshCw,
  Plus,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  Loader2,
  UploadCloud,
  Calendar,
  ChevronDown,
  Check,
  Eye,
  EyeOff,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { usePrivacy } from '../context/PrivacyContext';

export interface MonthNavItem {
  key: MonthKey;
  label: string;
  shortLabel: string;
}

interface ConeyHeaderProps {
  months: MonthNavItem[];
  activeMonth: MonthKey;
  onSelectMonth: (month: MonthKey) => void;
  onOpenAddMonth: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenReconciliation: () => void;
  onOpenExport: () => void;
  onResetData: () => void;
  user: User | null;
  authLoading: boolean;
  syncState: 'offline' | 'syncing' | 'synced' | 'error';
  onSignIn: () => void;
  onSignOut: () => void;
  onPushLocalToCloud?: () => void;
}

export const ConeyHeader: React.FC<ConeyHeaderProps> = ({
  months,
  activeMonth,
  onSelectMonth,
  onOpenAddMonth,
  isDark,
  onToggleTheme,
  onOpenReconciliation,
  onOpenExport,
  onResetData,
  user,
  authLoading,
  syncState,
  onSignIn,
  onSignOut,
  onPushLocalToCloud,
}) => {
  const { isPrivacyMode, togglePrivacyMode } = usePrivacy();
  const [isMonthMenuOpen, setIsMonthMenuOpen] = useState(false);
  const monthMenuRef = useRef<HTMLDivElement | null>(null);

  const activeMonthItem =
    months.find((m) => m.key === activeMonth) || months[months.length - 1];

  useEffect(() => {
    if (!isMonthMenuOpen) return;

    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (monthMenuRef.current && !monthMenuRef.current.contains(e.target as Node)) {
        setIsMonthMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMonthMenuOpen(false);
    };

    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [isMonthMenuOpen]);

  return (
    <div className="flex flex-col gap-3 mb-5 bg-gradient-to-br from-[#0b2422] via-[#0d2b27] to-[#081a19] p-4 rounded-2xl shadow-sm border border-[#193b37] text-white transition-colors">
      {/* Row 1: Brand + Cloud Account + Toolbar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#113b36] border border-[#1f6258] flex items-center justify-center shadow-xs shrink-0 overflow-hidden">
            <img
              src="/pwa-192x192.png"
              alt="Coney Executive Dashboard"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-bold text-white tracking-tight">
                Coney Executive Dashboard
              </h1>
              {user && (
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                    syncState === 'syncing'
                      ? 'text-teal-300'
                      : syncState === 'error'
                      ? 'text-rose-300'
                      : 'text-emerald-300'
                  }`}
                >
                  {syncState === 'syncing' ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : syncState === 'error' ? (
                    <CloudOff className="w-3 h-3" />
                  ) : (
                    <Cloud className="w-3 h-3" />
                  )}
                  <span>
                    {syncState === 'syncing'
                      ? 'Menyinkronkan...'
                      : syncState === 'error'
                      ? 'Gagal Sinkron'
                      : 'Tersinkron'}
                  </span>
                </span>
              )}
            </div>
            <p className="text-xs text-[#8cb3ac]">
              Catatan Keuangan &amp; Rekonsiliasi Aset Pribadi
            </p>
          </div>
        </div>

        {/* Right Toolbar */}
        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
          <PWAInstallButton />

          {/* Cloud Auth Controls */}
          {authLoading ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-teal-200 bg-white/[0.07] border border-white/[0.08] rounded-lg">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            </span>
          ) : user ? (
            <div className="flex items-center gap-1 bg-white/[0.08] border border-white/[0.1] pl-2 pr-1 py-1 rounded-lg">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'User'}
                  className="w-5 h-5 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Cloud className="w-3.5 h-3.5 text-teal-300" />
              )}
              <span className="text-[11px] font-semibold text-teal-50 max-w-[110px] truncate hidden md:inline">
                {user.displayName || user.email}
              </span>
              {onPushLocalToCloud && (
                <button
                  type="button"
                  onClick={onPushLocalToCloud}
                  className="p-1 text-teal-200 hover:text-white rounded transition-colors"
                  title="Unggah/Samakan Data Lokal ke Cloud"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onSignOut}
                className="p-1 text-teal-200 hover:text-rose-300 rounded transition-colors"
                title="Keluar dari Akun Cloud"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-teal-200 bg-white/[0.08] border border-teal-500/30 rounded-lg hover:bg-teal-500/20 hover:text-white transition-colors whitespace-nowrap"
              title="Masuk dengan Google untuk Sinkronisasi Cloud antar HP & Laptop"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Sync Cloud</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenReconciliation}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-400/25 rounded-lg hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
            title="Rekonsiliasi Buku Bank 100%"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Audit 100%</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            className="p-2 text-teal-100/80 hover:text-white bg-white/[0.07] border border-white/[0.08] rounded-lg hover:bg-white/[0.14] transition-colors"
            title="Ekspor CSV / Backup JSON / Cetak"
          >
            <Download className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={togglePrivacyMode}
            aria-pressed={isPrivacyMode}
            className={`p-2 border rounded-lg transition-colors ${
              isPrivacyMode
                ? 'text-amber-300 bg-amber-500/20 border-amber-400/35 hover:bg-amber-500/30'
                : 'text-teal-100/80 hover:text-white bg-white/[0.07] border-white/[0.08] hover:bg-white/[0.14]'
            }`}
            title={
              isPrivacyMode
                ? 'Mode Privasi Aktif: Klik untuk tampilkan nominal'
                : 'Mode Privasi: Sembunyikan semua nominal Rupiah'
            }
            aria-label={
              isPrivacyMode ? 'Tampilkan nominal Rupiah' : 'Sembunyikan nominal Rupiah'
            }
          >
            {isPrivacyMode ? (
              <EyeOff className="w-4 h-4" />
            ) : (
              <Eye className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 text-teal-100/80 hover:text-white bg-white/[0.07] border border-white/[0.08] rounded-lg hover:bg-white/[0.14] transition-colors"
            title={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : (
              <Moon className="w-4 h-4 text-teal-200" />
            )}
          </button>

          <button
            type="button"
            onClick={onResetData}
            className="p-2 text-teal-100/70 hover:text-rose-300 bg-white/[0.07] border border-white/[0.08] rounded-lg hover:bg-rose-500/20 transition-colors"
            title="Reset Data Awal"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Row 2: Single Tap-to-Select Month Picker + New Month Button */}
      <div className="flex items-center justify-between gap-2 pt-0.5">
        <div ref={monthMenuRef} className="relative">
          <button
            type="button"
            onClick={() => setIsMonthMenuOpen((prev) => !prev)}
            aria-haspopup="listbox"
            aria-expanded={isMonthMenuOpen}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.13] border border-white/[0.12] text-xs font-semibold text-white transition-colors shadow-2xs"
          >
            <Calendar className="w-3.5 h-3.5 text-teal-300 shrink-0" />
            <span className="text-[#9cc5bd] font-normal hidden sm:inline">Periode:</span>
            <span className="font-bold tracking-tight">
              {activeMonthItem?.label || 'Pilih Bulan'}
            </span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-teal-300 transition-transform ${
                isMonthMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {isMonthMenuOpen && (
            <div
              role="listbox"
              aria-label="Pilih Periode Bulan"
              className="absolute left-0 mt-2 w-60 rounded-xl bg-[#0d2623] border border-[#1d4640] shadow-2xl py-1.5 z-50 overflow-hidden"
            >
              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#7da8a0] border-b border-white/[0.06]">
                Pilih Periode ({months.length} bulan)
              </div>
              <div className="max-h-64 overflow-y-auto py-1">
                {months.map((m) => {
                  const isSelected = activeMonth === m.key;
                  return (
                    <button
                      key={m.key}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onSelectMonth(m.key);
                        setIsMonthMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-xs transition-colors ${
                        isSelected
                          ? 'bg-teal-600/25 text-teal-200 font-bold'
                          : 'text-[#cde2dd] hover:bg-white/[0.07] hover:text-white'
                      }`}
                    >
                      <span>{m.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-teal-300 shrink-0" />}
                    </button>
                  );
                })}
              </div>
              <div className="border-t border-white/[0.08] pt-1 mt-1 px-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsMonthMenuOpen(false);
                    onOpenAddMonth();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold text-teal-300 hover:bg-white/[0.08] hover:text-white transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Buat Bulan Baru</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenAddMonth}
          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-teal-200 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] hover:text-white transition-colors whitespace-nowrap"
          title="Buat periode bulan baru dengan saldo terbawa otomatis"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Bulan Baru</span>
        </button>
      </div>
    </div>
  );
};
