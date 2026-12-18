/**
 * Multi-Month Financial Dashboard (Coney Executive Dashboard)
 * Histori, Anggaran, Sinkronisasi Cloud & Rekonsiliasi Keuangan Personal
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  MonthKey,
  MultiMonthDatabase,
  MonthCategory,
  MonthTransaction,
  AccountBalances,
  AccountMetadata,
  AdvisorSession,
  CustomCategory,
  RecurringTemplate,
} from './types/financial';
import { INITIAL_MULTI_MONTH_DATA } from './data/initialData';
import { DEFAULT_RECURRING_TEMPLATES } from './data/defaultTemplates';
import { formatIDR } from './utils/formatters';
import {
  computeNetWorthFromBalances,
  DEFAULT_ACCOUNTS,
  getAccountLabel,
  mergeWithDefaultAccounts,
  normalizeBalancesWithAccounts,
} from './utils/accountUtils';
import {
  formatMonthDayMeta,
  getDefaultDateForMonth,
  QuickAction,
} from './utils/quickParser';
import { getCategoryVisuals, matchesCategoryName } from './utils/autoCategorizer';
import { createNewMonthData, getOrderedMonthKeys } from './utils/monthUtils';
import {
  INTERNAL_TRANSFER_TAG,
  isInternalTransfer,
  parseInternalTransferAccounts,
} from './utils/transactionUtils';
import { auth, googleProvider } from './firebase';
import {
  createEmptyKnownDocs,
  ensureUserProfile,
  pushFullDatabaseToCloud,
  seedCloudIfEmpty,
  subscribeUserCloudData,
  syncAccountsDelta,
  syncAdvisorSessionsDelta,
  syncCustomCategoriesDelta,
  syncDatabaseDelta,
  syncTemplatesDelta,
} from './services/firestoreSync';
import { LayoutDashboard, BarChart3, ReceiptText, Compass, AlertCircle, X } from 'lucide-react';
import { ConeyHeader } from './components/ConeyHeader';
import { ConeySummaryStats } from './components/ConeySummaryStats';
import { NetWorthTrendChart } from './components/NetWorthTrendChart';
import { ConeyTrendBarChart } from './components/ConeyTrendBarChart';
import { CategoryComparisonBarChart } from './components/CategoryComparisonBarChart';
import { DailyCashflowCard } from './components/DailyCashflowCard';
import { AiFinancialAdvisor } from './components/AiFinancialAdvisor';
import { ConeyDonutChart } from './components/ConeyDonutChart';
import { ConeyAccountsCard } from './components/ConeyAccountsCard';
import { ConeyTransactionsCard } from './components/ConeyTransactionsCard';
import { QuickRecordCard } from './components/QuickRecordCard';
import { AddTransactionModal } from './components/Modals/AddTransactionModal';
import { EditTransactionModal } from './components/Modals/EditTransactionModal';
import { TransferModal } from './components/Modals/TransferModal';
import { ReconciliationModal } from './components/Modals/ReconciliationModal';
import { ExportReportModal, RestorableBackupData } from './components/Modals/ExportReportModal';
import { AddMonthModal } from './components/Modals/AddMonthModal';
import { ScanReceiptModal } from './components/Modals/ScanReceiptModal';
import { ImportStatementModal } from './components/Modals/ImportStatementModal';
import { AddAccountModal } from './components/Modals/AddAccountModal';
import { AddCategoryModal } from './components/Modals/AddCategoryModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrivacyProvider } from './context/PrivacyContext';

type DashboardMenuTab = 'overview' | 'cashflow' | 'transactions' | 'advisor';

const DB_STORAGE_KEY = 'coney_multi_month_db_v16';
const TEMPLATES_STORAGE_KEY = 'coney_recurring_templates_v1';
const ACCOUNTS_STORAGE_KEY = 'coney_accounts_meta_v1';
const CUSTOM_CATS_STORAGE_KEY = 'coney_custom_categories_v1';
const ADVISOR_SESSIONS_STORAGE_KEY = 'coney_advisor_sessions_v1';

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('coney_theme_mode') === 'dark';
    } catch {
      return false;
    }
  });

  const [database, setDatabase] = useState<MultiMonthDatabase>(() => {
    try {
      const saved = localStorage.getItem(DB_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return INITIAL_MULTI_MONTH_DATA;
  });

  const [recurringTemplates, setRecurringTemplates] = useState<RecurringTemplate[]>(() => {
    try {
      const saved = localStorage.getItem(TEMPLATES_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_RECURRING_TEMPLATES;
  });

  const [accountsMeta, setAccountsMeta] = useState<AccountMetadata[]>(() => {
    try {
      const saved = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
      if (saved) return mergeWithDefaultAccounts(JSON.parse(saved));
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_ACCOUNTS;
  });

  const [customCategories, setCustomCategories] = useState<CustomCategory[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_CATS_STORAGE_KEY);
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [advisorSessions, setAdvisorSessions] = useState<AdvisorSession[]>(() => {
    try {
      const saved = localStorage.getItem(ADVISOR_SESSIONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return [...parsed].sort((a, b) =>
            String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
          );
        }
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [activeAdvisorSessionId, setActiveAdvisorSessionId] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(ADVISOR_SESSIONS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const sorted = [...parsed].sort((a, b) =>
            String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
          );
          return sorted[0]?.id || null;
        }
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [activeMonth, setActiveMonth] = useState<MonthKey>(() => {
    const keys = getOrderedMonthKeys(database);
    return keys[keys.length - 1] || 'december';
  });

  // Firebase Auth & Sync State
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [syncState, setSyncState] = useState<'offline' | 'syncing' | 'synced' | 'error'>('offline');
  const [cloudBanner, setCloudBanner] = useState<string | null>(null);

  const knownCloudDocsRef = useRef(createEmptyKnownDocs());
  const latestDbRef = useRef<MultiMonthDatabase>(database);
  const latestTemplatesRef = useRef<RecurringTemplate[]>(recurringTemplates);
  const latestAccountsRef = useRef<AccountMetadata[]>(accountsMeta);
  const latestCustomCatsRef = useRef<CustomCategory[]>(customCategories);
  const latestAdvisorSessionsRef = useRef<AdvisorSession[]>(advisorSessions);
  const manualBlankAdvisorDraftRef = useRef<boolean>(false);
  const activeUserRef = useRef<User | null>(null);

  useEffect(() => {
    latestDbRef.current = database;
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(database));
    } catch (e) {
      console.error(e);
    }
  }, [database]);

  useEffect(() => {
    latestTemplatesRef.current = recurringTemplates;
    try {
      localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(recurringTemplates));
    } catch (e) {
      console.error(e);
    }
  }, [recurringTemplates]);

  useEffect(() => {
    latestAccountsRef.current = accountsMeta;
    try {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(accountsMeta));
    } catch (e) {
      console.error(e);
    }
  }, [accountsMeta]);

  useEffect(() => {
    latestCustomCatsRef.current = customCategories;
    try {
      localStorage.setItem(CUSTOM_CATS_STORAGE_KEY, JSON.stringify(customCategories));
    } catch (e) {
      console.error(e);
    }
  }, [customCategories]);

  useEffect(() => {
    latestAdvisorSessionsRef.current = advisorSessions;
    try {
      localStorage.setItem(ADVISOR_SESSIONS_STORAGE_KEY, JSON.stringify(advisorSessions));
    } catch (e) {
      console.error(e);
    }
  }, [advisorSessions]);

  useEffect(() => {
    try {
      localStorage.setItem('coney_theme_mode', isDark ? 'dark' : 'light');
    } catch (e) {
      console.error(e);
    }
  }, [isDark]);

  // Firebase Auth listener + Firestore live sync
  useEffect(() => {
    let unsubFirestore: (() => void) | null = null;
    let isCancelled = false;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (unsubFirestore) {
        unsubFirestore();
        unsubFirestore = null;
      }

      activeUserRef.current = fbUser;
      setUser(fbUser);
      setAuthLoading(false);

      if (!fbUser) {
        knownCloudDocsRef.current = createEmptyKnownDocs();
        setSyncState('offline');
        return;
      }

      setSyncState('syncing');
      setCloudBanner(null);

      try {
        await ensureUserProfile(fbUser);
        await seedCloudIfEmpty(
          fbUser.uid,
          latestDbRef.current,
          latestTemplatesRef.current,
          knownCloudDocsRef.current,
          latestAccountsRef.current,
          latestCustomCatsRef.current,
          latestAdvisorSessionsRef.current
        );

        if (isCancelled) return;

        unsubFirestore = subscribeUserCloudData(fbUser.uid, knownCloudDocsRef.current, {
          onDatabaseUpdate: (cloudDb) => {
            if (isCancelled) return;
            latestDbRef.current = cloudDb;
            setDatabase(cloudDb);
            setSyncState('synced');

            setActiveMonth((curr) => {
              if (cloudDb[curr]) return curr;
              const ordered = getOrderedMonthKeys(cloudDb);
              return ordered[ordered.length - 1] || 'december';
            });
          },
          onTemplatesUpdate: (cloudTpls) => {
            if (isCancelled) return;
            if (cloudTpls.length > 0) {
              latestTemplatesRef.current = cloudTpls;
              setRecurringTemplates(cloudTpls);
            }
          },
          onAccountsUpdate: (cloudAccounts) => {
            if (isCancelled) return;
            const merged = mergeWithDefaultAccounts(cloudAccounts);
            latestAccountsRef.current = merged;
            setAccountsMeta(merged);
          },
          onCustomCategoriesUpdate: (cloudCustomCats) => {
            if (isCancelled) return;
            latestCustomCatsRef.current = cloudCustomCats;
            setCustomCategories(cloudCustomCats);
          },
          onAdvisorSessionsUpdate: (cloudSessions) => {
            if (isCancelled) return;
            latestAdvisorSessionsRef.current = cloudSessions;
            setAdvisorSessions(cloudSessions);
            setActiveAdvisorSessionId((curr) => {
              if (curr && cloudSessions.some((s) => s.id === curr)) return curr;
              if (manualBlankAdvisorDraftRef.current) return null;
              return cloudSessions[0]?.id || null;
            });
          },
          onError: (err) => {
            if (isCancelled) return;
            console.error(err);
            setSyncState('error');
            setCloudBanner('Sinkronisasi cloud terkendala izin atau jaringan. Data lokal tetap aman.');
          },
        });
      } catch (err) {
        if (isCancelled) return;
        console.error(err);
        setSyncState('error');
        setCloudBanner('Gagal menghubungkan penyimpanan cloud. Menggunakan mode lokal.');
      }
    });

    return () => {
      isCancelled = true;
      unsubAuth();
      if (unsubFirestore) unsubFirestore();
    };
  }, []);

  const updateDatabase = (updater: (prev: MultiMonthDatabase) => MultiMonthDatabase) => {
    const prev = latestDbRef.current;
    const next = updater(prev);
    if (next === prev) return;

    latestDbRef.current = next;
    setDatabase(next);

    const activeUser = activeUserRef.current;
    if (activeUser && activeUser.emailVerified) {
      setSyncState('syncing');
      void syncDatabaseDelta(activeUser.uid, prev, next, knownCloudDocsRef.current)
        .then(() => setSyncState('synced'))
        .catch((err) => {
          console.error(err);
          setSyncState('error');
          setCloudBanner('Gagal menyimpan perubahan ke cloud. Perubahan tetap tersimpan di perangkat ini.');
        });
    }
  };

  const updateTemplates = (updater: (prev: RecurringTemplate[]) => RecurringTemplate[]) => {
    const prev = latestTemplatesRef.current;
    const next = updater(prev);
    if (next === prev) return;

    latestTemplatesRef.current = next;
    setRecurringTemplates(next);

    const activeUser = activeUserRef.current;
    if (activeUser && activeUser.emailVerified) {
      setSyncState('syncing');
      void syncTemplatesDelta(activeUser.uid, prev, next, knownCloudDocsRef.current)
        .then(() => setSyncState('synced'))
        .catch((err) => {
          console.error(err);
          setSyncState('error');
        });
    }
  };

  const updateAccountsMeta = (updater: (prev: AccountMetadata[]) => AccountMetadata[]) => {
    const prev = latestAccountsRef.current;
    const next = updater(prev);
    if (next === prev) return;

    latestAccountsRef.current = next;
    setAccountsMeta(next);

    const activeUser = activeUserRef.current;
    if (activeUser && activeUser.emailVerified) {
      setSyncState('syncing');
      void syncAccountsDelta(activeUser.uid, prev, next, knownCloudDocsRef.current)
        .then(() => setSyncState('synced'))
        .catch((err) => {
          console.error(err);
          setSyncState('error');
        });
    }
  };

  const updateCustomCategories = (updater: (prev: CustomCategory[]) => CustomCategory[]) => {
    const prev = latestCustomCatsRef.current;
    const next = updater(prev);
    if (next === prev) return;

    latestCustomCatsRef.current = next;
    setCustomCategories(next);

    const activeUser = activeUserRef.current;
    if (activeUser && activeUser.emailVerified) {
      setSyncState('syncing');
      void syncCustomCategoriesDelta(activeUser.uid, prev, next, knownCloudDocsRef.current)
        .then(() => setSyncState('synced'))
        .catch((err) => {
          console.error(err);
          setSyncState('error');
        });
    }
  };

  const updateAdvisorSessions = (updater: (prev: AdvisorSession[]) => AdvisorSession[]) => {
    const prev = latestAdvisorSessionsRef.current;
    const next = updater(prev);
    if (next === prev) return;

    latestAdvisorSessionsRef.current = next;
    setAdvisorSessions(next);

    const activeUser = activeUserRef.current;
    if (activeUser && activeUser.emailVerified) {
      setSyncState('syncing');
      void syncAdvisorSessionsDelta(activeUser.uid, prev, next, knownCloudDocsRef.current)
        .then(() => setSyncState('synced'))
        .catch((err) => {
          console.error(err);
          setSyncState('error');
        });
    }
  };

  const handleSaveAdvisorSession = (session: AdvisorSession) => {
    manualBlankAdvisorDraftRef.current = false;
    updateAdvisorSessions((prev) => {
      const filtered = prev.filter((s) => s.id !== session.id);
      return [session, ...filtered]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 50);
    });
  };

  const handleDeleteAdvisorSession = (sessionId: string) => {
    const remaining = latestAdvisorSessionsRef.current.filter((s) => s.id !== sessionId);
    updateAdvisorSessions(() => remaining);
    if (activeAdvisorSessionId === sessionId) {
      const nextId = remaining[0]?.id || null;
      manualBlankAdvisorDraftRef.current = nextId === null;
      setActiveAdvisorSessionId(nextId);
    }
  };

  // Menu tab navigation
  const [activeMenuTab, setActiveMenuTab] = useState<DashboardMenuTab>('overview');

  // Filters
  const [selectedCategoryName, setSelectedCategoryName] = useState<string | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<MonthTransaction | null>(null);
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isReconcileModalOpen, setIsReconcileModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isAddMonthModalOpen, setIsAddMonthModalOpen] = useState(false);
  const [isScanReceiptOpen, setIsScanReceiptOpen] = useState(false);
  const [isImportStatementOpen, setIsImportStatementOpen] = useState(false);
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState(false);
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);

  const orderedMonthKeys = useMemo(() => getOrderedMonthKeys(database), [database]);
  const monthNavItems = useMemo(
    () =>
      orderedMonthKeys.map((k) => ({
        key: k,
        label: database[k].label,
        shortLabel: database[k].shortLabel,
      })),
    [orderedMonthKeys, database]
  );

  const effectiveActiveMonth = database[activeMonth]
    ? activeMonth
    : orderedMonthKeys[orderedMonthKeys.length - 1] || 'december';
  const currentData = database[effectiveActiveMonth] || Object.values(database)[0];

  const currentBalances = useMemo(
    () => normalizeBalancesWithAccounts(currentData?.balances, accountsMeta),
    [currentData?.balances, accountsMeta]
  );

  const customCategoryNames = useMemo(
    () => customCategories.map((c) => c.name),
    [customCategories]
  );

  const customCategoryNameSet = useMemo(
    () => new Set(customCategories.map((c) => c.name.trim().toLowerCase())),
    [customCategories]
  );

  const mergedMonthCategories = useMemo(() => {
    const base = currentData?.categories || [];
    const existingLower = new Set(base.map((c) => c.name.trim().toLowerCase()));
    const extras: MonthCategory[] = customCategories
      .filter((cc) => !existingLower.has(cc.name.trim().toLowerCase()))
      .map((cc) => ({
        name: cc.name,
        val: 0,
        color: cc.color,
        pct: '0,0%',
        ...(cc.budget ? { budget: cc.budget } : {}),
        isCustom: true,
        items: [],
      }));
    return [...base, ...extras];
  }, [currentData?.categories, customCategories]);

  // Auth handlers
  const handleSignIn = async () => {
    setCloudBanner(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setCloudBanner('Login Google gagal atau diblokir browser. Izinkan popup lalu coba lagi.');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setCloudBanner(null);
    } catch (err) {
      console.error(err);
    }
  };

  const handlePushLocalToCloud = async () => {
    const activeUser = activeUserRef.current;
    if (!activeUser) return;
    setSyncState('syncing');
    setCloudBanner(null);
    try {
      await pushFullDatabaseToCloud(
        activeUser.uid,
        latestDbRef.current,
        latestTemplatesRef.current,
        knownCloudDocsRef.current,
        latestAccountsRef.current,
        latestCustomCatsRef.current,
        latestAdvisorSessionsRef.current
      );
      setSyncState('synced');
    } catch (err) {
      console.error(err);
      setSyncState('error');
      setCloudBanner('Gagal mengunggah data lokal ke cloud.');
    }
  };

  // Handlers
  const handleSelectMonth = (monthKey: MonthKey) => {
    setActiveMonth(monthKey);
    setSelectedCategoryName(null);
    setSelectedAccountId(null);
    setSelectedDate(null);
  };

  const handleCreateMonth = (year: number, monthNum: number, carryBudgets: boolean) => {
    const created = createNewMonthData(
      latestDbRef.current,
      year,
      monthNum,
      carryBudgets,
      accountsMeta
    );
    updateDatabase((prev) => {
      if (prev[created.key]) return prev;
      return {
        ...prev,
        [created.key]: created,
      };
    });
    setActiveMonth(created.key);
    setSelectedCategoryName(null);
    setSelectedAccountId(null);
    setSelectedDate(null);
  };

  const handleCreateAccount = (newAccount: AccountMetadata, initialBalance: number) => {
    updateAccountsMeta((prev) => mergeWithDefaultAccounts([...prev, newAccount]));
    updateDatabase((prev) => {
      const nextDb: MultiMonthDatabase = {};
      for (const [mKey, mData] of Object.entries(prev)) {
        const balToAdd = mKey === effectiveActiveMonth ? Math.max(0, Math.round(initialBalance)) : 0;
        const nextBalances: AccountBalances = {
          ...mData.balances,
          [newAccount.id]: (mData.balances?.[newAccount.id] || 0) + balToAdd,
        };
        nextDb[mKey] = {
          ...mData,
          balances: nextBalances,
          netWorth: computeNetWorthFromBalances(nextBalances),
        };
      }
      return nextDb;
    });
  };

  const handleDeleteCustomAccount = (accountId: string) => {
    const targetAcc = accountsMeta.find((a) => a.id === accountId);
    if (!targetAcc || targetAcc.isDefault) return;
    if ((currentBalances[accountId] || 0) !== 0) return;

    updateAccountsMeta((prev) => prev.filter((a) => a.id !== accountId));
    if (selectedAccountId === accountId) {
      setSelectedAccountId(null);
    }

    updateDatabase((prev) => {
      const nextDb: MultiMonthDatabase = {};
      for (const [mKey, mData] of Object.entries(prev)) {
        if (mData.balances && accountId in mData.balances && (mData.balances[accountId] || 0) === 0) {
          const copiedBalances = { ...mData.balances };
          delete copiedBalances[accountId];
          nextDb[mKey] = {
            ...mData,
            balances: copiedBalances,
            netWorth: computeNetWorthFromBalances(copiedBalances),
          };
        } else {
          nextDb[mKey] = mData;
        }
      }
      return nextDb;
    });
  };

  const handleCreateCustomCategory = (newCategory: CustomCategory) => {
    const cleanedLower = newCategory.name.trim().toLowerCase();
    const existsGlobal = latestCustomCatsRef.current.some(
      (c) => c.name.trim().toLowerCase() === cleanedLower
    );
    if (!existsGlobal) {
      updateCustomCategories((prev) => [...prev, newCategory]);
    }

    updateDatabase((prev) => {
      const current = prev[effectiveActiveMonth];
      if (!current) return prev;
      const alreadyInMonth = current.categories.some((c) =>
        matchesCategoryName(c.name, newCategory.name)
      );
      if (alreadyInMonth) return prev;

      const nextCats: MonthCategory[] = [
        ...current.categories,
        {
          name: newCategory.name,
          val: 0,
          color: newCategory.color,
          pct: '0,0%',
          ...(newCategory.budget ? { budget: newCategory.budget } : {}),
          isCustom: true,
          items: [],
        },
      ];
      return {
        ...prev,
        [effectiveActiveMonth]: {
          ...current,
          categories: nextCats,
          chartData: nextCats.map((c) => c.val),
        },
      };
    });
  };

  const handleDeleteCustomCategory = (categoryName: string) => {
    const targetLower = categoryName.trim().toLowerCase();
    updateCustomCategories((prev) =>
      prev.filter((c) => c.name.trim().toLowerCase() !== targetLower)
    );
    if (selectedCategoryName && selectedCategoryName.trim().toLowerCase() === targetLower) {
      setSelectedCategoryName(null);
    }
    updateDatabase((prev) => {
      const nextDb: MultiMonthDatabase = {};
      for (const [mKey, mData] of Object.entries(prev)) {
        const filteredCats = mData.categories.filter(
          (c) => c.name.trim().toLowerCase() !== targetLower || c.val > 0
        );
        if (filteredCats.length !== mData.categories.length) {
          nextDb[mKey] = {
            ...mData,
            categories: filteredCats,
            chartData: filteredCats.map((c) => c.val),
          };
        } else {
          nextDb[mKey] = mData;
        }
      }
      return nextDb;
    });
  };

  const handleUpdateCategoryBudget = (
    categoryName: string,
    newBudget: number,
    targetMonthKey: MonthKey = effectiveActiveMonth
  ) => {
    updateDatabase((prev) => {
      const current = prev[targetMonthKey];
      if (!current) return prev;
      const hasCat = current.categories.some((c) => matchesCategoryName(c.name, categoryName));
      let updatedCategories: MonthCategory[];
      if (hasCat) {
        updatedCategories = current.categories.map((c) => {
          if (!matchesCategoryName(c.name, categoryName)) return c;
          const copy = { ...c };
          if (newBudget > 0) {
            copy.budget = Math.round(newBudget);
          } else {
            delete copy.budget;
          }
          return copy;
        });
      } else {
        const customDef = latestCustomCatsRef.current.find(
          (cc) => cc.name.trim().toLowerCase() === categoryName.trim().toLowerCase()
        );
        const visuals = getCategoryVisuals(categoryName, false, latestCustomCatsRef.current);
        updatedCategories = [
          ...current.categories,
          {
            name: customDef?.name || categoryName,
            val: 0,
            color: customDef?.color || visuals.color,
            pct: '0,0%',
            ...(newBudget > 0 ? { budget: Math.round(newBudget) } : {}),
            isCustom: Boolean(customDef),
            items: [],
          },
        ];
      }
      return {
        ...prev,
        [targetMonthKey]: {
          ...current,
          categories: updatedCategories,
          chartData: updatedCategories.map((c) => c.val),
        },
      };
    });
  };

  const handleExecuteQuickActions = (actions: QuickAction[]) => {
    if (actions.length === 0) return;
    const baseTimestamp = Date.now();
    const accountsSnapshot = latestAccountsRef.current;
    const customCatsSnapshot = latestCustomCatsRef.current;

    updateDatabase((prev) => {
      const current = prev[effectiveActiveMonth];
      if (!current) return prev;
      const updatedBalances = normalizeBalancesWithAccounts(current.balances, accountsSnapshot);
      let newInflow = current.inflow;
      let newOutflow = current.outflow;
      let updatedCategories = current.categories.map((c) => ({
        ...c,
        items: c.items ? [...c.items] : [],
      }));
      const addedTxs: MonthTransaction[] = [];

      const appendExpenseCategory = (tx: MonthTransaction, categoryName: string) => {
        const existingIdx = updatedCategories.findIndex((c) =>
          matchesCategoryName(c.name, categoryName)
        );
        const newBreakdownItem = {
          title: tx.title,
          meta: tx.meta,
          amt: `-${formatIDR(tx.amt)}`,
        };

        if (existingIdx !== -1) {
          const targetCat = updatedCategories[existingIdx];
          updatedCategories[existingIdx] = {
            ...targetCat,
            val: targetCat.val + tx.amt,
            items: [newBreakdownItem, ...(targetCat.items || [])],
          };
        } else {
          const customDef = customCatsSnapshot.find(
            (cc) => cc.name.trim().toLowerCase() === categoryName.trim().toLowerCase()
          );
          const { color } = getCategoryVisuals(categoryName, false, customCatsSnapshot);
          updatedCategories.push({
            name: customDef?.name || categoryName,
            val: tx.amt,
            color: customDef?.color || color,
            pct: '0%',
            ...(customDef?.budget ? { budget: customDef.budget } : {}),
            ...(customDef ? { isCustom: true } : {}),
            items: [newBreakdownItem],
          });
        }
      };

      actions.forEach((action, idx) => {
        if (action.kind === 'transaction') {
          const newTx: MonthTransaction = {
            ...action.tx,
            id: `tx-custom-${baseTimestamp}-${idx}`,
          };
          addedTxs.push(newTx);

          updatedBalances[action.accountId] =
            (updatedBalances[action.accountId] || 0) +
            (newTx.isIncome ? newTx.amt : -newTx.amt);

          if (newTx.isIncome) {
            newInflow += newTx.amt;
          } else if (!isInternalTransfer(newTx)) {
            newOutflow += newTx.amt;
            appendExpenseCategory(newTx, newTx.tag);
          }
        } else if (action.kind === 'transfer') {
          updatedBalances[action.from] = (updatedBalances[action.from] || 0) - action.amount;
          updatedBalances[action.to] = (updatedBalances[action.to] || 0) + action.amount;

          const transferTx: MonthTransaction = {
            id: `tx-tf-${baseTimestamp}-${idx}`,
            title: `Transfer Dana: ${getAccountLabel(action.from, accountsSnapshot)} → ${getAccountLabel(action.to, accountsSnapshot)}`,
            meta: formatMonthDayMeta(action.date, action.from, accountsSnapshot),
            tag: INTERNAL_TRANSFER_TAG,
            tagBg: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
            amt: action.amount,
            isIncome: false,
            date: action.date,
            accountId: action.from,
            notes: 'Transfer antar rekening (bukan pengeluaran)',
          };
          addedTxs.push(transferTx);
        } else if (action.kind === 'correction') {
          const prevBal = updatedBalances[action.accountId] || 0;
          const delta = action.mode === 'set' ? action.amount - prevBal : action.amount;
          const targetBal = prevBal + delta;
          updatedBalances[action.accountId] = targetBal;

          if (delta !== 0) {
            const isPositive = delta > 0;
            const absDelta = Math.abs(delta);
            const corrTx: MonthTransaction = {
              id: `tx-corr-${baseTimestamp}-${idx}`,
              title: `Koreksi Saldo: ${getAccountLabel(action.accountId, accountsSnapshot)}`,
              meta: formatMonthDayMeta(action.date, action.accountId, accountsSnapshot),
              tag: 'Penyesuaian',
              tagBg: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
              amt: absDelta,
              isIncome: isPositive,
              date: action.date,
              accountId: action.accountId,
              notes: `Penyesuaian ${formatIDR(prevBal)} → ${formatIDR(targetBal)}`,
            };
            addedTxs.push(corrTx);

            if (isPositive) {
              newInflow += absDelta;
            } else {
              newOutflow += absDelta;
              appendExpenseCategory(corrTx, 'Penyesuaian Saldo Berjalan');
            }
          }
        }
      });

      const newMargin = newInflow - newOutflow;
      const newNetWorth = computeNetWorthFromBalances(updatedBalances);

      updatedCategories = updatedCategories.map((c) => ({
        ...c,
        pct:
          newOutflow > 0
            ? `${((c.val / newOutflow) * 100).toFixed(1).replace('.', ',')}%`
            : '0,0%',
      }));

      return {
        ...prev,
        [effectiveActiveMonth]: {
          ...current,
          inflow: newInflow,
          outflow: newOutflow,
          margin: newMargin,
          netWorth: newNetWorth,
          balances: updatedBalances,
          categories: updatedCategories,
          transactions: [...addedTxs, ...current.transactions],
          chartData: updatedCategories.map((c) => c.val),
        },
      };
    });
  };

  const handleAddTransactionsBatch = (
    entries: { tx: Omit<MonthTransaction, 'id'>; accountId: string }[]
  ) => {
    handleExecuteQuickActions(
      entries.map((entry) => ({
        kind: 'transaction',
        tx: entry.tx,
        accountId: entry.accountId,
      }))
    );
  };

  const handleAddTransaction = (
    newTxData: Omit<MonthTransaction, 'id'>,
    targetAccountId: string
  ) => {
    handleAddTransactionsBatch([{ tx: newTxData, accountId: targetAccountId }]);
  };

  const handleDeleteTransaction = (id: string) => {
    const accountsSnapshot = latestAccountsRef.current;
    const customCatLower = new Set(
      latestCustomCatsRef.current.map((cc) => cc.name.trim().toLowerCase())
    );

    updateDatabase((prev) => {
      const current = prev[effectiveActiveMonth];
      if (!current) return prev;
      const target = current.transactions.find((t) => t.id === id);
      if (!target) return prev;

      const updatedTxs = current.transactions.filter((t) => t.id !== id);
      const updatedBalances = normalizeBalancesWithAccounts(current.balances, accountsSnapshot);

      if (isInternalTransfer(target)) {
        const pair = parseInternalTransferAccounts(target, accountsSnapshot);
        if (pair) {
          updatedBalances[pair.from] = (updatedBalances[pair.from] || 0) + target.amt;
          updatedBalances[pair.to] = (updatedBalances[pair.to] || 0) - target.amt;
        }
        const newNetWorth = computeNetWorthFromBalances(updatedBalances);
        return {
          ...prev,
          [effectiveActiveMonth]: {
            ...current,
            netWorth: newNetWorth,
            balances: updatedBalances,
            transactions: updatedTxs,
          },
        };
      }

      const accKey = target.accountId || 'mandiri';
      updatedBalances[accKey] =
        (updatedBalances[accKey] || 0) + (target.isIncome ? -target.amt : target.amt);

      const newInflow = target.isIncome ? current.inflow - target.amt : current.inflow;
      const newOutflow = !target.isIncome ? current.outflow - target.amt : current.outflow;
      const newMargin = newInflow - newOutflow;
      const newNetWorth = computeNetWorthFromBalances(updatedBalances);

      let updatedCategories = current.categories.map((c) => {
        if (!target.isIncome && matchesCategoryName(c.name, target.tag)) {
          return { ...c, val: Math.max(0, c.val - target.amt) };
        }
        return c;
      });

      updatedCategories = updatedCategories
        .filter(
          (c) =>
            c.val > 0 ||
            (c.budget && c.budget > 0) ||
            c.isCustom ||
            customCatLower.has(c.name.trim().toLowerCase())
        )
        .map((c) => ({
          ...c,
          pct:
            newOutflow > 0
              ? `${((c.val / newOutflow) * 100).toFixed(1).replace('.', ',')}%`
              : '0,0%',
        }));

      return {
        ...prev,
        [effectiveActiveMonth]: {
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

  const handleEditTransaction = (
    updatedTx: MonthTransaction,
    options?: { skipDestBalanceUpdate?: boolean }
  ) => {
    const accountsSnapshot = latestAccountsRef.current;
    const customCatsSnapshot = latestCustomCatsRef.current;
    const customCatLower = new Set(
      customCatsSnapshot.map((cc) => cc.name.trim().toLowerCase())
    );

    updateDatabase((prev) => {
      const current = prev[effectiveActiveMonth];
      if (!current) return prev;
      const oldTx = current.transactions.find((t) => t.id === updatedTx.id);
      if (!oldTx) return prev;

      const inferAcc = (tx: MonthTransaction): string => {
        if (
          tx.accountId &&
          (tx.accountId in current.balances ||
            accountsSnapshot.some((a) => a.id === tx.accountId))
        ) {
          return tx.accountId;
        }
        const m = tx.meta.toLowerCase();
        const sortedAccs = [...accountsSnapshot].sort((a, b) => b.name.length - a.name.length);
        for (const a of sortedAccs) {
          if (m.includes(a.name.toLowerCase())) return a.id;
        }
        if (m.includes('sleman')) return 'sleman';
        if (m.includes('bpd')) return 'bpd';
        if (m.includes('dompet') || m.includes('tunai')) return 'dompet';
        return 'mandiri';
      };

      const oldIsTransfer = isInternalTransfer(oldTx);
      const newIsTransfer = isInternalTransfer(updatedTx);

      const updatedBalances = normalizeBalancesWithAccounts(current.balances, accountsSnapshot);

      // Rollback old balance effect
      if (oldIsTransfer) {
        const oldPair = parseInternalTransferAccounts(oldTx, accountsSnapshot);
        if (oldPair) {
          updatedBalances[oldPair.from] = (updatedBalances[oldPair.from] || 0) + oldTx.amt;
          updatedBalances[oldPair.to] = (updatedBalances[oldPair.to] || 0) - oldTx.amt;
        }
      } else {
        const oldAccKey = inferAcc(oldTx);
        updatedBalances[oldAccKey] =
          (updatedBalances[oldAccKey] || 0) + (oldTx.isIncome ? -oldTx.amt : oldTx.amt);
      }

      // Apply new balance effect
      if (newIsTransfer) {
        const newPair = parseInternalTransferAccounts(updatedTx, accountsSnapshot);
        if (newPair) {
          updatedBalances[newPair.from] = (updatedBalances[newPair.from] || 0) - updatedTx.amt;
          if (!options?.skipDestBalanceUpdate) {
            updatedBalances[newPair.to] = (updatedBalances[newPair.to] || 0) + updatedTx.amt;
          }
        }
      } else {
        const newAccKey = inferAcc(updatedTx);
        updatedBalances[newAccKey] =
          (updatedBalances[newAccKey] || 0) + (updatedTx.isIncome ? updatedTx.amt : -updatedTx.amt);
      }

      const oldOutflowAmt = !oldTx.isIncome && !oldIsTransfer ? oldTx.amt : 0;
      const newOutflowAmt = !updatedTx.isIncome && !newIsTransfer ? updatedTx.amt : 0;

      const newInflow =
        current.inflow -
        (oldTx.isIncome ? oldTx.amt : 0) +
        (updatedTx.isIncome ? updatedTx.amt : 0);
      const newOutflow = current.outflow - oldOutflowAmt + newOutflowAmt;
      const newMargin = newInflow - newOutflow;
      const newNetWorth = computeNetWorthFromBalances(updatedBalances);

      let updatedCategories = current.categories.map((c) => ({
        ...c,
        items: c.items ? [...c.items] : [],
      }));

      if (!oldTx.isIncome && !oldIsTransfer) {
        const oldIdx = updatedCategories.findIndex((c) => matchesCategoryName(c.name, oldTx.tag));
        if (oldIdx !== -1) {
          const targetCat = updatedCategories[oldIdx];
          let removedFirstMatch = false;
          updatedCategories[oldIdx] = {
            ...targetCat,
            val: Math.max(0, targetCat.val - oldTx.amt),
            items: targetCat.items
              ? targetCat.items.filter((item) => {
                  if (!removedFirstMatch && item.title === oldTx.title && item.meta === oldTx.meta) {
                    removedFirstMatch = true;
                    return false;
                  }
                  return true;
                })
              : [],
          };
        }
      }

      if (!updatedTx.isIncome && !newIsTransfer) {
        const newIdx = updatedCategories.findIndex((c) => matchesCategoryName(c.name, updatedTx.tag));
        const newBreakdownItem = {
          title: updatedTx.title,
          meta: updatedTx.meta,
          amt: `-${formatIDR(updatedTx.amt)}`,
        };
        if (newIdx !== -1) {
          const targetCat = updatedCategories[newIdx];
          updatedCategories[newIdx] = {
            ...targetCat,
            val: targetCat.val + updatedTx.amt,
            items: [newBreakdownItem, ...(targetCat.items || [])],
          };
        } else {
          const customDef = customCatsSnapshot.find(
            (cc) => cc.name.trim().toLowerCase() === updatedTx.tag.trim().toLowerCase()
          );
          const { color } = getCategoryVisuals(updatedTx.tag, false, customCatsSnapshot);
          updatedCategories.push({
            name: customDef?.name || updatedTx.tag,
            val: updatedTx.amt,
            color: customDef?.color || color,
            pct: '0%',
            ...(customDef?.budget ? { budget: customDef.budget } : {}),
            ...(customDef ? { isCustom: true } : {}),
            items: [newBreakdownItem],
          });
        }
      }

      updatedCategories = updatedCategories
        .filter(
          (c) =>
            c.val > 0 ||
            (c.budget && c.budget > 0) ||
            c.isCustom ||
            customCatLower.has(c.name.trim().toLowerCase())
        )
        .map((c) => ({
          ...c,
          pct:
            newOutflow > 0
              ? `${((c.val / newOutflow) * 100).toFixed(1).replace('.', ',')}%`
              : '0,0%',
        }));

      const updatedTxs = current.transactions.map((t) =>
        t.id === updatedTx.id ? updatedTx : t
      );

      return {
        ...prev,
        [effectiveActiveMonth]: {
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
    const accountsSnapshot = latestAccountsRef.current;
    updateDatabase((prev) => {
      const current = prev[effectiveActiveMonth];
      if (!current) return prev;
      const updatedBalances = normalizeBalancesWithAccounts(current.balances, accountsSnapshot);
      updatedBalances[from] = (updatedBalances[from] || 0) - amount;
      updatedBalances[to] = (updatedBalances[to] || 0) + amount;

      const transferDate = getDefaultDateForMonth(effectiveActiveMonth);
      const transferTx: MonthTransaction = {
        id: `tx-tf-${Date.now()}`,
        title: `Transfer Dana: ${getAccountLabel(from, accountsSnapshot)} → ${getAccountLabel(to, accountsSnapshot)}`,
        meta: formatMonthDayMeta(transferDate, from, accountsSnapshot),
        tag: INTERNAL_TRANSFER_TAG,
        tagBg: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
        amt: amount,
        isIncome: false,
        date: transferDate,
        accountId: from,
        notes: 'Transfer antar rekening (bukan pengeluaran)',
      };

      return {
        ...prev,
        [effectiveActiveMonth]: {
          ...current,
          balances: updatedBalances,
          transactions: [transferTx, ...current.transactions],
        },
      };
    });
  };

  const handleAddRecurringTemplate = (tpl: Omit<RecurringTemplate, 'id'>) => {
    const newTpl: RecurringTemplate = {
      ...tpl,
      id: `tpl-${Date.now()}`,
    };
    updateTemplates((prev) => [...prev, newTpl]);
  };

  const handleDeleteRecurringTemplate = (id: string) => {
    updateTemplates((prev) => prev.filter((t) => t.id !== id));
  };

  const handleResetData = () => {
    updateDatabase(() => INITIAL_MULTI_MONTH_DATA);
    updateTemplates(() => DEFAULT_RECURRING_TEMPLATES);
    updateAccountsMeta(() => DEFAULT_ACCOUNTS);
    updateCustomCategories(() => []);
    setActiveMonth('december');
    setSelectedCategoryName(null);
    setSelectedAccountId(null);
    setSelectedDate(null);
  };

  const handleRestoreBackup = async (backup: RestorableBackupData) => {
    const prevDb = latestDbRef.current;
    const prevTemplates = latestTemplatesRef.current;
    const prevAccounts = latestAccountsRef.current;
    const prevCustomCats = latestCustomCatsRef.current;
    const prevSessions = latestAdvisorSessionsRef.current;

    const normalizedAccounts = mergeWithDefaultAccounts(backup.accountsMeta);
    const sortedSessions = [...backup.advisorSessions].sort((a, b) =>
      String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );

    latestDbRef.current = backup.database;
    latestTemplatesRef.current = backup.recurringTemplates;
    latestAccountsRef.current = normalizedAccounts;
    latestCustomCatsRef.current = backup.customCategories;
    latestAdvisorSessionsRef.current = sortedSessions;

    setDatabase(backup.database);
    setRecurringTemplates(backup.recurringTemplates);
    setAccountsMeta(normalizedAccounts);
    setCustomCategories(backup.customCategories);
    setAdvisorSessions(sortedSessions);

    const orderedKeys = getOrderedMonthKeys(backup.database);
    setActiveMonth((curr) =>
      backup.database[curr] ? curr : orderedKeys[orderedKeys.length - 1] || 'december'
    );
    manualBlankAdvisorDraftRef.current = sortedSessions.length === 0;
    setActiveAdvisorSessionId(sortedSessions[0]?.id || null);
    setSelectedCategoryName(null);
    setSelectedAccountId(null);
    setSelectedDate(null);

    const activeUser = activeUserRef.current;
    if (activeUser && activeUser.emailVerified) {
      setSyncState('syncing');
      setCloudBanner(null);
      try {
        await Promise.all([
          syncDatabaseDelta(activeUser.uid, prevDb, backup.database, knownCloudDocsRef.current),
          syncTemplatesDelta(
            activeUser.uid,
            prevTemplates,
            backup.recurringTemplates,
            knownCloudDocsRef.current
          ),
          syncAccountsDelta(
            activeUser.uid,
            prevAccounts,
            normalizedAccounts,
            knownCloudDocsRef.current
          ),
          syncCustomCategoriesDelta(
            activeUser.uid,
            prevCustomCats,
            backup.customCategories,
            knownCloudDocsRef.current
          ),
          syncAdvisorSessionsDelta(
            activeUser.uid,
            prevSessions,
            sortedSessions,
            knownCloudDocsRef.current
          ),
        ]);
        setSyncState('synced');
      } catch (err) {
        console.error(err);
        setSyncState('error');
        setCloudBanner('Data berhasil dipulihkan secara lokal, namun gagal sinkron ke cloud.');
      }
    }
  };

  return (
    <PrivacyProvider>
      <div className={isDark ? 'dark' : ''}>
      <div className="min-h-screen bg-[#f2f5f4] dark:bg-[#071413] text-[#112422] dark:text-[#eef5f3] p-3 md:p-6 pb-24 md:pb-24 transition-colors selection:bg-teal-500/20 selection:text-teal-700">
        <div className="max-w-6xl mx-auto">
          {/* Cloud Status / Warning Banner */}
          {cloudBanner && (
            <div className="mb-3 flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{cloudBanner}</span>
              </div>
              <button
                type="button"
                onClick={() => setCloudBanner(null)}
                className="p-0.5 hover:opacity-75"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Top Navigation & Dynamic Month Selector */}
          <ConeyHeader
            months={monthNavItems}
            activeMonth={effectiveActiveMonth}
            onSelectMonth={handleSelectMonth}
            onOpenAddMonth={() => setIsAddMonthModalOpen(true)}
            isDark={isDark}
            onToggleTheme={() => setIsDark(!isDark)}
            onOpenReconciliation={() => setIsReconcileModalOpen(true)}
            onOpenExport={() => setIsExportModalOpen(true)}
            onResetData={handleResetData}
            user={user}
            authLoading={authLoading}
            syncState={syncState}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onPushLocalToCloud={user ? handlePushLocalToCloud : undefined}
          />

          {/* TAB 1: RINGKASAN & ASET */}
          {activeMenuTab === 'overview' && (
            <div className="space-y-6">
              <QuickRecordCard
                variant="standalone"
                activeMonth={effectiveActiveMonth}
                monthLabel={currentData.label}
                categories={mergedMonthCategories}
                balances={currentBalances}
                accounts={accountsMeta}
                customCategories={customCategories}
                onExecuteQuickActions={handleExecuteQuickActions}
                onAddTransaction={handleAddTransaction}
                onAddTransactionsBatch={handleAddTransactionsBatch}
                onOpenAddModal={() => setIsAddModalOpen(true)}
                onOpenScanReceipt={() => setIsScanReceiptOpen(true)}
                onOpenImportStatement={() => setIsImportStatementOpen(true)}
              />

              <ConeySummaryStats
                netWorth={currentData.netWorth}
                inflow={currentData.inflow}
                inflowNote={currentData.inflowNote}
                outflow={currentData.outflow}
                margin={currentData.margin}
                database={database}
                activeMonth={effectiveActiveMonth}
              />

              <NetWorthTrendChart
                database={database}
                activeMonth={effectiveActiveMonth}
                onSelectMonth={handleSelectMonth}
              />

              <ConeyAccountsCard
                balances={currentBalances}
                accounts={accountsMeta}
                selectedAccountId={selectedAccountId}
                onSelectAccount={(accId) => {
                  setSelectedAccountId(accId);
                  if (accId) setActiveMenuTab('transactions');
                }}
                onOpenTransfer={() => setIsTransferModalOpen(true)}
                onOpenAddAccount={() => setIsAddAccountModalOpen(true)}
                onDeleteCustomAccount={handleDeleteCustomAccount}
              />
            </div>
          )}

          {/* TAB 2: ARUS KAS & KATEGORI */}
          {activeMenuTab === 'cashflow' && (
            <div>
              <ConeyTrendBarChart
                database={database}
                activeMonth={effectiveActiveMonth}
                onSelectMonth={handleSelectMonth}
              />

              <CategoryComparisonBarChart
                database={database}
                activeMonth={effectiveActiveMonth}
                onSelectMonth={handleSelectMonth}
              />

              <DailyCashflowCard
                transactions={currentData.transactions}
                monthKey={effectiveActiveMonth}
                monthLabel={currentData.label}
                onSelectDate={(isoDate) => {
                  setSelectedDate(isoDate);
                  setActiveMenuTab('transactions');
                }}
              />
            </div>
          )}

          {/* TAB 3: TRANSAKSI & POS */}
          {activeMenuTab === 'transactions' && (
            <div className="space-y-6">
              {/* ATAS: Input Transaksi Cepat + Koreksi Saldo + Scan/Impor/Tambah */}
              <QuickRecordCard
                variant="standalone"
                activeMonth={effectiveActiveMonth}
                monthLabel={currentData.label}
                categories={mergedMonthCategories}
                balances={currentBalances}
                accounts={accountsMeta}
                customCategories={customCategories}
                onExecuteQuickActions={handleExecuteQuickActions}
                onAddTransaction={handleAddTransaction}
                onAddTransactionsBatch={handleAddTransactionsBatch}
                onOpenAddModal={() => setIsAddModalOpen(true)}
                onOpenScanReceipt={() => setIsScanReceiptOpen(true)}
                onOpenImportStatement={() => setIsImportStatementOpen(true)}
              />

              {/* TENGAH: Distribusi Kategori & Anggaran */}
              <ConeyDonutChart
                categories={mergedMonthCategories}
                totalOutflow={currentData.outflow}
                selectedCategoryName={selectedCategoryName}
                customCategoryNames={customCategoryNames}
                onSelectCategory={setSelectedCategoryName}
                onUpdateCategoryBudget={handleUpdateCategoryBudget}
                onOpenAddCategory={() => setIsAddCategoryModalOpen(true)}
                onDeleteCustomCategory={handleDeleteCustomCategory}
              />

              {/* PALING BAWAH: Daftar Riwayat Transaksi */}
              <ConeyTransactionsCard
                hideQuickRecord
                transactions={currentData.transactions}
                categories={mergedMonthCategories}
                balances={currentBalances}
                accounts={accountsMeta}
                customCategories={customCategories}
                activeMonth={effectiveActiveMonth}
                monthLabel={currentData.label}
                selectedCategoryName={selectedCategoryName}
                selectedAccountId={selectedAccountId}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onClearFilters={() => {
                  setSelectedCategoryName(null);
                  setSelectedAccountId(null);
                  setSelectedDate(null);
                }}
                onOpenAddModal={() => setIsAddModalOpen(true)}
                onOpenScanReceipt={() => setIsScanReceiptOpen(true)}
                onOpenImportStatement={() => setIsImportStatementOpen(true)}
                onAddTransaction={handleAddTransaction}
                onAddTransactionsBatch={handleAddTransactionsBatch}
                onExecuteQuickActions={handleExecuteQuickActions}
                onEditTransaction={(tx) => setEditingTransaction(tx)}
                onDeleteTransaction={handleDeleteTransaction}
                recurringTemplates={recurringTemplates}
                onAddRecurringTemplate={handleAddRecurringTemplate}
                onDeleteRecurringTemplate={handleDeleteRecurringTemplate}
              />
            </div>
          )}

          {/* TAB 4: AI FINANCIAL ADVISOR */}
          {activeMenuTab === 'advisor' && (
            <AiFinancialAdvisor
              database={database}
              activeMonth={effectiveActiveMonth}
              activeMonthData={currentData}
              accounts={accountsMeta}
              sessions={advisorSessions}
              activeSessionId={activeAdvisorSessionId}
              onSelectSession={(sessionId) => {
                manualBlankAdvisorDraftRef.current = sessionId === null;
                setActiveAdvisorSessionId(sessionId);
              }}
              onSaveSession={handleSaveAdvisorSession}
              onDeleteSession={handleDeleteAdvisorSession}
              onApplyBudget={(mKey, categoryName, budgetAmount) =>
                handleUpdateCategoryBudget(categoryName, budgetAmount, mKey)
              }
            />
          )}
        </div>

        {/* Fixed Bottom Navigation Tabs */}
        <nav
          aria-label="Menu Utama Dashboard"
          className="fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-[#0b1b19]/95 backdrop-blur-md border-t border-slate-200/80 dark:border-[#173330] shadow-[0_-4px_20px_-6px_rgba(0,0,0,0.12)] transition-colors"
        >
          <div className="max-w-6xl mx-auto px-2 sm:px-6 py-1.5 grid grid-cols-4 gap-1 text-[11px] sm:text-xs">
            <button
              type="button"
              onClick={() => {
                setActiveMenuTab('overview');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 rounded-xl font-semibold transition-all ${
                activeMenuTab === 'overview'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#132c29] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span className="truncate sm:hidden">Ringkasan</span>
              <span className="hidden sm:inline truncate">Ringkasan & Aset</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveMenuTab('cashflow');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 rounded-xl font-semibold transition-all ${
                activeMenuTab === 'cashflow'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#132c29] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span className="truncate sm:hidden">Arus Kas</span>
              <span className="hidden sm:inline truncate">Arus Kas & Kategori</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveMenuTab('transactions');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 rounded-xl font-semibold transition-all ${
                activeMenuTab === 'transactions'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#132c29] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ReceiptText className="w-4 h-4 shrink-0" />
              <span className="truncate sm:hidden">
                Transaksi ({currentData.transactions.length})
              </span>
              <span className="hidden sm:inline truncate">
                Transaksi & Pos{' '}
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    activeMenuTab === 'transactions'
                      ? 'text-teal-100'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  ({currentData.transactions.length})
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveMenuTab('advisor');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 px-2 py-2 rounded-xl font-semibold transition-all ${
                activeMenuTab === 'advisor'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#132c29] hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span className="truncate sm:hidden">Advisor</span>
              <span className="hidden sm:inline truncate">AI Financial Advisor</span>
            </button>
          </div>
        </nav>

        {/* Modals */}
        <AddTransactionModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          activeMonth={effectiveActiveMonth}
          monthLabel={currentData.label}
          categories={mergedMonthCategories}
          accounts={accountsMeta}
          customCategories={customCategories}
          onCreateCustomCategory={handleCreateCustomCategory}
          onAddTransaction={handleAddTransaction}
          onExecuteTransfer={handleExecuteTransfer}
        />

        <EditTransactionModal
          isOpen={!!editingTransaction}
          transaction={editingTransaction}
          monthLabel={currentData.label}
          categories={mergedMonthCategories}
          accounts={accountsMeta}
          customCategories={customCategories}
          onCreateCustomCategory={handleCreateCustomCategory}
          onClose={() => setEditingTransaction(null)}
          onSaveTransaction={handleEditTransaction}
        />

        <TransferModal
          isOpen={isTransferModalOpen}
          onClose={() => setIsTransferModalOpen(false)}
          monthLabel={currentData.label}
          balances={currentBalances}
          accounts={accountsMeta}
          onExecuteTransfer={handleExecuteTransfer}
        />

        <ReconciliationModal
          isOpen={isReconcileModalOpen}
          onClose={() => setIsReconcileModalOpen(false)}
          monthLabel={currentData.label}
          balances={currentBalances}
          accounts={accountsMeta}
          onUpdateBalances={(newBalances) => {
            updateDatabase((prev) => ({
              ...prev,
              [effectiveActiveMonth]: {
                ...prev[effectiveActiveMonth],
                balances: newBalances,
                netWorth: computeNetWorthFromBalances(newBalances),
              },
            }));
          }}
        />

        <ExportReportModal
          isOpen={isExportModalOpen}
          onClose={() => setIsExportModalOpen(false)}
          database={database}
          activeMonthData={currentData}
          accounts={accountsMeta}
          recurringTemplates={recurringTemplates}
          customCategories={customCategories}
          advisorSessions={advisorSessions}
          onRestoreBackup={handleRestoreBackup}
        />

        <AddMonthModal
          isOpen={isAddMonthModalOpen}
          onClose={() => setIsAddMonthModalOpen(false)}
          database={database}
          onCreateMonth={handleCreateMonth}
        />

        <ScanReceiptModal
          isOpen={isScanReceiptOpen}
          onClose={() => setIsScanReceiptOpen(false)}
          activeMonth={effectiveActiveMonth}
          monthLabel={currentData.label}
          categories={mergedMonthCategories}
          accounts={accountsMeta}
          customCategories={customCategories}
          onSaveTransaction={handleAddTransaction}
        />

        <ImportStatementModal
          isOpen={isImportStatementOpen}
          onClose={() => setIsImportStatementOpen(false)}
          activeMonth={effectiveActiveMonth}
          monthLabel={currentData.label}
          categories={mergedMonthCategories}
          accounts={accountsMeta}
          customCategories={customCategories}
          onImportBatch={handleAddTransactionsBatch}
        />

        <AddAccountModal
          isOpen={isAddAccountModalOpen}
          onClose={() => setIsAddAccountModalOpen(false)}
          monthLabel={currentData.label}
          existingAccounts={accountsMeta}
          onCreateAccount={handleCreateAccount}
        />

        <AddCategoryModal
          isOpen={isAddCategoryModalOpen}
          onClose={() => setIsAddCategoryModalOpen(false)}
          monthLabel={currentData.label}
          existingCategoryNames={mergedMonthCategories.map((c) => c.name)}
          onCreateCategory={handleCreateCustomCategory}
        />

        <OfflineIndicator />
      </div>
    </div>
    </PrivacyProvider>
  );
}
