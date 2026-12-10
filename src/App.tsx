/**
 * Multi-Month Financial Dashboard (Coney Executive Dashboard)
 * Histori & Rekonsiliasi Keuangan Personal (Agustus – Desember 2026)
 */

import React, { useState, useEffect, useRef } from 'react';
import { MonthKey, MultiMonthDatabase, MonthTransaction, AccountBalances } from './types/financial';
import { INITIAL_MULTI_MONTH_DATA } from './data/initialData';
import { formatIDR } from './utils/formatters';
import { formatMonthDayMeta, getDefaultDateForMonth } from './utils/quickParser';
import { ConeyHeader } from './components/ConeyHeader';
import { ConeySummaryStats } from './components/ConeySummaryStats';
import { NetWorthTrendChart } from './components/NetWorthTrendChart';
import { ConeyTrendBarChart } from './components/ConeyTrendBarChart';
import { CategoryComparisonBarChart } from './components/CategoryComparisonBarChart';
import { AiFinancialAdvisor } from './components/AiFinancialAdvisor';
import { ConeyDonutChart } from './components/ConeyDonutChart';
import { ConeyAccountsCard } from './components/ConeyAccountsCard';
import { ConeyTransactionsCard } from './components/ConeyTransactionsCard';
import { AddTransactionModal } from './components/Modals/AddTransactionModal';
import { TransferModal } from './components/Modals/TransferModal';
import { ReconciliationModal } from './components/Modals/ReconciliationModal';
import { ExportReportModal } from './components/Modals/ExportReportModal';

export default function App() {
  // Theme state: defaults to Coney light style as per user request, with dark mode toggle
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('coney_theme_mode') === 'dark';
    } catch {
      return false;
    }
  });

  // Active month: defaults to latest 'december'
  const [activeMonth, setActiveMonth] = useState<MonthKey>('december');

  // Multi-month database with localStorage persistence
  const [database, setDatabase] = useState<MultiMonthDatabase>(() => {
    try {
      const saved = localStorage.getItem('coney_multi_month_db_v16');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_MULTI_MONTH_DATA;
  });

  useEffect(() => {
    try {
      localStorage.setItem('coney_multi_month_db_v16', JSON.stringify(database));
    } catch (e) {
      console.error(e);
    }
  }, [database]);

  useEffect(() => {
    try {
      localStorage.setItem('coney_theme_mode', isDark ? 'dark' : 'light');
    } catch (e) {
      console.error(e);
    }
  }, [isDark]);

  // Filters
  const [selectedCategoryName, setSelectedCategoryName] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isReconcileModalOpen, setIsReconcileModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const advisorSectionRef = useRef<HTMLDivElement | null>(null);

  // Active month data
  const currentData = database[activeMonth];

  // Handlers
  const handleSelectMonth = (monthKey: MonthKey) => {
    setActiveMonth(monthKey);
    setSelectedCategoryName(null);
    setSelectedAccountId(null);
  };

  const handleAddTransaction = (
    newTxData: Omit<MonthTransaction, 'id'>,
    targetAccountId: string
  ) => {
    const newId = `tx-custom-${Date.now()}`;
    const newTx: MonthTransaction = {
      ...newTxData,
      id: newId,
    };

    setDatabase((prev) => {
      const current = prev[activeMonth];
      const updatedTxs = [newTx, ...current.transactions];

      // Update balances
      const accKey = targetAccountId as keyof AccountBalances;
      const updatedBalances = { ...current.balances };
      if (updatedBalances[accKey] !== undefined) {
        if (newTx.isIncome) {
          updatedBalances[accKey] += newTx.amt;
        } else {
          updatedBalances[accKey] -= newTx.amt;
        }
      }

      // Recalculate totals
      const newInflow = newTx.isIncome ? current.inflow + newTx.amt : current.inflow;
      const newOutflow = !newTx.isIncome ? current.outflow + newTx.amt : current.outflow;
      const newMargin = newInflow - newOutflow;
      const newNetWorth = Object.values(updatedBalances).reduce((a, b) => a + b, 0);

      // Update categories if expense
      let updatedCategories = [...current.categories];
      if (!newTx.isIncome) {
        const tagLower = newTx.tag.toLowerCase();
        const existingCat = updatedCategories.find(
          (c) =>
            c.name.toLowerCase() === tagLower ||
            c.name.toLowerCase().includes(tagLower) ||
            tagLower.includes(c.name.toLowerCase()) ||
            (tagLower.includes('istri') && c.name.toLowerCase().includes('istri')) ||
            (tagLower.includes('konsumsi') && c.name.toLowerCase().includes('konsumsi')) ||
            (tagLower.includes('kuliner') && c.name.toLowerCase().includes('kuliner'))
        );
        const newBreakdownItem = {
          title: newTx.title,
          meta: newTx.meta,
          amt: `-${formatIDR(newTx.amt)}`,
        };

        if (existingCat) {
          updatedCategories = updatedCategories.map((c) =>
            c.name === existingCat.name
              ? {
                  ...c,
                  val: c.val + newTx.amt,
                  items: [newBreakdownItem, ...(c.items || [])],
                }
              : c
          );
        } else {
          updatedCategories.push({
            name: newTx.tag,
            val: newTx.amt,
            color: '#ec4899',
            pct: '0%',
            items: [newBreakdownItem],
          });
        }

        // Recalculate percentages
        updatedCategories = updatedCategories.map((c) => ({
          ...c,
          pct: newOutflow > 0 ? `${((c.val / newOutflow) * 100).toFixed(1).replace('.', ',')}%` : '0,0%',
        }));
      }

      return {
        ...prev,
        [activeMonth]: {
          ...current,
          inflow: newInflow,
          outflow: newOutflow,
          margin: newMargin,
          netWorth: newNetWorth,
          balances: updatedBalances,
          categories: updatedCategories,
          transactions: updatedTxs,
          chartData: updatedCategories.map((c) => c.val),
        },
      };
    });
  };

  const handleDeleteTransaction = (id: string) => {
    setDatabase((prev) => {
      const current = prev[activeMonth];
      const target = current.transactions.find((t) => t.id === id);
      if (!target) return prev;

      const updatedTxs = current.transactions.filter((t) => t.id !== id);

      // Rollback balances
      const updatedBalances = { ...current.balances };
      const accKey = (target.accountId || 'mandiri') as keyof AccountBalances;
      if (updatedBalances[accKey] !== undefined) {
        if (target.isIncome) {
          updatedBalances[accKey] -= target.amt;
        } else {
          updatedBalances[accKey] += target.amt;
        }
      }

      const newInflow = target.isIncome ? current.inflow - target.amt : current.inflow;
      const newOutflow = !target.isIncome ? current.outflow - target.amt : current.outflow;
      const newMargin = newInflow - newOutflow;
      const newNetWorth = Object.values(updatedBalances).reduce((a, b) => a + b, 0);

      let updatedCategories = current.categories.map((c) => {
        if (c.name.toLowerCase() === target.tag.toLowerCase()) {
          return { ...c, val: Math.max(0, c.val - target.amt) };
        }
        return c;
      });

      if (newOutflow > 0) {
        updatedCategories = updatedCategories.map((c) => ({
          ...c,
          pct: `${((c.val / newOutflow) * 100).toFixed(1).replace('.', ',')}%`,
        }));
      }

      return {
        ...prev,
        [activeMonth]: {
          ...current,
          inflow: newInflow,
          outflow: newOutflow,
          margin: newMargin,
          netWorth: newNetWorth,
          balances: updatedBalances,
          categories: updatedCategories,
          transactions: updatedTxs,
          chartData: updatedCategories.map((c) => c.val),
        },
      };
    });
  };

  const handleExecuteTransfer = (
    from: keyof AccountBalances,
    to: keyof AccountBalances,
    amount: number
  ) => {
    setDatabase((prev) => {
      const current = prev[activeMonth];
      const updatedBalances = { ...current.balances };
      updatedBalances[from] = Math.max(0, updatedBalances[from] - amount);
      updatedBalances[to] = updatedBalances[to] + amount;

      const accountNames: Record<keyof AccountBalances, string> = {
        sleman: 'Bank Sleman',
        bpd: 'Bank BPD',
        mandiri: 'Bank Mandiri',
        dompet: 'Dompet Tunai',
      };

      const transferDate = getDefaultDateForMonth(activeMonth);
      const transferTx: MonthTransaction = {
        id: `tx-tf-${Date.now()}`,
        title: `Transfer Dana: ${accountNames[from]} → ${accountNames[to]}`,
        meta: formatMonthDayMeta(transferDate, from),
        tag: 'Transfer',
        tagBg: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400',
        amt: amount,
        isIncome: false,
        date: transferDate,
        accountId: from,
      };

      return {
        ...prev,
        [activeMonth]: {
          ...current,
          balances: updatedBalances,
          transactions: [transferTx, ...current.transactions],
        },
      };
    });
  };

  const handleResetData = () => {
    setDatabase(INITIAL_MULTI_MONTH_DATA);
    setSelectedCategoryName(null);
    setSelectedAccountId(null);
    try {
      localStorage.setItem('coney_multi_month_db_v16', JSON.stringify(INITIAL_MULTI_MONTH_DATA));
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className={isDark ? 'dark' : ''}>
      <div className="min-h-screen bg-[#f3f4f6] dark:bg-[#0b0f19] text-[#1f2937] dark:text-[#f3f4f6] p-3 md:p-6 transition-colors selection:bg-indigo-500/20 selection:text-indigo-600">
        <div className="max-w-6xl mx-auto">
          {/* Top Navigation & Month Selector */}
          <ConeyHeader
            activeMonth={activeMonth}
            onSelectMonth={handleSelectMonth}
            isDark={isDark}
            onToggleTheme={() => setIsDark(!isDark)}
            onOpenReconciliation={() => setIsReconcileModalOpen(true)}
            onJumpToAdvisor={() =>
              advisorSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            onOpenExport={() => setIsExportModalOpen(true)}
            onResetData={handleResetData}
          />

          {/* Dynamic Summary Stats Area with Net Worth Trend Line Chart */}
          <div className="mb-6">
            <ConeySummaryStats
              netWorth={currentData.netWorth}
              inflow={currentData.inflow}
              inflowNote={currentData.inflowNote}
              outflow={currentData.outflow}
              margin={currentData.margin}
              database={database}
              activeMonth={activeMonth}
            />

            {/* Trend Line Chart Visualizing Net Worth Growth */}
            <NetWorthTrendChart
              database={database}
              activeMonth={activeMonth}
              onSelectMonth={handleSelectMonth}
            />
          </div>

          {/* Multi-Month Comparison Bar Chart */}
          <ConeyTrendBarChart
            database={database}
            activeMonth={activeMonth}
            onSelectMonth={handleSelectMonth}
          />

          {/* Multi-Month Category Expense Comparison Bar Chart */}
          <CategoryComparisonBarChart
            database={database}
            activeMonth={activeMonth}
            onSelectMonth={handleSelectMonth}
          />

          {/* AI Financial Advisor powered by Gemini */}
          <AiFinancialAdvisor
            database={database}
            activeMonth={activeMonth}
            activeMonthData={currentData}
            sectionRef={advisorSectionRef}
          />

          {/* Layout 2 Kolom Khas Coney.app */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* KOLOM KIRI: Donut Chart & Rekening */}
            <div className="lg:col-span-5 space-y-6">
              {/* Donut Chart Card */}
              <ConeyDonutChart
                categories={currentData.categories}
                totalOutflow={currentData.outflow}
                selectedCategoryName={selectedCategoryName}
                onSelectCategory={setSelectedCategoryName}
              />

              {/* Position Card Rekening */}
              <ConeyAccountsCard
                balances={currentData.balances}
                selectedAccountId={selectedAccountId}
                onSelectAccount={setSelectedAccountId}
                onOpenTransfer={() => setIsTransferModalOpen(true)}
              />
            </div>

            {/* KOLOM KANAN: Daftar Transaksi Style Card Coney */}
            <div className="lg:col-span-7">
              <ConeyTransactionsCard
                transactions={currentData.transactions}
                activeMonth={activeMonth}
                monthLabel={currentData.label}
                selectedCategoryName={selectedCategoryName}
                selectedAccountId={selectedAccountId}
                onClearFilters={() => {
                  setSelectedCategoryName(null);
                  setSelectedAccountId(null);
                }}
                onOpenAddModal={() => setIsAddModalOpen(true)}
                onAddTransaction={handleAddTransaction}
                onDeleteTransaction={handleDeleteTransaction}
              />
            </div>
          </div>
        </div>

        {/* Modals */}
        <AddTransactionModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          activeMonth={activeMonth}
          monthLabel={currentData.label}
          categories={currentData.categories}
          onAddTransaction={handleAddTransaction}
        />

        <TransferModal
          isOpen={isTransferModalOpen}
          onClose={() => setIsTransferModalOpen(false)}
          monthLabel={currentData.label}
          balances={currentData.balances}
          onExecuteTransfer={handleExecuteTransfer}
        />

        <ReconciliationModal
          isOpen={isReconcileModalOpen}
          onClose={() => setIsReconcileModalOpen(false)}
          monthLabel={currentData.label}
          balances={currentData.balances}
          onUpdateBalances={(newBalances) => {
            setDatabase((prev) => ({
              ...prev,
              [activeMonth]: {
                ...prev[activeMonth],
                balances: newBalances,
                netWorth: Object.values(newBalances).reduce((a, b) => a + b, 0),
              },
            }));
          }}
        />

        <ExportReportModal
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          database={database}
          activeMonthData={currentData}
        />
      </div>
    </div>
  );
}
