import type { TrackedApplication } from '../types/radar.ts';
import type { AppLanguage } from './i18n.ts';
import { getStatusLabel } from './i18n.ts';

function csvCell(value: string | number | undefined | null): string {
  const s = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Generates an RFC 4180 CSV export (with UTF-8 BOM for Excel compatibility)
 * of the user's tracked internship applications.
 */
export function buildApplicationsCsv(
  applications: TrackedApplication[],
  language: AppLanguage = 'es',
): string {
  const headers =
    language === 'en'
      ? [
          'Company',
          'Role',
          'Status',
          'Match %',
          'Applied Date',
          'Deadline',
          'Follow-Up Date',
          'Contact',
          'Next Action',
          'Source URL',
          'Documents Used',
          'Notes',
        ]
      : [
          'Empresa',
          'Puesto',
          'Estado',
          'Match %',
          'Fecha de aplicación',
          'Fecha límite',
          'Seguimiento',
          'Contacto',
          'Próxima acción',
          'Enlace oficial',
          'Documentos usados',
          'Notas',
        ];

  const rows = applications.map((app) => [
    csvCell(app.company),
    csvCell(app.title),
    csvCell(getStatusLabel(language, app.status)),
    csvCell(app.matchScore ?? ''),
    csvCell(app.appliedDate || ''),
    csvCell(app.deadline || ''),
    csvCell(app.followUpDate || ''),
    csvCell(app.contact || ''),
    csvCell(app.nextAction || ''),
    csvCell(app.sourceUrl || ''),
    csvCell((app.documentsUsed || []).join('; ')),
    csvCell(app.notes || ''),
  ]);

  return '\uFEFF' + [headers.map(csvCell).join(','), ...rows.map((r) => r.join(','))].join('\r\n');
}

function escapeIcsText(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function nextIsoDay(yyyymmdd: string): string {
  const dObj = new Date(
    Date.UTC(
      Number(yyyymmdd.slice(0, 4)),
      Number(yyyymmdd.slice(4, 6)) - 1,
      Number(yyyymmdd.slice(6, 8)) + 1,
    ),
  );
  return dObj.toISOString().slice(0, 10).replace(/-/g, '');
}

/**
 * Generates a single RFC 5545 .ics calendar containing all upcoming
 * deadlines and follow-ups across the user's pipeline applications.
 */
export function buildBatchCalendarIcs(
  applications: TrackedApplication[],
  language: AppLanguage = 'es',
): { ics: string; eventCount: number } {
  const isEn = language === 'en';
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Internship Radar//Pipeline Calendar//EN',
    'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${isEn ? 'Internship Radar Pipeline' : 'Pipeline Internship Radar'}`,
  ];

  let eventCount = 0;

  for (const app of applications) {
    if (app.status === 'Rejected' || app.status === 'Withdrawn') continue;

    const events: Array<{ date: string; kind: 'deadline' | 'followup'; label: string }> = [];
    if (typeof app.deadline === 'string' && /^\d{4}-\d{2}-\d{2}/.test(app.deadline)) {
      events.push({
        date: app.deadline.slice(0, 10),
        kind: 'deadline',
        label: isEn ? 'Deadline' : 'Fecha límite',
      });
    }
    if (typeof app.followUpDate === 'string' && /^\d{4}-\d{2}-\d{2}/.test(app.followUpDate)) {
      events.push({
        date: app.followUpDate.slice(0, 10),
        kind: 'followup',
        label: isEn ? 'Follow-up' : 'Seguimiento',
      });
    }

    for (const ev of events) {
      const yyyymmdd = ev.date.replace(/-/g, '');
      const desc = `${app.title} (${getStatusLabel(language, app.status)})${
        app.nextAction ? `\n${isEn ? 'Next' : 'Siguiente'}: ${app.nextAction}` : ''
      }`;
      lines.push(
        'BEGIN:VEVENT',
        `UID:ir-${ev.kind}-${app.id}-${yyyymmdd}@internship-radar`,
        `DTSTAMP:${stamp}`,
        `DTSTART;VALUE=DATE:${yyyymmdd}`,
        `DTEND;VALUE=DATE:${nextIsoDay(yyyymmdd)}`,
        `SUMMARY:${escapeIcsText(`${ev.label}: ${app.company} — ${app.title}`)}`,
        `DESCRIPTION:${escapeIcsText(desc)}`,
      );
      if (app.sourceUrl && /^https?:\/\//i.test(app.sourceUrl)) {
        lines.push(`URL:${app.sourceUrl.trim()}`);
      }
      lines.push('END:VEVENT');
      eventCount += 1;
    }
  }

  lines.push('END:VCALENDAR');
  return { ics: lines.join('\r\n'), eventCount };
}

export interface MonthCalendarCell {
  dateIso: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

/**
 * Generates a Monday-first calendar grid (35 or 42 cells) for the given year & 0-based month.
 */
export function buildMonthCalendarGrid(
  year: number,
  monthIndex: number,
  todayIso?: string,
): MonthCalendarCell[] {
  const effectiveToday = todayIso || new Date().toISOString().slice(0, 10);
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  // Convert Sunday=0..Saturday=6 into Monday=0..Sunday=6
  const startOffset = (firstOfMonth.getUTCDay() + 6) % 7;
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

  const cells: MonthCalendarCell[] = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dayDate = new Date(Date.UTC(year, monthIndex, 1 - startOffset + i));
    const dateIso = dayDate.toISOString().slice(0, 10);
    cells.push({
      dateIso,
      dayNumber: dayDate.getUTCDate(),
      inCurrentMonth: dayDate.getUTCMonth() === monthIndex,
      isToday: dateIso === effectiveToday,
    });
  }
  return cells;
}
