<p align="center" style="margin-top: 12px">
  <a href="https://github.com/KScheid/split-pro-cloud/tree/thebox">
  <img width="100px" style="border-radius: 22%;" src="https://splitpro.app/icons/ios/512.png" alt="SplitPro logo">
  </a>

  <h1 align="center">SplitPro — TheBox Fork</h1>
  <h2 align="center">Personal, AI-maintained self-hosted fork of splitpro.app</h2>

  <p align="center">
    <a href="https://github.com/oss-apps/split-pro-cloud"><strong>Upstream (split-pro-cloud) »</strong></a>
    ·
    <a href="https://github.com/oss-apps/split-pro"><strong>Official self-hosted (split-pro) »</strong></a>
    ·
    <a href="https://splitpro.app"><strong>splitpro.app »</strong></a>
  </p>
</p>

> [!WARNING]
> **AI-maintained fork — no human code review.**
>
> All changes in this fork (branch `thebox`) are written, updated, and maintained **solely by AI** (Claude / Antigravity). The repository owner **does not review the code** and is not a software developer.
>
> - There are **no guarantees** of correctness, security, or stability.
> - This fork is built for **personal use on a private home network / VPN** — audit it yourself before exposing it to the public internet or storing sensitive data.
> - If you want human-reviewed SplitPro, use the official hosted app at [splitpro.app](https://splitpro.app) or the official self-hosted repo at [oss-apps/split-pro](https://github.com/oss-apps/split-pro).

## Android App (Obtainium)

Install the self-hosted Android build (`app.splitpro.thebox`, installs alongside the Play Store app) with Obtainium so it updates automatically:

[<img src="https://raw.githubusercontent.com/ImranR98/Obtainium/main/assets/graphics/badge_obtainium.png" alt="Get it on Obtainium" height="60">](https://apps.obtainium.imranr.dev/redirect?r=obtainium://add/https://github.com/KScheid/split-pro-cloud)

Or add `https://github.com/KScheid/split-pro-cloud` as a GitHub source in Obtainium by hand.
Each build is published as its own release (`android-v1.0.N`, asset `splitpro-thebox.apk`).
The app starts on `http://192.168.50.2:3010`; you can change it under **"Change server"** on the sign-in screen.

## Server Image

Docker image built automatically from branch `thebox` via GitHub Actions:

```text
ghcr.io/kscheid/split-pro-cloud:latest
```

## What this fork adds over upstream

This repository is a fork of [oss-apps/split-pro-cloud](https://github.com/oss-apps/split-pro-cloud) (`main`), with custom changes on branch `thebox`:

- **Self-hosted server & Android builds:** GitHub Actions workflows for the Docker image (`NEXT_PUBLIC_SELF_HOSTED` disables splitpro.app analytics) and side-by-side Android APK (`SELF_HOSTED=1`, plain HTTP allowed for LAN/VPN, OTA updates/push/app links disabled).
- **Configurable server URL on Android:** Change the backend server address on the sign-in screen and store it on the device.
- **Simplify debts per group:** Toggle **Simplify debts** in group info on web and Android; balances remain precomputed in `GroupBalance` and `Balance` via `GroupBalance.simplifyAdjustment`.
  - *Note:* Upstream reconcile/repair scripts (`balanceReconcile.ts`, `repair-balances.ts`) are not updated for `simplifyAdjustment` yet — avoid running `repair-balances.ts` while any group has Simplify debts enabled.
- **Friends without email & editable friends:** Add name-only friends who don't need an email or login, and edit friends who have never signed in (`TheBoxUserExtra`).
- **Payment handles:** Optional Venmo, PayPal, and Zelle handles on user profiles and friend pages (with deep links / share sheet on Android).
- **One-time import from `oss-apps/split-pro`:** Bundled script (`scripts/import-selfhosted.cjs`) for migrating users, groups, friends, expenses, comments, and the `simplifyDebts` setting from self-hosted SplitPro.
- **Email + password sign-in *(optional, PR #1)*:** See [PR #1](https://github.com/KScheid/split-pro-cloud/pull/1) for optional password login work in review.

## Inherited SplitPro features

Everything else comes from upstream [oss-apps/split-pro-cloud](https://github.com/oss-apps/split-pro-cloud):

- Split expenses directly with a friend or inside a group (equal, percentage, shares, exact amounts, adjustments).
- Default split per group so new expenses start prefilled.
- 119 currencies, with balances tracked per currency as integer minor units (no floating-point rounding drift).
- Recurring expenses (daily, weekly, monthly, last day of the month, yearly).
- Categories, custom dates, expense search, and receipt uploads.
- Group invite links, group statistics, and archiving once settled.
- Activity feed, Splitwise JSON import, CSV friend export, and JSON account export.

## Screenshots (upstream)

![SplitPro banner](public/og-image.png)

![Desktop balances view](public/Desktop.webp)

![Mobile balances view](public/hero.webp)

## Tech stack

- [Next.js](https://nextjs.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [tRPC](https://trpc.io/)
- [shadcn/ui](https://ui.shadcn.com/)
- [Prisma](https://www.prisma.io/)
- [PostgreSQL](https://www.postgresql.org/)
- [NextAuth.js](https://next-auth.js.org/)
- Expo / React Native (`mobile/`)

## Reporting issues

- **Issues with TheBox fork changes:** Tracked in this repo (`KScheid/split-pro-cloud`). Note that fixes are handled by AI and not actively supported for third-party users.
- **Issues with upstream splitpro.app:** [oss-apps/split-pro-cloud](https://github.com/oss-apps/split-pro-cloud/issues/new/choose).
- **Issues with official self-hosted SplitPro:** [oss-apps/split-pro](https://github.com/oss-apps/split-pro).

## Development

Upstream development instructions apply:

- **Prerequisites:** Node.js, PostgreSQL, `pnpm`
- **Install:** `corepack enable && pnpm i`
- **Environment:** Copy `.env.example` to `.env` and configure your database and auth provider.
- **Run:** `pnpm d`

See [CONTRIBUTING.md](CONTRIBUTING.md) for upstream contribution guidelines.

## License

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for the full text.

Upstream software and original copyright: **Copyright (c) 2024 OSS Apps** ([oss-apps/split-pro-cloud](https://github.com/oss-apps/split-pro-cloud)).
Because this fork is provided under the MIT License, it comes **"AS IS", without warranty of any kind** (especially given that all fork modifications are AI-generated without human code review).
