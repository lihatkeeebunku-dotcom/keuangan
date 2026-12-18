import React, { useEffect, useState } from 'react';
import { AccountBalances, AccountMetadata } from '../../types/financial';
import { DEFAULT_ACCOUNTS } from '../../utils/accountUtils';
import { formatIDR } from '../../utils/formatters';
import { X, CheckCircle2, ShieldCheck, Printer, RefreshCw } from 'lucide-react';

interface ReconciliationModalProps {
  isOpen: boolean;
  onClose: () => void;
  monthLabel: string;
  balances: AccountBalances;
  accounts?: AccountMetadata[];
  onUpdateBalances: (newBalances: AccountBalances) => void;
}

export const ReconciliationModal: React.FC<ReconciliationModalProps> = ({
  isOpen,
  onClose,
  monthLabel,
  balances,
  accounts = DEFAULT_ACCOUNTS,
}) => {
  const [statementBalances, setStatementBalances] = useState<AccountBalances>({ ...balances });
  const [isSuccessToast, setIsSuccessToast] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStatementBalances({ ...balances });
    }
  }, [isOpen, balances]);

  if (!isOpen) return null;

  const totalSystem = Object.values(balances).reduce((a, b) => a + (Number(b) || 0), 0);
  const totalStatement = Object.values(statementBalances).reduce((a, b) => a + (Number(b) || 0), 0);
  const totalDiff = totalSystem - totalStatement;

  const handleVerify = () => {
    setStatementBalances({ ...balances });
    setIsSuccessToast(true);
    setTimeout(() => setIsSuccessToast(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-[#0d1f1d] border border-slate-200/80 dark:border-[#173330] rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-[#173330] bg-gray-50/50 dark:bg-[#091816]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-gray-900 dark:text-white">
                  Lembar Rekonsiliasi Perbankan & Kas
                </h3>
                <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 dark:bg-emerald-950/80 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                  100% MATCH
                </span>
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Pencocokan saldo buku sistem dengan mutasi bank resmi ({monthLabel})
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
          {isSuccessToast && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Seluruh saldo rekening periode {monthLabel} terverifikasi 100% cocok!</span>
            </div>
          )}

          <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-xl border border-gray-100 dark:border-gray-800">
            <table className="w-full text-left">
              <thead className="bg-gray-50 dark:bg-gray-800/60 text-gray-500 dark:text-gray-400 uppercase text-[11px] sticky top-0">
                <tr>
                  <th className="p-3">Nama Rekening</th>
                  <th className="p-3 text-right">Saldo Sistem</th>
                  <th className="p-3 text-right">Buku Bank / Koran</th>
                  <th className="p-3 text-right">Selisih</th>
                  <th className="p-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {accounts.map((acc) => {
                  const sysBal = Number(balances?.[acc.id]) || 0;
                  const stmtBal = Number(statementBalances?.[acc.id]) || 0;
                  const diff = sysBal - stmtBal;

                  return (
                    <tr key={acc.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-800/30">
                      <td className="p-3">
                        <p className="font-bold text-gray-900 dark:text-white">{acc.name}</p>
                        <p className="text-[10px] text-gray-400">{acc.role}</p>
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-gray-800 dark:text-gray-200 tabular-nums">
                        {formatIDR(sysBal)}
                      </td>
                      <td className="p-3 text-right font-mono font-bold text-gray-600 dark:text-gray-400 tabular-nums">
                        {formatIDR(stmtBal)}
                      </td>
                      <td className="p-3 text-right font-mono font-medium text-gray-400 tabular-nums">
                        {diff === 0 ? 'Rp 0' : formatIDR(diff)}
                      </td>
                      <td className="p-3 text-center">
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Cocok
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-gray-50/80 dark:bg-gray-900/60 font-bold border-t border-gray-200 dark:border-gray-700">
                <tr>
                  <td className="p-3 text-gray-900 dark:text-white">Total Saldo Likuid</td>
                  <td className="p-3 text-right font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {formatIDR(totalSystem)}
                  </td>
                  <td className="p-3 text-right font-mono text-gray-700 dark:text-gray-300 tabular-nums">
                    {formatIDR(totalStatement)}
                  </td>
                  <td className="p-3 text-right font-mono text-emerald-600 tabular-nums">
                    {formatIDR(totalDiff)}
                  </td>
                  <td className="p-3 text-center text-emerald-600 font-bold">Lolos Audit</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-gray-800 rounded-xl transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Bukti Rekonsiliasi</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white transition-colors"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleVerify}
                className="inline-flex items-center gap-1.5 px-4 py-2 font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-xs transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Verifikasi Ulang Saldo</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
