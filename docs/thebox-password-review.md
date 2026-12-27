# Security Review Notes — Email + Password Sign-in (PR #1)

Reviewed commit `452c96e` on `claude/project-thread-po3aw8` (for Claude to review before merging / before exposing TheBox externally).

## Bottom line
Solid, well-built password login implementation — safe for home LAN / VPN use right now. There are **no SQL injection issues**, and the password hashing / timing-safety basics are done right. Below are targeted hardening suggestions, especially for whenever TheBox is opened up to the public internet.

## What looks good
- **No SQL injection:** All DB queries use Prisma parameterized queries (`db.user.findFirst`, `db.theBoxPassword.upsert`, and tagged-template `db.$queryRaw` in `src/server/rateLimit.ts`).
- **Strong password hashing & constant-time comparison:** `scrypt` (`N=2^15`, `r=8`, `p=1`, 32-byte salt, 64-byte key) + `timingSafeEqual`. Running `scrypt` against `DUMMY_SALT` for unknown emails / accounts without passwords prevents timing-based account enumeration.
- **Open redirect protection:** `getSafeCallbackPath()` restricts `callbackUrl` to root-relative paths (rejects `//`, backslashes, whitespace, and control characters).
- **Safe logging & cookies:** Logs only `{ ip }` (never passwords or emails); `Cache-Control: no-store`; `HttpOnly; SameSite=Lax`, plus `Secure` and `__Secure-` prefix when `NEXTAUTH_URL` starts with `https://`.
- **Deleted accounts blocked:** `deletedAt: null` is enforced on sign-in, and `accountDeletion.ts` removes the `TheBoxPassword` row.
- **Mobile endpoint content-type guard:** `mobileAuthRoute` rejects non-JSON `POST`s with `415`.

---

## Suggested fixes before exposing publicly

### 1. Add CSRF / `Origin` check to `POST /api/thebox/password-login` (Medium)
Unlike NextAuth's email callback (CSRF token) and `mobileAuthRoute` (`application/json` required), `src/pages/api/thebox/password-login.ts` accepts standard cross-site HTML form `POST`s with no `Origin`/`Referer` check or CSRF token. A malicious webpage could auto-submit a hidden form to perform **login CSRF** (silently signing a victim's browser into an attacker-controlled account) or drain rate-limit buckets.
- **Suggestion:** Verify `Origin` (or `Referer` fallback) matches `NEXTAUTH_URL` / request host, **or** submit via `fetch` with `Content-Type: application/json` (like `mobileAuthRoute`) or include NextAuth's CSRF token.

### 2. Support trusted reverse proxies in `src/server/clientIp.ts` (Medium)
`clientIp.ts` trusts `CF-Connecting-IP` **only** when `req.socket.remoteAddress` is in Cloudflare's public CIDR list. Behind a local proxy/tunnel (NPMplus at `192.168.50.6` or `cloudflared` on a Docker bridge), every external user appears as the **same proxy IP** — so 30 failed attempts from one stranger locks out **all** users for 15 minutes (`perIp`).
- **Suggestion:** Add an explicit `TRUSTED_PROXY_IPS` (or CIDR) env var so forwarded client IP headers are honored strictly when coming from the local proxy/tunnel.

### 3. Revoke other sessions on password change/removal (Medium)
In `src/server/api/routers/user.ts`, `setPassword` does not revoke existing `Session` rows. Because web and mobile sessions both slide for **180 days**, changing a password after suspecting a stolen cookie/device won't sign out that session.
- **Suggestion:** Delete the user's other `Session` rows when changing or removing a password (keeping the current session token). Optionally require the current password when replacing an existing one.

### 4. Validate `password-login` body with `zod` & reject > `MAX_PASSWORD_LENGTH` instead of slicing (Low)
- `src/pages/api/thebox/password-login.ts` uses `String(body.email ?? '')` and `String(body.password ?? '')` instead of `zod` validation (unlike `src/pages/api/mobile/auth/password.ts`). Non-string inputs coerce to `"[object Object]"`.
- `src/server/theboxPassword.ts` silently does `password.slice(0, MAX_PASSWORD_LENGTH)` in `checkPassword` — so passwords longer than 200 characters match as long as the first 200 characters match.
- **Suggestion:** Parse `req.body` with `zod` and reject passwords longer than `MAX_PASSWORD_LENGTH` outright in both web and mobile endpoints (also align `mobile/auth/password.ts`'s max `1024` with `MAX_PASSWORD_LENGTH = 200`).

### 5. Minor hardening notes for public rollout (Low)
- **`perEmail` lockout DoS:** Every attempt (right or wrong) counts toward `10 / 15m` per email, so someone who knows your email can keep locking out password login every 15 minutes (email codes remain a backup). Resetting the counter on a successful login — or keying a tighter limit on `(email, ip)` — reduces that risk.
- **Password length:** `MIN_PASSWORD_LENGTH = 8` is fine behind a VPN; consider bumping to 12+ (or rejecting common passwords) before opening to others.
- **`scrypt` concurrency cap:** `scrypt` (`N=2^15`) uses ~32 MB RAM per call. If exposed publicly, a small concurrency limit / global cap protects container memory against distributed bursts.
- **HTTPS required externally:** Plain HTTP on a trusted LAN/VPN is fine for testing, but always set `NEXTAUTH_URL=https://...` and terminate TLS before exposing publicly so cookies get `Secure` + `__Secure-` and passwords aren't sent in cleartext.
- **Two-step save UX (`UpdateDetails.tsx` / `edit-profile.tsx`):** Both save `updateUserDetail` first, then `setPassword`. If `setPassword` fails, name/handles are already saved while the toast only shows `account.details_failed`.
- **Carry-over note from `7ad91a1` (Simplify debts):** `src/scripts/balanceReconcile.ts` and `repair-balances.ts` don't account for `GroupBalance.simplifyAdjustment` yet — avoid running `repair-balances.ts` while any group has Simplify debts enabled.

---
*Reviewed by Antigravity (no source code modified in this PR).*
