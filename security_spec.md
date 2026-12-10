# RESQ AI Security Rules Specification

## Data Invariants
1. All Firestore writes require `request.auth != null` and `request.auth.token.email_verified == true`.
2. PII (`users.email`) is isolated: only the profile owner (`request.auth.uid == userId`) or an `Administrator` can `get` or `list` user records.
3. Users cannot self-assign `Administrator` on registration (only `harishalapakam20@gmail.com` with verified email receives bootstrapped Administrator status; all other self-registered accounts default to `Viewer` or must be promoted by an Administrator).
4. Users cannot modify their own `role` field on `users/{userId}` update (`incoming().role == existing().role` unless `isAdmin()`).
5. Operational writes enforce RBAC roles (`Administrator`, `Emergency Coordinator`, `Warehouse Manager`, `Fleet Manager`) and field-level validation (`isValid*` helpers, `hasOnly`, string `.size()` bounds, `^[a-zA-Z0-9_\-]+$` ID regex, server `request.time` timestamps, and immutable `createdAt`/`createdBy`).
6. Inventory quantities (`availableQty`, `reservedQty`, `minThreshold`) cannot be negative (`>= 0`).
7. Terminal mission states (`Delivered`, `Cancelled`) and terminal disaster states (`Resolved`) are locked against non-admin updates.
8. Audit logs are append-only for authenticated operators (`allow update, delete: if false;` except `isAdmin()` delete during demo reset).

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Shadow field injection on `emergency_requests` create (`{ ..., isAdminOverride: true }`).
2. Unverified email spoofing (`email: "harishalapakam20@gmail.com", email_verified: false`).
3. Cross-user PII `get` on `/users/otherUserId` by a non-admin `Viewer`.
4. Self-escalation `update` on `/users/{myUid}` changing `role: "Administrator"`.
5. Negative stock injection on `/inventory/{itemId}` (`availableQty: -50`).
6. Oversized document ID (`1500` chars) on `/disasters/{hugeId}`.
7. Client-forged `createdAt` timestamp not equal to `request.time`.
8. Mutating immutable `createdBy` field on `/missions/{missionId}` update.
9. Overwriting a terminal mission (`status: "Delivered"` -> `"In Transit"`) by a non-admin.
10. Unbounded array injection (`requiredSupplies` with 25 elements > max 10).
11. `Viewer` role attempting to `create` or `delete` a `/vehicles/{vehicleId}` record.
12. `allow list` scraping on `/users` by a non-admin user without UID filter.
