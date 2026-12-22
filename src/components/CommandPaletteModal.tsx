import React from 'react';
import {
  ArrowRight,
  Bell,
  Compass,
  CreditCard,
  Dna,
  FileText,
  Globe,
  Kanban,
  LayoutDashboard,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Sun,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type { Opportunity } from '../types/radar';
import type { AppLanguage } from '../utils/i18n';

export type CommandTabId =
  | 'dashboard'
  | 'discovery'
  | 'tracker'
  | 'dna'
  | 'cv'
  | 'skills'
  | 'interview'
  | 'alerts'
  | 'community'
  | 'plans'
  | 'settings';

interface CommandPaletteModalProps {
  open: boolean;
  language: AppLanguage;
  theme: 'light' | 'dark';
  opportunities: Opportunity[];
  onClose: () => void;
  onNavigate: (tab: CommandTabId) => void;
  onSelectOpportunity: (opp: Opportunity) => void;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
}

interface CommandItem {
  id: string;
  group: 'nav' | 'action' | 'role';
  label: string;
  hint?: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  language,
  theme,
  opportunities,
  onClose,
  onNavigate,
  onSelectOpportunity,
  onToggleTheme,
  onToggleLanguage,
}) => {
  const isEn = language === 'en';
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const allItems = React.useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();
    const navItems: CommandItem[] = [
      {
        id: 'nav-dashboard',
        group: 'nav',
        label: isEn ? 'Home / Dashboard' : 'Inicio / Dashboard',
        hint: isEn ? 'Overview' : 'Resumen',
        icon: LayoutDashboard,
        run: () => onNavigate('dashboard'),
      },
      {
        id: 'nav-discovery',
        group: 'nav',
        label: isEn ? 'Explore Internships' : 'Explorar Empleos',
        hint: `${opportunities.length.toLocaleString()} ${isEn ? 'roles' : 'vacantes'}`,
        icon: Compass,
        run: () => onNavigate('discovery'),
      },
      {
        id: 'nav-tracker',
        group: 'nav',
        label: isEn ? 'Application Pipeline' : 'Pipeline de aplicaciones',
        hint: 'Kanban · Calendar · CSV',
        icon: Kanban,
        run: () => onNavigate('tracker'),
      },
      {
        id: 'nav-dna',
        group: 'nav',
        label: isEn ? 'Profile (Career DNA)' : 'Perfil (Career DNA)',
        hint: isEn ? 'Skills & CV data' : 'Skills y datos base',
        icon: Dna,
        run: () => onNavigate('dna'),
      },
      {
        id: 'nav-cv',
        group: 'nav',
        label: isEn ? 'CV Studio & ATS Analyzer' : 'CV y Analizador ATS',
        hint: 'PDF · DOCX',
        icon: FileText,
        run: () => onNavigate('cv'),
      },
      {
        id: 'nav-skills',
        group: 'nav',
        label: isEn ? 'Skill Gap & Roadmap' : 'Brecha de habilidades',
        hint: isEn ? 'Study plan' : 'Plan de estudio',
        icon: TrendingUp,
        run: () => onNavigate('skills'),
      },
      {
        id: 'nav-interview',
        group: 'nav',
        label: isEn ? 'Mock Interviews & LeetCode Hands-On' : 'Entrevistas y retos LeetCode',
        hint: isEn ? 'Voice + Coding' : 'Voz + Código',
        icon: MessageSquare,
        run: () => onNavigate('interview'),
      },
      {
        id: 'nav-alerts',
        group: 'nav',
        label: isEn ? 'Alerts & Watched Companies' : 'Alertas y empresas seguidas',
        hint: isEn ? 'Inbox & rules' : 'Bandeja y reglas',
        icon: Bell,
        run: () => onNavigate('alerts'),
      },
      {
        id: 'nav-community',
        group: 'nav',
        label: isEn ? 'Community Salaries & Universities' : 'Comunidad, salarios y universidades',
        hint: isEn ? 'OAs · Cohort' : 'OAs · Cohorte',
        icon: Users,
        run: () => onNavigate('community'),
      },
      {
        id: 'nav-plans',
        group: 'nav',
        label: isEn ? 'Plans & Billing' : 'Planes y Facturación',
        hint: 'Free · Plus · Pro',
        icon: CreditCard,
        run: () => onNavigate('plans'),
      },
      {
        id: 'nav-settings',
        group: 'nav',
        label: isEn ? 'Settings, Privacy & Chrome Extension' : 'Ajustes, Privacidad y Extensión Chrome',
        hint: isEn ? 'Digest · Legal' : 'Correo · Legal',
        icon: Settings,
        run: () => onNavigate('settings'),
      },
    ];

    const actions: CommandItem[] = [
      {
        id: 'act-theme',
        group: 'action',
        label:
          theme === 'dark'
            ? isEn ? 'Switch to light mode' : 'Cambiar a modo claro'
            : isEn ? 'Switch to dark mode' : 'Cambiar a modo oscuro',
        icon: theme === 'dark' ? Sun : Moon,
        run: onToggleTheme,
      },
      {
        id: 'act-lang',
        group: 'action',
        label: isEn ? 'Switch language to Español (ES)' : 'Cambiar idioma a English (EN)',
        icon: Globe,
        run: onToggleLanguage,
      },
    ];

    const matchingRoles: CommandItem[] =
      q.length >= 2
        ? opportunities
            .filter(
              (o) =>
                o.company.toLowerCase().includes(q) ||
                o.title.toLowerCase().includes(q) ||
                o.country.toLowerCase().includes(q),
            )
            .slice(0, 6)
            .map((opp) => ({
              id: `role-${opp.id}`,
              group: 'role',
              label: `${opp.company} — ${opp.title}`,
              hint: `${opp.country} · ${opp.modality}`,
              icon: Compass,
              run: () => onSelectOpportunity(opp),
            }))
        : [];

    const filteredBase = q
      ? [...navItems, ...actions].filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            (item.hint?.toLowerCase().includes(q) ?? false),
        )
      : [...navItems, ...actions];

    return [...filteredBase, ...matchingRoles];
  }, [
    isEn,
    onNavigate,
    onSelectOpportunity,
    onToggleLanguage,
    onToggleTheme,
    opportunities,
    query,
    theme,
  ]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((idx) => (allItems.length ? (idx + 1) % allItems.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((idx) =>
          allItems.length ? (idx - 1 + allItems.length) % allItems.length : 0,
        );
      } else if (e.key === 'Enter' && allItems[activeIndex]) {
        e.preventDefault();
        allItems[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, allItems, onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Quick command palette' : 'Paleta de comandos rápida'}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isEn
                ? 'Jump to a view, search a company or internship, toggle theme...'
                : 'Ir a una vista, buscar empresa o internship, cambiar tema...'
            }
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close command palette' : 'Cerrar paleta de comandos'}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-1">
          {allItems.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {isEn ? 'No matching commands or roles.' : 'Sin comandos ni vacantes coincidentes.'}
            </p>
          ) : (
            allItems.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left text-xs transition-colors ${
                    selected
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0 opacity-80" />
                    <span className="truncate font-medium">{item.label}</span>
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {item.hint && (
                      <span
                        className={`text-[11px] font-mono ${
                          selected ? 'text-slate-300 dark:text-slate-600' : 'text-slate-400'
                        }`}
                      >
                        {item.hint}
                      </span>
                    )}
                    <ArrowRight className="w-3.5 h-3.5 opacity-60" />
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 font-mono">
          <span>↑↓ {isEn ? 'navigate' : 'navegar'} · Enter {isEn ? 'open' : 'abrir'} · Esc {isEn ? 'close' : 'cerrar'}</span>
          <span>⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
