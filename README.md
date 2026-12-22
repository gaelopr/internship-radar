<p align="center">
  <img src="docs/assets/banner.jpg" alt="Internship Radar — Find your next internship before applications close." width="100%" />
</p>

<p align="center">
  <a href="#-what-is-internship-radar"><img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white" /></a>
  <a href="#-tech-stack"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" /></a>
  <a href="#-tech-stack"><img alt="Vite 8" src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" /></a>
  <a href="#-tech-stack"><img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white" /></a>
  <a href="#-tech-stack"><img alt="Express 4" src="https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white" /></a>
  <a href="#-tech-stack"><img alt="Firebase Auth + Firestore" src="https://img.shields.io/badge/Firebase-Auth_%2B_Firestore-FFCA28?logo=firebase&logoColor=black" /></a>
  <a href="#-tech-stack"><img alt="Google Gemini" src="https://img.shields.io/badge/AI-Gemini-8E75B2?logo=googlegemini&logoColor=white" /></a>
  <a href="#-tech-stack"><img alt="PWA" src="https://img.shields.io/badge/PWA-installable-2563EB?logo=pwa&logoColor=white" /></a>
  <a href="#-tech-stack"><img alt="Tests with tsx" src="https://img.shields.io/badge/Tests-tsx_%2B_node%3Atest-0F172A?logo=nodedotjs&logoColor=white" /></a>
  <a href="#-languages--themes"><img alt="Languages: English and Spanish" src="https://img.shields.io/badge/Languages-EN_%C2%B7_ES-60A5FA" /></a>
</p>

<p align="center">
  <strong>Find your next internship before applications close.</strong><br />
  A global career operations platform: discover verified roles from official ATS portals,<br />
  check eligibility, build ATS-ready CVs, practice interviews, and track every application.
</p>

---

## Table of contents

- [What is Internship Radar?](#what-is-internship-radar)
- [Screenshots](#-screenshots)
- [Core workflow](#-core-workflow)
- [Architecture](#-architecture)
- [Tech stack](#-tech-stack)
- [Getting started](#-getting-started)
- [Scripts](#-scripts)
- [Environment variables](#-environment-variables)
- [Tests](#-tests)
- [Security & privacy](#-security--privacy)
- [Plans](#-plans)
- [Languages & themes](#-languages--themes)
- [Documentation](#-documentation)
- [Disclaimer](#-disclaimer)

---

## 🎯 What is Internship Radar?

Internship Radar brings the whole internship hunt into one calm workspace instead of a pile of browser tabs, spreadsheets, and notes:

- **Verified discovery** — individual internship postings sourced from official ATS portals (Greenhouse, Ashby, Lever, Workday, Simplify) and curated program catalogs, each linking straight to the employer's portal.
- **Eligibility & match scoring** — a Career DNA profile drives fit scores, requirement checks, country filters, and deadline alerts.
- **ATS-ready applications** — a full CV studio with live ATS analysis, AI-assisted tailoring, templates, imports, and exports.
- **Interview preparation** — a voice-capable AI interview simulator, company-specific intelligence, STAR question bank, and hands-on coding/assessment workspace.
- **Pipeline tracking** — a Kanban board across 10 application stages with response analytics, reminders, and exports.
- **Works offline, privately** — installable PWA, local-mode support without an account, and per-user Firestore data.

## 📸 Screenshots

| Welcome / onboarding | Dashboard — light |
| :---: | :---: |
| ![Welcome screen with verified ATS portal messaging](docs/assets/welcome-light.png) | ![Dashboard in light theme](docs/assets/dashboard-light.png) |

| Dashboard — dark | CV & ATS Studio |
| :---: | :---: |
| ![Dashboard in dark theme](docs/assets/dashboard-dark.png) | ![CV builder with live ATS score and document preview](docs/assets/cv-builder.png) |

| Interview simulator & assessments | Application pipeline |
| :---: | :---: |
| ![Interview simulator with company intelligence and voice AI](docs/assets/interview-prep.png) | ![Kanban pipeline with application stages and analytics](docs/assets/pipeline.png) |

<p align="center">
  <img src="docs/assets/welcome-mobile.png" alt="Internship Radar welcome screen on a mobile viewport" width="280" />
</p>

## 🧩 Core workflow

| Area | What it does |
| --- | --- |
| **Home dashboard** | Daily top matches, weekly application goal, recommended roles, upcoming deadlines, next steps, and quick-import of a job URL. |
| **Jobs / Discovery** | Live opportunity feed from official ATS portals plus verified programs and Fortune Global 500 employers; search, country and role filters, eligibility report, match score, watchlists, and side-by-side comparison. |
| **Pipeline / Tracker** | Kanban and calendar views across 10 stages (`Saved` → `Offer`), response and interview rates, average match, follow-up reminders, drag-and-drop stages, and CSV export. |
| **Profile / Career DNA** | Skills, education, experience, projects, work authorization, target countries, roles, and preferences that feed match scoring and eligibility checks. |
| **CV & ATS Studio** | 12 templates, PDF/DOCX import, live ATS analyzer (keywords, impact verbs, structure, job alignment), AI bullet/summary rewriting and role tailoring, version history, and PDF/DOCX export. |
| **Skills / Skill Gap** | Gap analysis against target roles with recommended projects, certifications, and AI-generated learning plans. |
| **Interviews** | Company-specific interview briefs, STAR question bank, realistic AI voice interview simulator, hands-on coding/assessment workspace, and structured evaluation reports. |
| **Alerts & outreach** | Deadline and watchlist alerts, recruiter contact lookup, and outreach sequences with follow-up scheduling. |
| **AI Copilot** | Opportunity-specific application packages and a guided apply drawer that walks through each step. |
| **Community** | Community benchmarks and shared preparation resources. |
| **Compensation tools** | Country compensation chart and a salary/relocation comparator. |
| **Plans & settings** | Free/Plus/Pro/University tiers through Paddle or PayPal, legal pages, data controls, account deletion, light/dark theme, and PWA install. |

## 🏗 Architecture

```mermaid
flowchart LR
    subgraph Client["Client — React 19 + Vite 8"]
        Web["Web app<br/>Tailwind v4"]
        PWA["Installable PWA<br/>offline support"]
    end

    API["Express API · server.ts<br/>security headers · rate limits"]
    FS["Firebase Auth + Firestore<br/>per-user rules & allowlists"]
    AI["Google Gemini<br/>CV · interviews · copilot"]
    Jobs["Official ATS portals & job feeds"]
    Bill["Paddle / PayPal<br/>billing webhooks"]
    Mail["Resend<br/>email digests"]

    Web --> API
    PWA --> API
    Web --> FS
    API --> FS
    API --> AI
    API --> Jobs
    API --> Bill
    API --> Mail
```

The Express server serves the built SPA, bundles to `dist/server.mjs` for production, and exposes `/api/*` endpoints for job discovery, URL/ATS parsing, AI proxies, billing, digests, and link checks. User data lives in per-user Firestore documents protected by strict security rules.

## 🛠 Tech stack

| Layer | Choice |
| --- | --- |
| **UI** | React 19, TypeScript, Tailwind CSS v4, Motion, Recharts, Lucide React |
| **Build** | Vite 8 (React plugin + `vite-plugin-pwa`), esbuild server bundle |
| **Backend** | Node.js + Express 4 (`server.ts`), `ws` WebSocket support |
| **AI** | Google GenAI (`@google/genai`) — all model calls proxied server-side |
| **Data** | Firebase Authentication (Google sign-in), Cloud Firestore with hardened `firestore.rules` |
| **Documents** | `jspdf`, `docx` for exports; `unpdf`, `mammoth` for CV imports |
| **Billing** | Paddle Billing v2 and PayPal Subscriptions (sandbox/production) |
| **Email & observability** | Resend digests; optional Sentry and PostHog |
| **PWA** | Standalone manifest, offline indicator, install button, service worker |
| **i18n** | English and Spanish |

## 🚀 Getting started

### Prerequisites

- **Node.js 20+** and npm or Bun
- A **Firebase project** with Authentication (Google) and Firestore enabled
- Optional: `GEMINI_API_KEY` for AI features, Paddle/PayPal/Resend keys for billing and digests

### Setup

```bash
git clone https://github.com/gaelopr/internship-radar.git
cd internship-radar

# bun.lock is committed; npm works with --legacy-peer-deps
bun install
# or: npm install --legacy-peer-deps

cp .env.example .env    # add your Gemini, billing, email and observability values
npm run dev             # Express + Vite middleware on http://localhost:3000
```

Firebase client configuration lives in `firebase-applet-config.json`; Firestore rules are in `firestore.rules`.

### Production build

```bash
npm run build   # Vite client build + esbuild bundle of server.ts -> dist/server.mjs
npm start       # node dist/server.mjs
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start Express + Vite middleware on port `3000` |
| `npm run build` | Build the client (`dist/`) and the server bundle (`dist/server.mjs`) |
| `npm run build:server` | Bundle only `server.ts` with esbuild |
| `npm start` | Run the production server (`node dist/server.mjs`) |
| `npm run preview` | Preview the Vite build |
| `npm run lint` | TypeScript check (`tsc --noEmit`) |
| `npm run clean` | Remove build artifacts (`dist/`, `server.js`) |

## 🔐 Environment variables

Copy [`.env.example`](.env.example) to `.env`.

| Group | Variables |
| --- | --- |
| **Core / AI** | `GEMINI_API_KEY`, `APP_URL` |
| **Paddle** | `PADDLE_API_KEY`, `PADDLE_WEBHOOK_SECRET`, `PADDLE_ENV`, `PADDLE_PRICE_PLUS_MONTHLY`, `PADDLE_PRICE_PLUS_ANNUAL`, `PADDLE_PRICE_PRO_MONTHLY`, `PADDLE_PRICE_PRO_ANNUAL` |
| **PayPal** | `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_WEBHOOK_ID`, `PAYPAL_ENV`, `PAYPAL_PLAN_PLUS_MONTHLY`, `PAYPAL_PLAN_PLUS_ANNUAL`, `PAYPAL_PLAN_PRO_MONTHLY`, `PAYPAL_PLAN_PRO_ANNUAL` |
| **Email digests** | `RESEND_API_KEY`, `RESEND_FROM_EMAIL` |
| **Observability (optional)** | `VITE_SENTRY_DSN`, `VITE_POSTHOG_KEY`, `VITE_POSTHOG_HOST` |

Billing and email keys are optional until live payments or digests are enabled. Never commit real secrets.

## 🧪 Tests

The regression suite lives in [`src/utils/radar.test.ts`](src/utils/radar.test.ts) and covers URL sanitization, eligibility rules, outreach sequencing, quota and Paddle/PayPal helpers, digest building, community benchmarks, and the browser-extension bundle:

```bash
npx tsx --test src/utils/radar.test.ts
```

## 🛡 Security & privacy

Details are documented in [`docs/SECURITY_REVIEW.md`](docs/SECURITY_REVIEW.md) and [`docs/SECURITY_SPEC.md`](docs/SECURITY_SPEC.md). Highlights:

- **Firestore rules as the boundary:** every `/users/{userId}` document requires `request.auth.uid == userId` and a verified email, with strict key allowlists (`hasOnly`), immutable ownership and timestamps, bounded arrays, validated enums, and safe document ids.
- **Safe external links:** every job, citation, and tracker URL passes `sanitizeHttpUrl`; `javascript:`, `data:`, `vbscript:`, control characters, and malformed URLs are rejected before render or persistence.
- **API hardening:** 512 KB JSON limit, sliding-window rate limits (live job refresh 10 req/min, AI routes 30 req/min), `429` with `Retry-After`, hardened security headers including an environment-aware CSP, and sanitized/bounded AI payloads with guarded JSON parsing.
- **Server-side AI:** the Gemini API key stays on the server; raw upstream errors are logged, not returned to clients.
- **Payments:** Paddle and PayPal webhook signature verification, server-side quota consumption, and checkout/portal flows behind authenticated endpoints.
- **Dependency health:** the review reports zero known advisories across installed packages at the time of audit.

## 💳 Plans

| Plan | Price | Who it is for |
| --- | --- | --- |
| **Free** | $0 | Organizing an internship search with real ATS data |
| **Plus** | $9 / month · $7 / month billed annually | Consistent weekly applications with deadline protection |
| **Pro** | $19 / month · $15 / month billed annually | Competitive Big Tech, quant, consulting, and AI interview loops |
| **University** | Institutional licensing | Career centers and universities |

Plan limits and pricing constants live in [`src/utils/commercial.ts`](src/utils/commercial.ts). Checkout is available through Paddle Billing and PayPal Subscriptions.

## 🌍 Languages & themes

- **Interface:** English and Spanish (`EN · ES`), switchable from the header.
- **Appearance:** light and dark themes with a persisted preference.
- **Navigation:** `⌘/Ctrl + K` opens the command palette.
- **Mobile:** installable PWA with standalone display, offline indicator, and an in-app install button.

## 📚 Documentation

- [`docs/SECURITY_REVIEW.md`](docs/SECURITY_REVIEW.md) — security hardening summary and verification notes
- [`docs/SECURITY_SPEC.md`](docs/SECURITY_SPEC.md) — Firestore data invariants and adversarial payload checklist
- [`metadata.json`](metadata.json) — app metadata for the hosting platform

## ⚖️ Disclaimer

Internship Radar is an independent tool and is not affiliated with any employer, ATS provider, or university. Listings link to official employer portals — always confirm details, deadlines, and eligibility on the source page. Match scores, eligibility reports, ATS scores, and AI-generated content are estimates to support your own judgment, not guarantees of an interview or offer.

---

<p align="center"><sub>Built with care by <strong>Internship Radar</strong> · Discover · Prepare · Apply · Track</sub></p>
