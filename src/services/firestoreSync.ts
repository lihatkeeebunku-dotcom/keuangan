import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  DocumentReference,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AccountBalances,
  AccountMetadata,
  AdvisorAnalysisResult,
  AdvisorFocus,
  AdvisorMessage,
  AdvisorSession,
  CustomCategory,
  MonthCategory,
  MonthData,
  MonthTransaction,
  MultiMonthDatabase,
  RecurringTemplate,
} from '../types/financial';
import { INITIAL_MULTI_MONTH_DATA } from '../data/initialData';
import { matchesCategoryName, getTagBgForHex } from '../utils/autoCategorizer';
import { formatIDR } from '../utils/formatters';
import { getMonthSortOrder } from '../utils/monthUtils';
import { isInternalTransfer } from '../utils/transactionUtils';

function isValidAccountSlug(accId: unknown): accId is string {
  return typeof accId === 'string' && /^[a-zA-Z0-9_-]{1,40}$/.test(accId);
}

function stableHash(str: string): string {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function sanitizeDocId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned) return `${fallbackPrefix}_${stableHash(raw)}`;
  if (cleaned.length <= 120) return cleaned;
  return `${cleaned.slice(0, 105)}_${stableHash(raw)}`;
}

export function makeCategoryDocId(monthKey: string, categoryName: string): string {
  const safeMonth = sanitizeDocId(monthKey, 'm');
  const slug = categoryName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return `${safeMonth}__${slug || 'cat'}_${stableHash(categoryName)}`.slice(0, 124);
}

export interface KnownCloudDocs {
  months: Set<string>;
  categories: Set<string>;
  transactions: Set<string>;
  templates: Set<string>;
  accounts: Set<string>;
  customCategories: Set<string>;
  advisorSessions: Set<string>;
}

export function createEmptyKnownDocs(): KnownCloudDocs {
  return {
    months: new Set(),
    categories: new Set(),
    transactions: new Set(),
    templates: new Set(),
    accounts: new Set(),
    customCategories: new Set(),
    advisorSessions: new Set(),
  };
}

function buildMonthPayload(uid: string, monthKey: string, m: MonthData) {
  const balances: AccountBalances = {
    sleman: Number(m.balances?.sleman) || 0,
    bpd: Number(m.balances?.bpd) || 0,
    mandiri: Number(m.balances?.mandiri) || 0,
    dompet: Number(m.balances?.dompet) || 0,
  };
  for (const [accKey, rawVal] of Object.entries(m.balances || {})) {
    if (Object.keys(balances).length >= 30) break;
    if (isValidAccountSlug(accKey) && typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      balances[accKey] = rawVal;
    }
  }
  return {
    key: monthKey,
    label: (m.label || monthKey).slice(0, 60),
    shortLabel: (m.shortLabel || m.label || monthKey).slice(0, 30),
    order: getMonthSortOrder(monthKey, m),
    netWorth: Number(m.netWorth) || 0,
    inflow: Math.max(0, Number(m.inflow) || 0),
    inflowNote: (m.inflowNote || '').slice(0, 200),
    outflow: Math.max(0, Number(m.outflow) || 0),
    margin: Number(m.margin) || 0,
    balances,
    ownerId: uid,
  };
}

function buildCategoryPayload(
  uid: string,
  monthKey: string,
  catId: string,
  cat: MonthCategory
) {
  const payload: Record<string, unknown> = {
    id: catId,
    monthKey,
    name: (cat.name || 'Lainnya').slice(0, 100),
    val: Math.max(0, Number(cat.val) || 0),
    color: (cat.color || '#64748b').slice(0, 24),
    pct: (cat.pct || '0,0%').slice(0, 16),
    ownerId: uid,
  };
  if (typeof cat.budget === 'number' && Number.isFinite(cat.budget) && cat.budget >= 0) {
    payload.budget = Math.round(cat.budget);
  }
  return payload;
}

function buildTransactionPayload(
  uid: string,
  monthKey: string,
  txId: string,
  tx: MonthTransaction
) {
  const payload: Record<string, unknown> = {
    id: txId,
    monthKey,
    title: (tx.title || 'Transaksi').slice(0, 160),
    meta: (tx.meta || monthKey).slice(0, 100),
    tag: (tx.tag || 'Lainnya').slice(0, 80),
    tagBg: (tx.tagBg || 'bg-gray-100 text-gray-700').slice(0, 160),
    amt: Math.max(0, Number(tx.amt) || 0),
    isIncome: Boolean(tx.isIncome),
    date: (tx.date || '2026-12-01').slice(0, 20),
    ownerId: uid,
  };
  if (isValidAccountSlug(tx.accountId)) {
    payload.accountId = tx.accountId;
  }
  if (tx.notes && tx.notes.trim()) {
    payload.notes = tx.notes.trim().slice(0, 300);
  }
  return payload;
}

function buildTemplatePayload(uid: string, tplId: string, tpl: RecurringTemplate) {
  const safeAcc = isValidAccountSlug(tpl.accountId) ? tpl.accountId : 'mandiri';
  const safeDay = Math.min(31, Math.max(1, Math.round(tpl.dayOfMonth || 1)));
  const payload: Record<string, unknown> = {
    id: tplId,
    title: (tpl.title || 'Transaksi Rutin').slice(0, 160),
    amount: Math.max(1, Math.round(Number(tpl.amount) || 1)),
    isIncome: Boolean(tpl.isIncome),
    accountId: safeAcc,
    tag: (tpl.tag || 'Lainnya').slice(0, 80),
    dayOfMonth: safeDay,
    ownerId: uid,
  };
  if (tpl.notes && tpl.notes.trim()) {
    payload.notes = tpl.notes.trim().slice(0, 300);
  }
  return payload;
}

function buildAccountPayload(uid: string, accId: string, acc: AccountMetadata) {
  return {
    id: accId,
    name: (acc.name || 'Rekening').slice(0, 60),
    role: (acc.role || 'Rekening Tambahan').slice(0, 100),
    accentHex: (acc.accentHex || '#0d9488').slice(0, 24),
    isDefault: Boolean(acc.isDefault),
    ownerId: uid,
  };
}

function buildCustomCategoryPayload(uid: string, catId: string, cat: CustomCategory) {
  const payload: Record<string, unknown> = {
    id: catId,
    name: (cat.name || 'Kategori').slice(0, 100),
    color: (cat.color || '#14b8a6').slice(0, 24),
    tagBg: (cat.tagBg || getTagBgForHex(cat.color || '#14b8a6')).slice(0, 160),
    ownerId: uid,
  };
  if (typeof cat.budget === 'number' && Number.isFinite(cat.budget) && cat.budget >= 0) {
    payload.budget = Math.round(cat.budget);
  }
  return payload;
}

function serializeAdvisorAnalysis(analysis?: AdvisorAnalysisResult): string | undefined {
  if (!analysis) return undefined;
  try {
    const json = JSON.stringify(analysis);
    if (json.length <= 16000) return json;
    const trimmed: AdvisorAnalysisResult = {
      headline: (analysis.headline || '').slice(0, 240),
      executiveSummary: (analysis.executiveSummary || '').slice(0, 1800),
      spendingPatterns: (analysis.spendingPatterns || []).slice(0, 6).map((p) => ({
        title: (p.title || '').slice(0, 160),
        detail: (p.detail || '').slice(0, 600),
        impact: String(p.impact || 'perhatian').slice(0, 40),
      })),
      savingRecommendations: (analysis.savingRecommendations || []).slice(0, 6).map((r) => ({
        action: (r.action || '').slice(0, 240),
        rationale: (r.rationale || '').slice(0, 600),
        estimatedMonthlySavings: Number(r.estimatedMonthlySavings) || 0,
        targetCategory: (r.targetCategory || '').slice(0, 100),
      })),
      cashAllocationTip: (analysis.cashAllocationTip || '').slice(0, 1000),
    };
    const trimmedJson = JSON.stringify(trimmed);
    return trimmedJson.length <= 16000 ? trimmedJson : undefined;
  } catch {
    return undefined;
  }
}

function parseAdvisorAnalysis(raw: unknown): AdvisorAnalysisResult | undefined {
  if (typeof raw !== 'string' || !raw.trim()) return undefined;
  try {
    const parsed = JSON.parse(raw) as Partial<AdvisorAnalysisResult>;
    if (!parsed || typeof parsed.headline !== 'string') return undefined;
    return {
      headline: parsed.headline,
      executiveSummary: String(parsed.executiveSummary || ''),
      spendingPatterns: Array.isArray(parsed.spendingPatterns) ? parsed.spendingPatterns : [],
      savingRecommendations: Array.isArray(parsed.savingRecommendations)
        ? parsed.savingRecommendations
        : [],
      cashAllocationTip: String(parsed.cashAllocationTip || ''),
    };
  } catch {
    return undefined;
  }
}

function buildAdvisorSessionPayload(uid: string, sessionId: string, session: AdvisorSession) {
  const safeFocus: AdvisorFocus =
    session.focus === 'savings' || session.focus === 'cashflow'
      ? session.focus
      : 'comprehensive';
  const safeMessages: AdvisorMessage[] = (session.messages || []).slice(-60).map((m, idx) => ({
    id: sanitizeDocId(m.id || `msg-${idx}`, 'msg'),
    role: m.role === 'user' ? 'user' : 'advisor',
    text: (m.text || '...').slice(0, 6000),
    createdAt: (m.createdAt || new Date().toISOString()).slice(0, 40),
  }));

  const payload: Record<string, unknown> = {
    id: sessionId,
    title: (session.title || 'Konsultasi Keuangan').trim().slice(0, 140) || 'Konsultasi Keuangan',
    monthKey: sanitizeDocId(session.monthKey || 'december', 'month'),
    monthLabel: (session.monthLabel || session.monthKey || 'Desember').slice(0, 60),
    focus: safeFocus,
    messages: safeMessages,
    createdAtClient: (session.createdAt || new Date().toISOString()).slice(0, 40),
    updatedAtClient: (session.updatedAt || new Date().toISOString()).slice(0, 40),
    ownerId: uid,
  };

  const analysisJson = serializeAdvisorAnalysis(session.analysis);
  if (analysisJson) {
    payload.analysisJson = analysisJson;
  }

  return payload;
}

type BatchOp =
  | { kind: 'set'; ref: DocumentReference; data: Record<string, unknown>; trackSet?: Set<string>; trackId?: string }
  | { kind: 'update'; ref: DocumentReference; data: Record<string, unknown> }
  | { kind: 'delete'; ref: DocumentReference; trackSet?: Set<string>; trackId?: string };

async function commitBatchOps(ops: BatchOp[], pathHint: string): Promise<void> {
  if (ops.length === 0) return;
  const CHUNK_SIZE = 400;
  try {
    for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
      const slice = ops.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const op of slice) {
        if (op.kind === 'set') {
          batch.set(op.ref, op.data);
        } else if (op.kind === 'update') {
          batch.update(op.ref, op.data);
        } else {
          batch.delete(op.ref);
        }
      }
      await batch.commit();
      for (const op of slice) {
        if (op.kind === 'set' && op.trackSet && op.trackId) {
          op.trackSet.add(op.trackId);
        } else if (op.kind === 'delete' && op.trackSet && op.trackId) {
          op.trackSet.delete(op.trackId);
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, pathHint);
  }
}

export async function ensureUserProfile(user: User): Promise<void> {
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const profileFields: Record<string, unknown> = {
      uid: user.uid,
      email: (user.email || 'user@coney.app').slice(0, 254),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Pengguna Coney').slice(0, 120),
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL) {
      profileFields.photoURL = user.photoURL.slice(0, 500);
    }

    if (!snap.exists()) {
      await setDoc(ref, {
        ...profileFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, profileFields);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function seedCloudIfEmpty(
  uid: string,
  localDb: MultiMonthDatabase,
  localTemplates: RecurringTemplate[],
  known: KnownCloudDocs,
  localAccounts: AccountMetadata[] = [],
  localCustomCats: CustomCategory[] = [],
  localAdvisorSessions: AdvisorSession[] = []
): Promise<boolean> {
  const monthsPath = `users/${uid}/months`;
  try {
    const q = query(
      collection(db, 'users', uid, 'months'),
      where('ownerId', '==', uid),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      return false; // Cloud already has data
    }
    await pushFullDatabaseToCloud(
      uid,
      localDb,
      localTemplates,
      known,
      localAccounts,
      localCustomCats,
      localAdvisorSessions
    );
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, monthsPath);
  }
}

export async function pushFullDatabaseToCloud(
  uid: string,
  dbState: MultiMonthDatabase,
  templates: RecurringTemplate[],
  known: KnownCloudDocs,
  accounts: AccountMetadata[] = [],
  customCategories: CustomCategory[] = [],
  advisorSessions: AdvisorSession[] = []
): Promise<void> {
  const ops: BatchOp[] = [];

  for (const [rawMonthKey, monthData] of Object.entries(dbState)) {
    const monthKey = sanitizeDocId(rawMonthKey, 'month');
    const monthRef = doc(db, 'users', uid, 'months', monthKey);
    const monthPayload = buildMonthPayload(uid, monthKey, monthData);

    if (known.months.has(monthKey)) {
      ops.push({ kind: 'update', ref: monthRef, data: { ...monthPayload, updatedAt: serverTimestamp() } });
    } else {
      ops.push({
        kind: 'set',
        ref: monthRef,
        data: { ...monthPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        trackSet: known.months,
        trackId: monthKey,
      });
    }

    for (const cat of monthData.categories) {
      const catId = makeCategoryDocId(monthKey, cat.name);
      const catRef = doc(db, 'users', uid, 'categories', catId);
      const catPayload = buildCategoryPayload(uid, monthKey, catId, cat);
      if (known.categories.has(catId)) {
        ops.push({ kind: 'update', ref: catRef, data: { ...catPayload, updatedAt: serverTimestamp() } });
      } else {
        ops.push({
          kind: 'set',
          ref: catRef,
          data: { ...catPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          trackSet: known.categories,
          trackId: catId,
        });
      }
    }

    for (const tx of monthData.transactions) {
      const txId = sanitizeDocId(tx.id, 'tx');
      const txRef = doc(db, 'users', uid, 'transactions', txId);
      const txPayload = buildTransactionPayload(uid, monthKey, txId, tx);
      if (known.transactions.has(txId)) {
        ops.push({ kind: 'update', ref: txRef, data: { ...txPayload, updatedAt: serverTimestamp() } });
      } else {
        ops.push({
          kind: 'set',
          ref: txRef,
          data: { ...txPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          trackSet: known.transactions,
          trackId: txId,
        });
      }
    }
  }

  for (const tpl of templates) {
    const tplId = sanitizeDocId(tpl.id, 'tpl');
    const tplRef = doc(db, 'users', uid, 'recurringTemplates', tplId);
    const tplPayload = buildTemplatePayload(uid, tplId, tpl);
    if (known.templates.has(tplId)) {
      ops.push({ kind: 'update', ref: tplRef, data: { ...tplPayload, updatedAt: serverTimestamp() } });
    } else {
      ops.push({
        kind: 'set',
        ref: tplRef,
        data: { ...tplPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        trackSet: known.templates,
        trackId: tplId,
      });
    }
  }

  for (const acc of accounts) {
    if (acc.isDefault) continue;
    const accId = sanitizeDocId(acc.id, 'acc').slice(0, 40);
    const accRef = doc(db, 'users', uid, 'accounts', accId);
    const accPayload = buildAccountPayload(uid, accId, acc);
    if (known.accounts.has(accId)) {
      ops.push({ kind: 'update', ref: accRef, data: { ...accPayload, updatedAt: serverTimestamp() } });
    } else {
      ops.push({
        kind: 'set',
        ref: accRef,
        data: { ...accPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        trackSet: known.accounts,
        trackId: accId,
      });
    }
  }

  for (const cc of customCategories) {
    const ccId = sanitizeDocId(cc.id, 'cc');
    const ccRef = doc(db, 'users', uid, 'customCategories', ccId);
    const ccPayload = buildCustomCategoryPayload(uid, ccId, cc);
    if (known.customCategories.has(ccId)) {
      ops.push({ kind: 'update', ref: ccRef, data: { ...ccPayload, updatedAt: serverTimestamp() } });
    } else {
      ops.push({
        kind: 'set',
        ref: ccRef,
        data: { ...ccPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        trackSet: known.customCategories,
        trackId: ccId,
      });
    }
  }

  for (const session of advisorSessions) {
    const sessId = sanitizeDocId(session.id, 'adv');
    const sessRef = doc(db, 'users', uid, 'advisorSessions', sessId);
    const sessPayload = buildAdvisorSessionPayload(uid, sessId, session);
    if (known.advisorSessions.has(sessId)) {
      ops.push({ kind: 'update', ref: sessRef, data: { ...sessPayload, updatedAt: serverTimestamp() } });
    } else {
      ops.push({
        kind: 'set',
        ref: sessRef,
        data: { ...sessPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        trackSet: known.advisorSessions,
        trackId: sessId,
      });
    }
  }

  await commitBatchOps(ops, `users/${uid}/months`);
}

export async function syncDatabaseDelta(
  uid: string,
  prevDb: MultiMonthDatabase,
  nextDb: MultiMonthDatabase,
  known: KnownCloudDocs
): Promise<void> {
  const ops: BatchOp[] = [];
  const allMonthKeys = new Set([...Object.keys(prevDb), ...Object.keys(nextDb)]);

  for (const rawMonthKey of allMonthKeys) {
    const monthKey = sanitizeDocId(rawMonthKey, 'month');
    const prevM = prevDb[rawMonthKey];
    const nextM = nextDb[rawMonthKey];

    if (prevM && !nextM) {
      ops.push({
        kind: 'delete',
        ref: doc(db, 'users', uid, 'months', monthKey),
        trackSet: known.months,
        trackId: monthKey,
      });
      for (const c of prevM.categories) {
        const catId = makeCategoryDocId(monthKey, c.name);
        ops.push({
          kind: 'delete',
          ref: doc(db, 'users', uid, 'categories', catId),
          trackSet: known.categories,
          trackId: catId,
        });
      }
      for (const tx of prevM.transactions) {
        const txId = sanitizeDocId(tx.id, 'tx');
        ops.push({
          kind: 'delete',
          ref: doc(db, 'users', uid, 'transactions', txId),
          trackSet: known.transactions,
          trackId: txId,
        });
      }
      continue;
    }

    if (!nextM) continue;

    // 1. Month summary diff
    const areBalancesEqual = (a: AccountBalances, b: AccountBalances): boolean => {
      const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
      for (const k of keys) {
        if ((Number(a?.[k]) || 0) !== (Number(b?.[k]) || 0)) return false;
      }
      return true;
    };

    const monthChanged =
      !prevM ||
      prevM.label !== nextM.label ||
      prevM.netWorth !== nextM.netWorth ||
      prevM.inflow !== nextM.inflow ||
      prevM.inflowNote !== nextM.inflowNote ||
      prevM.outflow !== nextM.outflow ||
      prevM.margin !== nextM.margin ||
      !areBalancesEqual(prevM.balances, nextM.balances);

    if (monthChanged) {
      const monthRef = doc(db, 'users', uid, 'months', monthKey);
      const monthPayload = buildMonthPayload(uid, monthKey, nextM);
      if (known.months.has(monthKey)) {
        ops.push({ kind: 'update', ref: monthRef, data: { ...monthPayload, updatedAt: serverTimestamp() } });
      } else {
        ops.push({
          kind: 'set',
          ref: monthRef,
          data: { ...monthPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          trackSet: known.months,
          trackId: monthKey,
        });
      }
    }

    // 2. Category diff
    const prevCatsMap = new Map<string, MonthCategory>();
    for (const c of prevM?.categories || []) {
      prevCatsMap.set(makeCategoryDocId(monthKey, c.name), c);
    }
    const nextCatsMap = new Map<string, MonthCategory>();
    for (const c of nextM.categories) {
      nextCatsMap.set(makeCategoryDocId(monthKey, c.name), c);
    }

    for (const [catId] of prevCatsMap) {
      if (!nextCatsMap.has(catId)) {
        ops.push({
          kind: 'delete',
          ref: doc(db, 'users', uid, 'categories', catId),
          trackSet: known.categories,
          trackId: catId,
        });
      }
    }

    for (const [catId, nextCat] of nextCatsMap) {
      const prevCat = prevCatsMap.get(catId);
      const changed =
        !prevCat ||
        prevCat.val !== nextCat.val ||
        prevCat.color !== nextCat.color ||
        prevCat.pct !== nextCat.pct ||
        prevCat.budget !== nextCat.budget;

      if (changed) {
        const catRef = doc(db, 'users', uid, 'categories', catId);
        const catPayload = buildCategoryPayload(uid, monthKey, catId, nextCat);
        if (known.categories.has(catId)) {
          ops.push({ kind: 'update', ref: catRef, data: { ...catPayload, updatedAt: serverTimestamp() } });
        } else {
          ops.push({
            kind: 'set',
            ref: catRef,
            data: { ...catPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
            trackSet: known.categories,
            trackId: catId,
          });
        }
      }
    }

    // 3. Transaction diff
    const prevTxMap = new Map<string, MonthTransaction>();
    for (const t of prevM?.transactions || []) {
      prevTxMap.set(sanitizeDocId(t.id, 'tx'), t);
    }
    const nextTxMap = new Map<string, MonthTransaction>();
    for (const t of nextM.transactions) {
      nextTxMap.set(sanitizeDocId(t.id, 'tx'), t);
    }

    for (const [txId] of prevTxMap) {
      if (!nextTxMap.has(txId)) {
        ops.push({
          kind: 'delete',
          ref: doc(db, 'users', uid, 'transactions', txId),
          trackSet: known.transactions,
          trackId: txId,
        });
      }
    }

    for (const [txId, nextTx] of nextTxMap) {
      const prevTx = prevTxMap.get(txId);
      const changed =
        !prevTx ||
        prevTx.title !== nextTx.title ||
        prevTx.meta !== nextTx.meta ||
        prevTx.tag !== nextTx.tag ||
        prevTx.tagBg !== nextTx.tagBg ||
        prevTx.amt !== nextTx.amt ||
        prevTx.isIncome !== nextTx.isIncome ||
        prevTx.date !== nextTx.date ||
        prevTx.accountId !== nextTx.accountId ||
        (prevTx.notes || '') !== (nextTx.notes || '');

      if (changed) {
        const txRef = doc(db, 'users', uid, 'transactions', txId);
        const txPayload = buildTransactionPayload(uid, monthKey, txId, nextTx);
        if (known.transactions.has(txId)) {
          ops.push({ kind: 'update', ref: txRef, data: { ...txPayload, updatedAt: serverTimestamp() } });
        } else {
          ops.push({
            kind: 'set',
            ref: txRef,
            data: { ...txPayload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
            trackSet: known.transactions,
            trackId: txId,
          });
        }
      }
    }
  }

  await commitBatchOps(ops, `users/${uid}/months`);
}

export async function syncTemplatesDelta(
  uid: string,
  prevTemplates: RecurringTemplate[],
  nextTemplates: RecurringTemplate[],
  known: KnownCloudDocs
): Promise<void> {
  const ops: BatchOp[] = [];
  const prevMap = new Map(prevTemplates.map((t) => [sanitizeDocId(t.id, 'tpl'), t]));
  const nextMap = new Map(nextTemplates.map((t) => [sanitizeDocId(t.id, 'tpl'), t]));

  for (const [id] of prevMap) {
    if (!nextMap.has(id)) {
      ops.push({
        kind: 'delete',
        ref: doc(db, 'users', uid, 'recurringTemplates', id),
        trackSet: known.templates,
        trackId: id,
      });
    }
  }

  for (const [id, tpl] of nextMap) {
    const prev = prevMap.get(id);
    const changed =
      !prev ||
      prev.title !== tpl.title ||
      prev.amount !== tpl.amount ||
      prev.isIncome !== tpl.isIncome ||
      prev.accountId !== tpl.accountId ||
      prev.tag !== tpl.tag ||
      prev.dayOfMonth !== tpl.dayOfMonth ||
      (prev.notes || '') !== (tpl.notes || '');

    if (changed) {
      const ref = doc(db, 'users', uid, 'recurringTemplates', id);
      const payload = buildTemplatePayload(uid, id, tpl);
      if (known.templates.has(id)) {
        ops.push({ kind: 'update', ref, data: { ...payload, updatedAt: serverTimestamp() } });
      } else {
        ops.push({
          kind: 'set',
          ref,
          data: { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          trackSet: known.templates,
          trackId: id,
        });
      }
    }
  }

  await commitBatchOps(ops, `users/${uid}/recurringTemplates`);
}

export async function syncAccountsDelta(
  uid: string,
  prevAccounts: AccountMetadata[],
  nextAccounts: AccountMetadata[],
  known: KnownCloudDocs
): Promise<void> {
  const ops: BatchOp[] = [];
  const prevMap = new Map(
    prevAccounts
      .filter((a) => !a.isDefault)
      .map((a) => [sanitizeDocId(a.id, 'acc').slice(0, 40), a])
  );
  const nextMap = new Map(
    nextAccounts
      .filter((a) => !a.isDefault)
      .map((a) => [sanitizeDocId(a.id, 'acc').slice(0, 40), a])
  );

  for (const [id] of prevMap) {
    if (!nextMap.has(id)) {
      ops.push({
        kind: 'delete',
        ref: doc(db, 'users', uid, 'accounts', id),
        trackSet: known.accounts,
        trackId: id,
      });
    }
  }

  for (const [id, acc] of nextMap) {
    const prev = prevMap.get(id);
    const changed =
      !prev ||
      prev.name !== acc.name ||
      prev.role !== acc.role ||
      prev.accentHex !== acc.accentHex;
    if (changed) {
      const ref = doc(db, 'users', uid, 'accounts', id);
      const payload = buildAccountPayload(uid, id, acc);
      if (known.accounts.has(id)) {
        ops.push({ kind: 'update', ref, data: { ...payload, updatedAt: serverTimestamp() } });
      } else {
        ops.push({
          kind: 'set',
          ref,
          data: { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          trackSet: known.accounts,
          trackId: id,
        });
      }
    }
  }

  await commitBatchOps(ops, `users/${uid}/accounts`);
}

export async function syncCustomCategoriesDelta(
  uid: string,
  prevCats: CustomCategory[],
  nextCats: CustomCategory[],
  known: KnownCloudDocs
): Promise<void> {
  const ops: BatchOp[] = [];
  const prevMap = new Map(prevCats.map((c) => [sanitizeDocId(c.id, 'cc'), c]));
  const nextMap = new Map(nextCats.map((c) => [sanitizeDocId(c.id, 'cc'), c]));

  for (const [id] of prevMap) {
    if (!nextMap.has(id)) {
      ops.push({
        kind: 'delete',
        ref: doc(db, 'users', uid, 'customCategories', id),
        trackSet: known.customCategories,
        trackId: id,
      });
    }
  }

  for (const [id, cat] of nextMap) {
    const prev = prevMap.get(id);
    const changed =
      !prev ||
      prev.name !== cat.name ||
      prev.color !== cat.color ||
      prev.tagBg !== cat.tagBg ||
      prev.budget !== cat.budget;
    if (changed) {
      const ref = doc(db, 'users', uid, 'customCategories', id);
      const payload = buildCustomCategoryPayload(uid, id, cat);
      if (known.customCategories.has(id)) {
        ops.push({ kind: 'update', ref, data: { ...payload, updatedAt: serverTimestamp() } });
      } else {
        ops.push({
          kind: 'set',
          ref,
          data: { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          trackSet: known.customCategories,
          trackId: id,
        });
      }
    }
  }

  await commitBatchOps(ops, `users/${uid}/customCategories`);
}

function areAdvisorSessionsEqual(a: AdvisorSession, b: AdvisorSession): boolean {
  if (
    a.title !== b.title ||
    a.monthKey !== b.monthKey ||
    a.monthLabel !== b.monthLabel ||
    a.focus !== b.focus ||
    a.updatedAt !== b.updatedAt ||
    a.messages.length !== b.messages.length ||
    Boolean(a.analysis) !== Boolean(b.analysis)
  ) {
    return false;
  }
  if (a.analysis && b.analysis && JSON.stringify(a.analysis) !== JSON.stringify(b.analysis)) {
    return false;
  }
  for (let i = 0; i < a.messages.length; i += 1) {
    if (
      a.messages[i].id !== b.messages[i].id ||
      a.messages[i].role !== b.messages[i].role ||
      a.messages[i].text !== b.messages[i].text
    ) {
      return false;
    }
  }
  return true;
}

export async function syncAdvisorSessionsDelta(
  uid: string,
  prevSessions: AdvisorSession[],
  nextSessions: AdvisorSession[],
  known: KnownCloudDocs
): Promise<void> {
  const ops: BatchOp[] = [];
  const prevMap = new Map(prevSessions.map((s) => [sanitizeDocId(s.id, 'adv'), s]));
  const nextMap = new Map(nextSessions.map((s) => [sanitizeDocId(s.id, 'adv'), s]));

  for (const [id] of prevMap) {
    if (!nextMap.has(id)) {
      ops.push({
        kind: 'delete',
        ref: doc(db, 'users', uid, 'advisorSessions', id),
        trackSet: known.advisorSessions,
        trackId: id,
      });
    }
  }

  for (const [id, session] of nextMap) {
    const prev = prevMap.get(id);
    if (!prev || !areAdvisorSessionsEqual(prev, session)) {
      const ref = doc(db, 'users', uid, 'advisorSessions', id);
      const payload = buildAdvisorSessionPayload(uid, id, session);
      if (known.advisorSessions.has(id)) {
        ops.push({ kind: 'update', ref, data: { ...payload, updatedAt: serverTimestamp() } });
      } else {
        ops.push({
          kind: 'set',
          ref,
          data: { ...payload, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
          trackSet: known.advisorSessions,
          trackId: id,
        });
      }
    }
  }

  await commitBatchOps(ops, `users/${uid}/advisorSessions`);
}

export interface CloudSnapshotCallbacks {
  onDatabaseUpdate: (db: MultiMonthDatabase) => void;
  onTemplatesUpdate: (templates: RecurringTemplate[]) => void;
  onAccountsUpdate?: (accounts: AccountMetadata[]) => void;
  onCustomCategoriesUpdate?: (categories: CustomCategory[]) => void;
  onAdvisorSessionsUpdate?: (sessions: AdvisorSession[]) => void;
  onError: (err: Error) => void;
}

export function subscribeUserCloudData(
  uid: string,
  known: KnownCloudDocs,
  callbacks: CloudSnapshotCallbacks
): () => void {
  let rawMonths: Record<string, Omit<MonthData, 'categories' | 'transactions' | 'chartData'>> = {};
  let rawCatsByMonth: Record<string, MonthCategory[]> = {};
  let rawTxsByMonth: Record<string, MonthTransaction[]> = {};

  let readyMonths = false;
  let readyCats = false;
  let readyTxs = false;

  const rebuildIfReady = () => {
    if (!readyMonths || !readyCats || !readyTxs) return;
    const monthKeys = Object.keys(rawMonths);
    if (monthKeys.length === 0) return;

    const assembled: MultiMonthDatabase = {};
    for (const mKey of monthKeys) {
      const base = rawMonths[mKey];
      const txs = [...(rawTxsByMonth[mKey] || [])].sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.id.localeCompare(a.id);
      });

      const cats = (rawCatsByMonth[mKey] || [])
        .map((c) => {
          const derivedItems = txs
            .filter((t) => !t.isIncome && !isInternalTransfer(t) && matchesCategoryName(c.name, t.tag))
            .map((t) => ({
              title: t.title,
              meta: t.meta,
              amt: `-${formatIDR(t.amt)}`,
            }));

          const fallbackItems =
            derivedItems.length > 0
              ? derivedItems
              : INITIAL_MULTI_MONTH_DATA[mKey]?.categories.find((ic) => ic.name === c.name)?.items ||
                [];

          return {
            ...c,
            items: fallbackItems,
          };
        })
        .sort((a, b) => b.val - a.val);

      assembled[mKey] = {
        ...base,
        categories: cats,
        transactions: txs,
        chartData: cats.map((c) => c.val),
      };
    }

    callbacks.onDatabaseUpdate(assembled);
  };

  const unsubMonths = onSnapshot(
    query(collection(db, 'users', uid, 'months'), where('ownerId', '==', uid), limit(60)),
    (snap) => {
      const nextMonths: typeof rawMonths = {};
      known.months.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        known.months.add(docSnap.id);
        const rawBal =
          d.balances && typeof d.balances === 'object'
            ? (d.balances as Record<string, unknown>)
            : {};
        const parsedBalances: AccountBalances = {
          sleman: Number(rawBal.sleman) || 0,
          bpd: Number(rawBal.bpd) || 0,
          mandiri: Number(rawBal.mandiri) || 0,
          dompet: Number(rawBal.dompet) || 0,
        };
        for (const [k, v] of Object.entries(rawBal)) {
          if (typeof v === 'number' && Number.isFinite(v)) {
            parsedBalances[k] = v;
          }
        }
        nextMonths[docSnap.id] = {
          key: d.key || docSnap.id,
          label: d.label || docSnap.id,
          shortLabel: d.shortLabel || d.label || docSnap.id,
          order: Number(d.order) || getMonthSortOrder(docSnap.id),
          netWorth: Number(d.netWorth) || 0,
          inflow: Number(d.inflow) || 0,
          inflowNote: d.inflowNote || '',
          outflow: Number(d.outflow) || 0,
          margin: Number(d.margin) || 0,
          balances: parsedBalances,
        };
      });
      rawMonths = nextMonths;
      readyMonths = true;
      rebuildIfReady();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/months`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubCats = onSnapshot(
    query(collection(db, 'users', uid, 'categories'), where('ownerId', '==', uid), limit(600)),
    (snap) => {
      const grouped: Record<string, MonthCategory[]> = {};
      known.categories.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        known.categories.add(docSnap.id);
        const mKey = String(d.monthKey || '');
        if (!mKey) return;
        if (!grouped[mKey]) grouped[mKey] = [];
        grouped[mKey].push({
          name: String(d.name || 'Lainnya'),
          val: Number(d.val) || 0,
          color: String(d.color || '#64748b'),
          pct: String(d.pct || '0,0%'),
          ...(typeof d.budget === 'number' ? { budget: d.budget } : {}),
          items: [],
        });
      });
      rawCatsByMonth = grouped;
      readyCats = true;
      rebuildIfReady();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/categories`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubTxs = onSnapshot(
    query(collection(db, 'users', uid, 'transactions'), where('ownerId', '==', uid), limit(1500)),
    (snap) => {
      const grouped: Record<string, MonthTransaction[]> = {};
      known.transactions.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        known.transactions.add(docSnap.id);
        const mKey = String(d.monthKey || '');
        if (!mKey) return;
        if (!grouped[mKey]) grouped[mKey] = [];
        grouped[mKey].push({
          id: String(d.id || docSnap.id),
          title: String(d.title || ''),
          meta: String(d.meta || ''),
          tag: String(d.tag || 'Lainnya'),
          tagBg: String(d.tagBg || 'bg-gray-100 text-gray-700'),
          amt: Number(d.amt) || 0,
          isIncome: Boolean(d.isIncome),
          date: String(d.date || '2026-12-01'),
          ...(d.accountId ? { accountId: String(d.accountId) } : {}),
          ...(d.notes ? { notes: String(d.notes) } : {}),
        });
      });
      rawTxsByMonth = grouped;
      readyTxs = true;
      rebuildIfReady();
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/transactions`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubTemplates = onSnapshot(
    query(collection(db, 'users', uid, 'recurringTemplates'), where('ownerId', '==', uid), limit(60)),
    (snap) => {
      const list: RecurringTemplate[] = [];
      known.templates.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        known.templates.add(docSnap.id);
        list.push({
          id: String(d.id || docSnap.id),
          title: String(d.title || ''),
          amount: Number(d.amount) || 0,
          isIncome: Boolean(d.isIncome),
          accountId: isValidAccountSlug(d.accountId) ? d.accountId : 'mandiri',
          tag: String(d.tag || 'Lainnya'),
          dayOfMonth: Number(d.dayOfMonth) || 1,
          ...(d.notes ? { notes: String(d.notes) } : {}),
        });
      });
      list.sort((a, b) => a.dayOfMonth - b.dayOfMonth);
      callbacks.onTemplatesUpdate(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/recurringTemplates`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubAccounts = onSnapshot(
    query(collection(db, 'users', uid, 'accounts'), where('ownerId', '==', uid), limit(30)),
    (snap) => {
      const list: AccountMetadata[] = [];
      known.accounts.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        known.accounts.add(docSnap.id);
        list.push({
          id: String(d.id || docSnap.id),
          name: String(d.name || docSnap.id),
          role: String(d.role || 'Rekening Tambahan'),
          accentHex: String(d.accentHex || '#0d9488'),
          isDefault: Boolean(d.isDefault),
        });
      });
      callbacks.onAccountsUpdate?.(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/accounts`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubCustomCats = onSnapshot(
    query(collection(db, 'users', uid, 'customCategories'), where('ownerId', '==', uid), limit(60)),
    (snap) => {
      const list: CustomCategory[] = [];
      known.customCategories.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        known.customCategories.add(docSnap.id);
        list.push({
          id: String(d.id || docSnap.id),
          name: String(d.name || 'Kategori'),
          color: String(d.color || '#14b8a6'),
          tagBg: String(d.tagBg || getTagBgForHex(String(d.color || '#14b8a6'))),
          ...(typeof d.budget === 'number' ? { budget: d.budget } : {}),
        });
      });
      callbacks.onCustomCategoriesUpdate?.(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/customCategories`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  const unsubAdvisorSessions = onSnapshot(
    query(collection(db, 'users', uid, 'advisorSessions'), where('ownerId', '==', uid), limit(50)),
    (snap) => {
      const list: AdvisorSession[] = [];
      known.advisorSessions.clear();
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        known.advisorSessions.add(docSnap.id);
        const rawMsgs = Array.isArray(d.messages) ? d.messages : [];
        const messages: AdvisorMessage[] = rawMsgs
          .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
          .map((m, idx) => ({
            id: String(m.id || `msg-${idx}`),
            role: m.role === 'user' ? 'user' : 'advisor',
            text: String(m.text || ''),
            createdAt: String(m.createdAt || d.updatedAtClient || new Date().toISOString()),
          }));
        const focus: AdvisorFocus =
          d.focus === 'savings' || d.focus === 'cashflow' ? d.focus : 'comprehensive';
        const analysis = parseAdvisorAnalysis(d.analysisJson);
        list.push({
          id: String(d.id || docSnap.id),
          title: String(d.title || 'Konsultasi Keuangan'),
          monthKey: String(d.monthKey || 'december'),
          monthLabel: String(d.monthLabel || d.monthKey || 'Desember'),
          focus,
          messages,
          ...(analysis ? { analysis } : {}),
          createdAt: String(d.createdAtClient || new Date().toISOString()),
          updatedAt: String(d.updatedAtClient || d.createdAtClient || new Date().toISOString()),
        });
      });
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      callbacks.onAdvisorSessionsUpdate?.(list);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/advisorSessions`);
      } catch (wrapped) {
        callbacks.onError(wrapped as Error);
      }
    }
  );

  return () => {
    unsubMonths();
    unsubCats();
    unsubTxs();
    unsubTemplates();
    unsubAccounts();
    unsubCustomCats();
    unsubAdvisorSessions();
  };
}
