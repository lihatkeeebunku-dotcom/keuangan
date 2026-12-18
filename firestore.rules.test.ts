/**
 * Security Rules Verification Spec — Coney Executive Dashboard
 * Documents and verifies allow/deny invariants against DRAFT_firestore.rules / firestore.rules.
 */

export interface RuleTestCase {
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'ALLOW' | 'DENY';
  reason: string;
}

export const FIRESTORE_SECURITY_TEST_CASES: RuleTestCase[] = [
  {
    name: 'Unauthenticated read on user profile',
    actorUid: null,
    emailVerified: false,
    operation: 'get',
    path: '/users/userA',
    expected: 'DENY',
    reason: 'isSignedIn() is false',
  },
  {
    name: 'Owner reads own profile',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'get',
    path: '/users/userA',
    expected: 'ALLOW',
    reason: 'isOwner(userA) passes',
  },
  {
    name: 'Authenticated user lists /users collection',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'list',
    path: '/users',
    expected: 'DENY',
    reason: 'User enumeration explicitly disallowed (allow list: if false)',
  },
  {
    name: 'Cross-user transaction read (User B reads User A)',
    actorUid: 'userB',
    emailVerified: true,
    operation: 'get',
    path: '/users/userA/transactions/tx-1',
    expected: 'DENY',
    reason: 'isOwner(userA) rejects userB',
  },
  {
    name: 'Cross-user transaction list (User B lists User A)',
    actorUid: 'userB',
    emailVerified: true,
    operation: 'list',
    path: '/users/userA/transactions',
    expected: 'DENY',
    reason: 'isOwner(userA) rejects userB and ownerId check rejects cross-tenant listing',
  },
  {
    name: 'Unverified email creates transaction',
    actorUid: 'userA',
    emailVerified: false,
    operation: 'create',
    path: '/users/userA/transactions/tx-1',
    expected: 'DENY',
    reason: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    name: 'Owner creates valid transaction with server timestamp',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/transactions/tx-1',
    expected: 'ALLOW',
    reason: 'Valid schema, ownerId == userA, createdAt == updatedAt == request.time',
  },
  {
    name: 'Owner creates transaction with negative amount',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/transactions/tx-neg',
    expected: 'DENY',
    reason: 'isValidTransactionDoc enforces amt >= 0',
  },
  {
    name: 'Owner creates transaction with invalid accountId',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/transactions/tx-bad-acc',
    expected: 'DENY',
    reason: 'isValidAccountId restricts accountId to sleman|bpd|mandiri|dompet',
  },
  {
    name: 'Owner injects unexpected admin field on month ledger',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/users/userA/months/december',
    expected: 'DENY',
    reason: 'keys().hasOnly(...) rejects unapproved properties',
  },
  {
    name: 'Owner mutates immutable ownerId or createdAt on update',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'update',
    path: '/users/userA/categories/december__kuliner',
    expected: 'DENY',
    reason: 'hasValidOwnerUpdate enforces immutable ownerId and createdAt',
  },
  {
    name: 'Owner creates recurring template with valid integer dayOfMonth',
    actorUid: 'userA',
    emailVerified: true,
    operation: 'create',
    path: '/users/userA/recurringTemplates/tpl-gaji',
    expected: 'ALLOW',
    reason: 'Valid schema, positive amount, valid accountId, dayOfMonth int 1..31',
  },
];
