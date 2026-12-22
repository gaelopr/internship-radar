import React from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Bell,
  Briefcase,
  Compass,
  CreditCard,
  Dna,
  FileText,
  Kanban,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_CAREER_DNA,
  DEMO_SEED_ALERTS,
  DEMO_SEED_APPLICATIONS,
  DEMO_SEED_CV_VERSIONS,
  DEMO_SEED_SKILL_PLANS,
} from './data/seedProfile';
import { VERIFIED_PROGRAMS } from './data/verifiedPrograms';
import { FORTUNE_GLOBAL_500_OPPORTUNITIES } from './data/fortuneGlobal500';
import {
  auth,
  signInWithGoogle,
  signOutAccount,
} from './services/firebaseClient';
import {
  createInterviewSession,
  deleteAllUserCloudData,
  ensureUserWorkspace,
  removeAlert,
  removeApplication,
  removeCvVersion,
  saveAlert,
  saveApplication,
  saveCareerDna,
  saveCvVersion,
  saveSkillPlan,
  updateUserPreferences,
} from './services/radarStore';
import { fetchDiscoveredOpportunities } from './services/aiService';
import type {
  CareerDna,
  CvVersion,
  InterviewPracticeSession,
  Opportunity,
  OpportunityAlert,
  PlanTier,
  SkillLearningPlan,
  TrackedApplication,
} from './types/radar';
import type { SettingsTabId } from './components/SettingsLegalView';
import { calculateOpportunityMatch } from './utils/matchEngine';
import { isOpportunityExpired } from './utils/opportunityFilter';
import { buildAlertInbox } from './utils/alertInbox';
import { computePipelineAnalytics } from './utils/pipelineAnalytics';
import { detectNewOpportunityIds } from './utils/applicationKit';
import { isInternshipOpportunity } from './utils/specificJobsFeed';
import {
  buildWatchAlertId,
  getWatchedCompanies,
} from './utils/internshipMeta';
import { getInitialLanguage, t, type AppLanguage, type I18nKey } from './utils/i18n';
import { DashboardView } from './components/DashboardView';
import { CopilotModal } from './components/CopilotModal';
import { GuidedApplyDrawer } from './components/GuidedApplyDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PreRadarOnboarding } from './components/PreRadarOnboarding';
import { LocalMergeModal } from './components/LocalMergeModal';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  applyOnboardingSurveyToDna,
  buildOnboardingCvVersion,
  readLocalOnboardingDone,
  readLocalSavedProfile,
  writeLocalOnboardingDone,
  writeLocalSavedProfile,
  type OnboardingSurveyData,
} from './utils/onboarding';
import {
  detectNewWatchedCompanyRoles,
  readLocalCleanStartFlag,
  readSeenWatchedRoleIds,
  writeLocalCleanStartFlag,
  writeSeenWatchedRoleIds,
} from './utils/pwaAndDigest';

const DiscoveryView = React.lazy(() =>
  import('./components/DiscoveryView').then((m) => ({ default: m.DiscoveryView })),
);
const CareerDnaView = React.lazy(() =>
  import('./components/CareerDnaView').then((m) => ({ default: m.CareerDnaView })),
);
const CvBuilderView = React.lazy(() =>
  import('./components/CvBuilderView').then((m) => ({ default: m.CvBuilderView })),
);
const TrackerView = React.lazy(() =>
  import('./components/TrackerView').then((m) => ({ default: m.TrackerView })),
);
const SkillGapView = React.lazy(() =>
  import('./components/SkillGapView').then((m) => ({ default: m.SkillGapView })),
);
const InterviewPrepView = React.lazy(() =>
  import('./components/InterviewPrepView').then((m) => ({ default: m.InterviewPrepView })),
);
const AlertsAndPlansView = React.lazy(() =>
  import('./components/AlertsAndPlansView').then((m) => ({ default: m.AlertsAndPlansView })),
);
const CommunityHubView = React.lazy(() =>
  import('./components/CommunityHubView').then((m) => ({ default: m.CommunityHubView })),
);
const PlansBillingView = React.lazy(() =>
  import('./components/PlansBillingView').then((m) => ({ default: m.PlansBillingView })),
);
const SettingsLegalView = React.lazy(() =>
  import('./components/SettingsLegalView').then((m) => ({ default: m.SettingsLegalView })),
);

type TabId =
  | 'dashboard'
  | 'discovery'
  | 'tracker'
  | 'dna'
  | 'cv'
  | 'skills'
  | 'interview'
  | 'alerts'
  | 'community'
  | 'plans'
  | 'settings';

const NAV_ITEMS: Array<{
  id: TabId;
  labelKey: I18nKey;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', labelKey: 'navDashboard', icon: LayoutDashboard },
  { id: 'discovery', labelKey: 'navDiscovery', icon: Compass },
  { id: 'tracker', labelKey: 'navTracker', icon: Kanban },
  { id: 'dna', labelKey: 'navDna', icon: Dna },
  { id: 'cv', labelKey: 'navCv', icon: FileText },
  { id: 'skills', labelKey: 'navSkills', icon: TrendingUp },
  { id: 'interview', labelKey: 'navInterview', icon: MessageSquare },
  { id: 'alerts', labelKey: 'navAlerts', icon: Bell },
  { id: 'community', labelKey: 'navCommunity', icon: Users },
  { id: 'plans', labelKey: 'navPlans', icon: CreditCard },
  { id: 'settings', labelKey: 'navSettings', icon: Settings },
];

const ALERT_READ_STORAGE_KEY = 'ir_alert_read_v1';

export default function App() {
  const [activeTab, setActiveTab] = React.useState<TabId>(() => {
    if (typeof window === 'undefined') return 'dashboard';
    const path = window.location.pathname.replace(/\/+$/, '');
    const params = new URLSearchParams(window.location.search);
    const qTab = params.get('tab');
    const validTabs = new Set<string>([
      'dashboard', 'discovery', 'tracker', 'dna', 'cv',
      'skills', 'interview', 'alerts', 'community', 'plans', 'settings',
    ]);
    if (qTab && validTabs.has(qTab)) return qTab as TabId;
    if (path === '/pricing') return 'plans';
    if (path === '/privacy' || path === '/terms') return 'settings';
    if (path.startsWith('/companies/') || path.startsWith('/internships/')) return 'discovery';
    return 'dashboard';
  });
  const [settingsSubTab, setSettingsSubTab] = React.useState<SettingsTabId>(() => {
    if (typeof window === 'undefined') return 'account';
    const path = window.location.pathname.replace(/\/+$/, '');
    if (path === '/privacy') return 'privacy';
    if (path === '/terms') return 'terms';
    return 'account';
  });
  const [userPlan, setUserPlan] = React.useState<PlanTier>('free');
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = React.useState(false);
  const [theme, setTheme] = React.useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      return window.localStorage.getItem('ir_theme') === 'dark' ? 'dark' : 'light';
    }
    return 'light';
  });
  const [language, setLanguage] = React.useState<AppLanguage>(() => getInitialLanguage());
  const [initialCvId, setInitialCvId] = React.useState<string | null>(null);
  const [readAlertIds, setReadAlertIds] = React.useState<Set<string>>(() => {
    if (typeof window === 'undefined') return new Set();
    try {
      const raw = window.localStorage.getItem(ALERT_READ_STORAGE_KEY);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw) as unknown;
      return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
    } catch {
      return new Set();
    }
  });

  // Auth & Workspace State
  const [authReady, setAuthReady] = React.useState(false);
  const [user, setUser] = React.useState<User | null>(null);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [weeklyGoalTarget, setWeeklyGoalTarget] = React.useState(() => {
    const saved = readLocalSavedProfile();
    return saved?.weeklyGoalTarget || 5;
  });
  const [onboardingCompleted, setOnboardingCompleted] = React.useState(() =>
    readLocalOnboardingDone(),
  );
  const [showWelcomeGate, setShowWelcomeGate] = React.useState(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const path = window.location.pathname.replace(/\/+$/, '');
      if (
        params.get('autostart') === '1' ||
        params.get('tab') ||
        path === '/pricing' ||
        path === '/privacy' ||
        path === '/terms' ||
        path.startsWith('/companies/') ||
        path.startsWith('/internships/')
      ) {
        return false;
      }
    }
    return !readLocalOnboardingDone();
  });
  const [onboardingMode, setOnboardingMode] = React.useState(false);
  const [pendingMerge, setPendingMerge] = React.useState<{
    localDna: CareerDna;
    localGoal: number;
  } | null>(null);
  const [mergingLocal, setMergingLocal] = React.useState(false);
  const [seenWatchedIds, setSeenWatchedIds] = React.useState<Set<string>>(() =>
    readSeenWatchedRoleIds(),
  );

  // Core Entities (Start clean if user finished onboarding without samples; load saved local profile)
  const [dna, setDna] = React.useState<CareerDna>(() => {
    const saved = readLocalSavedProfile();
    return saved?.dna || DEFAULT_CAREER_DNA;
  });
  const [applications, setApplications] = React.useState<TrackedApplication[]>(() =>
    readLocalCleanStartFlag() ? [] : DEMO_SEED_APPLICATIONS,
  );
  const [cvVersions, setCvVersions] = React.useState<CvVersion[]>(() =>
    readLocalCleanStartFlag() ? [] : DEMO_SEED_CV_VERSIONS,
  );
  const [alerts, setAlerts] = React.useState<OpportunityAlert[]>(() =>
    readLocalCleanStartFlag() ? [] : DEMO_SEED_ALERTS,
  );
  const [skillPlans, setSkillPlans] = React.useState<SkillLearningPlan[]>(() =>
    readLocalCleanStartFlag() ? [] : DEMO_SEED_SKILL_PLANS,
  );
  const [interviews, setInterviews] = React.useState<InterviewPracticeSession[]>([]);

  // Live Opportunities Discovery Feed
  const [opportunities, setOpportunities] = React.useState<Opportunity[]>(() =>
    [...VERIFIED_PROGRAMS, ...FORTUNE_GLOBAL_500_OPPORTUNITIES].filter(
      (o) => !isOpportunityExpired(o),
    ),
  );
  const [sourcesChecked, setSourcesChecked] = React.useState<string[]>([
    'Official Program Portals',
    'Fortune Global 500',
  ]);
  const [feedLoading, setFeedLoading] = React.useState(false);
  const [liveFeedReady, setLiveFeedReady] = React.useState(false);
  const [feedError, setFeedError] = React.useState<string | null>(null);
  const [lastFeedUpdatedAt, setLastFeedUpdatedAt] = React.useState<string | null>(null);
  const [newJobsCount, setNewJobsCount] = React.useState(0);
  const [initialDiscoveryQuery, setInitialDiscoveryQuery] = React.useState(() => {
    if (typeof window === 'undefined') return '';
    const path = window.location.pathname.replace(/\/+$/, '');
    if (path.startsWith('/companies/')) {
      return path.slice('/companies/'.length).replace(/-/g, ' ');
    }
    return '';
  });
  const liveSeededRef = React.useRef(false);
  const lastFetchedMsRef = React.useRef(0);
  const knownOpportunityIdsRef = React.useRef<Set<string>>(new Set());
  const [selectedOpportunity, setSelectedOpportunity] =
    React.useState<Opportunity | null>(null);
  const [copilotOpportunity, setCopilotOpportunity] =
    React.useState<Opportunity | null>(null);
  const [guidedApplyOpportunity, setGuidedApplyOpportunity] =
    React.useState<Opportunity | null>(null);

  // Sync dark mode class on <html>
  React.useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem('ir_theme', theme);
  }, [theme]);

  React.useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab, showWelcomeGate]);

  React.useEffect(() => {
    if (showWelcomeGate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showWelcomeGate]);

  // Load Opportunities Feed + keep automatically refreshed
  const refreshOpportunities = React.useCallback(
    async (forceRefresh = false, silent = false) => {
      if (!silent) setFeedLoading(true);
      setFeedError(null);
      try {
        const res = await fetchDiscoveredOpportunities(forceRefresh);
        const activeOnly = res.opportunities.filter((o) => !isOpportunityExpired(o));
        if (liveSeededRef.current) {
          const added = detectNewOpportunityIds(knownOpportunityIdsRef.current, activeOnly);
          if (added.length > 0) {
            setNewJobsCount((prev) => prev + added.length);
          }
        }
        knownOpportunityIdsRef.current = new Set(activeOnly.map((o) => o.id));
        liveSeededRef.current = true;
        setLiveFeedReady(true);
        lastFetchedMsRef.current = Date.now();
        setOpportunities(activeOnly);
        setSourcesChecked(res.sourcesChecked);
        setLastFeedUpdatedAt(res.lastUpdatedAt || new Date().toISOString());
      } catch (err) {
        if (!silent) {
          setFeedError(err instanceof Error ? err.message : 'Error cargando fuentes.');
        }
      } finally {
        if (!silent) setFeedLoading(false);
      }
    },
    [],
  );

  React.useEffect(() => {
    void refreshOpportunities(false, false);

    const AUTO_POLL_MS = 10 * 60 * 1000;
    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshOpportunities(false, true);
      }
    }, AUTO_POLL_MS);

    const handleVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedMsRef.current > AUTO_POLL_MS
      ) {
        void refreshOpportunities(false, true);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refreshOpportunities]);

  // Auth State & Firestore Sync
  React.useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser) {
        try {
          const localSaved = readLocalSavedProfile();
          const workspace = await ensureUserWorkspace({
            uid: currentUser.uid,
            email: currentUser.email || '',
            displayName: currentUser.displayName || 'Estudiante',
            skipDemoSeed: readLocalCleanStartFlag() || Boolean(localSaved),
          });
          setTheme(workspace.account.theme);
          setLanguage(workspace.account.language);
          setUserPlan(workspace.account.plan || 'free');
          window.localStorage.setItem('ir_lang', workspace.account.language);
          setWeeklyGoalTarget(workspace.account.weeklyGoalTarget);
          setOnboardingCompleted(workspace.account.onboardingCompleted);
          if (workspace.account.onboardingCompleted) {
            setShowWelcomeGate(false);
            writeLocalOnboardingDone(true);
          }
          setDna(workspace.dna);
          setApplications(workspace.applications);
          setCvVersions(workspace.cvVersions);
          setAlerts(workspace.alerts);
          setSkillPlans(workspace.skillPlans);
          setInterviews(workspace.interviews);

          // Prompt to merge local onboarding profile if it differs from cloud account
          if (
            localSaved?.dna &&
            localSaved.dna.fullName &&
            localSaved.dna.fullName !== workspace.dna.fullName &&
            localSaved.dna.uid !== currentUser.uid
          ) {
            setPendingMerge({
              localDna: localSaved.dna,
              localGoal: localSaved.weeklyGoalTarget ?? 5,
            });
          }
        } catch (err) {
          setAuthError(
            err instanceof Error
              ? err.message
              : 'No se pudo cargar tu espacio de Firestore.',
          );
        }
      }
    });
    return unsub;
  }, []);

  async function handleSignIn() {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('unauthorized-domain')) {
        setAuthError(
          language === 'en'
            ? 'This local domain is not authorized for Google Sign-In; use the published app URL or add the domain in Firebase Authentication. You can keep using every tool in local mode.'
            : 'Este dominio local no está autorizado para Google Sign-In; usa la URL publicada de la app o añade el dominio en Firebase Authentication. Puedes continuar usando todas las herramientas en modo local.',
        );
      } else {
        setAuthError(
          msg ||
            (language === 'en'
              ? 'Could not sign in with Google.'
              : 'Error al iniciar sesión con Google.'),
        );
      }
    }
  }

  async function handleSignOut() {
    await signOutAccount();
    const saved = readLocalSavedProfile();
    setDna(saved?.dna || DEFAULT_CAREER_DNA);
    setWeeklyGoalTarget(saved?.weeklyGoalTarget || 5);
    setApplications(DEMO_SEED_APPLICATIONS);
    setCvVersions(DEMO_SEED_CV_VERSIONS);
    setAlerts(DEMO_SEED_ALERTS);
    setSkillPlans(DEMO_SEED_SKILL_PLANS);
    setInterviews([]);
    setUserPlan('free');
    setShowWelcomeGate(true);
  }

  async function handleDeleteAllAccountData() {
    if (user) {
      await deleteAllUserCloudData(user.uid);
      await signOutAccount();
    }
    if (typeof window !== 'undefined') {
      const keys = Object.keys(window.localStorage).filter((k) => k.startsWith('ir_'));
      for (const k of keys) window.localStorage.removeItem(k);
    }
    setDna(DEFAULT_CAREER_DNA);
    setApplications([]);
    setCvVersions([]);
    setAlerts([]);
    setSkillPlans([]);
    setInterviews([]);
    setUserPlan('free');
    setWeeklyGoalTarget(5);
    setOnboardingCompleted(false);
    setActiveTab('dashboard');
    setShowWelcomeGate(true);
  }

  function handleToggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      void updateUserPreferences(user.uid, { theme: next });
    }
  }

  function handleChangeLanguage(next: AppLanguage) {
    setLanguage(next);
    window.localStorage.setItem('ir_lang', next);
    if (user) {
      void updateUserPreferences(user.uid, { language: next });
    }
  }

  function handleMarkAlertsRead(ids: string[]) {
    setReadAlertIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      try {
        window.localStorage.setItem(
          ALERT_READ_STORAGE_KEY,
          JSON.stringify(Array.from(next).slice(-300)),
        );
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }

  async function handleSaveDna(updated: CareerDna, completeOnboarding = false) {
    const nextDna = user ? { ...updated, uid: user.uid } : updated;
    setDna(nextDna);
    if (!user) {
      writeLocalSavedProfile(nextDna, weeklyGoalTarget);
    }
    if (completeOnboarding) {
      setOnboardingCompleted(true);
      setOnboardingMode(false);
      setShowWelcomeGate(false);
      writeLocalOnboardingDone(true);
    }
    if (user) {
      await saveCareerDna(user.uid, nextDna, false);
      if (completeOnboarding) {
        await updateUserPreferences(user.uid, { onboardingCompleted: true });
      }
    }
  }

  async function handleCompleteOnboardingSurvey(survey: OnboardingSurveyData) {
    const targetUid = user?.uid || dna.uid || 'local-user';
    const updatedDna = applyOnboardingSurveyToDna(dna, survey, targetUid);
    const nextGoal = survey.weeklyGoalTarget || 5;
    setDna(updatedDna);
    setWeeklyGoalTarget(nextGoal);
    setOnboardingCompleted(true);
    setOnboardingMode(false);
    setShowWelcomeGate(false);
    setActiveTab('dashboard');
    writeLocalOnboardingDone(true);
    writeLocalSavedProfile(updatedDna, nextGoal);

    // Start brand-new local users clean with optional sample cards toggle
    if (!user) {
      writeLocalCleanStartFlag(true);
      setApplications([]);
      setAlerts([]);
      setSkillPlans([]);
      const importedCvLocal = buildOnboardingCvVersion(updatedDna, survey, targetUid);
      setCvVersions(importedCvLocal ? [importedCvLocal] : []);
      return;
    }

    await saveCareerDna(user.uid, updatedDna, false);
    await updateUserPreferences(user.uid, {
      displayName: updatedDna.fullName,
      weeklyGoalTarget: nextGoal,
      onboardingCompleted: true,
      language,
      theme,
    });

    const importedCv = buildOnboardingCvVersion(updatedDna, survey, targetUid);
    if (importedCv) {
      setCvVersions((prev) => [importedCv, ...prev]);
      await saveCvVersion(user.uid, importedCv, true);
    }
  }

  async function handleConfirmMergeLocal() {
    if (!user || !pendingMerge) return;
    setMergingLocal(true);
    try {
      const mergedDna: CareerDna = { ...pendingMerge.localDna, uid: user.uid };
      await saveCareerDna(user.uid, mergedDna, false);
      await updateUserPreferences(user.uid, {
        displayName: mergedDna.fullName,
        weeklyGoalTarget: pendingMerge.localGoal,
        onboardingCompleted: true,
      });
      setDna(mergedDna);
      setWeeklyGoalTarget(pendingMerge.localGoal);
      setOnboardingCompleted(true);
      setShowWelcomeGate(false);
      writeLocalSavedProfile(mergedDna, pendingMerge.localGoal);
      setPendingMerge(null);
    } finally {
      setMergingLocal(false);
    }
  }

  async function handleLoadSampleWorkspace() {
    writeLocalCleanStartFlag(false);
    const targetUid = user?.uid || dna.uid || 'local-user';
    const sampleApps = DEMO_SEED_APPLICATIONS.map((a) => ({ ...a, uid: targetUid }));
    const sampleAlerts = DEMO_SEED_ALERTS.map((a) => ({ ...a, uid: targetUid }));
    const samplePlans = DEMO_SEED_SKILL_PLANS.map((p) => ({ ...p, uid: targetUid }));
    const sampleCvs = DEMO_SEED_CV_VERSIONS.map((c) => ({ ...c, uid: targetUid }));
    setApplications(sampleApps);
    setAlerts((prev) => (prev.length ? prev : sampleAlerts));
    setSkillPlans((prev) => (prev.length ? prev : samplePlans));
    setCvVersions((prev) => (prev.length ? prev : sampleCvs));
    if (user) {
      for (const appItem of sampleApps) {
        await saveApplication(user.uid, appItem, true);
      }
      if (alerts.length === 0) {
        for (const al of sampleAlerts) await saveAlert(user.uid, al, true);
      }
    }
  }

  function handleSkipWelcomeToApp() {
    setShowWelcomeGate(false);
    writeLocalOnboardingDone(true);
  }

  async function handleSaveApplication(app: TrackedApplication, isCreate: boolean) {
    const record = user ? { ...app, uid: user.uid } : app;
    setApplications((prev) => {
      const exists = prev.some((x) => x.id === record.id);
      return exists
        ? prev.map((x) => (x.id === record.id ? record : x))
        : [record, ...prev];
    });
    if (user) {
      await saveApplication(user.uid, record, isCreate);
    }
  }

  async function handleDeleteApplication(id: string) {
    setApplications((prev) => prev.filter((x) => x.id !== id));
    if (user) {
      await removeApplication(user.uid, id);
    }
  }

  async function handleSaveToTrackerFromOpportunity(
    opp: Opportunity,
    matchScore: number,
  ) {
    if (applications.some((a) => a.opportunityId === opp.id)) return;
    const item: TrackedApplication = {
      id: `app_${opp.id}_${Date.now()}`,
      uid: user?.uid || dna.uid,
      opportunityId: opp.id,
      title: opp.title,
      company: opp.company,
      source: opp.source,
      sourceUrl: opp.sourceUrl,
      status: 'Saved',
      deadline: opp.deadline ?? undefined,
      documentsUsed: [],
      nextAction: 'Revisar elegibilidad y preparar documentos con Copilot',
      notes: '',
      copilotApproved: false,
      matchScore,
    };
    await handleSaveApplication(item, true);
  }

  async function handleApproveCopilotSave(params: {
    opportunity: Opportunity;
    matchScore: number;
    documentsUsed: string[];
    notes: string;
  }) {
    const existing = applications.find(
      (a) => a.opportunityId === params.opportunity.id,
    );
    if (existing) {
      await handleSaveApplication(
        {
          ...existing,
          status: 'Ready to apply',
          documentsUsed: params.documentsUsed,
          notes: params.notes,
          copilotApproved: true,
          nextAction: 'Abrir enlace oficial y enviar solicitud revisada',
        },
        false,
      );
    } else {
      await handleSaveApplication(
        {
          id: `app_${params.opportunity.id}_${Date.now()}`,
          uid: user?.uid || dna.uid,
          opportunityId: params.opportunity.id,
          title: params.opportunity.title,
          company: params.opportunity.company,
          source: params.opportunity.source,
          sourceUrl: params.opportunity.sourceUrl,
          status: 'Ready to apply',
          deadline: params.opportunity.deadline ?? undefined,
          documentsUsed: params.documentsUsed,
          nextAction: 'Abrir enlace oficial y enviar solicitud revisada',
          notes: params.notes,
          copilotApproved: true,
          matchScore: params.matchScore,
        },
        true,
      );
    }
    setActiveTab('tracker');
  }

  async function handleSaveCvVersion(cv: CvVersion, isCreate: boolean) {
    const record = user ? { ...cv, uid: user.uid } : cv;
    setCvVersions((prev) => {
      const exists = prev.some((v) => v.id === record.id);
      return exists
        ? prev.map((v) => (v.id === record.id ? record : v))
        : [record, ...prev];
    });
    if (user) {
      await saveCvVersion(user.uid, record, isCreate);
    }
  }

  async function handleDeleteCvVersion(id: string) {
    setCvVersions((prev) => prev.filter((v) => v.id !== id));
    if (user) {
      await removeCvVersion(user.uid, id);
    }
  }

  async function handleSaveAlert(alert: OpportunityAlert, isCreate: boolean) {
    const record = user ? { ...alert, uid: user.uid } : alert;
    setAlerts((prev) => {
      const exists = prev.some((a) => a.id === record.id);
      return exists
        ? prev.map((a) => (a.id === record.id ? record : a))
        : [record, ...prev];
    });
    if (user) {
      await saveAlert(user.uid, record, isCreate);
    }
  }

  async function handleDeleteAlert(id: string) {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    if (user) {
      await removeAlert(user.uid, id);
    }
  }

  async function handleToggleWatchCompany(rawCompany: string) {
    const company = rawCompany.trim();
    if (!company) return;
    const watchId = buildWatchAlertId(company);
    const existing = alerts.find((a) => a.id === watchId);
    if (existing) {
      await handleDeleteAlert(watchId);
      return;
    }
    const newAlert: OpportunityAlert = {
      id: watchId,
      uid: user?.uid || dna.uid,
      name: `${language === 'en' ? 'Watch' : 'Seguir'}: ${company}`,
      countries: [],
      industries: [],
      companies: [company],
      roleTypes: [],
      modalities: [],
      paidOnly: false,
      deadlineWithinDays: 180,
      active: true,
    };
    await handleSaveAlert(newAlert, true);
  }

  async function handleSaveSkillPlan(planItem: SkillLearningPlan, isCreate: boolean) {
    const record = user ? { ...planItem, uid: user.uid } : planItem;
    setSkillPlans((prev) => {
      const exists = prev.some((p) => p.id === record.id);
      return exists
        ? prev.map((p) => (p.id === record.id ? record : p))
        : [record, ...prev];
    });
    if (user) {
      await saveSkillPlan(user.uid, record, isCreate);
    }
  }

  async function handleSaveInterviewSession(session: InterviewPracticeSession) {
    const record = user ? { ...session, uid: user.uid } : session;
    setInterviews((prev) => [record, ...prev]);
    if (user) {
      await createInterviewSession(user.uid, record);
    }
  }

  function handleUpdateWeeklyGoal(target: number) {
    setWeeklyGoalTarget(target);
    if (user) {
      void updateUserPreferences(user.uid, { weeklyGoalTarget: target });
    }
  }

  const savedOpportunityIds = React.useMemo(
    () => new Set(applications.map((a) => a.opportunityId)),
    [applications],
  );

  const pipelineAnalytics = React.useMemo(
    () => computePipelineAnalytics(applications),
    [applications],
  );

  const inboxItems = React.useMemo(
    () =>
      buildAlertInbox({
        alerts,
        opportunities: opportunities.filter((o) => isInternshipOpportunity(o)),
        applications,
        readIds: readAlertIds,
      }),
    [alerts, opportunities, applications, readAlertIds],
  );

  const watchedCompanies = React.useMemo(
    () => getWatchedCompanies(alerts),
    [alerts],
  );

  const newWatchedRoles = React.useMemo(
    () =>
      detectNewWatchedCompanyRoles({
        opportunities,
        watchedCompanies,
        seenIds: seenWatchedIds,
      }),
    [opportunities, watchedCompanies, seenWatchedIds],
  );

  function handleAcknowledgeNewWatched() {
    const merged = Array.from(
      new Set([...Array.from(seenWatchedIds), ...newWatchedRoles.map((r) => r.id)]),
    );
    setSeenWatchedIds(new Set(merged));
    writeSeenWatchedRoleIds(merged);
  }

  const unreadAlertCount = React.useMemo(
    () => inboxItems.filter((item) => !item.read).length + (newWatchedRoles.length > 0 ? 1 : 0),
    [inboxItems, newWatchedRoles.length],
  );

  const liveWelcomeStats = React.useMemo(() => {
    const activeInternships = opportunities.filter((o) => isInternshipOpportunity(o));
    const companies = new Set<string>();
    const countries = new Set<string>();
    for (const opp of activeInternships) {
      if (opp.company) companies.add(opp.company.toLowerCase());
      if (opp.country) countries.add(opp.country);
    }
    return {
      activeRoles: activeInternships.length,
      companies: companies.size,
      countries: countries.size,
    };
  }, [opportunities]);

  const activeNavItem = NAV_ITEMS.find((item) => item.id === activeTab);
  const activeNavLabel = activeNavItem ? t(language, activeNavItem.labelKey) : 'Dashboard';

  if (showWelcomeGate) {
    return (
      <ErrorBoundary>
        <PreRadarOnboarding
          language={language}
          theme={theme}
          user={user}
          authReady={authReady}
          authError={authError}
          dna={dna}
          weeklyGoalTarget={weeklyGoalTarget}
          liveStats={liveWelcomeStats}
          onToggleTheme={handleToggleTheme}
          onChangeLanguage={handleChangeLanguage}
          onSignInGoogle={handleSignIn}
          onDismissAuthError={() => setAuthError(null)}
          onCompleteSurvey={handleCompleteOnboardingSurvey}
          onSkipToApp={handleSkipWelcomeToApp}
        />
      </ErrorBoundary>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-slate-200 dark:border-slate-800">
          <Briefcase className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
            Internship Radar
          </span>
        </div>

        <nav aria-label={t(language, 'navAria')} className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const label = t(language, item.labelKey);
            const showAlertCount = item.id === 'alerts' && unreadAlertCount > 0;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setOnboardingMode(false);
                  setActiveTab(item.id);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{label}</span>
                </span>
                {showAlertCount && (
                  <span
                    className={`font-mono text-[11px] font-semibold tabular-nums ${
                      active
                        ? 'text-blue-200 dark:text-blue-700'
                        : 'text-blue-600 dark:text-blue-400'
                    }`}
                  >
                    {unreadAlertCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Workspace Controls */}
        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 text-xs">
          <button
            type="button"
            onClick={handleToggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <span>{theme === 'dark' ? t(language, 'themeLight') : t(language, 'themeDark')}</span>
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-500" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowWelcomeGate(true)}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <span>{t(language, 'welcomeReopenSetup')}</span>
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          </button>

          <PWAInstallButton language={language} />

          <div className="flex items-center gap-3 pt-1">
            <img
              src={
                user?.photoURL ||
                '/src/assets/images/avatar_student_profile_1797313798491.jpg'
              }
              alt={dna.fullName}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {user?.displayName || dna.fullName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {user ? t(language, 'cloudSynced') : t(language, 'localMode')}
              </p>
            </div>
          </div>

          {authReady &&
            (user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t(language, 'signOut')}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700"
              >
                <LogIn className="w-3.5 h-3.5" />
                {t(language, 'signInGoogle')}
              </button>
            ))}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display font-bold text-slate-900 dark:text-slate-50">
                Internship Radar
              </span>
              <button
                type="button"
                aria-label={t(language, 'closeMenu')}
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const label = t(language, item.labelKey);
                const showAlertCount = item.id === 'alerts' && unreadAlertCount > 0;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setOnboardingMode(false);
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      active
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </span>
                    {showAlertCount && (
                      <span className="font-mono text-xs tabular-nums">{unreadAlertCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
              <button
                type="button"
                onClick={handleToggleTheme}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <span>{theme === 'dark' ? t(language, 'themeLight') : t(language, 'themeDark')}</span>
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setShowWelcomeGate(true);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
              >
                <span>{t(language, 'welcomeReopenSetup')}</span>
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  {t(language, 'signOut')}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="w-full py-2 rounded-lg font-semibold bg-blue-600 text-white"
                >
                  {t(language, 'signInGoogle')}
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Bar Contract (single row, clean breadcrumb + ES/EN toggle + 1 primary CTA) */}
        <header className="h-14 sm:h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label={t(language, 'openMenu')}
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500 whitespace-nowrap">
                Internship Radar
              </span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                {activeNavLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              aria-label={language === 'en' ? 'Quick search (Ctrl+K)' : 'Búsqueda rápida (Ctrl+K)'}
              className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>{language === 'en' ? 'Search' : 'Buscar'}</span>
              <kbd className="font-mono text-[10px] text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700 rounded px-1">
                ⌘K
              </kbd>
            </button>
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-0.5 text-[11px] font-semibold"
            >
              <button
                type="button"
                aria-pressed={language === 'es'}
                onClick={() => handleChangeLanguage('es')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  language === 'es'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                ES
              </button>
              <button
                type="button"
                aria-pressed={language === 'en'}
                onClick={() => handleChangeLanguage('en')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  language === 'en'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                EN
              </button>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab(activeTab === 'discovery' ? 'dna' : 'discovery')}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap shrink-0"
            >
              {activeTab === 'discovery' ? t(language, 'headerMyProfile') : t(language, 'headerExplore')}
            </button>
          </div>
        </header>

        <main
          className={`flex-1 p-4 sm:p-8 w-full mx-auto ${
            activeTab === 'cv' ? 'max-w-[1520px]' : 'max-w-[1280px]'
          }`}
        >
          <ErrorBoundary>
          {authError && (
            <div className="mb-6 rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-3">
              <span>{authError}</span>
              <button
                type="button"
                aria-label="Cerrar aviso"
                onClick={() => setAuthError(null)}
                className="p-1 rounded hover:bg-amber-100 dark:hover:bg-amber-900/40 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <React.Suspense
            fallback={
              <div className="py-16 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                {language === 'en' ? 'Loading view…' : 'Cargando vista…'}
              </div>
            }
          >
          {activeTab === 'dashboard' && (
            <DashboardView
              dna={dna}
              opportunities={opportunities}
              applications={applications}
              cvVersions={cvVersions}
              skillPlans={skillPlans}
              interviews={interviews}
              weeklyGoalTarget={weeklyGoalTarget}
              onboardingCompleted={onboardingCompleted}
              language={language}
              overdueFollowUps={pipelineAnalytics.overdueFollowUps}
              feedLoading={feedLoading}
              liveFeedReady={liveFeedReady}
              watchedCompanies={watchedCompanies}
              seenWatchedIds={seenWatchedIds}
              onUpdateWeeklyGoal={handleUpdateWeeklyGoal}
              onNavigate={(tab) => setActiveTab(tab as TabId)}
              onInspectOpportunity={(opp) => {
                setSelectedOpportunity(opp);
                setActiveTab('discovery');
              }}
              onSaveOpportunityToPipeline={handleSaveToTrackerFromOpportunity}
              onOpenDiscoveryForCompany={(company) => {
                setInitialDiscoveryQuery(company);
                setActiveTab('discovery');
              }}
              onLoadSampleWorkspace={() => void handleLoadSampleWorkspace()}
              onStartOnboarding={() => {
                setOnboardingMode(true);
                setActiveTab('dna');
              }}
            />
          )}

          {activeTab === 'discovery' && (
            <DiscoveryView
              dna={dna}
              opportunities={opportunities}
              sourcesChecked={sourcesChecked}
              loading={feedLoading}
              error={feedError}
              savedOpportunityIds={savedOpportunityIds}
              selectedOpportunity={selectedOpportunity}
              language={language}
              lastUpdatedAt={lastFeedUpdatedAt}
              newJobsCount={newJobsCount}
              watchedCompanies={watchedCompanies}
              initialQuery={initialDiscoveryQuery}
              onClearInitialQuery={() => setInitialDiscoveryQuery('')}
              onToggleWatchCompany={(company) => void handleToggleWatchCompany(company)}
              onDismissNewJobs={() => setNewJobsCount(0)}
              onSelectOpportunity={setSelectedOpportunity}
              onRefreshFeed={() => {
                setNewJobsCount(0);
                void refreshOpportunities(true, false);
              }}
              onSaveToTracker={(opp, score) =>
                void handleSaveToTrackerFromOpportunity(opp, score)
              }
              onOpenCopilot={(opp) => setCopilotOpportunity(opp)}
              onOpenGuidedApply={(opp) => setGuidedApplyOpportunity(opp)}
              onOptimizeCvForOpportunity={(opp) => {
                setSelectedOpportunity(opp);
                setActiveTab('cv');
              }}
              onPracticeInterviewForOpportunity={(opp) => {
                setSelectedOpportunity(opp);
                setActiveTab('interview');
              }}
            />
          )}

          {activeTab === 'tracker' && (
            <TrackerView
              uid={user?.uid || dna.uid}
              applications={applications}
              cvVersions={cvVersions}
              candidateName={dna.fullName}
              candidateHeadline={dna.headline}
              candidateSkills={dna.skills}
              language={language}
              onSaveApplication={handleSaveApplication}
              onDeleteApplication={handleDeleteApplication}
              onLoadSampleWorkspace={() => void handleLoadSampleWorkspace()}
              onOpenCvVersion={(cvId) => {
                setInitialCvId(cvId);
                setActiveTab('cv');
              }}
              onOpenGuidedApply={(app) => {
                const matched = opportunities.find((o) => o.id === app.opportunityId);
                if (matched) {
                  setGuidedApplyOpportunity(matched);
                  return;
                }
                setGuidedApplyOpportunity({
                  id: app.opportunityId,
                  title: app.title,
                  company: app.company,
                  category: 'internship',
                  country: dna.residenceCountry || 'Global',
                  modality: 'remote',
                  compensationType: 'unspecified',
                  compensationText: '',
                  educationLevel: 'any',
                  area: dna.targetAreas[0] || 'Software Engineering',
                  minExperienceYears: 0,
                  internationalEligible: 'unknown',
                  sponsorship: 'unknown',
                  languages: ['English'],
                  duration: '',
                  minAge: null,
                  requiredSkills: [],
                  preferredSkills: [],
                  specificRequirements: [],
                  description: app.notes || '',
                  source: app.source,
                  sourceUrl: app.sourceUrl,
                  publishedAt: null,
                  verifiedAt: new Date().toISOString().slice(0, 10),
                  deadline: app.deadline || null,
                  availabilityStatus: 'active',
                });
              }}
              onOptimizeCvFromApp={(app) => {
                const matched = opportunities.find((o) => o.id === app.opportunityId) ?? null;
                setSelectedOpportunity(matched);
                setActiveTab('cv');
              }}
              onPracticeInterviewFromApp={(app) => {
                const matched = opportunities.find((o) => o.id === app.opportunityId) ?? null;
                setSelectedOpportunity(matched);
                setActiveTab('interview');
              }}
            />
          )}

          {activeTab === 'dna' && (
            <CareerDnaView
              dna={dna}
              opportunities={opportunities}
              onboardingMode={onboardingMode}
              language={language}
              onSaveDna={handleSaveDna}
              onExitOnboardingToCv={() => {
                setOnboardingMode(false);
                setActiveTab('cv');
              }}
            />
          )}

          {activeTab === 'cv' && (
            <CvBuilderView
              dna={dna}
              cvVersions={cvVersions}
              opportunities={opportunities}
              selectedOpportunity={selectedOpportunity}
              onSelectOpportunity={setSelectedOpportunity}
              language={language}
              initialSelectedCvId={initialCvId}
              onClearInitialCvId={() => setInitialCvId(null)}
              onSaveCvVersion={handleSaveCvVersion}
              onDeleteCvVersion={handleDeleteCvVersion}
              onUpdateDna={handleSaveDna}
            />
          )}

          {activeTab === 'skills' && (
            <SkillGapView
              dna={dna}
              opportunities={opportunities}
              skillPlans={skillPlans}
              language={language}
              onSaveSkillPlan={handleSaveSkillPlan}
              onNavigateToCv={(opp) => {
                if (opp) setSelectedOpportunity(opp);
                setActiveTab('cv');
              }}
              onNavigateToInterview={(_roleTitle, opp) => {
                if (opp) setSelectedOpportunity(opp);
                setActiveTab('interview');
              }}
            />
          )}

          {activeTab === 'interview' && (
            <InterviewPrepView
              dna={dna}
              sessions={interviews}
              opportunities={opportunities}
              applications={applications}
              selectedOpportunity={selectedOpportunity}
              onSelectOpportunity={setSelectedOpportunity}
              language={language}
              onSaveSession={handleSaveInterviewSession}
            />
          )}

          {activeTab === 'alerts' && (
            <AlertsAndPlansView
              uid={user?.uid || dna.uid}
              alerts={alerts}
              opportunities={opportunities}
              applications={applications}
              inboxItems={inboxItems}
              savedOpportunityIds={savedOpportunityIds}
              watchedCompanies={watchedCompanies}
              newWatchedRoles={newWatchedRoles}
              language={language}
              onMarkInboxRead={handleMarkAlertsRead}
              onSaveAlert={handleSaveAlert}
              onDeleteAlert={handleDeleteAlert}
              onToggleWatchCompany={handleToggleWatchCompany}
              onAcknowledgeNewWatched={handleAcknowledgeNewWatched}
              onInspectOpportunity={(opp) => {
                setSelectedOpportunity(opp);
                setActiveTab('discovery');
              }}
              onSaveOpportunityToPipeline={(opp) =>
                void handleSaveToTrackerFromOpportunity(
                  opp,
                  calculateOpportunityMatch(dna, opp).score,
                )
              }
              onTailorCvForOpportunity={(opp) => {
                setSelectedOpportunity(opp);
                setActiveTab('cv');
              }}
              onOpenSettings={() => {
                setSettingsSubTab('account');
                setActiveTab('settings');
              }}
              onOpenPlans={() => setActiveTab('plans')}
            />
          )}

          {activeTab === 'community' && (
            <CommunityHubView
              isSignedIn={Boolean(user)}
              language={language}
              applications={applications}
              cvVersions={cvVersions}
              interviews={interviews}
              onOpenPlans={() => setActiveTab('plans')}
            />
          )}

          {activeTab === 'plans' && (
            <PlansBillingView
              currentPlan={userPlan}
              isSignedIn={Boolean(user)}
              userEmail={user?.email || dna.contact?.email || ''}
              language={language}
              onRequestSignIn={() => void handleSignIn()}
              onOpenSettings={() => {
                setSettingsSubTab('account');
                setActiveTab('settings');
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsLegalView
              uid={user?.uid || dna.uid}
              isSignedIn={Boolean(user)}
              userEmail={user?.email || dna.contact?.email || ''}
              language={language}
              initialSubTab={settingsSubTab}
              dna={dna}
              applications={applications}
              cvVersions={cvVersions}
              alerts={alerts}
              skillPlans={skillPlans}
              interviews={interviews}
              opportunities={opportunities}
              onDeleteAllData={handleDeleteAllAccountData}
            />
          )}
          </React.Suspense>
          </ErrorBoundary>
        </main>

        <footer className="px-4 sm:px-8 py-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-3">
          <span>Internship Radar · {t(language, 'footerTagline')}</span>
          <nav
            aria-label={language === 'en' ? 'Legal and plans' : 'Legal y planes'}
            className="flex flex-wrap items-center gap-3"
          >
            <button
              type="button"
              onClick={() => {
                setSettingsSubTab('privacy');
                setActiveTab('settings');
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline whitespace-nowrap"
            >
              {language === 'en' ? 'Privacy' : 'Privacidad'}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                setSettingsSubTab('terms');
                setActiveTab('settings');
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline whitespace-nowrap"
            >
              {language === 'en' ? 'Terms' : 'Términos'}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                setSettingsSubTab('refunds');
                setActiveTab('settings');
              }}
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline whitespace-nowrap"
            >
              {language === 'en' ? 'Refunds' : 'Reembolsos'}
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setActiveTab('plans')}
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline whitespace-nowrap"
            >
              {language === 'en' ? 'Plans' : 'Planes'}
            </button>
          </nav>
        </footer>
      </div>

      {copilotOpportunity && (
        <CopilotModal
          dna={dna}
          opportunity={copilotOpportunity}
          matchScore={calculateOpportunityMatch(dna, copilotOpportunity).score}
          language={language}
          onClose={() => setCopilotOpportunity(null)}
          onSaveDraftToCv={async ({ opportunity, summary, highlights }) => {
            const draftVersion: CvVersion = {
              id: `cv_${Date.now()}`,
              uid: user?.uid || dna.uid,
              name: `Copilot: ${opportunity.company}`.slice(0, 60),
              targetRole: opportunity.title.slice(0, 140),
              template: 'ats-classic',
              summary: summary || `${dna.headline}.`,
              highlights: highlights.length
                ? highlights
                : dna.experience.map((e) => `${e.role} en ${e.organization}: ${e.summary}`),
              selectedSkills: dna.skills.slice(0, 12),
              atsScore: 80,
              atsNotes: [],
            };
            await handleSaveCvVersion(draftVersion, true);
            setSelectedOpportunity(opportunity);
            setActiveTab('cv');
          }}
          onApproveAndSave={(params) => void handleApproveCopilotSave(params)}
        />
      )}

      {guidedApplyOpportunity && (
        <GuidedApplyDrawer
          uid={user?.uid || dna.uid}
          dna={dna}
          opportunity={guidedApplyOpportunity}
          matchScore={calculateOpportunityMatch(dna, guidedApplyOpportunity).score}
          cvVersions={cvVersions}
          existingApplication={applications.find(
            (a) => a.opportunityId === guidedApplyOpportunity.id,
          )}
          language={language}
          onClose={() => setGuidedApplyOpportunity(null)}
          onConfirmApplied={async (record, isCreate) => {
            await handleSaveApplication(record, isCreate);
          }}
          onOptimizeCv={(opp) => {
            setSelectedOpportunity(opp);
            setActiveTab('cv');
          }}
          onOpenCvVersion={(cvId) => {
            setInitialCvId(cvId);
            setActiveTab('cv');
          }}
          onOpenPipeline={() => setActiveTab('tracker')}
        />
      )}
      {pendingMerge && user && (
        <LocalMergeModal
          localDna={pendingMerge.localDna}
          localGoal={pendingMerge.localGoal}
          cloudName={user.displayName || user.email || 'Google'}
          language={language}
          merging={mergingLocal}
          onMerge={handleConfirmMergeLocal}
          onKeepCloud={() => setPendingMerge(null)}
        />
      )}

      <CommandPaletteModal
        open={commandPaletteOpen}
        language={language}
        theme={theme}
        opportunities={opportunities.filter((o) => isInternshipOpportunity(o))}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={(tab) => {
          setOnboardingMode(false);
          setActiveTab(tab);
        }}
        onSelectOpportunity={(opp) => {
          setSelectedOpportunity(opp);
          setActiveTab('discovery');
        }}
        onToggleTheme={handleToggleTheme}
        onToggleLanguage={() => handleChangeLanguage(language === 'en' ? 'es' : 'en')}
      />

      <OfflineIndicator language={language} />
    </div>
  );
}
