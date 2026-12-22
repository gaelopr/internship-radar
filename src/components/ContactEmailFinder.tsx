import React from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  Search,
  Send,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { lookupRecruiterContacts } from '../services/aiService';
import {
  buildFollowUpMailtoUrl,
  buildLinkedInRecruiterSearchUrl,
  inferCompanyDomain,
  type ContactEmailCandidate,
  type ContactLookupResult,
} from '../utils/contactLookup';
import { sanitizeHttpUrl } from '../utils/security';
import { t, type AppLanguage } from '../utils/i18n';

interface ContactEmailFinderProps {
  company: string;
  roleTitle: string;
  sourceUrl?: string;
  candidateName?: string;
  currentContact?: string;
  language: AppLanguage;
  onSelectContact: (contactValue: string) => void;
}

export const ContactEmailFinder: React.FC<ContactEmailFinderProps> = ({
  company,
  roleTitle,
  sourceUrl,
  candidateName,
  currentContact,
  language,
  onSelectContact,
}) => {
  const initialDomain = React.useMemo(
    () => inferCompanyDomain(company, sourceUrl).domain,
    [company, sourceUrl],
  );
  const [domain, setDomain] = React.useState(initialDomain);
  const [contactName, setContactName] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<ContactLookupResult | null>(null);
  const [copiedEmail, setCopiedEmail] = React.useState<string | null>(null);
  const [usedEmail, setUsedEmail] = React.useState<string | null>(null);

  React.useEffect(() => {
    setDomain(inferCompanyDomain(company, sourceUrl).domain);
    setResult(null);
    setError(null);
  }, [company, sourceUrl]);

  async function handleLookup() {
    setLoading(true);
    setError(null);
    try {
      const data = await lookupRecruiterContacts({
        company,
        roleTitle,
        sourceUrl,
        domain: domain.trim() || undefined,
        contactName: contactName.trim() || undefined,
        useWebSearch: true,
        language,
      });
      setResult(data);
      if (data.domain) setDomain(data.domain);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'en'
            ? 'Could not look up contact emails.'
            : 'No se pudieron buscar correos.',
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleCopy(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(email);
      window.setTimeout(() => setCopiedEmail(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  }

  function handleUse(candidate: ContactEmailCandidate) {
    const cleanName = contactName.trim();
    const formatted =
      candidate.sourceType === 'estimated-pattern' && cleanName
        ? `${cleanName} <${candidate.email}>`
        : candidate.email;
    onSelectContact(formatted);
    setUsedEmail(candidate.email);
    window.setTimeout(() => setUsedEmail(null), 2000);
  }

  function badgeStyle(sourceType: ContactEmailCandidate['sourceType']): string {
    switch (sourceType) {
      case 'public-verified':
        return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'known-inbox':
        return 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'estimated-pattern':
        return 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      default:
        return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';
    }
  }

  function badgeLabel(sourceType: ContactEmailCandidate['sourceType']): string {
    switch (sourceType) {
      case 'public-verified':
        return t(language, 'contactBadgePublic');
      case 'known-inbox':
        return t(language, 'contactBadgeKnown');
      case 'estimated-pattern':
        return t(language, 'contactBadgeEstimated');
      default:
        return t(language, 'contactBadgeAlias');
    }
  }

  const linkedInSearchUrl = buildLinkedInRecruiterSearchUrl(company, roleTitle);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3.5 space-y-3 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            {t(language, 'contactFinderTitle')}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t(language, 'contactFinderSubtitle')}
          </p>
        </div>
        <a
          href={linkedInSearchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
        >
          {t(language, 'contactFindOnLinkedIn')}
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-5">
            <label
              htmlFor="contact-finder-domain"
              className="block mb-1 text-[11px] font-medium text-slate-600 dark:text-slate-400"
            >
              {t(language, 'contactDomainLabel')}
            </label>
            <input
              id="contact-finder-domain"
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="company.com"
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono text-[11px]"
            />
          </div>
          <div className="sm:col-span-7">
            <label
              htmlFor="contact-finder-name"
              className="block mb-1 text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate"
            >
              {t(language, 'contactNameLabel')}
            </label>
            <input
              id="contact-finder-name"
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleLookup();
                }
              }}
              placeholder={t(language, 'contactNamePlaceholder')}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 text-[11px]"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={loading || (!company.trim() && !domain.trim())}
            onClick={() => void handleLookup()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5" />
            )}
            {loading ? t(language, 'contactLookingUp') : t(language, 'contactLookupBtn')}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/50 bg-red-50 dark:bg-red-950/30 px-2.5 py-1.5 text-[11px] text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-2">
              {result.mxValid === true ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {t(language, 'contactMxOk')}
                  {result.mailProvider ? ` · ${result.mailProvider}` : ''}
                </span>
              ) : result.mxValid === false ? (
                <span className="inline-flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                  <AlertCircle className="w-3.5 h-3.5" />
                  {t(language, 'contactMxFail')}
                </span>
              ) : (
                <span className="text-slate-500 dark:text-slate-400">
                  {t(language, 'contactMxUnknown')}
                </span>
              )}
            </div>
            {result.patternSourceNote && (
              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {result.patternSourceNote}
              </span>
            )}
          </div>

          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
            {result.candidates.map((cand) => {
              const mailtoUrl = buildFollowUpMailtoUrl({
                email: cand.email,
                company,
                roleTitle,
                candidateName,
                contactName:
                  cand.sourceType === 'estimated-pattern' ? contactName : undefined,
                language,
              });
              const safeSourceUrl = sanitizeHttpUrl(cand.sourceUrl);
              const isSelected = Boolean(
                currentContact && currentContact.toLowerCase().includes(cand.email.toLowerCase()),
              );

              return (
                <div
                  key={cand.email}
                  className={`rounded-lg border px-2.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-slate-900 ${
                    isSelected
                      ? 'border-blue-500 ring-1 ring-inset ring-blue-500/30'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-medium text-slate-900 dark:text-slate-100 truncate">
                        {cand.email}
                      </span>
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-semibold ${badgeStyle(cand.sourceType)}`}
                      >
                        {badgeLabel(cand.sourceType)}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                      <span>{cand.label}</span>
                      {safeSourceUrl && (
                        <a
                          href={safeSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          {language === 'en' ? 'Source' : 'Fuente'}
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy(cand.email)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      {copiedEmail === cand.email ? (
                        <Check className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {copiedEmail === cand.email
                        ? t(language, 'applyCopied')
                        : t(language, 'applyCopy')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUse(cand)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-600 text-white text-[11px] font-semibold hover:bg-blue-700"
                    >
                      {usedEmail === cand.email ? (
                        <Check className="w-3 h-3" />
                      ) : null}
                      {t(language, 'contactUseBtn')}
                    </button>
                    {mailtoUrl && (
                      <a
                        href={mailtoUrl}
                        aria-label={`${t(language, 'contactDraftEmail')} — ${cand.email}`}
                        title={t(language, 'contactDraftEmail')}
                        className="inline-flex items-center justify-center p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 hover:border-blue-400"
                      >
                        <Send className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {t(language, 'contactHonestNote')}
          </p>
        </div>
      )}
    </div>
  );
};
