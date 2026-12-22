import React from 'react';
import {
  Check,
  Download,
  FileUp,
  Layers,
  LayoutTemplate,
  Redo2,
  Save,
  Undo2,
} from 'lucide-react';
import type {
  CareerDna,
  CvVersion,
  Opportunity,
} from '../types/radar';
import {
  analyzeCvAtsCompatibility,
  type AtsActionSuggestion,
} from '../utils/atsAnalyzer';
import { resolveTemplateMeta, type CvTemplateMetadata } from '../utils/cvTemplates';
import { CvLeftEditorPanel } from './cv/CvLeftEditorPanel';
import { CvCenterDocumentPreview } from './cv/CvCenterDocumentPreview';
import {
  CvRightIntelligencePanel,
  type RightIntelligenceTab,
} from './cv/CvRightIntelligencePanel';
import {
  CvExportModal,
  CvImportModal,
  CvTemplateGalleryModal,
  CvVersionsCompareModal,
} from './cv/CvModals';

interface CvBuilderViewProps {
  dna: CareerDna;
  cvVersions: CvVersion[];
  opportunities?: Opportunity[];
  selectedOpportunity?: Opportunity | null;
  onSelectOpportunity?: (opp: Opportunity | null) => void;
  language: 'es' | 'en';
  initialSelectedCvId?: string | null;
  onClearInitialCvId?: () => void;
  onSaveCvVersion: (cv: CvVersion, isCreate: boolean) => Promise<void> | void;
  onDeleteCvVersion?: (id: string) => Promise<void> | void;
  onUpdateDna?: (updated: CareerDna, completeOnboarding?: boolean) => Promise<void> | void;
}

const AUTOSAVE_KEY = 'ir_cv_autosave_v3';

export const CvBuilderView: React.FC<CvBuilderViewProps> = ({
  dna,
  cvVersions,
  opportunities = [],
  selectedOpportunity = null,
  onSelectOpportunity,
  language,
  initialSelectedCvId = null,
  onClearInitialCvId,
  onSaveCvVersion,
  onDeleteCvVersion,
  onUpdateDna,
}) => {
  const activeInitial: CvVersion = cvVersions[0] ?? {
    id: `cv_${Date.now()}`,
    uid: dna.uid,
    name: 'CV Principal v1',
    targetRole: dna.targetAreas[0] || 'Software Engineering Intern',
    template: 'ats-classic',
    summary: `${dna.headline}.`,
    highlights: dna.experience.map((e) => `${e.role} en ${e.organization}: ${e.summary}`),
    selectedSkills: dna.skills.slice(0, 10),
    atsScore: 80,
    atsNotes: [],
  };

  const [selectedId, setSelectedId] = React.useState<string>(activeInitial.id);
  const [draft, setDraftState] = React.useState<CvVersion>(activeInitial);
  const [undoStack, setUndoStack] = React.useState<CvVersion[]>([]);
  const [redoStack, setRedoStack] = React.useState<CvVersion[]>([]);
  const [saving, setSaving] = React.useState(false);
  const [savedFlag, setSavedFlag] = React.useState(false);

  const [mobilePane, setMobilePane] = React.useState<'editor' | 'preview' | 'intelligence'>('preview');
  const [rightTab, setRightTab] = React.useState<RightIntelligenceTab>('ats');
  const [focusedBulletIndex, setFocusedBulletIndex] = React.useState(0);

  const [targetOpportunityId, setTargetOpportunityId] = React.useState<string>(
    () => selectedOpportunity?.id ?? activeInitial.targetOpportunityId ?? opportunities[0]?.id ?? 'custom',
  );
  const [customJobDescription, setCustomJobDescription] = React.useState(
    () => activeInitial.customJobDescription ?? '',
  );

  // Modals
  const [showImportModal, setShowImportModal] = React.useState(false);
  const [showTemplateModal, setShowTemplateModal] = React.useState(false);
  const [showVersionsModal, setShowVersionsModal] = React.useState(false);
  const [showExportModal, setShowExportModal] = React.useState(false);

  const setDraft: React.Dispatch<React.SetStateAction<CvVersion>> = React.useCallback(
    (updater) => {
      setDraftState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (next !== prev) {
          setUndoStack((u) => [...u.slice(-19), prev]);
          setRedoStack([]);
        }
        return next;
      });
    },
    [],
  );

  const handleUndo = React.useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setDraftState((curr) => {
        setRedoStack((r) => [...r.slice(-19), curr]);
        return previous;
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = React.useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const nextVer = r[r.length - 1];
      setDraftState((curr) => {
        setUndoStack((u) => [...u.slice(-19), curr]);
        return nextVer;
      });
      return r.slice(0, -1);
    });
  }, []);

  // Keyboard Undo / Redo
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextField =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      if (isTextField) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo]);

  // Sync when switching saved version externally
  React.useEffect(() => {
    const found = cvVersions.find((v) => v.id === selectedId);
    if (found) {
      setDraftState(found);
      setUndoStack([]);
      setRedoStack([]);
      if (found.targetOpportunityId) setTargetOpportunityId(found.targetOpportunityId);
      if (found.customJobDescription !== undefined) {
        setCustomJobDescription(found.customJobDescription);
      }
    }
  }, [cvVersions, selectedId]);

  React.useEffect(() => {
    if (selectedOpportunity?.id) {
      setTargetOpportunityId(selectedOpportunity.id);
    }
  }, [selectedOpportunity?.id]);

  React.useEffect(() => {
    if (initialSelectedCvId && cvVersions.some((v) => v.id === initialSelectedCvId)) {
      setSelectedId(initialSelectedCvId);
      onClearInitialCvId?.();
    }
  }, [initialSelectedCvId, cvVersions, onClearInitialCvId]);

  // Local autosave
  React.useEffect(() => {
    try {
      window.localStorage.setItem(`${AUTOSAVE_KEY}:${draft.id}`, JSON.stringify(draft));
    } catch {
      // ignore quota
    }
  }, [draft]);

  const activeTargetOpportunity = React.useMemo(() => {
    if (targetOpportunityId === 'custom') return null;
    return (
      opportunities.find((o) => o.id === targetOpportunityId) ??
      (selectedOpportunity?.id === targetOpportunityId ? selectedOpportunity : null) ??
      null
    );
  }, [targetOpportunityId, opportunities, selectedOpportunity]);

  const atsReport = React.useMemo(
    () =>
      analyzeCvAtsCompatibility({
        dna,
        cv: {
          targetRole: draft.targetRole,
          template: draft.template,
          summary: draft.summary,
          highlights: draft.highlights,
          selectedSkills: draft.selectedSkills,
          sectionOrder: draft.sectionOrder,
          hiddenSections: draft.hiddenSections,
          customSections: draft.customSections,
          documentSnapshot: draft.documentSnapshot,
        },
        opportunity: activeTargetOpportunity,
        customJobDescription,
      }),
    [dna, draft, activeTargetOpportunity, customJobDescription],
  );

  function addSkillFromDna(term: string) {
    const exactMatch = dna.skills.find((s) => s.toLowerCase() === term.toLowerCase()) ?? term;
    setDraft((prev) => {
      if (prev.selectedSkills.some((s) => s.toLowerCase() === exactMatch.toLowerCase())) {
        return prev;
      }
      return { ...prev, selectedSkills: [...prev.selectedSkills, exactMatch] };
    });
  }

  function handleApplySuggestion(sug: AtsActionSuggestion) {
    if (sug.actionType === 'add-skill' && sug.payload) {
      addSkillFromDna(sug.payload);
      return;
    }
    if (sug.actionType === 'sync-role' && sug.payload) {
      setDraft((prev) => ({ ...prev, targetRole: sug.payload! }));
      return;
    }
    if (sug.actionType === 'switch-template' && sug.payload) {
      const tpl = resolveTemplateMeta(sug.payload);
      setDraft((prev) => ({
        ...prev,
        template: tpl.id,
        fontPreset: tpl.defaultFontPreset,
        accentColor: tpl.defaultAccentColor,
      }));
    }
  }

  async function handleSaveVersion(versionOverride?: CvVersion, asNew = false) {
    setSaving(true);
    try {
      const source = versionOverride ?? draft;
      const isCreate = asNew || !cvVersions.some((v) => v.id === source.id);
      const id = asNew ? `cv_${Date.now()}` : source.id;
      const computedReport = versionOverride
        ? analyzeCvAtsCompatibility({
            dna,
            cv: {
              targetRole: source.targetRole,
              template: source.template,
              summary: source.summary,
              highlights: source.highlights,
              selectedSkills: source.selectedSkills,
              sectionOrder: source.sectionOrder,
              hiddenSections: source.hiddenSections,
              customSections: source.customSections,
              documentSnapshot: source.documentSnapshot,
            },
            opportunity:
              (source.targetOpportunityId
                ? opportunities.find((o) => o.id === source.targetOpportunityId)
                : null) ?? activeTargetOpportunity,
            customJobDescription: source.customJobDescription ?? customJobDescription,
          })
        : atsReport;

      const toSave: CvVersion = {
        ...source,
        id,
        uid: dna.uid,
        targetOpportunityId: targetOpportunityId !== 'custom' ? targetOpportunityId : undefined,
        customJobDescription: customJobDescription || undefined,
        atsScore: computedReport.overallScore,
        atsNotes: computedReport.suggestions.map((s) => s.title),
      };
      await onSaveCvVersion(toSave, isCreate);
      setSelectedId(id);
      setDraftState(toSave);
      setSavedFlag(true);
      setTimeout(() => setSavedFlag(false), 2000);
    } finally {
      setSaving(false);
    }
  }

  function handleApplyTemplate(meta: CvTemplateMetadata, resetSectionOrder: boolean) {
    setDraft((prev) => ({
      ...prev,
      template: meta.id,
      fontPreset: meta.defaultFontPreset,
      accentColor: meta.defaultAccentColor,
      sectionOrder: resetSectionOrder ? meta.defaultSectionOrder : prev.sectionOrder,
    }));
  }

  const activeTemplateMeta = resolveTemplateMeta(draft.template);

  return (
    <div className="space-y-4">
      {/* Studio Top Bar */}
      <div
        data-print-hide="true"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3"
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              CV Studio 3.0
            </h2>
            <span className="hidden sm:inline text-xs text-slate-400">·</span>
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate max-w-full">
              {draft.name}
            </span>
            <span className="text-xs text-slate-400">·</span>
            <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
              ATS {atsReport.overallScore}/100
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Un Perfil Maestro, múltiples currículums optimizados · Plantilla: {activeTemplateMeta.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              disabled={undoStack.length === 0}
              aria-label="Deshacer"
              onClick={handleUndo}
              className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={redoStack.length === 0}
              aria-label="Rehacer"
              onClick={handleRedo}
              className="p-2 border-l border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-35"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <FileUp className="w-3.5 h-3.5" />
            Importar CV
          </button>

          <button
            type="button"
            onClick={() => setShowTemplateModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <LayoutTemplate className="w-3.5 h-3.5" />
            Plantillas (12)
          </button>

          <button
            type="button"
            onClick={() => setShowVersionsModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap tabular-nums"
          >
            <Layers className="w-3.5 h-3.5" />
            Versiones ({cvVersions.length})
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveVersion(undefined, false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {savedFlag ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Save className="w-3.5 h-3.5" />}
            {savedFlag ? 'Guardado' : 'Guardar'}
          </button>

          <button
            type="button"
            onClick={() => setShowExportModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-semibold bg-blue-600 text-white hover:bg-blue-700 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar
          </button>
        </div>
      </div>

      {/* Mobile 3-Tab Workspace Switcher */}
      <div
        data-print-hide="true"
        role="tablist"
        aria-label="Cambiar panel del editor en móvil"
        className="lg:hidden grid grid-cols-3 gap-1 p-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs"
      >
        {(
          [
            { id: 'editor', label: 'Editor' },
            { id: 'preview', label: 'Documento' },
            { id: 'intelligence', label: 'IA & ATS' },
          ] as const
        ).map((pane) => (
          <button
            key={pane.id}
            role="tab"
            type="button"
            aria-selected={mobilePane === pane.id}
            onClick={() => setMobilePane(pane.id)}
            className={`py-2 px-3 rounded-lg font-semibold ${
              mobilePane === pane.id
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {pane.label}
          </button>
        ))}
      </div>

      {/* 3-Panel Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)_310px] xl:grid-cols-[285px_minmax(0,1fr)_335px] gap-4 items-start">
        <div className={mobilePane === 'editor' ? 'block' : 'hidden lg:block'}>
          <CvLeftEditorPanel
            draft={draft}
            dna={dna}
            onChangeDraft={setDraft}
            onFocusBulletForAi={(idx) => {
              setFocusedBulletIndex(idx);
              setRightTab('writing');
              setMobilePane('intelligence');
            }}
            onSyncContactToMaster={
              onUpdateDna
                ? (contactPatch, fullName) => {
                    void onUpdateDna({
                      ...dna,
                      fullName: fullName || dna.fullName,
                      contact: contactPatch,
                    });
                  }
                : undefined
            }
          />
        </div>

        <div className={mobilePane === 'preview' ? 'block' : 'hidden lg:block'}>
          <CvCenterDocumentPreview draft={draft} dna={dna} onChangeDraft={setDraft} />
        </div>

        <div className={mobilePane === 'intelligence' ? 'block' : 'hidden lg:block'}>
          <CvRightIntelligencePanel
            draft={draft}
            dna={dna}
            opportunities={opportunities}
            activeTargetOpportunity={activeTargetOpportunity}
            targetOpportunityId={targetOpportunityId}
            customJobDescription={customJobDescription}
            atsReport={atsReport}
            language={language}
            activeTab={rightTab}
            onTabChange={setRightTab}
            focusedBulletIndex={focusedBulletIndex}
            onFocusedBulletIndexChange={setFocusedBulletIndex}
            onChangeDraft={setDraft}
            onSelectOpportunity={(oppId, opp) => {
              setTargetOpportunityId(oppId);
              onSelectOpportunity?.(opp);
            }}
            onChangeCustomJd={setCustomJobDescription}
            onAddSkillFromDna={addSkillFromDna}
            onApplyAtsSuggestion={handleApplySuggestion}
            onCreateTailoredVersion={async (newVer) => {
              await handleSaveVersion(newVer, true);
            }}
          />
        </div>
      </div>

      {/* Studio Modals */}
      {showImportModal && (
        <CvImportModal
          dna={dna}
          onClose={() => setShowImportModal(false)}
          onMergeConfirm={async (mergedDna, parsed) => {
            if (onUpdateDna) {
              await onUpdateDna(mergedDna);
            }
            setDraft((prev) => ({
              ...prev,
              summary: parsed.summary || prev.summary,
              highlights:
                parsed.experience.length > 0
                  ? parsed.experience.map((e) => `${e.role} en ${e.organization}: ${e.summary}`)
                  : prev.highlights,
              selectedSkills:
                parsed.skills.length > 0
                  ? Array.from(new Set([...prev.selectedSkills, ...parsed.skills])).slice(0, 20)
                  : prev.selectedSkills,
            }));
          }}
        />
      )}

      {showTemplateModal && (
        <CvTemplateGalleryModal
          currentTemplate={draft.template}
          onClose={() => setShowTemplateModal(false)}
          onApplyTemplate={handleApplyTemplate}
        />
      )}

      {showVersionsModal && (
        <CvVersionsCompareModal
          versions={cvVersions}
          selectedId={selectedId}
          dna={dna}
          onClose={() => setShowVersionsModal(false)}
          onSelectVersion={(ver) => {
            setSelectedId(ver.id);
            setDraftState(ver);
          }}
          onDuplicateVersion={(ver) => {
            void handleSaveVersion(
              { ...ver, id: `cv_${Date.now()}`, name: `${ver.name} (Copia)`, archived: false },
              true,
            );
          }}
          onToggleArchive={(ver) => {
            void handleSaveVersion({ ...ver, archived: !ver.archived }, false);
          }}
          onDeleteVersion={(id) => {
            if (onDeleteCvVersion) {
              void onDeleteCvVersion(id);
              if (id === selectedId) {
                const nextFallback = cvVersions.find((v) => v.id !== id);
                if (nextFallback) {
                  setSelectedId(nextFallback.id);
                  setDraftState(nextFallback);
                }
              }
            }
          }}
        />
      )}

      {showExportModal && (
        <CvExportModal
          draft={draft}
          dna={dna}
          onClose={() => setShowExportModal(false)}
        />
      )}
    </div>
  );
};
