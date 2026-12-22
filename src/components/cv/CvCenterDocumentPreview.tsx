import React from 'react';
import { AlertTriangle, FileText, ZoomIn, ZoomOut } from 'lucide-react';
import type {
  CareerDna,
  CvFontPreset,
  CvLineSpacing,
  CvMarginSize,
  CvPageSize,
  CvVersion,
} from '../../types/radar';
import {
  buildCvPdfSections,
  estimateCvPagination,
  resolveEffectiveProfileForCv,
} from '../../utils/cvPdfHelper';
import { resolveTemplateMeta } from '../../utils/cvTemplates';

interface CvCenterDocumentPreviewProps {
  draft: CvVersion;
  dna: CareerDna;
  onChangeDraft: React.Dispatch<React.SetStateAction<CvVersion>>;
}

const ACCENT_SWATCHES = [
  { label: 'Pizarra', color: '#0f172a' },
  { label: 'Cobalto', color: '#1d4ed8' },
  { label: 'Esmeralda', color: '#0f766e' },
  { label: 'Acero', color: '#334155' },
];

export const CvCenterDocumentPreview: React.FC<CvCenterDocumentPreviewProps> = ({
  draft,
  dna,
  onChangeDraft,
}) => {
  const [zoom, setZoom] = React.useState(100);

  const templateMeta = React.useMemo(
    () => resolveTemplateMeta(draft.template),
    [draft.template],
  );
  const profile = React.useMemo(
    () => resolveEffectiveProfileForCv(dna, draft.documentSnapshot),
    [dna, draft.documentSnapshot],
  );

  const sections = React.useMemo(
    () =>
      buildCvPdfSections({
        dna,
        template: draft.template,
        summary: draft.summary,
        highlights: draft.highlights,
        selectedSkills: draft.selectedSkills,
        sectionOrder: draft.sectionOrder,
        hiddenSections: draft.hiddenSections,
        customSections: draft.customSections,
        documentSnapshot: draft.documentSnapshot,
      }),
    [dna, draft],
  );

  const pagination = React.useMemo(
    () =>
      estimateCvPagination({
        sections,
        pageSize: draft.pageSize ?? 'letter',
        targetPages: draft.targetPages ?? 1,
        lineSpacing: draft.lineSpacing ?? 'balanced',
      }),
    [sections, draft.pageSize, draft.targetPages, draft.lineSpacing],
  );

  const fontPreset = draft.fontPreset ?? templateMeta.defaultFontPreset;
  const accentColor = draft.accentColor ?? templateMeta.defaultAccentColor;
  const marginSize = draft.marginSize ?? 'standard';
  const lineSpacing = draft.lineSpacing ?? 'balanced';
  const pageSize = draft.pageSize ?? 'letter';

  const paperPaddingClass =
    marginSize === 'compact' ? 'p-5 sm:p-6' : marginSize === 'spacious' ? 'p-8 sm:p-11' : 'p-6 sm:p-9';

  const textLineClass =
    lineSpacing === 'tight'
      ? 'leading-snug'
      : lineSpacing === 'relaxed'
        ? 'leading-relaxed'
        : 'leading-normal';

  const fontClass =
    fontPreset === 'serif-executive'
      ? 'font-serif'
      : fontPreset === 'mono-tech'
        ? 'font-mono'
        : 'font-sans';

  const headingFontClass =
    fontPreset === 'editorial-mix' || fontPreset === 'serif-executive'
      ? 'font-serif'
      : 'font-display';

  const contactItems = [
    profile.contact.location || dna.residenceCountry,
    profile.contact.email,
    profile.contact.phone,
    profile.contact.linkedin,
    profile.contact.github,
    profile.contact.portfolio,
  ].filter(Boolean);

  const targetPaperWidthPx = Math.round((pageSize === 'a4' ? 794 : 816) * (zoom / 100));

  return (
    <section aria-label="Vista previa del documento CV" className="space-y-3 min-w-0">
      {/* Compact Formatting & Pagination Controls */}
      <div
        data-print-hide="true"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            aria-label="Tamaño de hoja"
            value={pageSize}
            onChange={(e) =>
              onChangeDraft((p) => ({ ...p, pageSize: e.target.value as CvPageSize }))
            }
            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200"
          >
            <option value="letter">Carta (Letter)</option>
            <option value="a4">A4</option>
          </select>

          <select
            aria-label="Objetivo de páginas"
            value={draft.targetPages ?? 1}
            onChange={(e) =>
              onChangeDraft((p) => ({ ...p, targetPages: Number(e.target.value) === 2 ? 2 : 1 }))
            }
            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200"
          >
            <option value={1}>Meta: 1 página</option>
            <option value={2}>Meta: 2 páginas</option>
          </select>

          <select
            aria-label="Tipografía del CV"
            value={fontPreset}
            onChange={(e) =>
              onChangeDraft((p) => ({ ...p, fontPreset: e.target.value as CvFontPreset }))
            }
            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200"
          >
            <option value="sans-clean">Sans Moderna</option>
            <option value="serif-executive">Serif Clásica</option>
            <option value="editorial-mix">Editorial Mix</option>
            <option value="mono-tech">Tech Mono</option>
          </select>

          <select
            aria-label="Márgenes del documento"
            value={marginSize}
            onChange={(e) =>
              onChangeDraft((p) => ({ ...p, marginSize: e.target.value as CvMarginSize }))
            }
            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200"
          >
            <option value="compact">Margen compacto</option>
            <option value="standard">Margen estándar</option>
            <option value="spacious">Margen amplio</option>
          </select>

          <select
            aria-label="Espaciado entre líneas"
            value={lineSpacing}
            onChange={(e) =>
              onChangeDraft((p) => ({ ...p, lineSpacing: e.target.value as CvLineSpacing }))
            }
            className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200"
          >
            <option value="tight">Espaciado denso</option>
            <option value="balanced">Equilibrado</option>
            <option value="relaxed">Amplio</option>
          </select>

          <div className="flex items-center gap-1 pl-1" role="group" aria-label="Color de acento">
            {ACCENT_SWATCHES.map((sw) => (
              <button
                key={sw.color}
                type="button"
                aria-label={`Color ${sw.label}`}
                onClick={() => onChangeDraft((p) => ({ ...p, accentColor: sw.color }))}
                className={`w-4 h-4 rounded-full border transition-transform ${
                  accentColor === sw.color
                    ? 'scale-110 ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900 border-white'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
                style={{ backgroundColor: sw.color }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 tabular-nums">
          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <FileText className="w-3.5 h-3.5" />
            {pagination.pageCount} {pagination.pageCount === 1 ? 'página est.' : 'páginas est.'}
          </span>
          <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950">
            <button
              type="button"
              aria-label="Reducir zoom"
              onClick={() => setZoom((z) => Math.max(75, z - 10))}
              className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 font-mono text-[11px] text-slate-700 dark:text-slate-200">
              {zoom}%
            </span>
            <button
              type="button"
              aria-label="Ampliar zoom"
              onClick={() => setZoom((z) => Math.min(120, z + 10))}
              className="p-1 text-slate-600 dark:text-slate-300 hover:text-slate-900"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Pagination Overflow Alert */}
      {pagination.overflowWarning && (
        <div
          data-print-hide="true"
          className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-800 dark:text-amber-300"
        >
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            El contenido estimado ocupa {pagination.pageCount} páginas (meta configurada: {pagination.targetPages}).
          </span>
          <button
            type="button"
            onClick={() =>
              onChangeDraft((p) => ({
                ...p,
                marginSize: 'compact',
                lineSpacing: 'tight',
              }))
            }
            className="font-semibold underline hover:no-underline"
          >
            Ajustar a formato compacto
          </button>
        </div>
      )}

      {/* Paper Canvas Wrapper */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-950/70 p-3 sm:p-5 overflow-x-auto">
        <div
          data-testid="cv-preview-paper"
          className={`mx-auto bg-white text-slate-900 border border-slate-200 shadow-xs ${paperPaddingClass} ${fontClass} ${textLineClass} space-y-4`}
          style={{
            width: zoom > 100 ? `${targetPaperWidthPx}px` : '100%',
            maxWidth: zoom > 100 ? `${targetPaperWidthPx}px` : `${targetPaperWidthPx}px`,
          }}
        >
          {/* Template-aware Document Header */}
          <header
            className={`pb-3 border-b-2 ${
              templateMeta.headerAlignment === 'center'
                ? 'text-center'
                : templateMeta.headerAlignment === 'split'
                  ? 'flex flex-col sm:flex-row sm:items-end justify-between gap-2'
                  : 'text-left'
            }`}
            style={{ borderColor: accentColor }}
          >
            <div>
              <h3
                className={`text-xl sm:text-2xl font-bold tracking-tight text-slate-950 ${headingFontClass}`}
              >
                {profile.fullName || 'Candidato'}
              </h3>
              <p className="text-xs font-semibold mt-0.5" style={{ color: accentColor }}>
                {draft.targetRole}
              </p>
            </div>

            <p
              className={`text-[11px] text-slate-600 mt-1 break-words ${
                templateMeta.headerAlignment === 'split' ? 'sm:text-right sm:max-w-[52%]' : ''
              }`}
            >
              {contactItems.join(' · ')}
            </p>
          </header>

          {/* Dynamic Sections in User-Defined Order */}
          <div className="space-y-3.5">
            {sections.map((section) => {
              const hasBreakAfter = pagination.pageBreaksAfterSectionKeys.includes(section.key);

              const headingEl = (
                <h4
                  className={`text-[11px] font-bold tracking-wider pb-1 ${
                    templateMeta.sectionHeaderStyle === 'band'
                      ? 'bg-slate-100 px-2 py-1 text-slate-900'
                      : templateMeta.sectionHeaderStyle === 'caps-clean'
                        ? 'border-b border-slate-200 text-slate-700'
                        : 'border-b border-slate-300'
                  }`}
                  style={
                    templateMeta.sectionHeaderStyle === 'rule'
                      ? { color: accentColor }
                      : undefined
                  }
                >
                  {section.title}
                </h4>
              );

              return (
                <React.Fragment key={section.key}>
                  <section className="space-y-1.5">
                    {headingEl}

                    {section.key === 'summary' && (
                      <p className="text-xs text-slate-800">{draft.summary}</p>
                    )}

                    {section.key === 'experience' && (
                      <ul className="space-y-1 text-xs text-slate-800 list-disc pl-4">
                        {draft.highlights
                          .filter((h) => h.trim())
                          .map((h, i) => (
                            <li key={i}>{h}</li>
                          ))}
                      </ul>
                    )}

                    {section.key === 'education' && (
                      <div className="space-y-1.5">
                        {profile.education
                          .filter((e) => e.degree.trim() || e.institution.trim())
                          .map((edu) => (
                            <div
                              key={edu.id}
                              className="flex flex-wrap items-baseline justify-between gap-2 text-xs"
                            >
                              <span className="font-semibold text-slate-900">
                                {edu.degree}
                                {edu.institution ? ` — ${edu.institution}` : ''}
                              </span>
                              <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                                {edu.startYear}–{edu.endYear}
                              </span>
                            </div>
                          ))}
                      </div>
                    )}

                    {section.key === 'projects' && (
                      <div className="space-y-1.5">
                        {profile.projects
                          .filter((p) => p.name.trim() || p.description.trim())
                          .map((p) => (
                            <div key={p.id} className="text-xs text-slate-800">
                              <span className="font-semibold text-slate-900">{p.name}:</span>{' '}
                              {p.description}
                              {p.technologies.length > 0 && (
                                <span className="text-[11px] text-slate-500">
                                  {' '}
                                  ({p.technologies.join(', ')})
                                </span>
                              )}
                            </div>
                          ))}
                      </div>
                    )}

                    {section.key === 'skills' && (
                      <p className="text-xs text-slate-800">
                        {draft.selectedSkills.filter((s) => s.trim()).join(' · ')}
                      </p>
                    )}

                    {section.key === 'certifications' && (
                      <div className="space-y-1">
                        {profile.certifications
                          .filter((c) => c.name.trim())
                          .map((c) => (
                            <div key={c.id} className="text-xs text-slate-800">
                              <span className="font-semibold text-slate-900">{c.name}</span>
                              {c.issuer ? ` — ${c.issuer}` : ''}
                              {c.year ? ` (${c.year})` : ''}
                            </div>
                          ))}
                      </div>
                    )}

                    {section.key === 'awards' && (
                      <div className="space-y-1">
                        {profile.awards
                          .filter((a) => a.title.trim())
                          .map((a) => (
                            <div key={a.id} className="text-xs text-slate-800">
                              <span className="font-semibold text-slate-900">{a.title}</span>
                              {a.issuer ? ` — ${a.issuer}` : ''}
                              {a.year ? ` (${a.year})` : ''}
                            </div>
                          ))}
                      </div>
                    )}

                    {section.key === 'publications' && (
                      <div className="space-y-1">
                        {profile.publications
                          .filter((p) => p.title.trim())
                          .map((p) => (
                            <div key={p.id} className="text-xs text-slate-800">
                              <span className="font-semibold text-slate-900">{p.title}</span>
                              {p.venue ? ` — ${p.venue}` : ''}
                              {p.year ? ` (${p.year})` : ''}
                            </div>
                          ))}
                      </div>
                    )}

                    {section.key === 'extracurriculars' && (
                      <div className="space-y-1">
                        {profile.extracurriculars
                          .filter((ex) => ex.role.trim() || ex.description.trim())
                          .map((ex) => (
                            <div key={ex.id} className="text-xs text-slate-800">
                              <span className="font-semibold text-slate-900">{ex.role}</span>
                              {ex.organization ? ` (${ex.organization})` : ''}
                              {ex.description ? `: ${ex.description}` : ''}
                            </div>
                          ))}
                      </div>
                    )}

                    {section.key === 'languages' && (
                      <p className="text-xs text-slate-800">
                        {profile.languages
                          .filter((l) => l.language.trim())
                          .map((l) => `${l.language} (${l.level})`)
                          .join(' · ')}
                      </p>
                    )}

                    {section.key === 'custom' && (
                      <ul className="space-y-1 text-xs text-slate-800 list-disc pl-4">
                        {section.lines.map((line, i) => (
                          <li key={i}>{line.replace(/^•\s*/, '')}</li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {hasBreakAfter && (
                    <div
                      data-print-hide="true"
                      className="my-2 flex items-center gap-2 text-[10px] font-mono text-slate-400"
                    >
                      <span className="flex-1 border-t border-dashed border-slate-300" />
                      <span>SALTO DE PÁGINA ESTIMADO</span>
                      <span className="flex-1 border-t border-dashed border-slate-300" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
