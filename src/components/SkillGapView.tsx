import React from 'react';
import {
  Award,
  CheckSquare,
  FileCheck2,
  Loader2,
  MessageSquare,
  Search,
  Sparkles,
  Square,
} from 'lucide-react';
import type { CareerDna, Opportunity, SkillLearningPlan } from '../types/radar';
import { analyzeLocalSkillGaps } from '../utils/opportunityFilter';
import { generateAiSkillPlan } from '../services/aiService';
import { t } from '../utils/i18n';

interface SkillGapViewProps {
  dna: CareerDna;
  opportunities: Opportunity[];
  skillPlans: SkillLearningPlan[];
  language: 'es' | 'en';
  onSaveSkillPlan: (plan: SkillLearningPlan, isCreate: boolean) => Promise<void> | void;
  onNavigateToCv?: (opp?: Opportunity) => void;
  onNavigateToInterview?: (roleTitle: string, opp?: Opportunity) => void;
}

export const SkillGapView: React.FC<SkillGapViewProps> = ({
  dna,
  opportunities,
  skillPlans,
  language,
  onSaveSkillPlan,
  onNavigateToCv,
  onNavigateToInterview,
}) => {
  const isEn = language === 'en';
  const rankedOpportunities = React.useMemo(() => {
    const userLevels = new Set(dna.education.map((e) => e.level));
    const isGrad = userLevels.has('phd') || userLevels.has('graduate');
    const targets = dna.targetAreas.map((a) => a.toLowerCase());
    return [...opportunities].sort((a, b) => {
      const scoreOpp = (o: Opportunity) => {
        let s = Math.min(20, (o.requiredSkills.length + o.preferredSkills.length) * 4);
        const tl = o.title.toLowerCase();
        const isPhd = /\bph\.?d\b/.test(tl) && !/\b(bs|bachelor|undergrad)/.test(tl);
        if (isPhd && !isGrad) s -= 15;
        if (targets.some((t) => tl.includes(t) || o.area.toLowerCase().includes(t))) s += 10;
        if (/\b(software|swe|sde|data|ml|ai|product|design|backend|frontend)\b/.test(tl)) s += 5;
        return s;
      };
      return scoreOpp(b) - scoreOpp(a);
    });
  }, [dna.education, dna.targetAreas, opportunities]);

  const [selectedOppIds, setSelectedOppIds] = React.useState<string[]>(() =>
    rankedOpportunities.slice(0, 4).map((o) => o.id),
  );
  const [oppSearch, setOppSearch] = React.useState('');
  const [targetRoleInput, setTargetRoleInput] = React.useState(
    dna.targetAreas[0] || 'Software Engineering Intern',
  );
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const visibleCatalogOpps = React.useMemo(() => {
    const q = oppSearch.trim().toLowerCase();
    const matched = q
      ? rankedOpportunities.filter(
          (o) =>
            o.title.toLowerCase().includes(q) ||
            o.company.toLowerCase().includes(q) ||
            o.requiredSkills.some((s) => s.toLowerCase().includes(q)),
        )
      : rankedOpportunities;
    const pinned = opportunities.filter((o) => selectedOppIds.includes(o.id));
    const combined = [...pinned];
    for (const item of matched) {
      if (!combined.some((c) => c.id === item.id)) {
        combined.push(item);
      }
      if (combined.length >= 16) break;
    }
    return combined;
  }, [opportunities, oppSearch, rankedOpportunities, selectedOppIds]);

  const selectedOpps = React.useMemo(() => {
    return opportunities.filter((o) => selectedOppIds.includes(o.id));
  }, [opportunities, selectedOppIds]);

  const gapReport = React.useMemo(() => {
    return analyzeLocalSkillGaps(dna, selectedOpps);
  }, [dna, selectedOpps]);

  async function createStructuredLocalPlan() {
    const missingNames = gapReport.missingSkills.map((m) => m.skill);
    const focusSkills = missingNames.length > 0 ? missingNames.slice(0, 4) : ['System Design', 'Testing'];
    const role = targetRoleInput.trim() || 'Early Career Role';
    const newPlan: SkillLearningPlan = {
      id: `plan_${Date.now()}`,
      uid: dna.uid,
      targetRole: role,
      missingSkills: missingNames.slice(0, 15),
      recommendedProjects: focusSkills.map((s) =>
        isEn
          ? `Hands-on mini project using ${s} integrated with your current stack (${dna.skills.slice(0, 2).join(', ') || 'Git'})`
          : `Mini proyecto práctico aplicando ${s} integrado con tu stack actual (${dna.skills.slice(0, 2).join(', ') || 'Git'})`,
      ),
      recommendedCertifications: isEn
        ? [
            'Official documentation and guided lab for the target tool',
            'Applied course with an evaluated project in a public repo',
          ]
        : [
            'Documentación oficial y laboratorio guiado de la herramienta objetivo',
            'Curso aplicado con proyecto evaluable en repositorio público',
          ],
      tasks: focusSkills.map((s, idx) => ({
        id: `task_${Date.now()}_${idx}`,
        title: isEn
          ? `Complete a guided tutorial and real exercise using ${s} for ${role}`
          : `Completar guía práctica y ejercicio real usando ${s} para ${role}`,
        week: (idx % 4) + 1,
        completed: false,
      })),
    };
    await onSaveSkillPlan(newPlan, true);
    setError(null);
  }

  async function handleGeneratePlan() {
    setLoading(true);
    setError(null);
    try {
      const missingNames = gapReport.missingSkills.map((m) => m.skill);
      const aiRes = await generateAiSkillPlan(
        dna,
        targetRoleInput.trim() || 'Early Career Role',
        missingNames,
        language,
      );
      const newPlan: SkillLearningPlan = {
        id: `plan_${Date.now()}`,
        uid: dna.uid,
        targetRole: targetRoleInput.trim() || 'Early Career Role',
        missingSkills: missingNames.slice(0, 15),
        recommendedProjects: aiRes.recommendedProjects ?? [],
        recommendedCertifications: aiRes.recommendedCertifications ?? [],
        tasks: (aiRes.tasks ?? []).map((task, i) => ({
          id: `task_${Date.now()}_${i}`,
          title: task.title,
          week: task.week || 1,
          completed: false,
        })),
      };
      await onSaveSkillPlan(newPlan, true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not generate AI roadmap right now. You can build a structured baseline plan from your real gaps.'
            : 'No se pudo generar el plan con IA. Puedes crear un plan base estructurado con tus brechas reales.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function toggleTask(plan: SkillLearningPlan, taskId: string) {
    const updated: SkillLearningPlan = {
      ...plan,
      tasks: plan.tasks.map((task) =>
        task.id === taskId ? { ...task, completed: !task.completed } : task,
      ),
    };
    await onSaveSkillPlan(updated, false);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-50">
          {t(language, 'skillTitle')}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t(language, 'skillSubtitle')}
        </p>
      </div>

      {/* Target Opportunities Selector */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              {isEn
                ? `Target reference internships (${selectedOpps.length})`
                : `Oportunidades objetivo de referencia (${selectedOpps.length})`}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(language, 'skillNoVacancies')}
            </p>
          </div>
          <div className="text-right">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-50 tabular-nums">
              {gapReport.coveragePercent}%
            </span>
            <span className="block text-[11px] text-slate-500 dark:text-slate-400">
              {isEn ? 'Current coverage' : 'Cobertura actual'}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label={isEn ? 'Search active roles for skill gap analysis' : 'Buscar vacantes activas para analizar brechas'}
              value={oppSearch}
              onChange={(e) => setOppSearch(e.target.value)}
              placeholder={
                isEn
                  ? `Search ${opportunities.length} roles by title, company, or skill...`
                  : `Buscar entre ${opportunities.length} vacantes por puesto, empresa o skill...`
              }
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSelectedOppIds(visibleCatalogOpps.slice(0, 5).map((o) => o.id))}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              {isEn ? 'Select 5 visible' : 'Seleccionar 5 visibles'}
            </button>
            {selectedOppIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedOppIds([])}
                className="px-2.5 py-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 whitespace-nowrap"
              >
                {t(language, 'skillClearSelection')}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          {visibleCatalogOpps.map((opp) => {
            const checked = selectedOppIds.includes(opp.id);
            return (
              <button
                key={opp.id}
                type="button"
                onClick={() =>
                  setSelectedOppIds((prev) =>
                    checked ? prev.filter((id) => id !== opp.id) : [...prev, opp.id],
                  )
                }
                className={`p-3 rounded-lg border text-left transition-colors ${
                  checked
                    ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <span className="block font-semibold truncate">{opp.title}</span>
                <span className="block text-[11px] opacity-80 truncate">{opp.company}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div>
            <h4 className="font-semibold text-slate-800 dark:text-slate-200 mb-2">
              {t(language, 'skillMissing')}
            </h4>
            {gapReport.missingSkills.length === 0 ? (
              <p className="text-emerald-700 dark:text-emerald-400">
                {t(language, 'skillAllCovered')}
              </p>
            ) : (
              <ul className="space-y-1.5">
                {gapReport.missingSkills.map((item) => (
                  <li key={item.skill} className="flex justify-between">
                    <span className="text-slate-700 dark:text-slate-300">{item.skill}</span>
                    <span className="font-mono text-amber-700 dark:text-amber-400 tabular-nums">
                      {isEn ? `In ${item.frequency} role(s)` : `En ${item.frequency} vacante(s)`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h4 className="font-semibold text-slate-800 dark:text-slate-200 mb-2">
              {t(language, 'skillCovered')} ({gapReport.coveredSkills.length})
            </h4>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {gapReport.coveredSkills.join(' · ') ||
                (isEn ? 'Add skills in Profile' : 'Añade habilidades en Perfil')}
            </p>
          </div>
        </div>

        {/* AI Plan Generator */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            aria-label={t(language, 'skillTargetLabel')}
            value={targetRoleInput}
            onChange={(e) => setTargetRoleInput(e.target.value)}
            placeholder={t(language, 'skillTargetPlaceholder')}
            className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={handleGeneratePlan}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {loading ? t(language, 'skillGeneratingPlan') : t(language, 'skillGeneratePlan')}
          </button>
        </div>
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void createStructuredLocalPlan()}
              className="px-3 py-1.5 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 whitespace-nowrap"
            >
              {isEn ? 'Create baseline roadmap from real gaps' : 'Crear plan base con brechas reales'}
            </button>
          </div>
        )}
      </section>

      {/* Active Learning Plans */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {skillPlans.map((plan) => {
          const done = plan.tasks.filter((task) => task.completed).length;
          const pct = plan.tasks.length ? Math.round((done / plan.tasks.length) * 100) : 0;
          return (
            <article
              key={plan.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-slate-500 dark:text-slate-400">{t(language, 'skillRoadmapTitle')}</p>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
                    {plan.targetRole}
                  </h3>
                </div>
                <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  {pct}% ({done}/{plan.tasks.length})
                </span>
              </div>

              {plan.recommendedProjects.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                    {isEn ? 'Recommended projects' : 'Proyectos recomendados'}
                  </h4>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600 dark:text-slate-300">
                    {plan.recommendedProjects.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              )}

              {plan.recommendedCertifications.length > 0 && (
                <div>
                  <h4 className="font-semibold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    {isEn ? 'Useful certifications' : 'Certificaciones útiles'}
                  </h4>
                  <p className="text-slate-600 dark:text-slate-300">
                    {plan.recommendedCertifications.join(' · ')}
                  </p>
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <h4 className="font-semibold text-slate-800 dark:text-slate-200">
                  {isEn ? 'Weekly progress checklist' : 'Lista de progreso semanal'}
                </h4>
                {plan.tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => void toggleTask(plan, task.id)}
                    className="w-full flex items-start gap-2.5 text-left py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded px-1.5"
                  >
                    {task.completed ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <span
                      className={
                        task.completed
                          ? 'line-through text-slate-400'
                          : 'text-slate-800 dark:text-slate-200'
                      }
                    >
                      <span className="font-mono text-slate-400 mr-1.5">
                        {isEn ? `W${task.week}` : `S${task.week}`}
                      </span>
                      {task.title}
                    </span>
                  </button>
                ))}
              </div>

              {(onNavigateToCv || onNavigateToInterview) && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
                  {onNavigateToCv && (
                    <button
                      type="button"
                      onClick={() => onNavigateToCv(selectedOpps[0])}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                    >
                      <FileCheck2 className="w-3.5 h-3.5" />
                      {t(language, 'skillOpenCv')}
                    </button>
                  )}
                  {onNavigateToInterview && (
                    <button
                      type="button"
                      onClick={() => onNavigateToInterview(plan.targetRole, selectedOpps[0])}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      {isEn ? 'Practice interview' : 'Practicar entrevista'}
                    </button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
};
