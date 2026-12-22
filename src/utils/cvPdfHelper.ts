import { jsPDF } from 'jspdf';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import type {
  CareerDna,
  CvDocumentSnapshot,
  CvMarginSize,
  CvPageSize,
  CvSectionKey,
  CvTemplateId,
  CvVersion,
  CustomCvSection,
} from '../types/radar';
import { resolveTemplateMeta } from './cvTemplates';

export interface CvPdfSection {
  key: CvSectionKey;
  title: string;
  lines: string[];
}

export const ALL_CV_SECTION_KEYS: CvSectionKey[] = [
  'summary',
  'experience',
  'education',
  'projects',
  'skills',
  'certifications',
  'awards',
  'publications',
  'extracurriculars',
  'languages',
  'custom',
];

export const DEFAULT_CV_SECTION_ORDER: Record<CvTemplateId, CvSectionKey[]> = {
  'ats-classic': ['summary', 'experience', 'education', 'projects', 'certifications', 'skills'],
  'modern-editorial': ['summary', 'experience', 'education', 'projects', 'certifications', 'skills'],
  'academic-research': ['summary', 'education', 'projects', 'experience', 'certifications', 'skills'],
  'harvard-executive': ['education', 'experience', 'projects', 'extracurriculars', 'awards', 'skills', 'languages'],
  'silicon-tech': ['summary', 'skills', 'experience', 'projects', 'education', 'certifications', 'awards', 'languages'],
  'swiss-minimalist': ['summary', 'experience', 'projects', 'education', 'skills', 'awards', 'languages'],
  'european-europass': ['summary', 'education', 'experience', 'languages', 'skills', 'projects', 'certifications'],
  'compact-one-page': ['education', 'experience', 'projects', 'skills', 'extracurriculars', 'awards', 'languages'],
  'startup-product': ['summary', 'projects', 'experience', 'skills', 'education', 'extracurriculars', 'languages'],
  'finance-ib': ['education', 'experience', 'extracurriculars', 'awards', 'skills', 'certifications', 'languages'],
  'consulting-mbb': ['summary', 'education', 'experience', 'extracurriculars', 'awards', 'skills', 'languages'],
  'data-science-lab': ['summary', 'skills', 'projects', 'experience', 'publications', 'education', 'certifications', 'languages'],
};

export function resolveEffectiveProfileForCv(
  dna: CareerDna,
  snapshot?: CvDocumentSnapshot,
) {
  return {
    fullName: snapshot?.fullName ?? dna.fullName,
    headline: snapshot?.headline ?? dna.headline,
    contact: snapshot?.contact ?? dna.contact ?? {},
    education: snapshot?.education ?? dna.education,
    projects: snapshot?.projects ?? dna.projects,
    certifications: snapshot?.certifications ?? dna.certifications,
    awards: snapshot?.awards ?? dna.awards ?? [],
    publications: snapshot?.publications ?? dna.publications ?? [],
    extracurriculars: snapshot?.extracurriculars ?? dna.extracurriculars ?? [],
    languages: snapshot?.languages ?? dna.languages,
  };
}

export function buildCvPdfSections(params: {
  dna: CareerDna;
  template: CvTemplateId;
  summary: string;
  highlights: string[];
  selectedSkills: string[];
  sectionOrder?: CvSectionKey[];
  hiddenSections?: CvSectionKey[];
  customSections?: CustomCvSection[];
  documentSnapshot?: CvDocumentSnapshot;
}): CvPdfSection[] {
  const {
    dna,
    template,
    summary,
    highlights,
    selectedSkills,
    sectionOrder,
    hiddenSections = [],
    customSections = [],
    documentSnapshot,
  } = params;

  const hidden = new Set(hiddenSections);
  const profile = resolveEffectiveProfileForCv(dna, documentSnapshot);

  const summarySection: CvPdfSection = {
    key: 'summary',
    title: 'RESUMEN PROFESIONAL',
    lines: summary.trim() ? [summary.trim()] : ['Sin resumen configurado'],
  };

  const educationLines = profile.education
    .filter((e) => e.degree.trim() || e.institution.trim())
    .map((e) => `${e.degree} — ${e.institution} (${e.startYear}–${e.endYear})`);

  const educationSection: CvPdfSection = {
    key: 'education',
    title: 'EDUCACIÓN',
    lines: educationLines.length ? educationLines : ['Sin formación registrada'],
  };

  const experienceSection: CvPdfSection = {
    key: 'experience',
    title: 'EXPERIENCIA Y LOGROS CLAVE',
    lines: highlights.filter((h) => h.trim()).map((h) => `• ${h.trim()}`),
  };

  const projectLines = profile.projects
    .filter((p) => p.name.trim() || p.description.trim())
    .map((p) => `• ${p.name.trim()}: ${p.description.trim()}`);

  const projectsSection: CvPdfSection | null = projectLines.length
    ? { key: 'projects', title: 'PROYECTOS', lines: projectLines }
    : null;

  const certLines = profile.certifications
    .filter((c) => c.name.trim())
    .map((c) => `• ${c.name.trim()}${c.issuer ? ` (${c.issuer}${c.year ? `, ${c.year}` : ''})` : ''}`);

  const certificationsSection: CvPdfSection | null = certLines.length
    ? { key: 'certifications', title: 'CERTIFICACIONES', lines: certLines }
    : null;

  const skillsSection: CvPdfSection = {
    key: 'skills',
    title: 'HABILIDADES',
    lines: [selectedSkills.filter((s) => s.trim()).join(' · ') || 'Sin habilidades seleccionadas'],
  };

  const awardLines = profile.awards
    .filter((a) => a.title.trim())
    .map(
      (a) =>
        `• ${a.title.trim()}${a.issuer ? ` — ${a.issuer}` : ''}${a.year ? ` (${a.year})` : ''}${a.description ? `: ${a.description.trim()}` : ''}`,
    );
  const awardsSection: CvPdfSection | null = awardLines.length
    ? { key: 'awards', title: 'PREMIOS Y RECONOCIMIENTOS', lines: awardLines }
    : null;

  const pubLines = profile.publications
    .filter((p) => p.title.trim())
    .map(
      (p) =>
        `• ${p.title.trim()}${p.venue ? ` — ${p.venue}` : ''}${p.year ? ` (${p.year})` : ''}`,
    );
  const publicationsSection: CvPdfSection | null = pubLines.length
    ? { key: 'publications', title: 'PUBLICACIONES', lines: pubLines }
    : null;

  const extraLines = profile.extracurriculars
    .filter((ex) => ex.role.trim() || ex.description.trim())
    .map(
      (ex) =>
        `• ${ex.role.trim()}${ex.organization ? ` (${ex.organization}${ex.period ? `, ${ex.period}` : ''})` : ''}${ex.description ? `: ${ex.description.trim()}` : ''}`,
    );
  const extracurricularsSection: CvPdfSection | null = extraLines.length
    ? { key: 'extracurriculars', title: 'LIDERAZGO Y EXTRACURRICULARES', lines: extraLines }
    : null;

  const langLines = profile.languages
    .filter((l) => l.language.trim())
    .map((l) => `${l.language.trim()} (${l.level})`);
  const languagesSection: CvPdfSection | null = langLines.length
    ? { key: 'languages', title: 'IDIOMAS', lines: [langLines.join(' · ')] }
    : null;

  const customLines = customSections.flatMap((sec) =>
    sec.items.filter((i) => i.trim()).map((item) => `• ${sec.title ? `${sec.title}: ` : ''}${item.trim()}`),
  );
  const customSection: CvPdfSection | null = customLines.length
    ? {
        key: 'custom',
        title: (customSections[0]?.title || 'INFORMACIÓN ADICIONAL').toUpperCase(),
        lines: customLines,
      }
    : null;

  const sectionByKey: Record<CvSectionKey, CvPdfSection | null> = {
    summary: summarySection,
    experience: experienceSection,
    education: educationSection,
    projects: projectsSection,
    certifications: certificationsSection,
    skills: skillsSection,
    awards: awardsSection,
    publications: publicationsSection,
    extracurriculars: extracurricularsSection,
    languages: languagesSection,
    custom: customSection,
  };

  const baseOrder =
    sectionOrder && sectionOrder.length > 0
      ? sectionOrder
      : DEFAULT_CV_SECTION_ORDER[template] || DEFAULT_CV_SECTION_ORDER['ats-classic'];

  return baseOrder
    .filter((k) => !hidden.has(k))
    .map((k) => sectionByKey[k])
    .filter((section): section is CvPdfSection => Boolean(section && section.lines.length > 0));
}

export interface CvPaginationEstimate {
  pageCount: number;
  targetPages: 1 | 2;
  estimatedLines: number;
  linesPerPage: number;
  overflowWarning: boolean;
  pageBreaksAfterSectionKeys: CvSectionKey[];
}

export function estimateCvPagination(params: {
  sections: CvPdfSection[];
  pageSize?: CvPageSize;
  targetPages?: 1 | 2;
  lineSpacing?: 'tight' | 'balanced' | 'relaxed';
}): CvPaginationEstimate {
  const pageSize = params.pageSize ?? 'letter';
  const targetPages = params.targetPages ?? 1;
  const lineSpacing = params.lineSpacing ?? 'balanced';

  const baseLines = pageSize === 'a4' ? 46 : 43;
  const linesPerPage =
    lineSpacing === 'tight'
      ? baseLines + 6
      : lineSpacing === 'relaxed'
        ? baseLines - 5
        : baseLines;

  let currentPageLines = 5; // Header block
  let pageCount = 1;
  let totalLines = 5;
  const pageBreaksAfterSectionKeys: CvSectionKey[] = [];

  for (const sec of params.sections) {
    const secLineCost =
      2 +
      sec.lines.reduce((acc, line) => acc + Math.max(1, Math.ceil(line.length / 82)), 0);
    totalLines += secLineCost;
    if (currentPageLines + secLineCost > linesPerPage && currentPageLines > 8) {
      pageBreaksAfterSectionKeys.push(sec.key);
      pageCount += 1;
      currentPageLines = secLineCost;
    } else {
      currentPageLines += secLineCost;
    }
  }

  return {
    pageCount,
    targetPages,
    estimatedLines: totalLines,
    linesPerPage,
    overflowWarning: pageCount > targetPages,
    pageBreaksAfterSectionKeys,
  };
}

function getMarginMm(size?: CvMarginSize): number {
  if (size === 'compact') return 12;
  if (size === 'spacious') return 20;
  return 16;
}

export function generateVectorCvPdf(cv: CvVersion, dna: CareerDna): jsPDF {
  const pageSize = cv.pageSize === 'a4' ? 'a4' : 'letter';
  const doc = new jsPDF({ unit: 'mm', format: pageSize });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = getMarginMm(cv.marginSize);
  const contentWidth = pageWidth - margin * 2;
  const profile = resolveEffectiveProfileForCv(dna, cv.documentSnapshot);
  const tplMeta = resolveTemplateMeta(cv.template);

  const fontFamily =
    cv.fontPreset === 'serif-executive'
      ? 'times'
      : cv.fontPreset === 'mono-tech'
        ? 'courier'
        : 'helvetica';

  const lineFactor =
    cv.lineSpacing === 'tight' ? 4.2 : cv.lineSpacing === 'relaxed' ? 5.4 : 4.7;

  let y = margin + 4;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  // Header
  doc.setFont(fontFamily, 'bold');
  doc.setFontSize(17);
  if (tplMeta.headerAlignment === 'center') {
    doc.text(profile.fullName || 'Candidato', pageWidth / 2, y, { align: 'center' });
  } else {
    doc.text(profile.fullName || 'Candidato', margin, y);
  }
  y += 6;

  const contactBits = [
    cv.targetRole,
    profile.contact.location || dna.residenceCountry,
    profile.contact.email,
    profile.contact.phone,
    profile.contact.linkedin,
    profile.contact.github,
  ].filter(Boolean);

  doc.setFont(fontFamily, 'normal');
  doc.setFontSize(9.5);
  const contactLines = doc.splitTextToSize(contactBits.join(' · '), contentWidth) as string[];
  for (const line of contactLines) {
    if (tplMeta.headerAlignment === 'center') {
      doc.text(line, pageWidth / 2, y, { align: 'center' });
    } else {
      doc.text(line, margin, y);
    }
    y += 4.3;
  }

  y += 1.5;
  doc.setDrawColor(180, 190, 205);
  doc.line(margin, y, pageWidth - margin, y);
  y += 5;

  const sections = buildCvPdfSections({
    dna,
    template: cv.template,
    summary: cv.summary,
    highlights: cv.highlights,
    selectedSkills: cv.selectedSkills,
    sectionOrder: cv.sectionOrder,
    hiddenSections: cv.hiddenSections,
    customSections: cv.customSections,
    documentSnapshot: cv.documentSnapshot,
  });

  for (const section of sections) {
    ensureSpace(14);
    doc.setFont(fontFamily, 'bold');
    doc.setFontSize(10);
    doc.text(section.title, margin, y);
    y += 1.6;
    doc.setDrawColor(215, 222, 232);
    doc.line(margin, y, pageWidth - margin, y);
    y += 4.5;

    doc.setFont(fontFamily, 'normal');
    doc.setFontSize(9.5);
    for (const line of section.lines) {
      const wrapped = doc.splitTextToSize(line, contentWidth) as string[];
      ensureSpace(wrapped.length * lineFactor + 2);
      doc.text(wrapped, margin, y);
      y += wrapped.length * lineFactor + 1.2;
    }
    y += 2.5;
  }

  return doc;
}

export async function generateCvDocxBlob(cv: CvVersion, dna: CareerDna): Promise<Blob> {
  const profile = resolveEffectiveProfileForCv(dna, cv.documentSnapshot);
  const contactBits = [
    cv.targetRole,
    profile.contact.location || dna.residenceCountry,
    profile.contact.email,
    profile.contact.phone,
    profile.contact.linkedin,
    profile.contact.github,
  ].filter(Boolean);

  const sections = buildCvPdfSections({
    dna,
    template: cv.template,
    summary: cv.summary,
    highlights: cv.highlights,
    selectedSkills: cv.selectedSkills,
    sectionOrder: cv.sectionOrder,
    hiddenSections: cv.hiddenSections,
    customSections: cv.customSections,
    documentSnapshot: cv.documentSnapshot,
  });

  const children: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.LEFT,
      children: [
        new TextRun({
          text: profile.fullName || 'Candidato',
          bold: true,
          size: 32,
        }),
      ],
      spacing: { after: 80 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: contactBits.join(' · '),
          size: 19,
          color: '475569',
        }),
      ],
      spacing: { after: 200 },
    }),
  ];

  for (const sec of sections) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        children: [
          new TextRun({
            text: sec.title,
            bold: true,
            size: 22,
          }),
        ],
        spacing: { before: 160, after: 80 },
      }),
    );

    for (const line of sec.lines) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: line, size: 20 })],
          spacing: { after: 60 },
        }),
      );
    }
  }

  const wordDoc = new Document({
    sections: [
      {
        properties: {},
        children,
      },
    ],
  });

  return Packer.toBlob(wordDoc);
}
