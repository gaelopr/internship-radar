import React from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Lock,
  LogIn,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { CareerDna, EducationLevel, LanguageItem, Modality } from '../types/radar';
import { importParseResumeFile } from '../services/aiService';
import {
  LANGUAGE_LEVEL_OPTIONS,
  ONBOARDING_AREAS,
  ONBOARDING_AVAILABILITY_OPTIONS,
  ONBOARDING_COUNTRIES,
  ONBOARDING_INTERESTS,
  ONBOARDING_LANGUAGE_OPTIONS,
  ONBOARDING_SUGGESTED_SKILLS,
  createInitialSurveyData,
  validateOnboardingStep,
  type OnboardingStep,
  type OnboardingSurveyData,
} from '../utils/onboarding';
import { t, type AppLanguage } from '../utils/i18n';

interface PreRadarOnboardingProps {
  language: AppLanguage;
  theme: 'light' | 'dark';
  user: User | null;
  authReady: boolean;
  authError: string | null;
  dna: CareerDna;
  weeklyGoalTarget: number;
  liveStats: {
    activeRoles: number;
    companies: number;
    countries: number;
  };
  onToggleTheme: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
  onSignInGoogle: () => Promise<void>;
  onDismissAuthError: () => void;
  onCompleteSurvey: (survey: OnboardingSurveyData) => Promise<void>;
  onSkipToApp: () => void;
}

const EDUCATION_LEVELS: Array<{ value: EducationLevel; es: string; en: string }> = [
  { value: 'high-school', es: 'Preparatoria / High School', en: 'High School' },
  { value: 'undergraduate', es: 'Universidad / Licenciatura', en: 'Undergraduate' },
  { value: 'graduate', es: 'Maestría / Posgrado', en: 'Graduate / Master’s' },
  { value: 'phd', es: 'Doctorado / PhD', en: 'PhD / Doctoral' },
  { value: 'recent-grad', es: 'Recién egresado/a', en: 'Recent graduate' },
];

export const PreRadarOnboarding: React.FC<PreRadarOnboardingProps> = ({
  language,
  theme,
  user,
  authReady,
  authError,
  dna,
  weeklyGoalTarget,
  liveStats,
  onToggleTheme,
  onChangeLanguage,
  onSignInGoogle,
  onDismissAuthError,
  onCompleteSurvey,
  onSkipToApp,
}) => {
  const isEn = language === 'en';
  const [step, setStep] = React.useState<OnboardingStep>(1);
  const [survey, setSurvey] = React.useState<OnboardingSurveyData>(() =>
    createInitialSurveyData({
      userDisplayName: user?.displayName,
      userEmail: user?.email,
      existingDna: dna,
      weeklyGoalTarget,
      language,
    }),
  );
  const [stepError, setStepError] = React.useState<string | null>(null);
  const [signingIn, setSigningIn] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  // CV upload state
  const [cvFile, setCvFile] = React.useState<File | null>(null);
  const [cvRawText, setCvRawText] = React.useState('');
  const [cvParsing, setCvParsing] = React.useState(false);
  const [cvError, setCvError] = React.useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = React.useState(false);

  // Custom skill / language controls
  const [customSkill, setCustomSkill] = React.useState('');
  const [newLangName, setNewLangName] = React.useState('French');
  const [newLangLevel, setNewLangLevel] = React.useState<LanguageItem['level']>('B2');
  const surveySectionRef = React.useRef<HTMLElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  // Sync Google displayName/email into survey when user signs in on the pre-page
  React.useEffect(() => {
    if (!user) return;
    setSurvey((prev) => ({
      ...prev,
      fullName: prev.fullName.trim() || user.displayName || '',
      email: prev.email.trim() || user.email || '',
    }));
  }, [user]);

  function scrollToSurvey() {
    surveySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleGoogleClick() {
    setSigningIn(true);
    try {
      await onSignInGoogle();
      scrollToSurvey();
    } finally {
      setSigningIn(false);
    }
  }

  function updateField<K extends keyof OnboardingSurveyData>(
    key: K,
    value: OnboardingSurveyData[K],
  ) {
    setSurvey((prev) => ({ ...prev, [key]: value }));
    setStepError(null);
  }

  function toggleArrayItem(
    key: 'targetAreas' | 'interests' | 'skills' | 'workAuthorizedCountries',
    value: string,
  ) {
    setSurvey((prev) => {
      const current = prev[key];
      const exists = current.some((x) => x.toLowerCase() === value.toLowerCase());
      return {
        ...prev,
        [key]: exists
          ? current.filter((x) => x.toLowerCase() !== value.toLowerCase())
          : [...current, value],
      };
    });
    setStepError(null);
  }

  function toggleModality(mod: Modality) {
    setSurvey((prev) => {
      const exists = prev.modalities.includes(mod);
      return {
        ...prev,
        modalities: exists
          ? prev.modalities.filter((m) => m !== mod)
          : [...prev.modalities, mod],
      };
    });
    setStepError(null);
  }

  function handleAddCustomSkill() {
    const clean = customSkill.trim();
    if (!clean) return;
    setSurvey((prev) => {
      if (prev.skills.some((s) => s.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      return { ...prev, skills: [...prev.skills, clean].slice(0, 50) };
    });
    setCustomSkill('');
  }

  function handleAddLanguage() {
    const clean = newLangName.trim();
    if (!clean) return;
    setSurvey((prev) => {
      if (prev.languages.some((l) => l.language.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      return {
        ...prev,
        languages: [...prev.languages, { language: clean, level: newLangLevel }].slice(0, 15),
      };
    });
  }

  async function fileToBase64(file: File): Promise<string> {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  async function handleParseCv() {
    setCvError(null);
    if (!cvFile && cvRawText.trim().length < 40) {
      setCvError(
        isEn
          ? 'Upload a PDF/DOCX/TXT file or paste at least 40 characters of your resume.'
          : 'Sube un archivo PDF/DOCX/TXT o pega al menos 40 caracteres de tu CV.',
      );
      return;
    }
    if (cvFile && cvFile.size > 6 * 1024 * 1024) {
      setCvError(
        isEn ? 'File exceeds the 6 MB limit.' : 'El archivo supera el límite máximo de 6 MB.',
      );
      return;
    }
    setCvParsing(true);
    try {
      let fileBase64: string | undefined;
      let textPayload = cvRawText.trim() || undefined;
      if (cvFile) {
        if (cvFile.name.toLowerCase().endsWith('.txt')) {
          textPayload = await cvFile.text();
        } else {
          fileBase64 = await fileToBase64(cvFile);
        }
      }
      const res = await importParseResumeFile({
        fileName: cvFile?.name || 'cv_onboarding.txt',
        mimeType: cvFile?.type || 'text/plain',
        fileBase64,
        rawText: textPayload,
      });
      const parsed = res.parsed;
      setSurvey((prev) => {
        const seenSkills = new Set(prev.skills.map((s) => s.toLowerCase()));
        const mergedSkills = [...prev.skills];
        for (const sk of parsed.skills) {
          if (sk.trim() && !seenSkills.has(sk.toLowerCase())) {
            seenSkills.add(sk.toLowerCase());
            mergedSkills.push(sk.trim());
          }
        }
        const seenLangs = new Set(prev.languages.map((l) => l.language.toLowerCase()));
        const mergedLangs = [...prev.languages];
        for (const lang of parsed.languages) {
          if (!seenLangs.has(lang.language.toLowerCase())) {
            seenLangs.add(lang.language.toLowerCase());
            mergedLangs.push(lang);
          }
        }
        return {
          ...prev,
          fullName: prev.fullName.trim() || parsed.fullName || '',
          headline: prev.headline.trim() || parsed.headline || '',
          email: prev.email.trim() || parsed.contact.email || '',
          institution:
            prev.institution.trim() || parsed.education[0]?.institution || '',
          degree: prev.degree.trim() || parsed.education[0]?.degree || '',
          graduationYear:
            prev.graduationYear || parsed.education[0]?.endYear || '2027',
          skills: mergedSkills.slice(0, 50),
          languages: mergedLangs.slice(0, 15),
          cvFileName: cvFile?.name || 'Texto pegado',
          cvSourceType: res.sourceType,
          parsedResume: parsed,
        };
      });
    } catch (err) {
      setCvError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not parse your resume.'
            : 'No se pudo procesar tu currículum.',
      );
    } finally {
      setCvParsing(false);
    }
  }

  function handleNextStep() {
    const err = validateOnboardingStep(step, survey, language);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError(null);
    setStep((prev) => (prev < 4 ? ((prev + 1) as OnboardingStep) : 4));
  }

  async function handleFinish(e: React.FormEvent) {
    e.preventDefault();
    if (step !== 4) {
      handleNextStep();
      return;
    }
    const err1 = validateOnboardingStep(1, survey, language);
    if (err1) {
      setStep(1);
      setStepError(err1);
      return;
    }
    const err3 = validateOnboardingStep(3, survey, language);
    if (err3) {
      setStep(3);
      setStepError(err3);
      return;
    }
    setSaving(true);
    setStepError(null);
    try {
      await onCompleteSurvey(survey);
    } catch (err) {
      setStepError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not save your profile. Please try again.'
            : 'No se pudo guardar tu perfil. Intenta nuevamente.',
      );
    } finally {
      setSaving(false);
    }
  }

  const stepsMeta: Array<{ id: OnboardingStep; label: string }> = [
    { id: 1, label: t(language, 'onboardStep1') },
    { id: 2, label: t(language, 'onboardStep2') },
    { id: 3, label: t(language, 'onboardStep3') },
    { id: 4, label: t(language, 'onboardStep4') },
  ];

  const portalCountLabel =
    liveStats.companies >= 50 ? liveStats.companies.toLocaleString() : '2,190';

  const statsDisplay = [
    {
      value: liveStats.activeRoles >= 100 ? `${liveStats.activeRoles.toLocaleString()}+` : '6,600+',
      label: t(language, 'welcomeProofRoles'),
    },
    {
      value: `${portalCountLabel}+`,
      label: t(language, 'welcomeProofCompanies'),
    },
    {
      value: liveStats.countries >= 10 ? `${liveStats.countries}` : '51',
      label: t(language, 'welcomeProofCountries'),
    },
    {
      value: '100%',
      label: t(language, 'welcomeProofLinks'),
    },
  ];

  const trackedBrandWordmarks = [
    { name: 'Google', cls: 'font-sans font-semibold tracking-tight' },
    { name: 'Amazon', cls: 'font-sans font-bold tracking-tight lowercase' },
    { name: 'Microsoft', cls: 'font-sans font-semibold tracking-tight' },
    { name: 'OpenAI', cls: 'font-display font-semibold tracking-tight' },
    { name: 'Meta', cls: 'font-sans font-bold tracking-tight' },
    { name: 'Stripe', cls: 'font-sans font-extrabold tracking-tight lowercase' },
    { name: 'Pinterest', cls: 'font-display font-semibold tracking-tight italic' },
    { name: 'NVIDIA', cls: 'font-sans font-extrabold tracking-wider uppercase text-sm' },
    { name: 'Goldman Sachs', cls: 'font-serif font-semibold tracking-tight' },
    { name: 'McKinsey & Co.', cls: 'font-serif font-medium tracking-tight' },
  ];

  const trustGuarantees = isEn
    ? [
        {
          icon: ExternalLink,
          title: 'Official ATS portals only',
          desc: 'Every listing links directly to verified employer portals (Greenhouse, Ashby, Lever, Workday) with zero middlemen.',
        },
        {
          icon: Lock,
          title: 'Private by design',
          desc: 'Your CV, preferences, and pipeline stay local on your device or synced privately to your Google account. Never sold.',
        },
        {
          icon: ShieldCheck,
          title: 'Transparent public rubrics',
          desc: 'Mock interviews and LeetCode-style projects reflect published hiring formats and real engineering skills, never leaked questions.',
        },
      ]
    : [
        {
          icon: ExternalLink,
          title: 'Solo portales ATS oficiales',
          desc: 'Cada vacante abre directamente el portal real de la empresa (Greenhouse, Ashby, Lever, Workday), sin intermediarios.',
        },
        {
          icon: Lock,
          title: 'Privacidad desde el diseño',
          desc: 'Tu CV, preferencias y postulaciones se quedan en tu dispositivo o sincronizados en tu cuenta privada de Google. Nunca se venden.',
        },
        {
          icon: ShieldCheck,
          title: 'Rúbricas públicas transparentes',
          desc: 'Las entrevistas simuladas y retos tipo LeetCode siguen formatos públicos reales de contratación, nunca preguntas filtradas.',
        },
      ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0"
          >
            Internship Radar
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#how-it-works"
              className="hover:text-slate-900 dark:hover:text-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {t(language, 'welcomeNavHow')}
            </a>
            <a
              href="#onboarding-survey"
              className="hover:text-slate-900 dark:hover:text-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {t(language, 'welcomeNavSurvey')}
            </a>
            <button
              type="button"
              onClick={onSkipToApp}
              className="hover:text-slate-900 dark:hover:text-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {t(language, 'welcomeEnterRadar')}
            </button>
          </nav>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onSkipToApp}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                {t(language, 'welcomeEnterRadar')}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady || signingIn}
                onClick={() => void handleGoogleClick()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                {signingIn ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <LogIn className="w-3.5 h-3.5" />
                )}
                {t(language, 'welcomeGoogleCta')}
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Compact workspace preference bar right below header */}
        <div className="max-w-[1200px] mx-auto px-6 pt-5 flex items-center justify-between gap-4 text-xs">
          <div className="text-slate-500 dark:text-slate-400">
            {user ? (
              <span>
                {t(language, 'welcomeSignedInAs')}{' '}
                <strong className="font-semibold text-slate-900 dark:text-slate-100">
                  {user.displayName || user.email}
                </strong>
              </span>
            ) : (
              <span>
                {isEn
                  ? 'Tech · AI · Quant · Consulting · Fortune Global 500'
                  : 'Tech · IA · Quant · Consultoría · Fortune Global 500'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[11px] font-semibold"
            >
              <button
                type="button"
                aria-pressed={language === 'es'}
                onClick={() => onChangeLanguage('es')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  language === 'es'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                ES
              </button>
              <button
                type="button"
                aria-pressed={language === 'en'}
                onClick={() => onChangeLanguage('en')}
                className={`px-2 py-1 rounded-md transition-colors ${
                  language === 'en'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                EN
              </button>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? t(language, 'themeLight') : t(language, 'themeDark')}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Auth error banner */}
        {authError && (
          <div className="max-w-[1200px] mx-auto px-6 pt-4">
            <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3">
              <span>{authError}</span>
              <button
                type="button"
                onClick={onDismissAuthError}
                aria-label={t(language, 'closeMenu')}
                className="p-1 rounded hover:bg-amber-100 dark:hover:bg-amber-900/50 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Hero Split */}
        <section className="max-w-[1200px] mx-auto px-6 pt-8 pb-12 lg:pt-12 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="space-y-4">
                <h1
                  className="font-display font-bold tracking-tight text-slate-950 dark:text-slate-50 leading-[1.08]"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)', textWrap: 'balance' }}
                >
                  {t(language, 'welcomeHeroTitle')}
                </h1>
                <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300 max-w-xl">
                  {t(language, 'welcomeHeroSubtitle')}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
                {!user ? (
                  <>
                    <button
                      type="button"
                      disabled={!authReady || signingIn}
                      onClick={() => void handleGoogleClick()}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap"
                    >
                      {signingIn ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <LogIn className="w-4 h-4" />
                      )}
                      {t(language, 'welcomeGoogleCta')}
                    </button>
                    <button
                      type="button"
                      onClick={scrollToSurvey}
                      className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                    >
                      {t(language, 'welcomeContinueLocal')}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={scrollToSurvey}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap"
                  >
                    {t(language, 'welcomeNavSurvey')}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onSkipToApp}
                className="self-start text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 underline underline-offset-4 transition-colors"
              >
                {t(language, 'welcomeSkipSurvey')}
              </button>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] sm:min-h-[340px] lg:min-h-[380px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_career_workspace_1797313796743.jpg"
                    alt={isEn ? 'Student preparing internship applications on a laptop in a bright campus library' : 'Estudiante preparando postulaciones a internships en una biblioteca universitaria'}
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-900 dark:to-slate-800">
                    <FileText className="w-10 h-10 text-blue-600 dark:text-blue-400 mb-3" />
                    <p className="font-display font-semibold text-lg">Internship Radar</p>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-6 sm:p-7 text-white space-y-1">
                  <p className="text-xs text-slate-200/95">
                    Greenhouse · Ashby · Lever · Workday · Simplify
                  </p>
                  <p className="font-display text-base sm:text-lg font-semibold leading-snug">
                    {isEn
                      ? 'Every role links straight to the employer’s official portal.'
                      : 'Cada vacante te lleva directo al portal oficial de la empresa.'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width 4-column unboxed proof strip */}
          <div className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-6">
            {statsDisplay.map((item) => (
              <div key={item.label}>
                <p className="font-mono text-2xl sm:text-3xl font-semibold tabular-nums text-slate-950 dark:text-slate-50">
                  {item.value}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {item.label}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Honest Company Portal Acceptance & Trust Band */}
        <section
          aria-label={
            isEn
              ? `Direct applications accepted across ${portalCountLabel}+ company portals`
              : `Postulaciones aceptadas en portales de ${portalCountLabel}+ empresas`
          }
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/40"
        >
          <div className="max-w-[1200px] mx-auto px-6 py-10 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  {isEn ? 'Verified Portal Coverage' : 'Cobertura de portales verificada'}
                </p>
                <h2
                  className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-50"
                  style={{ textWrap: 'balance' }}
                >
                  {isEn
                    ? `Direct applications accepted across ${portalCountLabel}+ company portals`
                    : `Postulaciones aceptadas en portales de ${portalCountLabel}+ empresas`}
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md md:text-right">
                {isEn
                  ? 'Every CV and cover letter targets official employer systems — zero duplicate brokers, paywalls, or ghost listings.'
                  : 'Cada CV y carta va directo al sistema oficial de cada empresa — sin intermediarios, anuncios ni vacantes falsas.'}
              </p>
            </div>

            {/* Clean monochrome wordmark strip */}
            <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-5 border-y border-slate-100 dark:border-slate-800/80">
              {trackedBrandWordmarks.map((brand) => (
                <span
                  key={brand.name}
                  className={`text-base sm:text-lg text-slate-500/85 dark:text-slate-400/80 hover:text-slate-900 dark:hover:text-slate-100 transition-colors select-none whitespace-nowrap ${brand.cls}`}
                >
                  {brand.name}
                </span>
              ))}
            </div>

            {/* 3 Concrete Trust Commitments */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-10">
              {trustGuarantees.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-3">
                    <div className="mt-0.5 p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {item.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {isEn
                ? 'Note: Listed brands reflect companies whose public career portals are monitored by Internship Radar. They do not imply official sponsorship or endorsement.'
                : 'Nota: las marcas listadas corresponden a empresas con portales públicos monitoreados por Internship Radar; no implican patrocinio ni afiliación oficial.'}
            </p>
          </div>
        </section>

        {/* Capabilities Row */}
        <section
          id="how-it-works"
          className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50"
        >
          <div className="max-w-[1200px] mx-auto px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12">
            {[
              {
                title: t(language, 'welcomeCap1Title'),
                desc: t(language, 'welcomeCap1Desc'),
              },
              {
                title: t(language, 'welcomeCap2Title'),
                desc: t(language, 'welcomeCap2Desc'),
              },
              {
                title: t(language, 'welcomeCap3Title'),
                desc: t(language, 'welcomeCap3Desc'),
              },
            ].map((cap) => (
              <div key={cap.title} className="space-y-2">
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {cap.title}
                </h2>
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {cap.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive 4-Step Onboarding Survey */}
        <section
          id="onboarding-survey"
          ref={surveySectionRef}
          className="max-w-[960px] mx-auto px-6 py-14 lg:py-20"
        >
          <div className="space-y-2 mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-50">
              {t(language, 'welcomeSurveyTitle')}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {t(language, 'welcomeSurveySubtitle')}
            </p>
          </div>

          <form
            onSubmit={handleFinish}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 space-y-8"
          >
            {/* Stepper */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pb-6 border-b border-slate-200 dark:border-slate-800">
              {stepsMeta.map((s) => {
                const isActive = step === s.id;
                const isDone = step > s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (s.id < step || !validateOnboardingStep(step, survey, language)) {
                        setStepError(null);
                        setStep(s.id);
                      }
                    }}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-left text-xs font-medium transition-colors ${
                      isActive
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                        : isDone
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="font-mono tabular-nums shrink-0">
                      {isDone ? <Check className="w-3.5 h-3.5" /> : `0${s.id}`}
                    </span>
                    <span className="truncate">{s.label}</span>
                  </button>
                );
              })}
            </div>

            {stepError && (
              <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
                {stepError}
              </div>
            )}

            {/* STEP 1: Identity & Education */}
            {step === 1 && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onb-fullname"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardFullName')} *
                    </label>
                    <input
                      id="onb-fullname"
                      type="text"
                      required
                      maxLength={120}
                      value={survey.fullName}
                      onChange={(e) => updateField('fullName', e.target.value)}
                      placeholder={t(language, 'onboardFullNamePlaceholder')}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onb-email"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardEmail')}
                    </label>
                    <input
                      id="onb-email"
                      type="email"
                      maxLength={160}
                      value={survey.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="tu@correo.edu"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1.5">
                    <label
                      htmlFor="onb-headline"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardHeadline')}
                    </label>
                    <input
                      id="onb-headline"
                      type="text"
                      maxLength={160}
                      value={survey.headline}
                      onChange={(e) => updateField('headline', e.target.value)}
                      placeholder={t(language, 'onboardHeadlinePlaceholder')}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onb-birthyear"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardBirthYear')}
                    </label>
                    <input
                      id="onb-birthyear"
                      type="number"
                      min={1950}
                      max={2015}
                      value={survey.birthYear}
                      onChange={(e) => updateField('birthYear', e.target.value)}
                      placeholder="2005"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onb-country"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardCountry')} *
                    </label>
                    <select
                      id="onb-country"
                      value={survey.residenceCountry}
                      onChange={(e) => {
                        const nextCountry = e.target.value;
                        setSurvey((prev) => ({
                          ...prev,
                          residenceCountry: nextCountry,
                          workAuthorizedCountries: prev.workAuthorizedCountries.includes(
                            nextCountry,
                          )
                            ? prev.workAuthorizedCountries
                            : [nextCountry, ...prev.workAuthorizedCountries],
                        }));
                      }}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    >
                      {ONBOARDING_COUNTRIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="onb-edulevel"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardEduLevel')}
                    </label>
                    <select
                      id="onb-edulevel"
                      value={survey.educationLevel}
                      onChange={(e) =>
                        updateField('educationLevel', e.target.value as EducationLevel)
                      }
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    >
                      {EDUCATION_LEVELS.map((lvl) => (
                        <option key={lvl.value} value={lvl.value}>
                          {isEn ? lvl.en : lvl.es}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onb-institution"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardInstitution')}
                    </label>
                    <input
                      id="onb-institution"
                      type="text"
                      maxLength={120}
                      value={survey.institution}
                      onChange={(e) => updateField('institution', e.target.value)}
                      placeholder={t(language, 'onboardInstitutionPlaceholder')}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onb-degree"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardDegree')}
                    </label>
                    <input
                      id="onb-degree"
                      type="text"
                      maxLength={120}
                      value={survey.degree}
                      onChange={(e) => updateField('degree', e.target.value)}
                      placeholder={t(language, 'onboardDegreePlaceholder')}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="onb-gradyear"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardGradYear')}
                    </label>
                    <input
                      id="onb-gradyear"
                      type="text"
                      maxLength={10}
                      value={survey.graduationYear}
                      onChange={(e) => updateField('graduationYear', e.target.value)}
                      placeholder="2027"
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: Resume / CV Upload */}
            {step === 2 && (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {t(language, 'onboardCvTitle')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t(language, 'onboardCvSubtitle')}
                  </p>
                </div>

                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) {
                      setCvFile(dropped);
                      setCvError(null);
                    }
                  }}
                  className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 p-6 text-center hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer"
                >
                  <Upload className="w-6 h-6 text-slate-500 dark:text-slate-400 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                    {cvFile ? cvFile.name : t(language, 'onboardCvDrop')}
                  </p>
                  {cvFile && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                      {(cvFile.size / 1024).toFixed(0)} KB
                    </p>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] || null;
                      setCvFile(picked);
                      setCvError(null);
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="onb-cv-paste"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    {t(language, 'onboardCvPasteLabel')}
                  </label>
                  <textarea
                    id="onb-cv-paste"
                    rows={5}
                    value={cvRawText}
                    onChange={(e) => {
                      setCvRawText(e.target.value);
                      setCvError(null);
                    }}
                    placeholder={t(language, 'onboardCvPastePlaceholder')}
                    className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 leading-relaxed"
                  />
                </div>

                {cvError && (
                  <p className="text-xs text-red-600 dark:text-red-400">{cvError}</p>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={cvParsing || (!cvFile && cvRawText.trim().length < 40)}
                    onClick={() => void handleParseCv()}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 disabled:opacity-50"
                  >
                    {cvParsing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" />
                    )}
                    {cvParsing
                      ? t(language, 'onboardCvAnalyzing')
                      : t(language, 'onboardCvAnalyzeBtn')}
                  </button>

                  {(survey.parsedResume || cvFile) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCvFile(null);
                        setCvRawText('');
                        setSurvey((prev) => ({
                          ...prev,
                          cvFileName: '',
                          cvSourceType: null,
                          parsedResume: null,
                        }));
                      }}
                      className="text-xs text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400"
                    >
                      {t(language, 'onboardCvClear')}
                    </button>
                  )}
                </div>

                {survey.parsedResume && (
                  <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-2 text-xs">
                    <p className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      {t(language, 'onboardCvParsedOk')} ({survey.cvFileName})
                    </p>
                    <p className="text-emerald-900/80 dark:text-emerald-200/80 font-mono tabular-nums">
                      {survey.parsedResume.skills.length} skills ·{' '}
                      {survey.parsedResume.education.length}{' '}
                      {isEn ? 'education' : 'estudios'} ·{' '}
                      {survey.parsedResume.experience.length}{' '}
                      {isEn ? 'experience' : 'experiencias'} ·{' '}
                      {survey.parsedResume.projects.length}{' '}
                      {isEn ? 'projects' : 'proyectos'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* STEP 3: Preferences */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="space-y-2.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t(language, 'onboardAreasLabel')} *
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {ONBOARDING_AREAS.map((area) => {
                      const active = survey.targetAreas.includes(area);
                      return (
                        <button
                          key={area}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleArrayItem('targetAreas', area)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {area}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-2.5">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t(language, 'onboardModalitiesLabel')} *
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'remote', label: t(language, 'onboardModRemote') },
                          { id: 'hybrid', label: t(language, 'onboardModHybrid') },
                          { id: 'onsite', label: t(language, 'onboardModOnsite') },
                        ] as Array<{ id: Modality; label: string }>
                      ).map((m) => {
                        const active = survey.modalities.includes(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            aria-pressed={active}
                            onClick={() => toggleModality(m.id)}
                            className={`px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                              active
                                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <label
                      htmlFor="onb-availability"
                      className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                    >
                      {t(language, 'onboardAvailabilityLabel')}
                    </label>
                    <select
                      id="onb-availability"
                      value={survey.availability}
                      onChange={(e) => updateField('availability', e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                    >
                      {ONBOARDING_AVAILABILITY_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {isEn ? opt.labelEn : opt.labelEs}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t(language, 'onboardInterestsLabel')}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {ONBOARDING_INTERESTS.map((interest) => {
                      const active = survey.interests.includes(interest);
                      return (
                        <button
                          key={interest}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleArrayItem('interests', interest)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {interest}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t(language, 'onboardWeeklyGoalLabel')}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {[3, 5, 8, 10, 15].map((goal) => {
                      const active = survey.weeklyGoalTarget === goal;
                      return (
                        <button
                          key={goal}
                          type="button"
                          aria-pressed={active}
                          onClick={() => updateField('weeklyGoalTarget', goal)}
                          className={`px-3.5 py-2 rounded-lg text-xs font-mono tabular-nums font-semibold border transition-colors ${
                            active
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {goal}
                          {t(language, 'dashPerWeek')}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: Skills & Languages */}
            {step === 4 && (
              <div className="space-y-6">
                <div className="space-y-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t(language, 'onboardSkillsLabel')} ({survey.skills.length})
                  </label>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={customSkill}
                      onChange={(e) => setCustomSkill(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomSkill();
                        }
                      }}
                      placeholder={t(language, 'onboardSkillsCustomPlaceholder')}
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomSkill}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t(language, 'onboardAddSkillBtn')}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {Array.from(
                      new Set([...ONBOARDING_SUGGESTED_SKILLS, ...survey.skills]),
                    ).map((sk) => {
                      const active = survey.skills.some(
                        (s) => s.toLowerCase() === sk.toLowerCase(),
                      );
                      return (
                        <button
                          key={sk}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleArrayItem('skills', sk)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                            active
                              ? 'border-blue-600 bg-blue-600 text-white'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                          }`}
                        >
                          {sk}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t(language, 'onboardLanguagesLabel')}
                  </label>

                  <div className="space-y-2">
                    {survey.languages.map((lang, idx) => (
                      <div
                        key={`${lang.language}-${idx}`}
                        className="flex items-center justify-between gap-3 py-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0 text-xs"
                      >
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {lang.language}
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={lang.language}
                            value={lang.level}
                            onChange={(e) => {
                              const nextLevel = e.target.value as LanguageItem['level'];
                              setSurvey((prev) => ({
                                ...prev,
                                languages: prev.languages.map((item, i) =>
                                  i === idx ? { ...item, level: nextLevel } : item,
                                ),
                              }));
                            }}
                            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          >
                            {LANGUAGE_LEVEL_OPTIONS.map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {lvl}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              setSurvey((prev) => ({
                                ...prev,
                                languages: prev.languages.filter((_, i) => i !== idx),
                              }))
                            }
                            aria-label={isEn ? `Remove ${lang.language}` : `Quitar ${lang.language}`}
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      value={newLangName}
                      onChange={(e) => setNewLangName(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    >
                      {ONBOARDING_LANGUAGE_OPTIONS.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newLangLevel}
                      onChange={(e) =>
                        setNewLangLevel(e.target.value as LanguageItem['level'])
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    >
                      {LANGUAGE_LEVEL_OPTIONS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddLanguage}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {t(language, 'onboardAddLangBtn')}
                    </button>
                  </div>
                </div>

                {/* Plain unboxed summary note */}
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <p>
                    <strong className="text-slate-900 dark:text-slate-100">
                      {survey.fullName || '—'}
                    </strong>
                    {' · '}
                    {survey.residenceCountry}
                    {' · '}
                    {survey.targetAreas.slice(0, 3).join(', ')}
                    {survey.cvFileName ? ` · CV: ${survey.cvFileName}` : ''}
                  </p>
                  <p>
                    {user
                      ? t(language, 'onboardCloudHint')
                      : t(language, 'onboardLocalHint')}
                  </p>
                </div>
              </div>
            )}

            {/* Navigation Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-6 border-t border-slate-200 dark:border-slate-800">
              <div>
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStepError(null);
                      setStep((prev) => (prev > 1 ? ((prev - 1) as OnboardingStep) : 1));
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    {t(language, 'onboardBackBtn')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSkipToApp}
                    className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
                  >
                    {t(language, 'welcomeSkipSurvey')}
                  </button>
                )}
              </div>

              {step < 4 ? (
                <button
                  key="onboard-next-btn"
                  type="button"
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90"
                >
                  {t(language, 'onboardNextBtn')}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  key="onboard-finish-btn"
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  {saving
                    ? t(language, 'onboardSaving')
                    : t(language, 'onboardFinishBtn')}
                </button>
              )}
            </div>
          </form>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-5 px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Internship Radar</span>
          <span>{t(language, 'footerTagline')}</span>
        </div>
      </footer>
    </div>
  );
};
