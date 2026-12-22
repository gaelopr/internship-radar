import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  GripVertical,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  CareerDna,
  CvDocumentSnapshot,
  CvSectionKey,
  CvVersion,
} from '../../types/radar';
import { ALL_CV_SECTION_KEYS, DEFAULT_CV_SECTION_ORDER, resolveEffectiveProfileForCv } from '../../utils/cvPdfHelper';

interface CvLeftEditorPanelProps {
  draft: CvVersion;
  dna: CareerDna;
  onChangeDraft: React.Dispatch<React.SetStateAction<CvVersion>>;
  onFocusBulletForAi: (bulletIndex: number) => void;
  onSyncContactToMaster?: (contactPatch: NonNullable<CareerDna['contact']>, fullName?: string) => void;
}

const SECTION_LABELS: Record<CvSectionKey, string> = {
  summary: 'Resumen profesional',
  experience: 'Experiencia y logros',
  education: 'Educación',
  projects: 'Proyectos',
  skills: 'Habilidades',
  certifications: 'Certificaciones',
  awards: 'Premios y distinciones',
  publications: 'Publicaciones',
  extracurriculars: 'Extracurriculares',
  languages: 'Idiomas',
  custom: 'Secciones adicionales',
};

export const CvLeftEditorPanel: React.FC<CvLeftEditorPanelProps> = ({
  draft,
  dna,
  onChangeDraft,
  onFocusBulletForAi,
  onSyncContactToMaster,
}) => {
  const [expandedSection, setExpandedSection] = React.useState<CvSectionKey | 'header'>('experience');
  const [newHighlight, setNewHighlight] = React.useState('');
  const [newSkillInput, setNewSkillInput] = React.useState('');
  const [dragKey, setDragKey] = React.useState<CvSectionKey | null>(null);

  const effective = React.useMemo(
    () => resolveEffectiveProfileForCv(dna, draft.documentSnapshot),
    [dna, draft.documentSnapshot],
  );

  const activeOrder = React.useMemo<CvSectionKey[]>(() => {
    const base =
      draft.sectionOrder && draft.sectionOrder.length > 0
        ? draft.sectionOrder
        : DEFAULT_CV_SECTION_ORDER[draft.template] || DEFAULT_CV_SECTION_ORDER['ats-classic'];
    const missing = ALL_CV_SECTION_KEYS.filter((k) => !base.includes(k));
    return [...base, ...missing];
  }, [draft.sectionOrder, draft.template]);

  const hiddenSet = React.useMemo(
    () => new Set<CvSectionKey>(draft.hiddenSections ?? []),
    [draft.hiddenSections],
  );

  function updateSnapshot(patch: Partial<CvDocumentSnapshot>) {
    onChangeDraft((prev) => ({
      ...prev,
      documentSnapshot: {
        ...(prev.documentSnapshot ?? {}),
        ...patch,
      },
    }));
  }

  function toggleHidden(key: CvSectionKey) {
    onChangeDraft((prev) => {
      const current = new Set(prev.hiddenSections ?? []);
      if (current.has(key)) current.delete(key);
      else current.add(key);
      return { ...prev, hiddenSections: Array.from(current) };
    });
  }

  function moveSection(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= activeOrder.length) return;
    const next = [...activeOrder];
    [next[index], next[target]] = [next[target], next[index]];
    onChangeDraft((prev) => ({ ...prev, sectionOrder: next }));
  }

  function handleDropOn(targetKey: CvSectionKey) {
    if (!dragKey || dragKey === targetKey) return;
    const fromIdx = activeOrder.indexOf(dragKey);
    const toIdx = activeOrder.indexOf(targetKey);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...activeOrder];
    const [removed] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, removed);
    onChangeDraft((prev) => ({ ...prev, sectionOrder: next }));
    setDragKey(null);
  }

  function addNewHighlight() {
    const val = newHighlight.trim();
    if (!val) return;
    onChangeDraft((prev) => ({
      ...prev,
      highlights: [...prev.highlights, val],
    }));
    setNewHighlight('');
  }

  function addCustomSkill() {
    const val = newSkillInput.trim();
    if (!val) return;
    onChangeDraft((prev) => {
      if (prev.selectedSkills.some((s) => s.toLowerCase() === val.toLowerCase())) return prev;
      return { ...prev, selectedSkills: [...prev.selectedSkills, val] };
    });
    setNewSkillInput('');
  }

  const allAvailableSkills = React.useMemo(() => {
    const combined = [...dna.skills, ...draft.selectedSkills];
    const seen = new Set<string>();
    return combined.filter((s) => {
      const k = s.trim().toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [dna.skills, draft.selectedSkills]);

  return (
    <aside
      aria-label="Editor de contenido y secciones del CV"
      className="space-y-3 text-xs"
      data-print-hide="true"
    >
      {/* Version Identity Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
            Documento activo
          </h3>
          {draft.documentSnapshot && (
            <button
              type="button"
              onClick={() =>
                onChangeDraft((prev) => ({ ...prev, documentSnapshot: undefined }))
              }
              title="Restablecer campos desde tu Perfil Maestro"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              Sincronizar Master
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          <div>
            <label htmlFor="cv-studio-name" className="block mb-1 text-slate-500 dark:text-slate-400">
              Nombre de versión
            </label>
            <input
              id="cv-studio-name"
              type="text"
              value={draft.name}
              onChange={(e) => onChangeDraft((p) => ({ ...p, name: e.target.value }))}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label htmlFor="cv-studio-role" className="block mb-1 text-slate-500 dark:text-slate-400">
              Puesto objetivo
            </label>
            <input
              id="cv-studio-role"
              type="text"
              value={draft.targetRole}
              onChange={(e) => onChangeDraft((p) => ({ ...p, targetRole: e.target.value }))}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      </div>

      {/* Contact & Header Accordion */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <button
          type="button"
          onClick={() =>
            setExpandedSection((cur) => (cur === 'header' ? 'experience' : 'header'))
          }
          className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
        >
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Datos personales y enlaces
          </span>
          {expandedSection === 'header' ? (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {expandedSection === 'header' && (
          <div className="px-4 pb-4 pt-1 space-y-2.5 border-t border-slate-100 dark:border-slate-800">
            <div>
              <label htmlFor="cv-contact-fullname" className="block mb-1 text-slate-500 dark:text-slate-400">
                Nombre completo
              </label>
              <input
                id="cv-contact-fullname"
                type="text"
                value={effective.fullName}
                onChange={(e) => updateSnapshot({ fullName: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="cv-contact-email" className="block mb-1 text-slate-500 dark:text-slate-400">
                Email profesional
              </label>
              <input
                id="cv-contact-email"
                type="email"
                value={effective.contact.email ?? ''}
                onChange={(e) =>
                  updateSnapshot({ contact: { ...effective.contact, email: e.target.value } })
                }
                placeholder="nombre@universidad.edu"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="cv-contact-phone" className="block mb-1 text-slate-500 dark:text-slate-400">
                Teléfono
              </label>
              <input
                id="cv-contact-phone"
                type="text"
                value={effective.contact.phone ?? ''}
                onChange={(e) =>
                  updateSnapshot({ contact: { ...effective.contact, phone: e.target.value } })
                }
                placeholder="+52 55 ..."
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="cv-contact-location" className="block mb-1 text-slate-500 dark:text-slate-400">
                Ubicación
              </label>
              <input
                id="cv-contact-location"
                type="text"
                value={effective.contact.location ?? ''}
                onChange={(e) =>
                  updateSnapshot({ contact: { ...effective.contact, location: e.target.value } })
                }
                placeholder="Ciudad, País"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="cv-contact-linkedin" className="block mb-1 text-slate-500 dark:text-slate-400">
                LinkedIn
              </label>
              <input
                id="cv-contact-linkedin"
                type="text"
                value={effective.contact.linkedin ?? ''}
                onChange={(e) =>
                  updateSnapshot({ contact: { ...effective.contact, linkedin: e.target.value } })
                }
                placeholder="linkedin.com/in/usuario"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="cv-contact-github" className="block mb-1 text-slate-500 dark:text-slate-400">
                GitHub / Portafolio
              </label>
              <input
                id="cv-contact-github"
                type="text"
                value={effective.contact.github ?? effective.contact.portfolio ?? ''}
                onChange={(e) =>
                  updateSnapshot({ contact: { ...effective.contact, github: e.target.value } })
                }
                placeholder="github.com/usuario"
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>
            {onSyncContactToMaster && (
              <button
                type="button"
                onClick={() => onSyncContactToMaster(effective.contact, effective.fullName)}
                className="w-full py-1.5 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Guardar datos en Perfil Maestro
              </button>
            )}
          </div>
        )}
      </div>

      {/* Draggable & Collapsible Resume Sections */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-1.5">
        <div className="flex items-center justify-between px-1 pb-1">
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            Secciones del documento
          </span>
          <span className="text-[11px] text-slate-400">Arrastra o reordena</span>
        </div>

        {activeOrder.map((secKey, idx) => {
          const isHidden = hiddenSet.has(secKey);
          const isOpen = expandedSection === secKey;

          return (
            <div
              key={secKey}
              draggable
              onDragStart={() => setDragKey(secKey)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropOn(secKey)}
              className={`rounded-lg border transition-colors ${
                isHidden
                  ? 'border-slate-100 dark:border-slate-800/60 opacity-65'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center gap-1.5 px-2.5 py-2">
                <GripVertical className="w-3.5 h-3.5 text-slate-400 cursor-grab shrink-0" />
                <button
                  type="button"
                  onClick={() =>
                    setExpandedSection((cur) => (cur === secKey ? 'header' : secKey))
                  }
                  className="flex-1 text-left font-medium text-slate-800 dark:text-slate-100 truncate"
                >
                  {SECTION_LABELS[secKey]}
                </button>
                <button
                  type="button"
                  aria-label={isHidden ? `Mostrar ${SECTION_LABELS[secKey]}` : `Ocultar ${SECTION_LABELS[secKey]}`}
                  onClick={() => toggleHidden(secKey)}
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                >
                  {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  disabled={idx === 0}
                  aria-label={`Subir ${SECTION_LABELS[secKey]}`}
                  onClick={() => moveSection(idx, -1)}
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30"
                >
                  <ArrowUp className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  disabled={idx === activeOrder.length - 1}
                  aria-label={`Bajar ${SECTION_LABELS[secKey]}`}
                  onClick={() => moveSection(idx, 1)}
                  className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 disabled:opacity-30"
                >
                  <ArrowDown className="w-3 h-3" />
                </button>
              </div>

              {isOpen && (
                <div className="px-3 pb-3 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5 bg-slate-50/60 dark:bg-slate-950/40">
                  {secKey === 'summary' && (
                    <div className="space-y-1.5">
                      <textarea
                        rows={4}
                        aria-label="Resumen profesional"
                        value={draft.summary}
                        onChange={(e) =>
                          onChangeDraft((p) => ({ ...p, summary: e.target.value }))
                        }
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      />
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {draft.summary.length} caracteres · usa Redacción IA para variantes.
                      </p>
                    </div>
                  )}

                  {secKey === 'experience' && (
                    <div className="space-y-2">
                      {draft.highlights.map((bullet, bIdx) => (
                        <div key={bIdx} className="space-y-1 pb-2 border-b last:border-b-0 border-slate-200/70 dark:border-slate-800">
                          <textarea
                            rows={3}
                            aria-label={`Logro ${bIdx + 1}`}
                            value={bullet}
                            onChange={(e) => {
                              const next = [...draft.highlights];
                              next[bIdx] = e.target.value;
                              onChangeDraft((p) => ({ ...p, highlights: next }));
                            }}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-snug"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onFocusBulletForAi(bIdx)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                            >
                              <Sparkles className="w-3 h-3" />
                              Mejorar con IA
                            </button>
                            <button
                              type="button"
                              aria-label={`Eliminar logro ${bIdx + 1}`}
                              onClick={() =>
                                onChangeDraft((p) => ({
                                  ...p,
                                  highlights: p.highlights.filter((_, i) => i !== bIdx),
                                }))
                              }
                              className="text-slate-400 hover:text-red-600 p-0.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="text"
                          value={newHighlight}
                          onChange={(e) => setNewHighlight(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addNewHighlight();
                            }
                          }}
                          placeholder="Nuevo logro verificado..."
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={addNewHighlight}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium shrink-0"
                        >
                          Añadir
                        </button>
                      </div>
                    </div>
                  )}

                  {secKey === 'education' && (
                    <div className="space-y-2">
                      {effective.education.map((edu, eIdx) => (
                        <div key={edu.id} className="space-y-1.5 pb-2 border-b last:border-b-0 border-slate-200/70 dark:border-slate-800">
                          <input
                            type="text"
                            value={edu.degree}
                            onChange={(e) => {
                              const next = [...effective.education];
                              next[eIdx] = { ...edu, degree: e.target.value };
                              updateSnapshot({ education: next });
                            }}
                            placeholder="Grado / Título"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={edu.institution}
                              onChange={(e) => {
                                const next = [...effective.education];
                                next[eIdx] = { ...edu, institution: e.target.value };
                                updateSnapshot({ education: next });
                              }}
                              placeholder="Institución"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            />
                            <input
                              type="text"
                              value={edu.endYear}
                              onChange={(e) => {
                                const next = [...effective.education];
                                next[eIdx] = { ...edu, endYear: e.target.value };
                                updateSnapshot({ education: next });
                              }}
                              placeholder="Año"
                              className="w-16 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            />
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateSnapshot({
                            education: [
                              ...effective.education,
                              {
                                id: `cv_edu_${Date.now()}`,
                                institution: '',
                                degree: '',
                                level: 'undergraduate',
                                field: '',
                                startYear: '2023',
                                endYear: '2027',
                                current: true,
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Añadir estudio a esta versión
                      </button>
                    </div>
                  )}

                  {secKey === 'projects' && (
                    <div className="space-y-2">
                      {effective.projects.map((proj, pIdx) => (
                        <div key={proj.id} className="space-y-1.5 pb-2 border-b last:border-b-0 border-slate-200/70 dark:border-slate-800">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={proj.name}
                              onChange={(e) => {
                                const next = [...effective.projects];
                                next[pIdx] = { ...proj, name: e.target.value };
                                updateSnapshot({ projects: next });
                              }}
                              placeholder="Nombre del proyecto"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateSnapshot({
                                  projects: effective.projects.filter((x) => x.id !== proj.id),
                                })
                              }
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            value={proj.description}
                            onChange={(e) => {
                              const next = [...effective.projects];
                              next[pIdx] = { ...proj, description: e.target.value };
                              updateSnapshot({ projects: next });
                            }}
                            placeholder="Descripción e impacto"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateSnapshot({
                            projects: [
                              ...effective.projects,
                              { id: `cv_proj_${Date.now()}`, name: '', description: '', technologies: [] },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Añadir proyecto
                      </button>
                    </div>
                  )}

                  {secKey === 'skills' && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {allAvailableSkills.map((sk) => {
                          const active = draft.selectedSkills.includes(sk);
                          return (
                            <button
                              key={sk}
                              type="button"
                              onClick={() =>
                                onChangeDraft((p) => ({
                                  ...p,
                                  selectedSkills: active
                                    ? p.selectedSkills.filter((s) => s !== sk)
                                    : [...p.selectedSkills, sk],
                                }))
                              }
                              className={`px-2 py-1 rounded-md border text-[11px] transition-colors ${
                                active
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {sk}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newSkillInput}
                          onChange={(e) => setNewSkillInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addCustomSkill();
                            }
                          }}
                          placeholder="Skill adicional..."
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={addCustomSkill}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-medium shrink-0"
                        >
                          Añadir
                        </button>
                      </div>
                    </div>
                  )}

                  {secKey === 'certifications' && (
                    <div className="space-y-2">
                      {effective.certifications.map((cert, cIdx) => (
                        <div key={cert.id} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={cert.name}
                            onChange={(e) => {
                              const next = [...effective.certifications];
                              next[cIdx] = { ...cert, name: e.target.value };
                              updateSnapshot({ certifications: next });
                            }}
                            placeholder="Certificación"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSnapshot({
                                certifications: effective.certifications.filter((x) => x.id !== cert.id),
                              })
                            }
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateSnapshot({
                            certifications: [
                              ...effective.certifications,
                              { id: `cv_cert_${Date.now()}`, name: '', issuer: '', year: '2026' },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Añadir certificación
                      </button>
                    </div>
                  )}

                  {secKey === 'awards' && (
                    <div className="space-y-2">
                      {effective.awards.map((aw, aIdx) => (
                        <div key={aw.id} className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={aw.title}
                              onChange={(e) => {
                                const next = [...effective.awards];
                                next[aIdx] = { ...aw, title: e.target.value };
                                updateSnapshot({ awards: next });
                              }}
                              placeholder="Premio o beca"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateSnapshot({
                                  awards: effective.awards.filter((x) => x.id !== aw.id),
                                })
                              }
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateSnapshot({
                            awards: [
                              ...effective.awards,
                              { id: `cv_aw_${Date.now()}`, title: '', issuer: '', year: '2026' },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Añadir reconocimiento
                      </button>
                    </div>
                  )}

                  {secKey === 'publications' && (
                    <div className="space-y-2">
                      {effective.publications.map((pub, pIdx) => (
                        <div key={pub.id} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={pub.title}
                            onChange={(e) => {
                              const next = [...effective.publications];
                              next[pIdx] = { ...pub, title: e.target.value };
                              updateSnapshot({ publications: next });
                            }}
                            placeholder="Título de artículo o tesis"
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateSnapshot({
                                publications: effective.publications.filter((x) => x.id !== pub.id),
                              })
                            }
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateSnapshot({
                            publications: [
                              ...effective.publications,
                              { id: `cv_pub_${Date.now()}`, title: '', venue: '', year: '2026' },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Añadir publicación
                      </button>
                    </div>
                  )}

                  {secKey === 'extracurriculars' && (
                    <div className="space-y-2">
                      {effective.extracurriculars.map((ext, xIdx) => (
                        <div key={ext.id} className="space-y-1">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={ext.role}
                              onChange={(e) => {
                                const next = [...effective.extracurriculars];
                                next[xIdx] = { ...ext, role: e.target.value };
                                updateSnapshot({ extracurriculars: next });
                              }}
                              placeholder="Rol o club estudiantil"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateSnapshot({
                                  extracurriculars: effective.extracurriculars.filter((x) => x.id !== ext.id),
                                })
                              }
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={ext.description}
                            onChange={(e) => {
                              const next = [...effective.extracurriculars];
                              next[xIdx] = { ...ext, description: e.target.value };
                              updateSnapshot({ extracurriculars: next });
                            }}
                            placeholder="Actividad o aporte"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          updateSnapshot({
                            extracurriculars: [
                              ...effective.extracurriculars,
                              {
                                id: `cv_ext_${Date.now()}`,
                                role: '',
                                organization: '',
                                period: '',
                                description: '',
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Añadir actividad
                      </button>
                    </div>
                  )}

                  {secKey === 'languages' && (
                    <div className="space-y-2">
                      {effective.languages.map((lang, lIdx) => (
                        <div key={lIdx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={lang.language}
                            onChange={(e) => {
                              const next = [...effective.languages];
                              next[lIdx] = { ...lang, language: e.target.value };
                              updateSnapshot({ languages: next });
                            }}
                            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                          <select
                            value={lang.level}
                            onChange={(e) => {
                              const next = [...effective.languages];
                              next[lIdx] = { ...lang, level: e.target.value as CareerDna['languages'][number]['level'] };
                              updateSnapshot({ languages: next });
                            }}
                            className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          >
                            {['Native', 'C2', 'C1', 'B2', 'B1', 'A2', 'A1'].map((lvl) => (
                              <option key={lvl} value={lvl}>
                                {lvl}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  )}

                  {secKey === 'custom' && (
                    <div className="space-y-2">
                      {(draft.customSections ?? []).map((cs, csIdx) => (
                        <div key={cs.id} className="space-y-1.5 pb-2 border-b last:border-b-0 border-slate-200/70 dark:border-slate-800">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={cs.title}
                              onChange={(e) => {
                                const next = [...(draft.customSections ?? [])];
                                next[csIdx] = { ...cs, title: e.target.value };
                                onChangeDraft((p) => ({ ...p, customSections: next }));
                              }}
                              placeholder="Título de sección"
                              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onChangeDraft((p) => ({
                                  ...p,
                                  customSections: (p.customSections ?? []).filter((x) => x.id !== cs.id),
                                }))
                              }
                              className="p-1 text-slate-400 hover:text-red-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <textarea
                            rows={2}
                            value={cs.items.join('\n')}
                            onChange={(e) => {
                              const next = [...(draft.customSections ?? [])];
                              next[csIdx] = {
                                ...cs,
                                items: e.target.value.split('\n'),
                              };
                              onChangeDraft((p) => ({ ...p, customSections: next }));
                            }}
                            placeholder="Una línea por elemento..."
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          onChangeDraft((p) => ({
                            ...p,
                            customSections: [
                              ...(p.customSections ?? []),
                              { id: `cs_${Date.now()}`, title: 'Voluntariado / Becas', items: [''] },
                            ],
                          }))
                        }
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                      >
                        <Plus className="w-3 h-3" /> Añadir sección personalizada
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
