import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  CareerDna,
  CvSectionKey,
  CvVersion,
  InterviewPracticeSession,
  OpportunityAlert,
  PlanTier,
  SkillLearningPlan,
  TrackedApplication,
} from '../types/radar';
import {
  DEFAULT_CAREER_DNA,
  DEMO_SEED_ALERTS,
  DEMO_SEED_APPLICATIONS,
  DEMO_SEED_CV_VERSIONS,
  DEMO_SEED_SKILL_PLANS,
} from '../data/seedProfile';
import { OperationType, db, handleFirestoreError } from './firebaseClient';
import { sanitizeHttpUrl } from '../utils/security';
import type { CommunityReport } from '../utils/communityData';

export interface NotificationPreferencesDoc {
  uid: string;
  digestEnabled: boolean;
  digestFrequency: 'daily' | 'weekly' | 'off';
  deadlineReminderHours: number;
  watchedCompanyAlerts: boolean;
  analyticsConsent: boolean;
  pushEnabled: boolean;
}

export interface UserAccountDoc {
  uid: string;
  email: string;
  displayName: string;
  plan: PlanTier;
  theme: 'light' | 'dark';
  language: 'es' | 'en';
  onboardingCompleted: boolean;
  weeklyGoalTarget: number;
}

type InterviewExtendedFields = Pick<
  InterviewPracticeSession,
  | 'mode'
  | 'format'
  | 'durationSeconds'
  | 'competencyScores'
  | 'weaknesses'
  | 'answerCitations'
  | 'recommendedExercises'
  | 'readinessLevel'
  | 'transcript'
  | 'assessmentDomain'
>;

const INTERVIEW_SIDECAR_KEY = 'ir_interview_meta_v1';
const CV_META_SIDECAR_KEY = 'ir_cv_meta_v3';

type CvExtendedMeta = Pick<
  CvVersion,
  | 'sectionOrder'
  | 'hiddenSections'
  | 'customSections'
  | 'archived'
  | 'pageSize'
  | 'targetPages'
  | 'fontPreset'
  | 'marginSize'
  | 'lineSpacing'
  | 'accentColor'
  | 'targetOpportunityId'
  | 'targetCompany'
  | 'customJobDescription'
  | 'lastTailoredAt'
  | 'documentSnapshot'
>;

function readSidecar<T>(key: string): Record<string, T> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, T>) : {};
  } catch {
    return {};
  }
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function buildCvExtendedPayload(cv: CvVersion): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (Array.isArray(cv.sectionOrder) && cv.sectionOrder.length > 0) {
    payload.sectionOrder = clampStringList(cv.sectionOrder, 15, 40);
  }
  if (Array.isArray(cv.hiddenSections)) {
    payload.hiddenSections = clampStringList(cv.hiddenSections, 15, 40);
  }
  if (Array.isArray(cv.customSections)) {
    payload.customSections = cv.customSections.slice(0, 10).map((sec) => ({
      id: clampString(sec.id || `sec_${Date.now()}`, 64),
      title: clampString(sec.title, 120),
      items: clampStringList(sec.items, 12, 320),
    }));
  }
  if (typeof cv.archived === 'boolean') payload.archived = cv.archived;
  if (cv.pageSize === 'letter' || cv.pageSize === 'a4') payload.pageSize = cv.pageSize;
  if (cv.targetPages === 1 || cv.targetPages === 2) payload.targetPages = cv.targetPages;
  if (
    cv.fontPreset === 'sans-clean' ||
    cv.fontPreset === 'serif-executive' ||
    cv.fontPreset === 'mono-tech' ||
    cv.fontPreset === 'editorial-mix'
  ) {
    payload.fontPreset = cv.fontPreset;
  }
  if (
    cv.marginSize === 'compact' ||
    cv.marginSize === 'standard' ||
    cv.marginSize === 'spacious'
  ) {
    payload.marginSize = cv.marginSize;
  }
  if (
    cv.lineSpacing === 'tight' ||
    cv.lineSpacing === 'balanced' ||
    cv.lineSpacing === 'relaxed'
  ) {
    payload.lineSpacing = cv.lineSpacing;
  }
  if (cv.accentColor) payload.accentColor = clampString(cv.accentColor, 32);
  if (cv.targetOpportunityId) {
    payload.targetOpportunityId = clampString(cv.targetOpportunityId, 160);
  }
  if (cv.targetCompany) payload.targetCompany = clampString(cv.targetCompany, 120);
  if (cv.customJobDescription !== undefined) {
    payload.customJobDescription = clampString(cv.customJobDescription, 4000);
  }
  if (cv.lastTailoredAt) payload.lastTailoredAt = clampString(cv.lastTailoredAt, 40);
  if (cv.documentSnapshot && typeof cv.documentSnapshot === 'object') {
    const snap = cv.documentSnapshot;
    const cleanSnap = stripUndefinedDeep({
      ...(snap.fullName ? { fullName: clampString(snap.fullName, 120) } : {}),
      ...(snap.headline ? { headline: clampString(snap.headline, 160) } : {}),
      ...(snap.contact
        ? {
            contact: {
              email: clampString(snap.contact.email, 160),
              phone: clampString(snap.contact.phone, 60),
              location: clampString(snap.contact.location, 120),
              linkedin: clampString(snap.contact.linkedin, 200),
              github: clampString(snap.contact.github, 200),
              portfolio: clampString(snap.contact.portfolio, 200),
              website: clampString(snap.contact.website, 200),
            },
          }
        : {}),
      ...(Array.isArray(snap.education) ? { education: snap.education.slice(0, 10) } : {}),
      ...(Array.isArray(snap.projects) ? { projects: snap.projects.slice(0, 15) } : {}),
      ...(Array.isArray(snap.certifications)
        ? { certifications: snap.certifications.slice(0, 20) }
        : {}),
      ...(Array.isArray(snap.awards) ? { awards: snap.awards.slice(0, 15) } : {}),
      ...(Array.isArray(snap.publications)
        ? { publications: snap.publications.slice(0, 20) }
        : {}),
      ...(Array.isArray(snap.extracurriculars)
        ? { extracurriculars: snap.extracurriculars.slice(0, 15) }
        : {}),
      ...(Array.isArray(snap.languages) ? { languages: snap.languages.slice(0, 15) } : {}),
    });
    payload.documentSnapshot = cleanSnap;
  }
  return payload;
}

function buildInterviewExtendedPayload(session: InterviewPracticeSession): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  if (
    session.mode === 'live-voice' ||
    session.mode === 'turn-voice' ||
    session.mode === 'text' ||
    session.mode === 'assessment'
  ) {
    payload.mode = session.mode;
  }
  if (session.format) payload.format = clampString(session.format, 40);
  if (typeof session.durationSeconds === 'number' && Number.isFinite(session.durationSeconds)) {
    payload.durationSeconds = Math.max(0, Math.min(14400, Math.round(session.durationSeconds)));
  }
  if (Array.isArray(session.competencyScores)) {
    payload.competencyScores = session.competencyScores.slice(0, 12).map((c) => ({
      key: clampString(c.key, 60),
      label: clampString(c.label, 80),
      score: Math.max(0, Math.min(100, Math.round(c.score))),
      comment: clampString(c.comment, 320),
    }));
  }
  if (Array.isArray(session.weaknesses)) {
    payload.weaknesses = clampStringList(session.weaknesses, 12, 300);
  }
  if (Array.isArray(session.answerCitations)) {
    payload.answerCitations = session.answerCitations.slice(0, 12).map((cit) => ({
      quote: clampString(cit.quote, 320),
      assessment: clampString(cit.assessment, 320),
      betterApproach: clampString(cit.betterApproach, 320),
    }));
  }
  if (Array.isArray(session.recommendedExercises)) {
    payload.recommendedExercises = clampStringList(session.recommendedExercises, 12, 300);
  }
  if (
    session.readinessLevel === 'high' ||
    session.readinessLevel === 'moderate' ||
    session.readinessLevel === 'developing'
  ) {
    payload.readinessLevel = session.readinessLevel;
  }
  if (Array.isArray(session.transcript)) {
    payload.transcript = session.transcript.slice(0, 40).map((turn) => ({
      id: clampString(turn.id, 64),
      speaker: turn.speaker,
      text: clampString(turn.text, 800),
      timestampSec: Math.max(0, Math.round(turn.timestampSec || 0)),
      ...(turn.stage ? { stage: clampString(turn.stage, 60) } : {}),
    }));
  }
  if (session.assessmentDomain) {
    payload.assessmentDomain = clampString(session.assessmentDomain, 40);
  }
  return payload;
}

function deleteSidecarKey(key: string, entryKey: string) {
  if (typeof window === 'undefined') return;
  try {
    const current = readSidecar<unknown>(key);
    delete current[entryKey];
    window.localStorage.setItem(key, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

export function toValidFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function clampString(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function clampStringList(list: string[] | undefined, maxItems: number, maxLen: number): string[] {
  return (list ?? [])
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function toIsoStringOrUndefined(value: unknown): string | undefined {
  if (typeof value === 'string') return value;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (value && typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) return d.toISOString();
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      const d = new Date(maybeTs.seconds * 1000);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }
  return undefined;
}

function normalizeDocDates<T extends Record<string, unknown>>(data: T): T {
  const next = { ...data } as Record<string, unknown>;
  for (const key of ['createdAt', 'updatedAt', 'appliedDate', 'deadline', 'followUpDate']) {
    if (key in next && next[key] != null && typeof next[key] !== 'string') {
      const iso = toIsoStringOrUndefined(next[key]);
      next[key] = iso ?? '';
    }
  }
  return next as T;
}

export async function ensureUserWorkspace(params: {
  uid: string;
  email: string;
  displayName: string;
  skipDemoSeed?: boolean;
}): Promise<{
  account: UserAccountDoc;
  dna: CareerDna;
  applications: TrackedApplication[];
  cvVersions: CvVersion[];
  alerts: OpportunityAlert[];
  skillPlans: SkillLearningPlan[];
  interviews: InterviewPracticeSession[];
}> {
  const userPath = `users/${params.uid}`;
  const userRef = doc(db, 'users', params.uid);

  let account: UserAccountDoc;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      account = {
        uid: params.uid,
        email: clampString(params.email, 254),
        displayName: clampString(params.displayName || 'Estudiante', 120),
        plan: 'free',
        theme: 'light',
        language: 'es',
        onboardingCompleted: false,
        weeklyGoalTarget: 5,
      };
      await setDoc(userRef, {
        ...account,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      account = {
        uid: params.uid,
        email: String(data.email || params.email),
        displayName: String(data.displayName || params.displayName),
        plan: (data.plan as PlanTier) || 'free',
        theme: data.theme === 'dark' ? 'dark' : 'light',
        language: data.language === 'en' ? 'en' : 'es',
        onboardingCompleted: Boolean(data.onboardingCompleted),
        weeklyGoalTarget: Number(data.weeklyGoalTarget) || 5,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  const shouldSeedDemo = !params.skipDemoSeed && !account.onboardingCompleted;

  // Career DNA
  const dnaPath = `users/${params.uid}/careerDna/profile`;
  const dnaRef = doc(db, 'users', params.uid, 'careerDna', 'profile');
  let dna: CareerDna;
  try {
    const dnaSnap = await getDoc(dnaRef);
    if (!dnaSnap.exists()) {
      dna = {
        ...DEFAULT_CAREER_DNA,
        uid: params.uid,
        fullName: clampString(params.displayName || DEFAULT_CAREER_DNA.fullName, 120),
      };
      await saveCareerDna(params.uid, dna, true);
    } else {
      const d = dnaSnap.data();
      dna = {
        uid: params.uid,
        fullName: String(d.fullName || params.displayName),
        headline: String(d.headline || ''),
        ...(typeof d.birthYear === 'number' ? { birthYear: d.birthYear } : {}),
        residenceCountry: String(d.residenceCountry || ''),
        workAuthorizedCountries: Array.isArray(d.workAuthorizedCountries) ? d.workAuthorizedCountries : [],
        contact: d.contact && typeof d.contact === 'object' ? d.contact : undefined,
        education: Array.isArray(d.education) ? d.education : [],
        experience: Array.isArray(d.experience) ? d.experience : [],
        projects: Array.isArray(d.projects) ? d.projects : [],
        certifications: Array.isArray(d.certifications) ? d.certifications : [],
        awards: Array.isArray(d.awards) ? d.awards : [],
        publications: Array.isArray(d.publications) ? d.publications : [],
        extracurriculars: Array.isArray(d.extracurriculars) ? d.extracurriculars : [],
        skills: Array.isArray(d.skills) ? d.skills : [],
        languages: Array.isArray(d.languages) ? d.languages : [],
        interests: Array.isArray(d.interests) ? d.interests : [],
        modalities: Array.isArray(d.modalities) ? d.modalities : ['remote'],
        availability: String(d.availability || ''),
        targetAreas: Array.isArray(d.targetAreas) ? d.targetAreas : [],
        importedResumes: Array.isArray(d.importedResumes) ? d.importedResumes : [],
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, dnaPath);
  }

  // Subcollections (one-time bounded queries)
  const applicationsPath = `users/${params.uid}/applications`;
  let applications: TrackedApplication[] = [];
  try {
    const q = query(
      collection(db, 'users', params.uid, 'applications'),
      where('uid', '==', params.uid),
      limit(60),
    );
    const snap = await getDocs(q);
    if (snap.empty && shouldSeedDemo) {
      for (const seed of DEMO_SEED_APPLICATIONS) {
        const item = { ...seed, uid: params.uid };
        await saveApplication(params.uid, item, true);
        applications.push(item);
      }
    } else {
      applications = snap.docs.map((docSnap) => ({
        ...normalizeDocDates(docSnap.data() as Record<string, unknown>) as Omit<TrackedApplication, 'id'>,
        id: docSnap.id,
      }));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, applicationsPath);
  }

  const cvPath = `users/${params.uid}/cvVersions`;
  const cvMetaMap = readSidecar<CvExtendedMeta>(CV_META_SIDECAR_KEY);
  const legacyOrderMap = readSidecar<CvSectionKey[]>('ir_cv_order_v1');
  let cvVersions: CvVersion[] = [];
  try {
    const q = query(
      collection(db, 'users', params.uid, 'cvVersions'),
      where('uid', '==', params.uid),
      limit(30),
    );
    const snap = await getDocs(q);
    if (snap.empty && shouldSeedDemo) {
      for (const seed of DEMO_SEED_CV_VERSIONS) {
        const item = { ...seed, uid: params.uid };
        await saveCvVersion(params.uid, item, true);
        cvVersions.push(item);
      }
    } else {
      cvVersions = snap.docs.map((docSnap) => {
        const cloud = normalizeDocDates(docSnap.data() as Record<string, unknown>) as Omit<CvVersion, 'id'>;
        const ext = cvMetaMap[`${params.uid}:${docSnap.id}`] || {};
        const legacyOrder = legacyOrderMap[`${params.uid}:${docSnap.id}`];
        return {
          ...(Array.isArray(legacyOrder) ? { sectionOrder: legacyOrder } : {}),
          ...ext,
          ...cloud,
          id: docSnap.id,
        };
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, cvPath);
  }

  const alertsPath = `users/${params.uid}/alerts`;
  let alerts: OpportunityAlert[] = [];
  try {
    const q = query(
      collection(db, 'users', params.uid, 'alerts'),
      where('uid', '==', params.uid),
      limit(20),
    );
    const snap = await getDocs(q);
    if (snap.empty && shouldSeedDemo) {
      for (const seed of DEMO_SEED_ALERTS) {
        const item = { ...seed, uid: params.uid };
        await saveAlert(params.uid, item, true);
        alerts.push(item);
      }
    } else {
      alerts = snap.docs.map((docSnap) => ({
        ...normalizeDocDates(docSnap.data() as Record<string, unknown>) as Omit<OpportunityAlert, 'id'>,
        id: docSnap.id,
      }));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, alertsPath);
  }

  const plansPath = `users/${params.uid}/skillPlans`;
  let skillPlans: SkillLearningPlan[] = [];
  try {
    const q = query(
      collection(db, 'users', params.uid, 'skillPlans'),
      where('uid', '==', params.uid),
      limit(20),
    );
    const snap = await getDocs(q);
    if (snap.empty && shouldSeedDemo) {
      for (const seed of DEMO_SEED_SKILL_PLANS) {
        const item = { ...seed, uid: params.uid };
        await saveSkillPlan(params.uid, item, true);
        skillPlans.push(item);
      }
    } else {
      skillPlans = snap.docs.map((docSnap) => ({
        ...normalizeDocDates(docSnap.data() as Record<string, unknown>) as Omit<SkillLearningPlan, 'id'>,
        id: docSnap.id,
      }));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, plansPath);
  }

  const interviewsPath = `users/${params.uid}/interviewSessions`;
  const interviewSidecar = readSidecar<InterviewExtendedFields>(INTERVIEW_SIDECAR_KEY);
  let interviews: InterviewPracticeSession[] = [];
  try {
    const q = query(
      collection(db, 'users', params.uid, 'interviewSessions'),
      where('uid', '==', params.uid),
      limit(30),
    );
    const snap = await getDocs(q);
    interviews = snap.docs.map((docSnap) => {
      const cloud = normalizeDocDates(docSnap.data() as Record<string, unknown>) as Omit<InterviewPracticeSession, 'id'>;
      const ext = interviewSidecar[`${params.uid}:${docSnap.id}`] || {};
      return {
        ...ext,
        ...cloud,
        id: docSnap.id,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, interviewsPath);
  }

  return {
    account,
    dna,
    applications,
    cvVersions,
    alerts,
    skillPlans,
    interviews,
  };
}

export async function updateUserPreferences(
  uid: string,
  patch: Partial<Pick<UserAccountDoc, 'displayName' | 'theme' | 'language' | 'onboardingCompleted' | 'weeklyGoalTarget'>>,
) {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.displayName !== undefined) payload.displayName = clampString(patch.displayName, 120);
    if (patch.theme !== undefined) payload.theme = patch.theme;
    if (patch.language !== undefined) payload.language = patch.language;
    if (patch.onboardingCompleted !== undefined) payload.onboardingCompleted = patch.onboardingCompleted;
    if (patch.weeklyGoalTarget !== undefined) payload.weeklyGoalTarget = Math.max(1, Math.min(50, Math.round(patch.weeklyGoalTarget)));
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchNotificationPreferences(
  uid: string,
): Promise<NotificationPreferencesDoc | null> {
  const path = `users/${uid}/preferences/notifications`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'preferences', 'notifications'));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid,
      digestEnabled: Boolean(d.digestEnabled),
      digestFrequency:
        d.digestFrequency === 'daily' || d.digestFrequency === 'weekly' ? d.digestFrequency : 'off',
      deadlineReminderHours: Math.max(6, Math.min(168, Number(d.deadlineReminderHours) || 48)),
      watchedCompanyAlerts: Boolean(d.watchedCompanyAlerts),
      analyticsConsent: Boolean(d.analyticsConsent),
      pushEnabled: Boolean(d.pushEnabled),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveNotificationPreferences(
  uid: string,
  prefs: Omit<NotificationPreferencesDoc, 'uid'>,
) {
  const path = `users/${uid}/preferences/notifications`;
  const ref = doc(db, 'users', uid, 'preferences', 'notifications');
  try {
    const snap = await getDoc(ref);
    const payload = {
      digestEnabled: Boolean(prefs.digestEnabled),
      digestFrequency: prefs.digestFrequency,
      deadlineReminderHours: Math.max(6, Math.min(168, Math.round(prefs.deadlineReminderHours || 48))),
      watchedCompanyAlerts: Boolean(prefs.watchedCompanyAlerts),
      analyticsConsent: Boolean(prefs.analyticsConsent),
      pushEnabled: Boolean(prefs.pushEnabled),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { uid, ...payload });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCommunityReports(maxItems = 40): Promise<CommunityReport[]> {
  const path = 'communityReports';
  try {
    const q = query(
      collection(db, 'communityReports'),
      where('visibility', '==', 'public'),
      limit(maxItems),
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = normalizeDocDates(docSnap.data() as Record<string, unknown>);
      return {
        id: docSnap.id,
        company: String(d.company || ''),
        roleTitle: String(d.roleTitle || ''),
        country: String(d.country || 'Global'),
        cycle: String(d.cycle || 'Summer 2026'),
        compensationMonthlyUsd: Number(d.compensationMonthlyUsd) || 0,
        currency: String(d.currency || 'USD'),
        difficulty: d.difficulty === 'easy' || d.difficulty === 'hard' ? d.difficulty : 'medium',
        outcome:
          d.outcome === 'offer' || d.outcome === 'rejected' || d.outcome === 'interviewing'
            ? d.outcome
            : 'pending',
        responseTimeDays: Number(d.responseTimeDays) || 0,
        interviewStages: Number(d.interviewStages) || 1,
        oaTopics: Array.isArray(d.oaTopics) ? d.oaTopics.map(String).slice(0, 10) : [],
        notes: String(d.notes || ''),
        visibility: 'public',
        createdAt: typeof d.createdAt === 'string' ? d.createdAt.slice(0, 10) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCommunityReport(report: Omit<CommunityReport, 'id' | 'visibility' | 'createdAt'>) {
  const docId = toValidFirestoreId(`rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `communityReports/${docId}`;
  try {
    await setDoc(doc(db, 'communityReports', docId), {
      company: clampString(report.company, 120),
      roleTitle: clampString(report.roleTitle, 160),
      country: clampString(report.country, 80),
      cycle: clampString(report.cycle, 24),
      compensationMonthlyUsd: Math.max(0, Math.min(35000, Math.round(report.compensationMonthlyUsd))),
      currency: clampString(report.currency || 'USD', 8),
      difficulty: report.difficulty,
      outcome: report.outcome,
      responseTimeDays: Math.max(0, Math.min(365, Math.round(report.responseTimeDays))),
      interviewStages: Math.max(1, Math.min(12, Math.round(report.interviewStages))),
      oaTopics: clampStringList(report.oaTopics, 10, 48),
      notes: clampString(report.notes, 800),
      visibility: 'public',
      createdAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteAllUserCloudData(uid: string) {
  const subcollections = [
    'applications',
    'cvVersions',
    'alerts',
    'skillPlans',
    'interviewSessions',
    'preferences',
    'careerDna',
  ];
  for (const sub of subcollections) {
    const colRef = collection(db, 'users', uid, sub);
    try {
      const snap = await getDocs(query(colRef, where('uid', '==', uid), limit(100)));
      for (const docSnap of snap.docs) {
        await deleteDoc(docSnap.ref);
      }
    } catch {
      // Continue wiping remaining collections
    }
  }
  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function saveCareerDna(uid: string, dna: CareerDna, isCreate = false) {
  const path = `users/${uid}/careerDna/profile`;
  const ref = doc(db, 'users', uid, 'careerDna', 'profile');

  const sanitized: Record<string, unknown> = {
    uid,
    fullName: clampString(dna.fullName || 'Estudiante', 120),
    headline: clampString(dna.headline, 160),
    residenceCountry: clampString(dna.residenceCountry, 80),
    workAuthorizedCountries: clampStringList(dna.workAuthorizedCountries, 25, 80),
    contact: {
      email: clampString(dna.contact?.email, 160),
      phone: clampString(dna.contact?.phone, 60),
      location: clampString(dna.contact?.location, 120),
      linkedin: clampString(dna.contact?.linkedin, 200),
      github: clampString(dna.contact?.github, 200),
      portfolio: clampString(dna.contact?.portfolio, 200),
      website: clampString(dna.contact?.website, 200),
    },
    education: dna.education.slice(0, 10),
    experience: dna.experience.slice(0, 15),
    projects: dna.projects.slice(0, 15),
    certifications: dna.certifications.slice(0, 20),
    awards: (dna.awards ?? []).slice(0, 15),
    publications: (dna.publications ?? []).slice(0, 20),
    extracurriculars: (dna.extracurriculars ?? []).slice(0, 15),
    skills: clampStringList(dna.skills, 50, 80),
    languages: dna.languages.slice(0, 15),
    interests: clampStringList(dna.interests, 20, 80),
    modalities: dna.modalities.slice(0, 5),
    availability: clampString(dna.availability, 120),
    targetAreas: clampStringList(dna.targetAreas, 15, 80),
    importedResumes: (dna.importedResumes ?? []).slice(0, 15),
    updatedAt: serverTimestamp(),
  };

  if (typeof dna.birthYear === 'number' && dna.birthYear >= 1950 && dna.birthYear <= 2015) {
    sanitized.birthYear = Math.round(dna.birthYear);
  }

  try {
    if (isCreate) {
      await setDoc(ref, sanitized);
    } else {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const updatePayload = { ...sanitized };
        delete updatePayload.uid;
        await updateDoc(ref, updatePayload);
      } else {
        await setDoc(ref, sanitized);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveApplication(uid: string, app: TrackedApplication, isCreate = false) {
  const docId = toValidFirestoreId(app.id);
  const path = `users/${uid}/applications/${docId}`;
  const ref = doc(db, 'users', uid, 'applications', docId);

  try {
    if (isCreate) {
      const safeSourceUrl = sanitizeHttpUrl(app.sourceUrl) ?? 'https://example.com';
      const payload: Record<string, unknown> = {
        uid,
        opportunityId: clampString(app.opportunityId, 160),
        title: clampString(app.title, 180),
        company: clampString(app.company, 120),
        source: clampString(app.source, 120),
        sourceUrl: safeSourceUrl,
        status: app.status,
        documentsUsed: clampStringList(app.documentsUsed, 10, 120),
        copilotApproved: Boolean(app.copilotApproved),
        matchScore: Math.max(0, Math.min(100, Math.round(app.matchScore))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (app.appliedDate) payload.appliedDate = clampString(app.appliedDate, 40);
      if (app.deadline) payload.deadline = clampString(app.deadline, 40);
      if (app.contact) payload.contact = clampString(app.contact, 160);
      if (app.nextAction) payload.nextAction = clampString(app.nextAction, 240);
      if (app.notes) payload.notes = clampString(app.notes, 4000);
      if (app.linkedCvVersionId) {
        payload.linkedCvVersionId = clampString(app.linkedCvVersionId, 128);
      }
      if (app.followUpDate) payload.followUpDate = clampString(app.followUpDate, 40);
      await setDoc(ref, payload);
    } else {
      const payload: Record<string, unknown> = {
        status: app.status,
        appliedDate: clampString(app.appliedDate, 40),
        deadline: clampString(app.deadline, 40),
        contact: clampString(app.contact, 160),
        documentsUsed: clampStringList(app.documentsUsed, 10, 120),
        nextAction: clampString(app.nextAction, 240),
        notes: clampString(app.notes, 4000),
        linkedCvVersionId: clampString(app.linkedCvVersionId, 128),
        followUpDate: clampString(app.followUpDate, 40),
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeApplication(uid: string, id: string) {
  const docId = toValidFirestoreId(id);
  const path = `users/${uid}/applications/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'applications', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCvVersion(uid: string, cv: CvVersion, isCreate = false) {
  const docId = toValidFirestoreId(cv.id);
  const path = `users/${uid}/cvVersions/${docId}`;
  const ref = doc(db, 'users', uid, 'cvVersions', docId);

  try {
    const base = {
      name: clampString(cv.name, 120),
      targetRole: clampString(cv.targetRole, 140),
      template: cv.template,
      summary: clampString(cv.summary, 1500),
      highlights: clampStringList(cv.highlights, 15, 400),
      selectedSkills: clampStringList(cv.selectedSkills, 40, 80),
      atsScore: Math.max(0, Math.min(100, Math.round(cv.atsScore))),
      atsNotes: clampStringList(cv.atsNotes, 15, 300),
      ...buildCvExtendedPayload(cv),
      updatedAt: serverTimestamp(),
    };
    if (isCreate) {
      await setDoc(ref, {
        ...base,
        uid,
        createdAt: serverTimestamp(),
      });
    } else {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, base);
      } else {
        await setDoc(ref, {
          ...base,
          uid,
          createdAt: serverTimestamp(),
        });
      }
    }
    deleteSidecarKey(CV_META_SIDECAR_KEY, `${uid}:${docId}`);
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeCvVersion(uid: string, id: string) {
  const docId = toValidFirestoreId(id);
  const path = `users/${uid}/cvVersions/${docId}`;
  deleteSidecarKey(CV_META_SIDECAR_KEY, `${uid}:${docId}`);
  try {
    await deleteDoc(doc(db, 'users', uid, 'cvVersions', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAlert(uid: string, alert: OpportunityAlert, isCreate = false) {
  const docId = toValidFirestoreId(alert.id);
  const path = `users/${uid}/alerts/${docId}`;
  const ref = doc(db, 'users', uid, 'alerts', docId);

  try {
    const base = {
      name: clampString(alert.name, 120),
      countries: clampStringList(alert.countries, 15, 80),
      industries: clampStringList(alert.industries, 15, 80),
      companies: clampStringList(alert.companies, 15, 100),
      roleTypes: alert.roleTypes.slice(0, 10),
      modalities: alert.modalities.slice(0, 5),
      paidOnly: Boolean(alert.paidOnly),
      deadlineWithinDays: Math.max(1, Math.min(365, Math.round(alert.deadlineWithinDays))),
      active: Boolean(alert.active),
      updatedAt: serverTimestamp(),
    };
    if (isCreate) {
      await setDoc(ref, { ...base, uid, createdAt: serverTimestamp() });
    } else {
      await updateDoc(ref, base);
    }
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeAlert(uid: string, id: string) {
  const docId = toValidFirestoreId(id);
  const path = `users/${uid}/alerts/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'alerts', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSkillPlan(uid: string, plan: SkillLearningPlan, isCreate = false) {
  const docId = toValidFirestoreId(plan.id);
  const path = `users/${uid}/skillPlans/${docId}`;
  const ref = doc(db, 'users', uid, 'skillPlans', docId);

  try {
    if (isCreate) {
      const payload: Record<string, unknown> = {
        uid,
        targetRole: clampString(plan.targetRole, 140),
        missingSkills: clampStringList(plan.missingSkills, 25, 80),
        recommendedProjects: clampStringList(plan.recommendedProjects, 10, 240),
        recommendedCertifications: clampStringList(plan.recommendedCertifications, 10, 160),
        tasks: plan.tasks.slice(0, 30),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (plan.opportunityId) payload.opportunityId = clampString(plan.opportunityId, 160);
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, {
        tasks: plan.tasks.slice(0, 30),
        missingSkills: clampStringList(plan.missingSkills, 25, 80),
        recommendedProjects: clampStringList(plan.recommendedProjects, 10, 240),
        recommendedCertifications: clampStringList(plan.recommendedCertifications, 10, 160),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isCreate ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function createInterviewSession(uid: string, session: InterviewPracticeSession) {
  const docId = toValidFirestoreId(session.id);
  const path = `users/${uid}/interviewSessions/${docId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'interviewSessions', docId), {
      uid,
      roleTitle: clampString(session.roleTitle, 160),
      company: clampString(session.company, 120),
      category: session.category,
      question: clampString(session.question, 1000),
      userAnswer: clampString(session.userAnswer, 5000),
      feedbackSummary: clampString(session.feedbackSummary, 2000),
      strengths: clampStringList(session.strengths, 10, 240),
      improvements: clampStringList(session.improvements, 10, 240),
      score: Math.max(0, Math.min(100, Math.round(session.score))),
      ...buildInterviewExtendedPayload(session),
      createdAt: serverTimestamp(),
    });
    deleteSidecarKey(INTERVIEW_SIDECAR_KEY, `${uid}:${docId}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}
