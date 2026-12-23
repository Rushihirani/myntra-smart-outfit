# Security Specification — Myntra Atelier Permanent Catalog

## 1. Data Invariants
1. Only verified store administrators (`email_verified == true` and either bootstrapped owner email or present in `/admins/{uid}`) may create, update, or delete `/products`, `/productImages`, or `/catalogDeletions`.
2. Shoppers and unauthenticated visitors can read `/products`, `/catalogDeletions`, and individual `/productImages/{productId}` records so admin-published items appear across all sessions, browsers, and restarts.
3. No client may list `/productImages` or `/admins`, and no client may write to `/admins`.
4. Every `/products/{productId}` write enforces strict allowlisted keys, valid enums, hex color regexes, safe image URL schemes (no `javascript:`, `data:`, or arbitrary relative traversal in `imageUrl`), bounded string sizes, price/MRP consistency (`mrp >= price`), bounded stock counts (`0..999`), immutable `id` / `createdByUid` / `createdAt`, and server timestamps (`request.time`).
5. Every `/productImages/{productId}` write enforces `data:image/(jpeg|png|webp);base64,...` format, max 350,000 characters, matching `productId` path variable, immutable `uploadedByUid` / `createdAt`, and server timestamps.
6. Every single-document path ID matches `^[a-zA-Z0-9_\-]+$` with max length 128 (`64` for product IDs).

## 2. The "Dirty Dozen" Attack Payloads (All Must Be Denied)
1. **Unauthenticated product create** — anonymous client calls `setDoc(doc(db, 'products', 'p1'), validProduct)`.
2. **Non-admin verified user product create** — signed-in shopper (`other@example.com`, verified) writes `/products/p1`.
3. **Spoofed admin email (unverified)** — token with `email == 'rushihi3650@gmail.com'` and `email_verified == false` writes `/products/p1`.
4. **Shadow field injection** — admin sends `validProduct` plus `{ isAdminOverride: true }`.
5. **Identity spoofing on create** — admin sets `createdByUid: 'someone-else'`.
6. **Price manipulation / invalid MRP** — admin sets `price: 5000, mrp: 100` or `price: -50`.
7. **Malicious imageUrl scheme** — admin sets `imageUrl: 'javascript:alert(1)'` or `'http://insecure.example.com/x.jpg'`.
8. **ID poisoning** — admin writes `/products/${'a'.repeat(200)}` or `/products/bad$id`.
9. **Timestamp forgery** — admin sets `createdAt` or `updatedAt` to a client clock value instead of `request.time`.
10. **Oversized base64 image upload** — admin writes `/productImages/p1` with `dataUrl.size() > 350000` or SVG XSS payload `data:image/svg+xml;base64,...`.
11. **Self-assigned admin privilege** — shopper writes `/admins/{uid}` with `{ email: 'x@y.com', role: 'admin' }`.
12. **Listing restricted `/admins` or `/productImages`** — unauthenticated or non-admin client calls `list` on `/admins`, or anyone calls `list` on `/productImages`.
