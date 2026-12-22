import type { AppLanguage } from './i18n.ts';

export type OutreachSequenceStepId = 'initial' | 'followup_5d' | 'checkin_12d';

export interface OutreachSequenceTemplate {
  id: OutreachSequenceStepId;
  dayOffset: number;
  label: string;
  timingHint: string;
  subject: string;
  body: string;
}

export interface OutreachLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  stepId: OutreachSequenceStepId | 'manual';
  recipient: string;
  note: string;
}

const LOG_MARKER_START = '[[OUTREACH_LOG_V1]]';
const LOG_MARKER_END = '[[/OUTREACH_LOG_V1]]';

export function buildOutreachSequences(params: {
  company: string;
  roleTitle: string;
  candidateName?: string;
  contactName?: string;
  headline?: string;
  topSkills?: string[];
  language?: AppLanguage;
}): OutreachSequenceTemplate[] {
  const isEn = params.language === 'en';
  const company = params.company.trim() || (isEn ? 'your team' : 'su equipo');
  const role = params.roleTitle.trim() || 'Internship';
  const me = params.candidateName?.trim() || (isEn ? 'A candidate' : 'Candidato/a');
  const greetingName = params.contactName?.trim()
    ? params.contactName.trim().split(/\s+/)[0]
    : isEn
      ? `${company} Recruiting Team`
      : `equipo de talento de ${company}`;
  const skillsSnippet =
    params.topSkills && params.topSkills.length > 0
      ? params.topSkills.slice(0, 3).join(', ')
      : '';
  const profileBit = params.headline?.trim()
    ? params.headline.trim()
    : skillsSnippet
      ? isEn
        ? `experience in ${skillsSnippet}`
        : `experiencia en ${skillsSnippet}`
      : '';

  if (isEn) {
    return [
      {
        id: 'initial',
        dayOffset: 0,
        label: '1. Initial outreach',
        timingHint: 'Send right after applying',
        subject: `Application: ${role} — ${me}`,
        body: `Hi ${greetingName},\n\nI just submitted my application for the ${role} role at ${company} and wanted to introduce myself briefly.${
          profileBit ? ` I bring ${profileBit}.` : ''
        }\n\nI am very excited about ${company}'s work and would love to be considered as your team reviews candidates. Thank you for your time!\n\nBest regards,\n${me}`,
      },
      {
        id: 'followup_5d',
        dayOffset: 5,
        label: '2. Day +5 follow-up',
        timingHint: '5 business days later',
        subject: `Following up: ${role} at ${company}`,
        body: `Hi ${greetingName},\n\nI hope your week is going well. I wanted to follow up briefly on my application for the ${role} position at ${company} sent earlier.${
          skillsSnippet ? ` My background in ${skillsSnippet} aligns closely with what the team is looking for.` : ''
        }\n\nHappy to share my updated CV, portfolio, or any extra context. Looking forward to hearing from you!\n\nBest,\n${me}`,
      },
      {
        id: 'checkin_12d',
        dayOffset: 12,
        label: '3. Day +12 check-in',
        timingHint: 'Final polite bump',
        subject: `Quick check-in — ${role} (${me})`,
        body: `Hi ${greetingName},\n\nI know recruiting cycles move quickly, so I just wanted to send one last short note to reaffirm my interest in the ${role} internship at ${company}.\n\nIf there is someone else on the recruiting or hiring team I should connect with, I would greatly appreciate being pointed in the right direction. Thanks again!\n\nWarm regards,\n${me}`,
      },
    ];
  }

  return [
    {
      id: 'initial',
      dayOffset: 0,
      label: '1. Primer contacto',
      timingHint: 'Enviar justo tras aplicar',
      subject: `Postulación: ${role} — ${me}`,
      body: `Hola ${greetingName},\n\nAcabo de enviar mi postulación para ${role} en ${company} y quería presentarme brevemente.${
        profileBit ? ` Cuento con ${profileBit}.` : ''
      }\n\nMe entusiasma mucho el trabajo de ${company} y agradecería mucho que pudieran considerar mi perfil. ¡Gracias por tu tiempo!\n\nSaludos cordiales,\n${me}`,
    },
    {
      id: 'followup_5d',
      dayOffset: 5,
      label: '2. Seguimiento Día +5',
      timingHint: '5 días hábiles después',
      subject: `Seguimiento: ${role} en ${company}`,
      body: `Hola ${greetingName},\n\nEspero que estés teniendo una excelente semana. Te escribo brevemente para dar seguimiento a mi postulación para ${role} en ${company}.${
        skillsSnippet ? ` Mi experiencia en ${skillsSnippet} encaja muy bien con los requisitos del puesto.` : ''
      }\n\nQuedo atento por si necesitan mi CV actualizado o cualquier información adicional. ¡Muchas gracias!\n\nSaludos,\n${me}`,
    },
    {
      id: 'checkin_12d',
      dayOffset: 12,
      label: '3. Último recordatorio Día +12',
      timingHint: 'Cierre cordial de secuencia',
      subject: `Recordatorio breve — ${role} (${me})`,
      body: `Hola ${greetingName},\n\nSé que los procesos de selección avanzan rápido, así que te envío una última nota breve para confirmar mi interés en el internship de ${role} en ${company}.\n\nSi hay otra persona del equipo con quien deba conectar, agradecería mucho que me indicaras. ¡Gracias de nuevo!\n\nUn saludo cordial,\n${me}`,
    },
  ];
}

export function buildSequenceMailtoUrl(
  email: string,
  subject: string,
  body: string,
): string | null {
  const cleanEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) return null;
  const params = new URLSearchParams({ subject, body });
  return `mailto:${cleanEmail}?${params.toString().replace(/\+/g, '%20')}`;
}

/**
 * Stores the outreach activity log cleanly inside application.notes using
 * delimited metadata so no Firestore schema or security rule change is needed.
 */
export function parseOutreachLogFromNotes(rawNotes: string | undefined): {
  cleanNotes: string;
  entries: OutreachLogEntry[];
} {
  const notes = rawNotes ?? '';
  const startIdx = notes.indexOf(LOG_MARKER_START);
  const endIdx = notes.indexOf(LOG_MARKER_END);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    return { cleanNotes: notes, entries: [] };
  }
  const jsonText = notes
    .slice(startIdx + LOG_MARKER_START.length, endIdx)
    .trim();
  const before = notes.slice(0, startIdx).trimEnd();
  const after = notes.slice(endIdx + LOG_MARKER_END.length).trimStart();
  const cleanNotes = [before, after].filter(Boolean).join('\n\n');
  try {
    const parsed = JSON.parse(jsonText) as unknown;
    if (!Array.isArray(parsed)) return { cleanNotes, entries: [] };
    const entries: OutreachLogEntry[] = parsed
      .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
      .slice(0, 20)
      .map((item) => ({
        id: String(item.id || `log_${Math.random().toString(36).slice(2, 8)}`),
        date: String(item.date || '').slice(0, 20),
        stepId:
          item.stepId === 'initial' ||
          item.stepId === 'followup_5d' ||
          item.stepId === 'checkin_12d'
            ? item.stepId
            : 'manual',
        recipient: String(item.recipient || '').slice(0, 140),
        note: String(item.note || '').slice(0, 220),
      }));
    return { cleanNotes, entries };
  } catch {
    return { cleanNotes, entries: [] };
  }
}

export function serializeOutreachLogIntoNotes(
  cleanNotes: string,
  entries: OutreachLogEntry[],
): string {
  const base = cleanNotes.trim();
  const trimmedEntries = entries.slice(0, 15).map((e) => ({
    id: e.id.slice(0, 40),
    date: e.date.slice(0, 20),
    stepId: e.stepId,
    recipient: e.recipient.slice(0, 120),
    note: e.note.slice(0, 180),
  }));
  if (trimmedEntries.length === 0) return base;
  const serialized = `${LOG_MARKER_START}${JSON.stringify(trimmedEntries)}${LOG_MARKER_END}`;
  const maxBaseLen = Math.max(0, 3950 - serialized.length - 4);
  const clippedBase = base.slice(0, maxBaseLen);
  return clippedBase ? `${clippedBase}\n\n${serialized}` : serialized;
}

export function computeNextFollowUpDate(fromDateStr: string, daysToAdd: number): string {
  const base = fromDateStr ? new Date(`${fromDateStr}T12:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + daysToAdd);
    return fallback.toISOString().slice(0, 10);
  }
  base.setUTCDate(base.getUTCDate() + daysToAdd);
  return base.toISOString().slice(0, 10);
}
