# Yadakimoon Security Specification (Phase 0)

## 1. Data Invariants
1. **Role & Privilege Isolation**: No user can self-assign `admin`, `businessVerified: true`, `dealCount > 0`, or elevate from customer to seller without an admin-approved transition.
2. **PII Split Collection**: `email`, `phone`, `address`, and tax/registration numbers reside strictly in `users/{uid}/private/{docId}`, readable and writable only by `uid` or `isAdmin()`.
3. **24-Hour Listing Expiry Integrity**: Listings created by `SMALL_SELLER` or `LARGE_SELLER` must set `createdAt == request.time`, `updatedAt == request.time`, and `expiresAt <= request.time + duration.value(24, 'h') + duration.value(5, 'm')`.
4. **Master Gate on Subcollections**: Access to `/conversations/{convId}/messages/{msgId}` requires `get()` on parent `/conversations/{convId}` verifying `request.auth.uid` is `participantA` or `participantB`.
5. **No Blanket Reads on Private Data**: `purchaseRequests`, `sellerOffers`, `conversations`, `notifications`, `favorites`, `sellerInventory`, `warehouses`, and `reports` enforce `resource.data` owner/participant/role checks on both `get` and `list`.
6. **Immutable Ownership & Timestamps**: `uid`, `sellerId`, `buyerId`, `senderId`, `createdAt` cannot be modified after creation.

## 2. Dirty Dozen Attack Payloads (All Must Yield PERMISSION_DENIED)
1. **Self-Admin Escalation**: Creating `/users/attacker` with `accountStatus: "ACTIVE"`, `businessVerified: true` (shadow verified flag).
2. **Shadow Field Injection**: Creating `/listings/l1` with an extra undeclared field `isFeatured: true` or `adminApproved: true`.
3. **PII Scraping**: Unauthenticated or non-owner user reading `/users/victim/private/contact`.
4. **ID Poisoning**: Creating `/listings/<2000-char-id>` or `/listings/bad$id!`.
5. **Seller Spoofing**: A `PRIVATE_CUSTOMER` attempting to create a document in `/listings/{id}`.
6. **24h Expiry Bypass**: Creating `/listings/l2` with `expiresAt` set 30 days in the future (`request.time + duration.value(720, 'h')`).
7. **Timestamp Forgery**: Creating `/listings/l3` with backdated `createdAt`.
8. **Offer Hijacking**: Modifying `unitPriceToman` or `sellerId` on an existing `/sellerOffers/{id}` owned by another seller, or updating an `ACCEPTED` terminal offer.
9. **Conversation Eavesdropping**: Reading `/conversations/{convId}/messages/{msgId}` when `request.auth.uid` is neither `participantA` nor `participantB`.
10. **Blanket List Scraping**: Listing `/sellerOffers` or `/notifications` without a query scoped to the caller's UID.
11. **Audit Log Tampering**: Non-admin attempting to create or delete `/auditLogs/{id}`.
12. **Unverified Email Write**: Authenticated user with `email_verified == false` attempting to publish a listing or purchase request.
