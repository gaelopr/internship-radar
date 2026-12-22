import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { CareerDna, CopilotPackage, Opportunity } from '../types/radar';
import { generateCopilotPackage } from '../services/aiService';
import { sanitizeHttpUrl } from '../utils/security';

interface CopilotModalProps {
  dna: CareerDna;
  opportunity: Opportunity;
  matchScore: number;
  language: 'es' | 'en';
  onClose: () => void;
  onSaveDraftToCv?: (params: {
    opportunity: Opportunity;
    summary: string;
    highlights: string[];
  }) => Promise<void> | void;
  onApproveAndSave: (params: {
    opportunity: Opportunity;
    matchScore: number;
    documentsUsed: string[];
    notes: string;
  }) => void;
}

export const CopilotModal: React.FC<CopilotModalProps> = ({
  dna,
  opportunity,
  matchScore,
  language,
  onClose,
  onSaveDraftToCv,
  onApproveAndSave,
}) => {
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pkg, setPkg] = React.useState<CopilotPackage | null>(null);
  const [coverLetterDraft, setCoverLetterDraft] = React.useState('');
  const [summaryDraft, setSummaryDraft] = React.useState('');
  const [approvedByUser, setApprovedByUser] = React.useState(false);
  const [savingCv, setSavingCv] = React.useState(false);
  const safeSourceUrl = sanitizeHttpUrl(opportunity.sourceUrl);

  const runGeneration = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    setApprovedByUser(false);
    try {
      const result = await generateCopilotPackage(dna, opportunity, language);
      setPkg(result);
      setCoverLetterDraft(result.coverLetter || '');
      setSummaryDraft(result.tailoredSummary || '');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo generar el paquete con Copilot.',
      );
    } finally {
      setLoading(false);
    }
  }, [dna, opportunity, language]);

  React.useEffect(() => {
    void runGeneration();
  }, [runGeneration]);

  function handleApproveSave() {
    if (!approvedByUser) return;
    const docs = [
      'CV adaptado (aprobado)',
      'Cover Letter (revisada)',
      ...(pkg?.requiredDocuments?.slice(0, 3) ?? []),
    ];
    const notes = `Resumen adaptado:\n${summaryDraft}\n\nCover Letter:\n${coverLetterDraft}`;
    onApproveAndSave({
      opportunity,
      matchScore,
      documentsUsed: docs,
      notes: notes.slice(0, 3800),
    });
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Application Copilot"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              Application Copilot · Revisión humana obligatoria
            </p>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-50 mt-1">
              {opportunity.title} — {opportunity.company}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Cerrar Application Copilot"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {loading && (
          <div className="py-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-600 dark:text-slate-300">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <span>Analizando requisitos reales y preparando borradores fieles a tu Career DNA...</span>
          </div>
        )}

        {error && !loading && (
          <div className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-red-300">
              <AlertTriangle className="w-4 h-4" />
              {error}
            </div>
            <button
              type="button"
              onClick={runGeneration}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-700 text-white hover:bg-red-800"
            >
              Reintentar generación
            </button>
          </div>
        )}

        {pkg && !loading && (
          <div className="space-y-6">
            {/* Requirements & Recommendations */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Análisis de requisitos
                </h3>
                <ul className="space-y-2 text-xs">
                  {pkg.requirementsAnalysis?.map((r, idx) => (
                    <li
                      key={idx}
                      className="pb-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800"
                    >
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {r.requirement}
                      </span>{' '}
                      <span className="text-blue-600 dark:text-blue-400">({r.status})</span>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">{r.note}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Recomendaciones para tu aplicación
                </h3>
                <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                  {pkg.improvementRecommendations?.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Tailored CV Summary & Highlights */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  CV adaptado (editable · basado solo en tu Career DNA)
                </h3>
                {onSaveDraftToCv && (
                  <button
                    type="button"
                    disabled={savingCv}
                    onClick={async () => {
                      setSavingCv(true);
                      try {
                        await onSaveDraftToCv({
                          opportunity,
                          summary: summaryDraft,
                          highlights: pkg.tailoredHighlights ?? [],
                        });
                        onClose();
                      } finally {
                        setSavingCv(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30 text-blue-800 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/40 whitespace-nowrap"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Abrir en Smart CV (ATS)
                  </button>
                )}
              </div>
              <div>
                <label
                  htmlFor="copilot-summary"
                  className="block text-xs text-slate-500 dark:text-slate-400 mb-1"
                >
                  Resumen profesional adaptado
                </label>
                <textarea
                  id="copilot-summary"
                  rows={3}
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Logros y proyectos seleccionados:
                </p>
                <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                  {pkg.tailoredHighlights?.map((h, i) => (
                    <li key={i}>{h}</li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Cover Letter */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <label
                htmlFor="copilot-cover"
                className="block text-sm font-semibold text-slate-900 dark:text-slate-50"
              >
                Borrador de Cover Letter (revisar antes de usar)
              </label>
              <textarea
                id="copilot-cover"
                rows={7}
                value={coverLetterDraft}
                onChange={(e) => setCoverLetterDraft(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 leading-relaxed"
              />
            </div>

            {/* Initial Answers, Required Docs & Company Research */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                  Respuestas iniciales sugeridas
                </h3>
                {pkg.initialAnswers?.map((item, i) => (
                  <div key={i} className="text-xs space-y-1 pb-2 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      {item.question}
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">{item.draftAnswer}</p>
                  </div>
                ))}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 mb-1.5">
                    Documentos necesarios
                  </h3>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {pkg.requiredDocuments?.map((docItem, i) => (
                      <li key={i}>{docItem}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-50 mb-1.5">
                    Puntos a investigar sobre {opportunity.company}
                  </h3>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {pkg.companyResearchChecklist?.map((point, i) => (
                      <li key={i}>{point}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Explicit User Approval Gate */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    Control de aprobación explícita
                  </p>
                  <p>
                    Internship Radar nunca envía solicitudes automáticamente. Revisa los textos, abre el enlace oficial para postular y aprueba abajo para guardar esta preparación como "Ready to apply" en tu Tracker.
                  </p>
                  <label className="inline-flex items-center gap-2 cursor-pointer font-medium text-slate-900 dark:text-slate-100">
                    <input
                      type="checkbox"
                      checked={approvedByUser}
                      onChange={(e) => setApprovedByUser(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    He revisado todo el contenido, confirmo que es exacto y apruebo guardarlo.
                  </label>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                {safeSourceUrl ? (
                  <a
                    href={safeSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900"
                  >
                    Abrir enlace oficial
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <span className="text-xs text-slate-400">Enlace oficial no verificable</span>
                )}
                <button
                  type="button"
                  disabled={!approvedByUser}
                  onClick={handleApproveSave}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-40"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Aprobar y guardar en Tracker
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
