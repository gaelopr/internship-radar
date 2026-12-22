import React from 'react';
import { Check, FileUp, Plus, Save, Trash2 } from 'lucide-react';
import type {
  CareerDna,
  EducationLevel,
  Modality,
  Opportunity,
} from '../types/radar';
import { evaluateEligibility } from '../utils/eligibilityEngine';
import { calculateOpportunityMatch } from '../utils/matchEngine';
import { computeProfileCompleteness } from '../utils/dashboardMetrics';
import { getEligibilitySummaryLabel } from '../utils/i18n';
import { CvImportModal } from './cv/CvModals';

interface CareerDnaViewProps {
  dna: CareerDna;
  opportunities: Opportunity[];
  onboardingMode: boolean;
  language?: 'es' | 'en';
  onSaveDna: (updated: CareerDna, completeOnboarding?: boolean) => Promise<void> | void;
  onExitOnboardingToCv: () => void;
}

const ONBOARDING_STEPS_ES = [
  '1. Crear Career DNA',
  '2. Educación y experiencia',
  '3. Áreas profesionales',
  '4. Ubicación y modalidad',
  '5. Preferencias e idiomas',
  '6. Analizar elegibilidad',
  '7. Primeras oportunidades',
  '8. Crear tu primer CV',
];

const ONBOARDING_STEPS_EN = [
  '1. Create Career DNA',
  '2. Education & experience',
  '3. Target fields',
  '4. Location & modality',
  '5. Preferences & languages',
  '6. Eligibility check',
  '7. First opportunities',
  '8. Build your first CV',
];

export const CareerDnaView: React.FC<CareerDnaViewProps> = ({
  dna,
  opportunities,
  onboardingMode,
  language = 'es',
  onSaveDna,
  onExitOnboardingToCv,
}) => {
  const isEn = language === 'en';
  const onboardingSteps = isEn ? ONBOARDING_STEPS_EN : ONBOARDING_STEPS_ES;
  const [draft, setDraft] = React.useState<CareerDna>(dna);
  const [step, setStep] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [savedNotice, setSavedNotice] = React.useState(false);
  const [showImportModal, setShowImportModal] = React.useState(false);
  const [skillInput, setSkillInput] = React.useState('');
  const [countryInput, setCountryInput] = React.useState('');
  const [areaInput, setAreaInput] = React.useState('');

  React.useEffect(() => {
    setDraft(dna);
  }, [dna]);

  async function handleSave(completeOnboarding = false) {
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveDna(draft, completeOnboarding);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  }

  function addSkill() {
    const val = skillInput.trim();
    if (!val || draft.skills.includes(val)) return;
    setDraft((d) => ({ ...d, skills: [...d.skills, val] }));
    setSkillInput('');
  }

  function addAuthorizedCountry() {
    const val = countryInput.trim();
    if (!val || draft.workAuthorizedCountries.includes(val)) return;
    setDraft((d) => ({
      ...d,
      workAuthorizedCountries: [...d.workAuthorizedCountries, val],
    }));
    setCountryInput('');
  }

  function addTargetArea() {
    const val = areaInput.trim();
    if (!val || draft.targetAreas.includes(val)) return;
    setDraft((d) => ({ ...d, targetAreas: [...d.targetAreas, val] }));
    setAreaInput('');
  }

  function toggleModality(mod: Modality) {
    setDraft((d) => {
      const exists = d.modalities.includes(mod);
      return {
        ...d,
        modalities: exists
          ? d.modalities.filter((m) => m !== mod)
          : [...d.modalities, mod],
      };
    });
  }

  const previewMatches = React.useMemo(() => {
    return opportunities
      .slice(0, 5)
      .map((opp) => ({
        opp,
        eligibility: evaluateEligibility(draft, opp),
        match: calculateOpportunityMatch(draft, opp),
      }))
      .sort((a, b) => b.match.score - a.match.score);
  }, [draft, opportunities]);

  const completenessPct = React.useMemo(() => computeProfileCompleteness(draft), [draft]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
            {onboardingMode
              ? isEn
                ? 'Quick onboarding — Career DNA'
                : 'Onboarding rápido — Career DNA'
              : 'Career DNA'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isEn
              ? 'Your structured profile powers the Eligibility Engine, Match Score, Smart CV Builder, Skill Gap, and Interview Simulator.'
              : 'Tu perfil estructurado alimenta el Eligibility Engine, Match Score, Smart CV Builder, Skill Gap y Simulador de Entrevistas.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FileUp className="w-4 h-4" />
            {isEn ? 'Import CV (PDF/DOCX)' : 'Importar CV (PDF/DOCX)'}
          </button>
          <button
            type="button"
            onClick={() => void handleSave(true)}
            disabled={saving || !draft.fullName.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saving
              ? isEn
                ? 'Saving...'
                : 'Guardando...'
              : savedNotice
                ? isEn
                  ? 'Profile saved'
                  : 'Perfil guardado'
                : isEn
                  ? 'Save Career DNA'
                  : 'Guardar Career DNA'}
          </button>
        </div>
      </div>

      {/* Completeness & Cross-Feature Impact Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="space-y-1 flex-1 max-w-md">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {isEn ? 'Career DNA completeness' : 'Completitud de tu Career DNA'}
            </span>
            <span className="font-mono font-bold text-blue-600 dark:text-blue-400 tabular-nums">
              {completenessPct}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-blue-600 dark:bg-blue-500 transition-all duration-300"
              style={{ width: `${completenessPct}%` }}
            />
          </div>
        </div>
        <p className="text-slate-500 dark:text-slate-400">
          {isEn ? (
            <>
              Syncs in real time with <span className="font-medium text-slate-700 dark:text-slate-300">Jobs</span>,{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">ATS Analyzer</span>, and{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">Interviews</span>.
            </>
          ) : (
            <>
              Se sincroniza en tiempo real con <span className="font-medium text-slate-700 dark:text-slate-300">Empleos</span>,{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">Analizador ATS</span> y{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">Entrevistas</span>.
            </>
          )}
        </p>
      </div>

      {onboardingMode && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {onboardingSteps.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setStep(idx)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  step === idx
                    ? 'bg-blue-600 text-white'
                    : idx < step
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {step >= 5 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-3">
              {step === 5 && (
                <div className="text-xs space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {isEn
                      ? 'Step 6: Preliminary eligibility analysis with your current profile'
                      : 'Paso 6: Análisis preliminar de elegibilidad con tus datos actuales'}
                  </p>
                  {previewMatches.slice(0, 3).map(({ opp, eligibility }) => (
                    <div
                      key={opp.id}
                      className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span>
                        {opp.title} ({opp.company})
                      </span>
                      <span className="font-medium text-blue-600 dark:text-blue-400">
                        {getEligibilitySummaryLabel(language, eligibility)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {step === 6 && (
                <div className="text-xs space-y-2">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {isEn
                      ? 'Step 7: First compatible opportunities detected'
                      : 'Paso 7: Primeras oportunidades compatibles detectadas'}
                  </p>
                  {previewMatches.map(({ opp, match }) => (
                    <div
                      key={opp.id}
                      className="flex items-center justify-between py-2 border-b border-slate-100 dark:border-slate-800"
                    >
                      <span>
                        {opp.title} · {opp.country}
                      </span>
                      <span className="font-mono font-bold tabular-nums">{match.score}%</span>
                    </div>
                  ))}
                </div>
              )}

              {step === 7 && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {isEn
                      ? 'Step 8: Save your Career DNA and generate your first ATS-friendly CV in the Smart CV Builder.'
                      : 'Paso 8: Guarda tu Career DNA y genera tu primer CV compatible con ATS en el Smart CV Builder.'}
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      await handleSave(true);
                      onExitOnboardingToCv();
                    }}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
                  >
                    {isEn ? 'Finish & open Smart CV Builder' : 'Finalizar e ir al Smart CV Builder'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-between pt-2">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
              className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 disabled:opacity-40"
            >
              {isEn ? 'Previous step' : 'Paso anterior'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (step < onboardingSteps.length - 1) setStep((s) => s + 1);
                else void handleSave(true);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
            >
              {step < onboardingSteps.length - 1
                ? isEn
                  ? 'Next step'
                  : 'Siguiente paso'
                : isEn
                  ? 'Complete onboarding'
                  : 'Completar onboarding'}
            </button>
          </div>
        </div>
      )}

      {/* Full Career DNA Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-6">
          {/* Identity & Location */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              {isEn ? 'Identity, residence & work permits' : 'Identidad, residencia y permisos'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label htmlFor="dna-name" className="block mb-1 text-slate-600 dark:text-slate-300">
                  {isEn ? 'Full name' : 'Nombre completo'}
                </label>
                <input
                  id="dna-name"
                  type="text"
                  value={draft.fullName}
                  onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="dna-birth" className="block mb-1 text-slate-600 dark:text-slate-300">
                  {isEn ? 'Birth year (for minimum age checks)' : 'Año de nacimiento (para validar edad mínima)'}
                </label>
                <input
                  id="dna-birth"
                  type="number"
                  min={1950}
                  max={2015}
                  value={draft.birthYear ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      birthYear: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="dna-headline" className="block mb-1 text-slate-600 dark:text-slate-300">
                  {isEn ? 'Professional headline' : 'Titular profesional'}
                </label>
                <input
                  id="dna-headline"
                  type="text"
                  value={draft.headline}
                  onChange={(e) => setDraft({ ...draft, headline: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="dna-res" className="block mb-1 text-slate-600 dark:text-slate-300">
                  {isEn ? 'Country of residence' : 'País de residencia'}
                </label>
                <input
                  id="dna-res"
                  type="text"
                  value={draft.residenceCountry}
                  onChange={(e) =>
                    setDraft({ ...draft, residenceCountry: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label htmlFor="dna-avail" className="block mb-1 text-slate-600 dark:text-slate-300">
                  {isEn ? 'Availability' : 'Disponibilidad'}
                </label>
                <input
                  id="dna-avail"
                  type="text"
                  value={draft.availability}
                  onChange={(e) => setDraft({ ...draft, availability: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            {/* Work authorized countries */}
            <div className="space-y-2 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                {isEn ? 'Countries where you are legally authorized to work:' : 'Países donde puedes trabajar legalmente:'}
              </p>
              <div className="flex flex-wrap gap-2">
                {draft.workAuthorizedCountries.map((country) => (
                  <button
                    key={country}
                    type="button"
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        workAuthorizedCountries: d.workAuthorizedCountries.filter(
                          (c) => c !== country,
                        ),
                      }))
                    }
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    {country} ×
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  aria-label={isEn ? 'Add work authorized country' : 'Añadir país autorizado para trabajar'}
                  value={countryInput}
                  onChange={(e) => setCountryInput(e.target.value)}
                  placeholder={isEn ? 'Add country (e.g. Spain, Canada)' : 'Añadir país (ej. Spain, Canada)'}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={addAuthorizedCountry}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium"
                >
                  {isEn ? 'Add' : 'Añadir'}
                </button>
              </div>
            </div>

            {/* Modalities */}
            <div className="space-y-2 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                {isEn ? 'Modality preferences:' : 'Preferencias de modalidad:'}
              </p>
              <div className="flex flex-wrap gap-2">
                {(['remote', 'hybrid', 'onsite'] as Modality[]).map((mod) => (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => toggleModality(mod)}
                    className={`px-3 py-1.5 rounded-lg font-medium border transition-colors ${
                      draft.modalities.includes(mod)
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {isEn
                      ? mod === 'remote'
                        ? 'Remote'
                        : mod === 'hybrid'
                          ? 'Hybrid'
                          : 'On-site'
                      : mod === 'remote'
                        ? 'Remoto'
                        : mod === 'hybrid'
                          ? 'Híbrido'
                          : 'Presencial'}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Education */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                {isEn ? 'Education' : 'Educación'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    education: [
                      ...d.education,
                      {
                        id: `edu_${Date.now()}`,
                        institution: '',
                        degree: '',
                        level: 'undergraduate',
                        field: '',
                        startYear: '2024',
                        endYear: '2028',
                        current: true,
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                {isEn ? 'Add education' : 'Añadir formación'}
              </button>
            </div>

            <div className="space-y-4">
              {draft.education.map((edu, idx) => (
                <div
                  key={edu.id}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-4 border-b last:border-b-0 border-slate-100 dark:border-slate-800 text-xs"
                >
                  <input
                    type="text"
                    aria-label={`Institución ${idx + 1}`}
                    value={edu.institution}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, institution: e.target.value };
                      setDraft({ ...draft, education: next });
                    }}
                    placeholder={isEn ? 'University or school' : 'Universidad o escuela'}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    aria-label={isEn ? `Degree ${idx + 1}` : `Título ${idx + 1}`}
                    value={edu.degree}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, degree: e.target.value };
                      setDraft({ ...draft, education: next });
                    }}
                    placeholder={isEn ? 'Degree / Major' : 'Carrera / Grado'}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <select
                    aria-label={isEn ? `Education level ${idx + 1}` : `Nivel educativo ${idx + 1}`}
                    value={edu.level}
                    onChange={(e) => {
                      const next = [...draft.education];
                      next[idx] = { ...edu, level: e.target.value as EducationLevel };
                      setDraft({ ...draft, education: next });
                    }}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  >
                    <option value="high-school">{isEn ? 'High School' : 'Secundaria / Bachillerato'}</option>
                    <option value="undergraduate">{isEn ? 'Undergraduate' : 'Universitario (Grado)'}</option>
                    <option value="recent-grad">{isEn ? 'Recent graduate' : 'Recién graduado'}</option>
                    <option value="graduate">{isEn ? 'Graduate / Master’s' : 'Posgrado / Maestría'}</option>
                    <option value="phd">{isEn ? 'PhD / Doctorate' : 'Doctorado'}</option>
                  </select>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label={isEn ? `Field of study ${idx + 1}` : `Campo de estudio ${idx + 1}`}
                      value={edu.field}
                      onChange={(e) => {
                        const next = [...draft.education];
                        next[idx] = { ...edu, field: e.target.value };
                        setDraft({ ...draft, education: next });
                      }}
                      placeholder={isEn ? 'Field of study' : 'Área de estudio'}
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      aria-label={`Eliminar educación ${idx + 1}`}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          education: d.education.filter((x) => x.id !== edu.id),
                        }))
                      }
                      className="p-2 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Experience & Projects */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                {isEn ? 'Experience & real projects' : 'Experiencia y proyectos reales'}
              </h3>
              <div className="flex gap-3 text-xs">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      experience: [
                        ...d.experience,
                        {
                          id: `exp_${Date.now()}`,
                          role: '',
                          organization: '',
                          durationMonths: 3,
                          summary: '',
                        },
                      ],
                    }))
                  }
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  {isEn ? '+ Experience' : '+ Experiencia'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      projects: [
                        ...d.projects,
                        {
                          id: `proj_${Date.now()}`,
                          name: '',
                          description: '',
                          technologies: [],
                        },
                      ],
                    }))
                  }
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  {isEn ? '+ Project' : '+ Proyecto'}
                </button>
              </div>
            </div>

            {draft.experience.map((exp, idx) => (
              <div
                key={exp.id}
                className="space-y-2 pb-3 border-b border-slate-100 dark:border-slate-800 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={exp.role}
                    onChange={(e) => {
                      const next = [...draft.experience];
                      next[idx] = { ...exp, role: e.target.value };
                      setDraft({ ...draft, experience: next });
                    }}
                    placeholder={isEn ? 'Role' : 'Rol'}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={exp.organization}
                    onChange={(e) => {
                      const next = [...draft.experience];
                      next[idx] = { ...exp, organization: e.target.value };
                      setDraft({ ...draft, experience: next });
                    }}
                    placeholder={isEn ? 'Organization' : 'Organización'}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={120}
                      value={exp.durationMonths}
                      onChange={(e) => {
                        const next = [...draft.experience];
                        next[idx] = { ...exp, durationMonths: Number(e.target.value) };
                        setDraft({ ...draft, experience: next });
                      }}
                      placeholder={isEn ? 'Months' : 'Meses'}
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                    />
                    <span className="text-slate-400">{isEn ? 'mo' : 'meses'}</span>
                    <button
                      type="button"
                      aria-label={isEn ? `Remove experience ${idx + 1}` : `Eliminar experiencia ${idx + 1}`}
                      onClick={() =>
                        setDraft((d) => ({
                          ...d,
                          experience: d.experience.filter((x) => x.id !== exp.id),
                        }))
                      }
                      className="ml-auto p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  value={exp.summary}
                  onChange={(e) => {
                    const next = [...draft.experience];
                    next[idx] = { ...exp, summary: e.target.value };
                    setDraft({ ...draft, experience: next });
                  }}
                  placeholder={isEn ? 'Brief factual summary of responsibilities' : 'Resumen verídico de responsabilidades'}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            ))}

            {draft.projects.map((proj, idx) => (
              <div
                key={proj.id}
                className="space-y-2 pb-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800 text-xs"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={proj.name}
                    onChange={(e) => {
                      const next = [...draft.projects];
                      next[idx] = { ...proj, name: e.target.value };
                      setDraft({ ...draft, projects: next });
                    }}
                    placeholder={isEn ? 'Project name' : 'Nombre del proyecto'}
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    aria-label={isEn ? `Remove project ${idx + 1}` : `Eliminar proyecto ${idx + 1}`}
                    onClick={() =>
                      setDraft((d) => ({
                        ...d,
                        projects: d.projects.filter((x) => x.id !== proj.id),
                      }))
                    }
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <input
                  type="text"
                  value={proj.description}
                  onChange={(e) => {
                    const next = [...draft.projects];
                    next[idx] = { ...proj, description: e.target.value };
                    setDraft({ ...draft, projects: next });
                  }}
                  placeholder={isEn ? 'What you built and tools used' : 'Qué construiste y qué herramientas usaste'}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
            ))}
          </section>
        </div>

        {/* Right column: Skills, Languages, Target Areas, Certifications */}
        <div className="lg:col-span-5 space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              {isEn ? 'Verified skills' : 'Habilidades verificadas'}
            </h3>
            <div className="flex flex-wrap gap-2">
              {draft.skills.map((skill) => (
                <button
                  key={skill}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      skills: d.skills.filter((s) => s !== skill),
                    }))
                  }
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-red-50 dark:hover:bg-red-950/30"
                >
                  {skill} ×
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Añadir habilidad"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkill();
                  }
                }}
                placeholder={isEn ? 'e.g. Docker, Figma, PyTorch' : 'Ej. Docker, Figma, PyTorch'}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={addSkill}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium"
              >
                {isEn ? 'Add' : 'Añadir'}
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              {isEn ? 'Target career fields' : 'Áreas profesionales objetivo'}
            </h3>
            <div className="flex flex-wrap gap-2">
              {draft.targetAreas.map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      targetAreas: d.targetAreas.filter((a) => a !== area),
                    }))
                  }
                  className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200"
                >
                  {area} ×
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label={isEn ? 'Add target field' : 'Añadir área objetivo'}
                value={areaInput}
                onChange={(e) => setAreaInput(e.target.value)}
                placeholder={isEn ? 'e.g. Machine Learning, Product' : 'Ej. Machine Learning, Product'}
                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={addTargetArea}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium"
              >
                {isEn ? 'Add' : 'Añadir'}
              </button>
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                {isEn ? 'Languages' : 'Idiomas'}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setDraft((d) => ({
                    ...d,
                    languages: [...d.languages, { language: 'French', level: 'B1' }],
                  }))
                }
                className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
              >
                {isEn ? '+ Language' : '+ Idioma'}
              </button>
            </div>
            {draft.languages.map((lang, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  aria-label={`Idioma ${idx + 1}`}
                  value={lang.language}
                  onChange={(e) => {
                    const next = [...draft.languages];
                    next[idx] = { ...lang, language: e.target.value };
                    setDraft({ ...draft, languages: next });
                  }}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <select
                  aria-label={`Nivel de idioma ${idx + 1}`}
                  value={lang.level}
                  onChange={(e) => {
                    const next = [...draft.languages];
                    next[idx] = {
                      ...lang,
                      level: e.target.value as CareerDna['languages'][number]['level'],
                    };
                    setDraft({ ...draft, languages: next });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                >
                  {['Native', 'C2', 'C1', 'B2', 'B1', 'A2', 'A1'].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  aria-label={`Eliminar idioma ${idx + 1}`}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      languages: d.languages.filter((_, i) => i !== idx),
                    }))
                  }
                  className="p-1 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </section>

          {/* Master Contact & Links */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              {isEn ? 'Contact & professional links' : 'Contacto y enlaces profesionales'}
            </h3>
            <div className="space-y-2.5">
              <input
                type="email"
                aria-label="Email profesional"
                value={draft.contact?.email ?? ''}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    contact: { ...(d.contact ?? {}), email: e.target.value },
                  }))
                }
                placeholder={isEn ? 'Professional email' : 'Email profesional'}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                aria-label={isEn ? 'Phone' : 'Teléfono'}
                value={draft.contact?.phone ?? ''}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    contact: { ...(d.contact ?? {}), phone: e.target.value },
                  }))
                }
                placeholder={isEn ? 'Phone' : 'Teléfono'}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                aria-label={isEn ? 'City & country' : 'Ciudad y país'}
                value={draft.contact?.location ?? ''}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    contact: { ...(d.contact ?? {}), location: e.target.value },
                  }))
                }
                placeholder={isEn ? 'Location (e.g. Madrid, Spain)' : 'Ubicación (ej. Madrid, España)'}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                aria-label="LinkedIn"
                value={draft.contact?.linkedin ?? ''}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    contact: { ...(d.contact ?? {}), linkedin: e.target.value },
                  }))
                }
                placeholder="linkedin.com/in/username"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                aria-label="GitHub"
                value={draft.contact?.github ?? ''}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    contact: { ...(d.contact ?? {}), github: e.target.value },
                  }))
                }
                placeholder="github.com/username"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
          </section>

          {/* Awards, Publications & Extracurriculars */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                {isEn ? 'Awards, publications & leadership' : 'Premios, publicaciones y liderazgo'}
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      awards: [
                        ...(d.awards ?? []),
                        { id: `aw_${Date.now()}`, title: '', issuer: '', year: '2026' },
                      ],
                    }))
                  }
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  {isEn ? '+ Award' : '+ Premio'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      extracurriculars: [
                        ...(d.extracurriculars ?? []),
                        { id: `ext_${Date.now()}`, role: '', organization: '', period: '', description: '' },
                      ],
                    }))
                  }
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  {isEn ? '+ Activity' : '+ Actividad'}
                </button>
              </div>
            </div>

            {(draft.awards ?? []).map((aw, idx) => (
              <div key={aw.id} className="flex items-center gap-2">
                <input
                  type="text"
                  value={aw.title}
                  onChange={(e) => {
                    const next = [...(draft.awards ?? [])];
                    next[idx] = { ...aw, title: e.target.value };
                    setDraft({ ...draft, awards: next });
                  }}
                  placeholder={isEn ? 'Award or scholarship' : 'Premio o beca'}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  aria-label={isEn ? `Remove award ${idx + 1}` : `Eliminar premio ${idx + 1}`}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      awards: (d.awards ?? []).filter((x) => x.id !== aw.id),
                    }))
                  }
                  className="p-1 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

            {(draft.extracurriculars ?? []).map((ext, idx) => (
              <div key={ext.id} className="flex items-center gap-2">
                <input
                  type="text"
                  value={ext.role}
                  onChange={(e) => {
                    const next = [...(draft.extracurriculars ?? [])];
                    next[idx] = { ...ext, role: e.target.value };
                    setDraft({ ...draft, extracurriculars: next });
                  }}
                  placeholder={isEn ? 'Extracurricular role or club' : 'Rol extracurricular o club'}
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  aria-label={isEn ? `Remove activity ${idx + 1}` : `Eliminar actividad ${idx + 1}`}
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      extracurriculars: (d.extracurriculars ?? []).filter((x) => x.id !== ext.id),
                    }))
                  }
                  className="p-1 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

            {(draft.importedResumes ?? []).length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                <p className="font-semibold text-slate-700 dark:text-slate-300">
                  {isEn ? 'Recently imported CVs' : 'CVs importados recientemente'}
                </p>
                {(draft.importedResumes ?? []).slice(0, 4).map((imp) => (
                  <p key={imp.id} className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {imp.fileName} ({imp.sourceType.toUpperCase()}) · {imp.summaryNote}
                  </p>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {showImportModal && (
        <CvImportModal
          dna={draft}
          onClose={() => setShowImportModal(false)}
          onMergeConfirm={async (updated) => {
            setDraft(updated);
            await onSaveDna(updated, false);
          }}
        />
      )}
    </div>
  );
};
