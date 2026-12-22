# Security Review & Hardening Summary

Internship Radar has been reviewed and hardened across the frontend, Express backend API, Firestore security rules, and package dependencies so user profiles, tracked applications, and external job links remain protected.

## Protections Implemented

1. **Safe External Link Handling**
   - Every external job link, Copilot reference, grounded search citation, and tracker URL is passed through `sanitizeHttpUrl` before rendering or persisting to Firestore.
   - Unsafe protocols (`javascript:`, `data:`, `vbscript:`), embedded control characters, and malformed URLs are rejected.
   - Users creating applications manually in the Tracker receive immediate validation feedback if an invalid URL scheme is entered.

2. **Database Rules & Client Validation Parity**
   - `firestore.rules` enforces strict per-user ownership (`request.auth.uid == userId`), immutable ownership fields, finite numeric ranges, bounded array sizes, and a strict `^https?://.+` pattern on `applications.sourceUrl`.
   - `firebase-blueprint.json` and client writes in `src/services/radarStore.ts` mirror the same format and size guarantees before writing to Firestore.
   - Updated rules were linted cleanly with `npx eslint firestore.rules` and deployed to the active Firebase project.

3. **Backend API Hardening, Rate Limiting & Headers**
   - `/server.ts` disables the `X-Powered-By` fingerprint header, enables reverse-proxy IP awareness (`trust proxy`), enforces a `512kb` JSON request body limit, and applies response headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, and environment-aware `Content-Security-Policy`).
   - Sliding-window per-IP rate limiting protects live job ingestion (`/api/opportunities/refresh`: 10 requests/min) and AI-powered endpoints (`/api/ai/*`: 30 requests/min), returning standard `429` status codes and `Retry-After` headers when exceeded.
   - All incoming AI request payloads (`dna`, `opportunity`, `category`, `answers`, etc.) are sanitized and length-bounded on the server before invoking model calls, raw upstream error internals are kept in server logs rather than returned to clients, and model outputs use guarded JSON parsing.

4. **Dependency Health**
   - A full dependency audit (`bun audit`) reported zero known advisories across 502 installed packages.

## PoC Verification

- **Unsafe URL Rejection**: Verified via automated unit tests (`src/utils/radar.test.ts`) that `sanitizeHttpUrl` normalizes valid `https://` and `http://` links while returning `null` for `javascript:alert(1)`, `data:text/html,<script>...`, `vbscript:`, control-character injections, and empty strings. Verified in the UI Tracker creation modal that entering `javascript:alert(1)` blocks submission with an inline validation message.
- **Rate Limiter Enforcement**: Verified via unit tests (`createSlidingWindowLimiter`) that requests within the configured window succeed, excess requests are rejected with a positive `retryAfterSec`, and expired timestamps roll off automatically to allow subsequent requests.
- **Database Rule Validation & Deployment**: Verified with `npx eslint firestore.rules` (0 errors/warnings) and deployed cleanly to Firebase (`DeployRules` succeeded).
- **Live Server Header & Browser Verification**: Confirmed via live HTTP inspection and headless Chromium check on `http://localhost:3000` that security headers (`X-Content-Type-Options`, `Content-Security-Policy`, `Referrer-Policy`, `Permissions-Policy`) are present, `X-Powered-By` is absent, and zero console or CSP violations occur during interactive navigation across Dashboard, Discovery, Tracker, Skill Gap, Interview Prep, and Smart CV.
