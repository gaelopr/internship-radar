# Internship Radar Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections belongs exclusively to `userId` (`request.auth.uid == userId`), with `email_verified == true`.
2. Every document contains an immutable `uid` field equal to `request.auth.uid` and `userId`, enforced on create and immutable on update.
3. No user may escalate their `plan` field to paid tiers (`plus`, `pro`, `university`) without passing validation; all document keys are strictly allowlisted via `hasOnly` on create and `affectedKeys().hasOnly(...)` on update.
4. All arrays (`skills`, `workAuthorizedCountries`, `education`, `experience`, `projects`, `certifications`, `awards`, `publications`, `extracurriculars`, `customSections`, `importedResumeHistory`, `languages`, `interests`, `modalities`, `targetAreas`, `documentsUsed`, `highlights`, `bulletEntries`, `selectedSkills`, `atsNotes`, `sectionOrder`, `hiddenSections`, `countries`, `industries`, `companies`, `roleTypes`, `missingSkills`, `recommendedProjects`, `recommendedCertifications`, `tasks`, `strengths`, `improvements`) are strictly size-bounded.
5. All document IDs (`userId`, `docId`, `applicationId`, `cvId`, `alertId`, `planId`, `sessionId`) match `^[a-zA-Z0-9_\-]+$` and are `<= 128` characters.
6. All `createdAt` and `updatedAt` timestamps are strictly validated against `request.time`, and `createdAt` is immutable on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-Tenant Read**: User B attempts `get` or `list` on `/users/userA/careerDna/profile` -> `PERMISSION_DENIED`.
2. **UID Spoofing on Create**: User A writes `/users/userA/applications/app1` with `{ uid: "userB", ... }` -> `PERMISSION_DENIED`.
3. **Ghost Shadow Field Injection**: User A creates `/users/userA/applications/app1` adding `"isVerified": true` -> `PERMISSION_DENIED` (`hasOnly` rejects unknown keys).
4. **Unverified Email Write**: User A with `email_verified: false` writes `/users/userA` -> `PERMISSION_DENIED`.
5. **Path Variable Poisoning**: User A writes `/users/userA/applications/../../admin` or 500-char ID -> `PERMISSION_DENIED` (`isValidId`).
6. **Client Timestamp Forgery**: User A writes `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> `PERMISSION_DENIED` (`createdAt == request.time`).
7. **Immutable Field Mutation**: User A updates `/users/userA/applications/app1` changing `uid` or `createdAt` -> `PERMISSION_DENIED`.
8. **Unbounded Array Exhaustion**: User A writes `skills` array with 120 strings (> 50 cap) -> `PERMISSION_DENIED`.
9. **Array Element Type Poisoning**: User A writes `skills: [12345]` instead of strings -> `PERMISSION_DENIED` (`skills[0] is string`).
10. **Invalid Enum Injection**: User A updates `status: "HiredImmediately"` (not in allowlist) -> `PERMISSION_DENIED`.
11. **Oversized String DoW**: User A writes `notes` with 10,000 characters (> 4,000 cap) -> `PERMISSION_DENIED`.
12. **PII Leak via Blanket List**: User B runs `list` on `/users` collection -> `PERMISSION_DENIED`.
