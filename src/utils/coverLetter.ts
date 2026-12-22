import { Document, HeadingLevel, Packer, Paragraph, TextRun } from 'docx';
import { jsPDF } from 'jspdf';
import type { CareerDna, Opportunity } from '../types/radar.ts';
import type { AppLanguage } from './i18n.ts';

/**
 * Generates a concise, honest tailored cover letter grounded strictly
 * in the candidate's real Career DNA and the selected internship posting.
 */
export function buildTailoredCoverLetter(
  dna: CareerDna,
  opportunity: Opportunity,
  language: AppLanguage,
): string {
  const isEn = language === 'en';
  const fullName = dna.fullName.trim() || (isEn ? 'Candidate' : 'Candidato/a');
  const edu = dna.education[0];
  const eduText = edu
    ? [edu.degree, edu.institution].filter(Boolean).join(isEn ? ' at ' : ' en ')
    : dna.headline || (isEn ? 'my current degree program' : 'mi formación académica actual');

  const matchingSkills = opportunity.requiredSkills.filter((req) =>
    dna.skills.some((s) => s.toLowerCase() === req.toLowerCase()),
  );
  const skillsToHighlight = (matchingSkills.length > 0 ? matchingSkills : dna.skills).slice(0, 4);
  const skillsPhrase = skillsToHighlight.join(', ');

  const topProject = dna.projects[0];
  const topExp = dna.experience[0];
  const proofParagraph = (() => {
    if (topExp && topProject) {
      return isEn
        ? `Most recently, as ${topExp.role} at ${topExp.organization}, I ${topExp.summary.replace(/\.$/, '')}. In addition, I built ${topProject.name} (${topProject.technologies.slice(0, 3).join(', ')}), where I ${topProject.description.replace(/\.$/, '')}.`
        : `Recientemente, como ${topExp.role} en ${topExp.organization}, ${topExp.summary.replace(/\.$/, '')}. Además, desarrollé ${topProject.name} (${topProject.technologies.slice(0, 3).join(', ')}), donde ${topProject.description.replace(/\.$/, '')}.`;
    }
    if (topExp) {
      return isEn
        ? `As ${topExp.role} at ${topExp.organization}, I ${topExp.summary.replace(/\.$/, '')}.`
        : `Como ${topExp.role} en ${topExp.organization}, ${topExp.summary.replace(/\.$/, '')}.`;
    }
    if (topProject) {
      return isEn
        ? `In my project ${topProject.name} (${topProject.technologies.slice(0, 3).join(', ')}), I ${topProject.description.replace(/\.$/, '')}.`
        : `En mi proyecto ${topProject.name} (${topProject.technologies.slice(0, 3).join(', ')}), ${topProject.description.replace(/\.$/, '')}.`;
    }
    return isEn
      ? `Through my coursework and hands-on practice${skillsPhrase ? ` with ${skillsPhrase}` : ''}, I have focused on building reliable, well-structured solutions.`
      : `A través de mi formación y práctica${skillsPhrase ? ` con ${skillsPhrase}` : ''}, me he enfocado en construir soluciones claras y confiables.`;
  })();

  const contactLine = [dna.contact?.email, dna.contact?.phone, dna.contact?.linkedin]
    .filter(Boolean)
    .join(' · ');

  const dateLabel = new Date().toLocaleDateString(isEn ? 'en-US' : 'es-MX', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  if (isEn) {
    return [
      fullName,
      contactLine,
      '',
      dateLabel,
      '',
      `Hiring Team — ${opportunity.company}`,
      `Re: ${opportunity.title}`,
      '',
      `Dear ${opportunity.company} Hiring Team,`,
      '',
      `I am writing to express my strong interest in the ${opportunity.title} internship at ${opportunity.company}. I am currently pursuing ${eduText}${skillsPhrase ? ` with hands-on experience in ${skillsPhrase}` : ''}, and I am excited about the opportunity to contribute to your team during ${opportunity.duration && opportunity.duration !== 'Internship' ? opportunity.duration : 'the upcoming term'}.`,
      '',
      proofParagraph,
      '',
      `What draws me to ${opportunity.company} is the opportunity to learn alongside experienced mentors while solving real-world problems with measurable impact. I bring curiosity, structured communication, and a readiness to iterate quickly based on feedback.`,
      '',
      `Thank you for considering my application. I would welcome the chance to discuss how my background aligns with the ${opportunity.title} role.`,
      '',
      `Sincerely,`,
      fullName,
    ]
      .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
      .join('\n')
      .trim();
  }

  return [
    fullName,
    contactLine,
    '',
    dateLabel,
    '',
    `Equipo de Selección — ${opportunity.company}`,
    `Asunto: ${opportunity.title}`,
    '',
    `Estimado equipo de ${opportunity.company},`,
    '',
    `Les escribo para expresar mi interés en el internship de ${opportunity.title} en ${opportunity.company}. Actualmente curso ${eduText}${skillsPhrase ? ` con experiencia práctica en ${skillsPhrase}` : ''}, y me entusiasma aportar valor real a su equipo.`,
    '',
    proofParagraph,
    '',
    `Me motiva especialmente ${opportunity.company} por la posibilidad de aprender junto a profesionales con experiencia resolviendo problemas concretos con impacto medible. Aporto iniciativa, comunicación clara y disposición para iterar rápido con feedback.`,
    '',
    `Agradezco mucho su tiempo y consideración. Quedo a su disposición para conversar sobre cómo mi perfil puede contribuir al equipo en el rol de ${opportunity.title}.`,
    '',
    `Atentamente,`,
    fullName,
  ]
    .filter((line, idx, arr) => !(line === '' && arr[idx - 1] === ''))
    .join('\n')
    .trim();
}

function safeFileName(base: string): string {
  return (
    base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'cover-letter'
  );
}

export function downloadCoverLetterPdf(
  letterText: string,
  dna: CareerDna,
  opportunity: Opportunity,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 56;
  const maxWidth = pageWidth - margin * 2;
  let y = 60;

  const fullName = dna.fullName.trim() || 'Candidate';
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text(fullName, margin, y);
  y += 18;

  const sub = [dna.contact?.email, dna.contact?.phone, dna.residenceCountry]
    .filter(Boolean)
    .join('  |  ');
  if (sub) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(sub, margin, y);
    y += 14;
  }

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(margin, y, pageWidth - margin, y);
  y += 24;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);

  // Skip leading name/contact lines if user left them in the editable body
  const paragraphs = letterText.split(/\n{2,}/);
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const lines = doc.splitTextToSize(trimmed, maxWidth);
    const needed = lines.length * 15 + 10;
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
    doc.text(lines, margin, y);
    y += needed;
  }

  doc.save(`cover-letter-${safeFileName(`${opportunity.company}-${opportunity.title}`)}.pdf`);
}

export async function generateCoverLetterDocxBlob(
  letterText: string,
  dna: CareerDna,
  opportunity: Opportunity,
): Promise<Blob> {
  const fullName = dna.fullName.trim() || 'Candidate';
  const paragraphs: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      children: [new TextRun({ text: fullName, bold: true, size: 30, font: 'Calibri' })],
      spacing: { after: 60 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `${opportunity.company} — ${opportunity.title}`,
          italics: true,
          color: '475569',
          size: 20,
          font: 'Calibri',
        }),
      ],
      spacing: { after: 200 },
    }),
  ];

  for (const block of letterText.split(/\n{2,}/)) {
    const trimmed = block.trim();
    if (!trimmed) continue;
    const lines = trimmed.split('\n');
    const runs: TextRun[] = [];
    lines.forEach((line, idx) => {
      runs.push(new TextRun({ text: line, size: 22, font: 'Calibri', break: idx > 0 ? 1 : 0 }));
    });
    paragraphs.push(
      new Paragraph({
        children: runs,
        spacing: { after: 140, line: 276 },
      }),
    );
  }

  const doc = new Document({
    sections: [{ children: paragraphs }],
  });
  return Packer.toBlob(doc);
}

export async function downloadCoverLetterDocx(
  letterText: string,
  dna: CareerDna,
  opportunity: Opportunity,
): Promise<void> {
  const blob = await generateCoverLetterDocxBlob(letterText, dna, opportunity);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cover-letter-${safeFileName(`${opportunity.company}-${opportunity.title}`)}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
