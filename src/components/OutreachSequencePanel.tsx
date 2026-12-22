import React from 'react';
import {
  Check,
  Clock,
  Copy,
  Mail,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { extractEmailFromContactString } from '../utils/contactLookup';
import {
  buildOutreachSequences,
  buildSequenceMailtoUrl,
  computeNextFollowUpDate,
  parseOutreachLogFromNotes,
  serializeOutreachLogIntoNotes,
  type OutreachLogEntry,
  type OutreachSequenceStepId,
} from '../utils/outreachSequences';
import type { AppLanguage } from '../utils/i18n';

interface OutreachSequencePanelProps {
  company: string;
  roleTitle: string;
  contact?: string;
  appliedDate?: string;
  rawNotes?: string;
  candidateName?: string;
  headline?: string;
  topSkills?: string[];
  language: AppLanguage;
  onUpdateNotesAndFollowUp: (patch: {
    notes: string;
    followUpDate?: string;
  }) => void;
}

export const OutreachSequencePanel: React.FC<OutreachSequencePanelProps> = ({
  company,
  roleTitle,
  contact,
  appliedDate,
  rawNotes,
  candidateName,
  headline,
  topSkills,
  language,
  onUpdateNotesAndFollowUp,
}) => {
  const isEn = language === 'en';
  const [selectedStep, setSelectedStep] =
    React.useState<OutreachSequenceStepId>('initial');
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [manualNote, setManualNote] = React.useState('');

  const { cleanNotes, entries } = React.useMemo(
    () => parseOutreachLogFromNotes(rawNotes),
    [rawNotes],
  );

  const contactEmail = extractEmailFromContactString(contact);
  const contactName = React.useMemo(() => {
    const raw = (contact || '').trim();
    if (!raw) return '';
    const angleIdx = raw.indexOf('<');
    if (angleIdx > 0) return raw.slice(0, angleIdx).trim();
    if (raw.includes('@')) return '';
    return raw;
  }, [contact]);

  const sequences = React.useMemo(
    () =>
      buildOutreachSequences({
        company,
        roleTitle,
        candidateName,
        contactName,
        headline,
        topSkills,
        language,
      }),
    [company, roleTitle, candidateName, contactName, headline, topSkills, language],
  );

  const activeTemplate =
    sequences.find((s) => s.id === selectedStep) || sequences[0];
  const mailtoUrl = contactEmail
    ? buildSequenceMailtoUrl(contactEmail, activeTemplate.subject, activeTemplate.body)
    : null;

  async function handleCopyTemplate() {
    const text = `Subject: ${activeTemplate.subject}\n\n${activeTemplate.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(activeTemplate.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  function handleLogStepSent(stepId: OutreachSequenceStepId, label: string, nextDays: number) {
    const today = new Date().toISOString().slice(0, 10);
    const nextEntry: OutreachLogEntry = {
      id: `log_${Date.now()}`,
      date: today,
      stepId,
      recipient: contactEmail || contact?.trim() || (isEn ? 'Recruiting team' : 'Equipo de selección'),
      note: label,
    };
    const nextNotes = serializeOutreachLogIntoNotes(cleanNotes, [nextEntry, ...entries]);
    const suggestedFollowUp =
      nextDays > 0
        ? computeNextFollowUpDate(appliedDate || today, nextDays)
        : undefined;
    onUpdateNotesAndFollowUp({
      notes: nextNotes,
      followUpDate: suggestedFollowUp,
    });
  }

  function handleAddManualLog() {
    const trimmed = manualNote.trim();
    if (!trimmed) return;
    const today = new Date().toISOString().slice(0, 10);
    const nextEntry: OutreachLogEntry = {
      id: `log_${Date.now()}`,
      date: today,
      stepId: 'manual',
      recipient: contactEmail || contact?.trim() || '—',
      note: trimmed,
    };
    onUpdateNotesAndFollowUp({
      notes: serializeOutreachLogIntoNotes(cleanNotes, [nextEntry, ...entries]),
    });
    setManualNote('');
  }

  function handleDeleteEntry(id: string) {
    const remaining = entries.filter((e) => e.id !== id);
    onUpdateNotesAndFollowUp({
      notes: serializeOutreachLogIntoNotes(cleanNotes, remaining),
    });
  }

  const nextDaysForStep: Record<OutreachSequenceStepId, number> = {
    initial: 5,
    followup_5d: 7,
    checkin_12d: 0,
  };

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <p className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            {isEn ? 'Email sequences & follow-up log' : 'Secuencias de correo y registro'}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {isEn
              ? '3-step outreach cadence tailored to this role. Log every touchpoint.'
              : 'Cadencia de 3 correos adaptada a esta vacante. Registra cada seguimiento.'}
          </p>
        </div>
        <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
          {entries.length} {isEn ? 'logged' : 'registros'}
        </span>
      </div>

      {/* Step selector tabs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
        {sequences.map((seq) => {
          const active = seq.id === selectedStep;
          const alreadySent = entries.some((e) => e.stepId === seq.id);
          return (
            <button
              key={seq.id}
              type="button"
              onClick={() => setSelectedStep(seq.id)}
              className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                active
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-slate-400'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="font-semibold truncate">{seq.label}</span>
                {alreadySent && <Check className="w-3 h-3 shrink-0" />}
              </div>
              <p
                className={`text-[10px] mt-0.5 truncate ${
                  active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {seq.timingHint}
              </p>
            </button>
          );
        })}
      </div>

      {/* Active email draft preview */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
        <p className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
          {isEn ? 'Subject:' : 'Asunto:'}{' '}
          <span className="font-normal text-slate-600 dark:text-slate-300">
            {activeTemplate.subject}
          </span>
        </p>
        <pre className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-slate-600 dark:text-slate-300 max-h-40 overflow-y-auto">
          {activeTemplate.body}
        </pre>

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => void handleCopyTemplate()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            {copiedId === activeTemplate.id ? (
              <Check className="w-3 h-3 text-emerald-600" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            {copiedId === activeTemplate.id
              ? isEn ? 'Copied' : 'Copiado'
              : isEn ? 'Copy email' : 'Copiar correo'}
          </button>

          {mailtoUrl && (
            <a
              href={mailtoUrl}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 text-[11px] font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40"
            >
              <Send className="w-3 h-3" />
              {isEn ? 'Open in mail app' : 'Abrir en correo'}
            </a>
          )}

          <button
            type="button"
            onClick={() =>
              handleLogStepSent(
                activeTemplate.id,
                activeTemplate.label,
                nextDaysForStep[activeTemplate.id],
              )
            }
            className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-[11px] font-semibold hover:opacity-90"
          >
            <Clock className="w-3 h-3" />
            {isEn ? 'Log sent & set reminder' : 'Registrar envío'}
          </button>
        </div>
      </div>

      {/* Follow-up activity log */}
      <div className="space-y-2 pt-1">
        <div className="flex gap-2">
          <input
            type="text"
            value={manualNote}
            onChange={(e) => setManualNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddManualLog();
              }
            }}
            placeholder={
              isEn
                ? 'Log custom touchpoint (e.g. LinkedIn DM replied)...'
                : 'Registrar contacto manual (ej. respondió en LinkedIn)...'
            }
            className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={handleAddManualLog}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            {isEn ? 'Log' : 'Añadir'}
          </button>
        </div>

        {entries.length > 0 && (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 max-h-36 overflow-y-auto">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0">
                  <p className="text-slate-800 dark:text-slate-200 font-medium truncate">
                    {entry.note}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 font-mono truncate">
                    {entry.date} · {entry.recipient}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteEntry(entry.id)}
                  aria-label={isEn ? 'Remove log entry' : 'Eliminar registro'}
                  className="p-1 text-slate-400 hover:text-red-600 shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
