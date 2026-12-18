# Security Specification — Coney Executive Dashboard

## Core Invariants
1. **Strict Single-Tenant Ownership**: Every document (`months`, `categories`, `transactions`, `recurringTemplates`, and user profile `/users/{userId}`) belongs strictly to a single authenticated user (`request.auth.uid == userId` and `resource.data.ownerId == request.auth.uid`).
2. **Verified Authentication**: All reads require `request.auth != null`; all creates, updates, and deletes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Zero User Enumeration**: `/users/{userId}` disallows `list` completely (`allow list: if false;`) and allows `get` only when `request.auth.uid == userId`.
4. **Immutable Ownership & Audit Fields**: `uid`, `ownerId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Strict Schema & Bounds Enforcement**: Every write checks `keys().hasAll(...)` and `keys().hasOnly(...)`, validates types, enforces positive/non-negative numeric ranges, enforces allowed `accountId` enum (`sleman`, `bpd`, `mandiri`, `dompet`), and enforces string byte length limits.

## Dirty Dozen Test Scenarios
1. **Unauthenticated read/write** on `/users/{uid}` or subcollections -> **DENY**
2. **Cross-tenant read/list/write/delete** by User B on User A's `/users/{uidA}/transactions/*` -> **DENY**
3. **Unverified email write** (`email_verified: false`) -> **DENY**
4. **Mass assignment / privilege escalation** adding unexpected fields (`role: 'admin'`, `ownerId` spoofed to another user) -> **DENY**
5. **Ownership hijack on update** changing `ownerId` from `uidA` to `uidB` -> **DENY**
6. **Immutable `createdAt` / `uid` tampering** on update -> **DENY**
7. **Forged client timestamp** where `updatedAt != request.time` -> **DENY**
8. **Negative transaction amount or negative category budget/val** -> **DENY**
9. **Path traversal / invalid document ID** (`..`, slashes, empty, > 128 chars) -> **DENY**
10. **Oversized string DoS payload** (`title` > 160 chars, `notes` > 300 chars) -> **DENY**
11. **Invalid `accountId`** (`accountId: 'evil_bank'`) or missing `balances` subkeys -> **DENY**
12. **Subcollection `list` bypass** where stored doc `ownerId` does not match `request.auth.uid` -> **DENY**
