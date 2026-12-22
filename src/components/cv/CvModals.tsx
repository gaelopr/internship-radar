import React from 'react';
import {
  Archive,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  Printer,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CareerDna,
  CvTemplateId,
  CvVersion,
} from '../../types/radar';
import {
  mergeParsedResumeIntoProfile,
  type ParsedResumeData,
  type ResumeImportMergeSelection,
} from '../../utils/resumeParser';
import { importParseResumeFile } from '../../services/aiService';
import {
  compareCvVersions,
  CV_TEMPLATES,
  resolveTemplateMeta,
  type CvTemplateMetadata,
} from '../../utils/cvTemplates';
import { generateCvDocxBlob, generateVectorCvPdf } from '../../utils/cvPdfHelper';

/* ============================================================================
 * 1. CvImportModal (PDF / DOCX / Plain Text -> Review & Diff -> Merge)
 * ========================================================================== */

interface CvImportModalProps {
  dna: CareerDna;
  onClose: () => void;
  onMergeConfirm: (updatedDna: CareerDna, parsed: ParsedResumeData) => Promise<void> | void;
}

const DEFAULT_MERGE_SELECTION: ResumeImportMergeSelection = {
  contact: true,
  headlineSummary: true,
  education: true,
  experience: true,
  projects: true,
  skills: true,
  certifications: true,
  awards: true,
  publications: true,
  extracurriculars: true,
  languages: true,
};

export const CvImportModal: React.FC<CvImportModalProps> = ({
  dna,
  onClose,
  onMergeConfirm,
}) => {
  const [rawText, setRawText] = React.useState('');
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [parsing, setParsing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [parsedResult, setParsedResult] = React.useState<{
    parsed: ParsedResumeData;
    sourceType: 'pdf' | 'docx' | 'text';
    fileName: string;
  } | null>(null);
  const [selection, setSelection] =
    React.useState<ResumeImportMergeSelection>(DEFAULT_MERGE_SELECTION);
  const [saving, setSaving] = React.useState(false);

  async function fileToBase64(file: File): Promise<string> {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  async function handleParse() {
    setError(null);
    if (!selectedFile && rawText.trim().length < 40) {
      setError('Sube un archivo PDF/DOCX o pega al menos 40 caracteres del contenido de tu CV.');
      return;
    }
    if (selectedFile && selectedFile.size > 6 * 1024 * 1024) {
      setError('El archivo supera el límite máximo permitido de 6 MB.');
      return;
    }

    setParsing(true);
    try {
      let fileBase64: string | undefined;
      let textPayload = rawText.trim() || undefined;
      if (selectedFile) {
        if (selectedFile.name.toLowerCase().endsWith('.txt')) {
          textPayload = await selectedFile.text();
        } else {
          fileBase64 = await fileToBase64(selectedFile);
        }
      }
      const res = await importParseResumeFile({
        fileName: selectedFile?.name || 'texto_cv_pegado.txt',
        mimeType: selectedFile?.type || 'text/plain',
        fileBase64,
        rawText: textPayload,
      });
      setParsedResult({
        parsed: res.parsed,
        sourceType: res.sourceType,
        fileName: selectedFile?.name || 'Texto pegado',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar el currículum.');
    } finally {
      setParsing(false);
    }
  }

  async function handleConfirmMerge() {
    if (!parsedResult) return;
    setSaving(true);
    try {
      const merged = mergeParsedResumeIntoProfile(
        dna,
        parsedResult.parsed,
        selection,
        { fileName: parsedResult.fileName, sourceType: parsedResult.sourceType },
      );
      await onMergeConfirm(merged, parsedResult.parsed);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Importar CV existente"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Importar currículum (PDF, DOCX o texto)
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              Extraemos secciones estructuradas para que revises exactamente qué fusionar con tu Perfil Maestro.
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar modal"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {!parsedResult ? (
          <div className="space-y-4">
            <label className="block rounded-xl border-2 border-dashed border-slate-200 dark:border-slate-700 p-5 text-center cursor-pointer hover:border-blue-500 transition-colors">
              <Upload className="w-6 h-6 mx-auto mb-2 text-blue-600 dark:text-blue-400" />
              <span className="block font-semibold text-slate-800 dark:text-slate-100">
                {selectedFile
                  ? `${selectedFile.name} (${Math.round(selectedFile.size / 1024)} KB)`
                  : 'Selecciona un archivo .pdf, .docx o .txt (máx. 6 MB)'}
              </span>
              <input
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="sr-only"
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
            </label>

            <div>
              <label htmlFor="cv-import-raw-text" className="block mb-1 font-medium text-slate-600 dark:text-slate-300">
                O pega el texto plano de tu CV
              </label>
              <textarea
                id="cv-import-raw-text"
                rows={7}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder="Pega aquí tu CV completo..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={parsing}
                onClick={() => void handleParse()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {parsing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Analizar y previsualizar cambios
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {parsedResult.parsed.warnings.length > 0 && (
              <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 space-y-1">
                {parsedResult.parsed.warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    key: 'contact',
                    label: 'Contacto y enlaces',
                    detail:
                      [parsedResult.parsed.fullName, parsedResult.parsed.contact.email, parsedResult.parsed.contact.linkedin]
                        .filter(Boolean)
                        .join(' · ') || 'Sin datos detectados',
                  },
                  {
                    key: 'headlineSummary',
                    label: 'Titular y resumen',
                    detail: parsedResult.parsed.headline || parsedResult.parsed.summary.slice(0, 70) || 'Sin resumen',
                  },
                  {
                    key: 'experience',
                    label: `Experiencia (${parsedResult.parsed.experience.length})`,
                    detail: parsedResult.parsed.experience.map((e) => e.role).slice(0, 2).join(', ') || '0 registros',
                  },
                  {
                    key: 'education',
                    label: `Educación (${parsedResult.parsed.education.length})`,
                    detail: parsedResult.parsed.education.map((e) => e.degree).slice(0, 2).join(', ') || '0 registros',
                  },
                  {
                    key: 'projects',
                    label: `Proyectos (${parsedResult.parsed.projects.length})`,
                    detail: parsedResult.parsed.projects.map((p) => p.name).slice(0, 2).join(', ') || '0 registros',
                  },
                  {
                    key: 'skills',
                    label: `Habilidades (${parsedResult.parsed.skills.length})`,
                    detail: parsedResult.parsed.skills.slice(0, 6).join(', ') || '0 skills',
                  },
                  {
                    key: 'certifications',
                    label: `Certificaciones (${parsedResult.parsed.certifications.length})`,
                    detail: `${parsedResult.parsed.certifications.length} detectadas`,
                  },
                  {
                    key: 'languages',
                    label: `Idiomas (${parsedResult.parsed.languages.length})`,
                    detail: parsedResult.parsed.languages.map((l) => l.language).join(', ') || '0 idiomas',
                  },
                ] as const
              ).map((row) => (
                <label
                  key={row.key}
                  className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                >
                  <input
                    type="checkbox"
                    checked={selection[row.key]}
                    onChange={(e) =>
                      setSelection((s) => ({ ...s, [row.key]: e.target.checked }))
                    }
                    className="mt-0.5"
                  />
                  <div className="min-w-0">
                    <span className="block font-semibold text-slate-800 dark:text-slate-100">
                      {row.label}
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {row.detail}
                    </span>
                  </div>
                </label>
              ))}
            </div>

            <div className="flex justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setParsedResult(null)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
              >
                Volver
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleConfirmMerge()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                Fusionar con Perfil Maestro
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. CvTemplateGalleryModal (12 Professional Templates)
 * ========================================================================== */

interface CvTemplateGalleryModalProps {
  currentTemplate: CvTemplateId;
  onClose: () => void;
  onApplyTemplate: (meta: CvTemplateMetadata, resetSectionOrder: boolean) => void;
}

export const CvTemplateGalleryModal: React.FC<CvTemplateGalleryModalProps> = ({
  currentTemplate,
  onClose,
  onApplyTemplate,
}) => {
  const [category, setCategory] = React.useState<'all' | CvTemplateMetadata['category']>('all');
  const [resetOrder, setResetOrder] = React.useState(false);

  const visible = React.useMemo(
    () =>
      category === 'all'
        ? CV_TEMPLATES
        : CV_TEMPLATES.filter((t) => t.category === category),
    [category],
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Galería de plantillas de CV"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Galería de 12 plantillas ATS profesionales
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              Cambia de diseño al instante sin perder tu contenido ni tus versiones guardadas.
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar galería"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'Todas (12)' },
                { id: 'ats', label: 'ATS Estándar' },
                { id: 'tech', label: 'Tech & Data' },
                { id: 'executive', label: 'Ejecutivo / Finanzas' },
                { id: 'academic', label: 'Académico' },
                { id: 'design', label: 'Diseño & Editorial' },
                { id: 'consulting', label: 'Consultoría' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg font-medium border ${
                  category === cat.id
                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-slate-100 dark:text-slate-900'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={resetOrder}
              onChange={(e) => setResetOrder(e.target.checked)}
            />
            Adoptar orden recomendado de la plantilla
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {visible.map((tpl) => {
            const active = tpl.id === currentTemplate;
            return (
              <div
                key={tpl.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                  active
                    ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-2">
                  {/* Minimal wireframe layout sketch */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-2.5 space-y-1.5">
                    <div
                      className={`h-2 w-2/3 rounded-xs ${
                        tpl.headerAlignment === 'center' ? 'mx-auto' : ''
                      }`}
                      style={{ backgroundColor: tpl.defaultAccentColor }}
                    />
                    <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-xs" />
                    <div className="h-1.5 w-5/6 bg-slate-100 dark:bg-slate-800 rounded-xs" />
                    <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-xs" />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <h4 className="font-semibold text-slate-900 dark:text-slate-50">{tpl.name}</h4>
                    <span className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                      {tpl.atsScoreLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {tpl.categoryLabel} · {tpl.description}
                  </p>
                  <p className="text-[10px] text-slate-400">Ideal para: {tpl.recommendedFor}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onApplyTemplate(tpl, resetOrder);
                    onClose();
                  }}
                  className={`w-full py-1.5 px-3 rounded-lg font-semibold ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  }`}
                >
                  {active ? 'Plantilla activa' : 'Aplicar plantilla'}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. CvVersionsCompareModal (Manage & Side-by-Side Comparison)
 * ========================================================================== */

interface CvVersionsCompareModalProps {
  versions: CvVersion[];
  selectedId: string;
  dna: CareerDna;
  onClose: () => void;
  onSelectVersion: (version: CvVersion) => void;
  onDuplicateVersion: (version: CvVersion) => void;
  onToggleArchive: (version: CvVersion) => void;
  onDeleteVersion: (id: string) => void;
}

export const CvVersionsCompareModal: React.FC<CvVersionsCompareModalProps> = ({
  versions,
  selectedId,
  dna,
  onClose,
  onSelectVersion,
  onDuplicateVersion,
  onToggleArchive,
  onDeleteVersion,
}) => {
  const [compareAId, setCompareAId] = React.useState(versions[0]?.id ?? '');
  const [compareBId, setCompareBId] = React.useState(versions[1]?.id ?? versions[0]?.id ?? '');

  const verA = versions.find((v) => v.id === compareAId) ?? versions[0];
  const verB = versions.find((v) => v.id === compareBId) ?? versions[1] ?? versions[0];
  const diff = verA && verB ? compareCvVersions(verA, verB, dna) : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gestor y comparador de versiones de CV"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 text-xs">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Versiones guardadas y comparación lado a lado
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              Mantén versiones adaptadas por empresa o industria y compara palabras clave, logros y puntuación ATS.
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar comparador"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Version List */}
        <div className="space-y-2">
          {versions.map((ver) => {
            const isCurrent = ver.id === selectedId;
            return (
              <div
                key={ver.id}
                className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isCurrent
                    ? 'border-blue-600 bg-blue-50/40 dark:bg-blue-950/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {ver.name}
                    </span>
                    <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400 tabular-nums">
                      ATS {ver.atsScore}/100
                    </span>
                    {ver.archived && (
                      <span className="text-[11px] text-slate-400">Archivada</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {ver.targetRole} · {resolveTemplateMeta(ver.template).name} · {ver.highlights.length} logros
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectVersion(ver);
                      onClose();
                    }}
                    className="px-2.5 py-1.5 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  >
                    Abrir
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicateVersion(ver)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    <Copy className="w-3 h-3" /> Duplicar
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleArchive(ver)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  >
                    {ver.archived ? <RotateCcw className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
                    {ver.archived ? 'Restaurar' : 'Archivar'}
                  </button>
                  {versions.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Eliminar ${ver.name}`}
                      onClick={() => onDeleteVersion(ver.id)}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Side-by-Side Comparison */}
        {verA && verB && diff && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
              Comparación detallada
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                aria-label="Versión A"
                value={verA.id}
                onChange={(e) => setCompareAId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    A: {v.name} (ATS {v.atsScore})
                  </option>
                ))}
              </select>
              <select
                aria-label="Versión B"
                value={verB.id}
                onChange={(e) => setCompareBId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.id}>
                    B: {v.name} (ATS {v.atsScore})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 tabular-nums">
              <div>
                <p className="text-slate-500 dark:text-slate-400">Delta ATS (B vs A)</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  {diff.atsDelta >= 0 ? `+${diff.atsDelta}` : diff.atsDelta} pts
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Palabras (A / B)</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  {diff.wordCountA} / {diff.wordCountB}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Skills compartidas</p>
                <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
                  {diff.sharedSkills.length}
                </p>
              </div>
              <div>
                <p className="text-slate-500 dark:text-slate-400">Plantillas</p>
                <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {diff.templateA} vs {diff.templateB}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  Exclusivo de A ({verA.name})
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  Skills: {diff.onlyInASkills.join(', ') || 'Ninguna diferente'}
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  Bullets propios: {diff.onlyInABullets.length}
                </p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  Exclusivo de B ({verB.name})
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  Skills: {diff.onlyInBSkills.join(', ') || 'Ninguna diferente'}
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  Bullets propios: {diff.onlyInBBullets.length}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 4. CvExportModal (PDF Vectorial, Print, Editable DOCX)
 * ========================================================================== */

interface CvExportModalProps {
  draft: CvVersion;
  dna: CareerDna;
  onClose: () => void;
}

export const CvExportModal: React.FC<CvExportModalProps> = ({
  draft,
  dna,
  onClose,
}) => {
  const [docxBusy, setDocxBusy] = React.useState(false);
  const safeBaseName = `${(dna.fullName || 'CV').replace(/[^a-zA-Z0-9_-]+/g, '_')}_${(draft.targetRole || 'Role').replace(/[^a-zA-Z0-9_-]+/g, '_')}`;

  function handlePdfDownload() {
    const doc = generateVectorCvPdf(draft, dna);
    doc.save(`${safeBaseName}.pdf`);
    onClose();
  }

  function handlePrintDocument() {
    onClose();
    setTimeout(() => {
      window.print();
    }, 150);
  }

  async function handleDocxDownload() {
    setDocxBusy(true);
    try {
      const blob = await generateCvDocxBlob(draft, dna);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeBaseName}.docx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onClose();
    } finally {
      setDocxBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Exportar documento CV"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-50">
              Exportar currículum
            </h3>
            <p className="text-slate-500 dark:text-slate-400">
              Formato {draft.pageSize === 'a4' ? 'A4' : 'Carta (Letter)'} · {resolveTemplateMeta(draft.template).name}
            </p>
          </div>
          <button
            type="button"
            aria-label="Cerrar exportación"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handlePdfDownload}
            className="w-full p-3.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 flex items-center gap-3 text-left hover:bg-blue-50 dark:hover:bg-blue-950/50"
          >
            <Download className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <div>
              <span className="block font-semibold text-slate-900 dark:text-slate-100">
                Descargar PDF vectorial (ATS-safe)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Texto seleccionable estándar compatible con cualquier plataforma de selección.
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void handleDocxDownload()}
            disabled={docxBusy}
            className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 disabled:opacity-50"
          >
            {docxBusy ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-500 shrink-0" />
            ) : (
              <FileSpreadsheet className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
            )}
            <div>
              <span className="block font-semibold text-slate-900 dark:text-slate-100">
                Descargar Word editable (.docx)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Ideal cuando una vacante solicita archivo Word o revisión con mentores.
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={handlePrintDocument}
            className="w-full p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
          >
            <Printer className="w-4 h-4 text-slate-700 dark:text-slate-300 shrink-0" />
            <div>
              <span className="block font-semibold text-slate-900 dark:text-slate-100">
                Imprimir diseño visual (Vista previa exacta)
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Imprime directamente la hoja maquetada ocultando toda la interfaz de edición.
              </span>
            </div>
          </button>
        </div>

        <div className="pt-1 flex items-center gap-1.5 text-[11px] text-slate-400">
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span>Todos los enlaces y texto permanecen legibles sin marcas de agua.</span>
        </div>
      </div>
    </div>
  );
};
