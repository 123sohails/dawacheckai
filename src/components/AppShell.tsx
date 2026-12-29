import { type ReactNode } from 'react';
import {
  ArrowLeft,
  BellRing,
  BookOpenText,
  CalendarCheck2,
  ClipboardCheck,
  FileUp,
  Home,
  Mic,
  Settings,
  Users,
} from 'lucide-react';
import { getStrings } from '../i18n';
import type { AppPage, LanguageMeta, SarvamConfigStatus, SupportedLang } from '../types';
import type { TextScale } from './SettingsPage';

interface AppShellProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  language: SupportedLang;
  onLanguageChange: (lang: SupportedLang) => void;
  languages: LanguageMeta[];
  configStatus: SarvamConfigStatus | null;
  unverifiedCount: number;
  pageTitle: string;
  textScale: TextScale;
  onTextScaleChange: (scale: TextScale) => void;
  children: ReactNode;
}

const SCALE_ORDER: TextScale[] = ['default', 'large', 'xlarge'];
const SCALE_LABEL: Record<TextScale, string> = {
  default: 'A',
  large: 'A+',
  xlarge: 'A++',
};

export function AppShell({
  activePage,
  onNavigate,
  language,
  onLanguageChange,
  languages,
  configStatus,
  unverifiedCount,
  pageTitle,
  textScale,
  onTextScaleChange,
  children,
}: AppShellProps) {
  const t = getStrings(language);
  const isDemoMode = configStatus?.sarvam.mode !== 'live';

  function cycleTextScale() {
    const idx = SCALE_ORDER.indexOf(textScale);
    const next = SCALE_ORDER[(idx + 1) % SCALE_ORDER.length];
    onTextScaleChange(next);
  }

  const navItems: Array<{ id: AppPage; label: string; icon: typeof Home; badge?: number }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: Home },
    { id: 'upload', label: t.nav.upload, icon: FileUp },
    { id: 'verify', label: t.nav.verify, icon: ClipboardCheck, badge: unverifiedCount || undefined },
    { id: 'medicines', label: t.nav.medicines, icon: BookOpenText },
    { id: 'ask', label: t.nav.ask, icon: Mic },
    { id: 'reminders', label: t.nav.reminders, icon: BellRing },
    { id: 'history', label: t.nav.history, icon: CalendarCheck2 },
    { id: 'caregivers', label: t.nav.caregivers, icon: Users },
    { id: 'settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#F7F1E3] text-[#25352C] lg:flex">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      {/* Desktop Sidebar */}
      <aside className="hidden w-[264px] shrink-0 flex-col border-r border-[#D6DFD2] bg-white lg:flex">
        <div className="border-b border-[#D6DFD2] px-6 py-5">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="font-display text-2xl font-semibold tracking-tight text-[#315C45] cursor-pointer"
          >
            DawaCheck
          </button>
          <p className="mt-1 text-[13px] text-[#506357]">{t.tagline}</p>
        </div>

        <nav className="flex-1 space-y-1 px-4 py-4" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`flex min-h-[48px] w-full items-center justify-between rounded-xl px-4 py-2.5 text-left text-[16px] font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#315C45] text-white'
                    : 'text-[#25352C] hover:bg-[#E4EDE5]'
                }`}
              >
                <span className="flex items-center gap-3 whitespace-nowrap">
                  <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
                {item.badge ? (
                  <span
                    className={`min-w-[24px] rounded-full px-2 py-0.5 text-center text-[13px] font-semibold tabular-nums ${
                      active ? 'bg-white text-[#315C45]' : 'bg-[#FBF0DC] text-[#8A520F]'
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-[#D6DFD2] px-6 py-5">
          <p className="text-[13px] leading-relaxed text-[#506357]">
            {isDemoMode
              ? 'Demo Mode · Synthetic sample prescriptions. Add SARVAM_API_KEY on the server for live AI extraction and Bulbul voice.'
              : 'Connected to Sarvam AI services for extraction, explanations, and voice.'}
          </p>
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="mt-4 inline-flex items-center gap-2 text-[14px] font-semibold text-[#315C45] hover:underline cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Overview page</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col pb-24 lg:pb-0">
        <header className="sticky top-0 z-20 border-b border-[#D6DFD2] bg-[#F7F1E3]/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-[1160px] items-center justify-between gap-4 px-5 py-3.5 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('landing')}
                className="font-display text-xl font-semibold text-[#315C45] lg:hidden whitespace-nowrap shrink-0 cursor-pointer"
              >
                DawaCheck
              </button>
              <span className="text-[#D6DFD2] lg:hidden" aria-hidden="true">/</span>
              <h1 className="truncate font-display text-xl font-semibold text-[#25352C] lg:text-2xl">
                {pageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {isDemoMode && (
                <span className="hidden text-[13px] font-medium text-[#8A520F] md:inline whitespace-nowrap">
                  Demo Mode
                </span>
              )}
              <button
                type="button"
                onClick={cycleTextScale}
                aria-label={`Change text size (current: ${textScale})`}
                title={`Text size: ${textScale}. Click to adjust.`}
                className={`inline-flex min-h-[42px] min-w-[46px] items-center justify-center rounded-xl border px-3 py-2 text-[14px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  textScale !== 'default'
                    ? 'border-[#315C45] bg-[#315C45] text-white'
                    : 'border-[#D6DFD2] bg-white text-[#25352C] hover:bg-[#E4EDE5]'
                }`}
              >
                {SCALE_LABEL[textScale]}
              </button>
              <label htmlFor="global-language-select" className="sr-only">
                Select language
              </label>
              <select
                id="global-language-select"
                value={language}
                onChange={(e) => onLanguageChange(e.target.value as SupportedLang)}
                className="min-h-[42px] rounded-xl border border-[#D6DFD2] bg-white px-3 py-2 text-[15px] font-semibold text-[#25352C] cursor-pointer"
              >
                {languages.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.nativeLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1160px] flex-1 px-5 py-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      {/* Scrollable Mobile Bottom Navigation so all 9 links stay >= 44px touch targets */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t border-[#D6DFD2] bg-white lg:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
              className={`relative flex min-h-[60px] min-w-[66px] flex-1 shrink-0 flex-col items-center justify-center gap-0.5 px-2 py-2 text-[11px] font-semibold cursor-pointer whitespace-nowrap ${
                active ? 'text-[#315C45] bg-[#E4EDE5]/70' : 'text-[#506357]'
              }`}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="leading-tight">{item.label}</span>
              {item.badge ? (
                <span className="sr-only">{item.badge} pending review</span>
              ) : null}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
