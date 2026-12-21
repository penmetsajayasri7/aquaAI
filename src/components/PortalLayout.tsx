import React, { useState } from 'react';
import {
  Home,
  Waves,
  FileText,
  ClipboardList,
  FlaskConical,
  MessageSquare,
  TrendingUp,
  Landmark,
  BarChart3,
  Calendar,
  History,
  ShieldCheck,
  HelpCircle,
  LogOut,
  Menu,
  X,
  User as UserIcon,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type { User } from '../../shared/types';

export type PageId =
  | 'dashboard'
  | 'ponds'
  | 'reports'
  | 'daily'
  | 'labs'
  | 'assistant'
  | 'markets'
  | 'schemes'
  | 'compare'
  | 'calendar'
  | 'history'
  | 'profile'
  | 'admin';

export const AQUA_LOGO_SRC = '/assets/aistudio/Screenshot_2026-12-20_165542_04736ffe.png';

export function AquaLogo({ className = 'h-9 w-auto' }: { className?: string }) {
  return (
    <img
      src={AQUA_LOGO_SRC}
      alt="AquaFarm AI"
      className={`${className} object-contain shrink-0 select-none`}
    />
  );
}

interface PortalLayoutProps {
  user: User;
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onSignOut: () => void;
  onLanguageChange: (lang: 'en' | 'te') => void;
  children: React.ReactNode;
}

export function PortalLayout({
  user,
  activePage,
  onNavigate,
  onSignOut,
  onLanguageChange,
  children,
}: PortalLayoutProps) {
  const { language, t, tArray } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [modal, setModal] = useState<'help' | 'privacy' | 'disclaimer' | null>(null);

  const isAdmin = user.role === 'admin';

  const navGroups = isAdmin
    ? [
        {
          label: t('navAdmin'),
          items: [
            { id: 'admin' as PageId, label: t('navAdmin'), icon: ShieldCheck },
            { id: 'profile' as PageId, label: t('navProfile'), icon: UserIcon },
          ],
        },
        {
          label: t('navGroupSupport'),
          items: [
            { id: 'labs' as PageId, label: t('navLabs'), icon: FlaskConical },
            { id: 'markets' as PageId, label: t('navMarkets'), icon: TrendingUp },
            { id: 'schemes' as PageId, label: t('navSchemes'), icon: Landmark },
          ],
        },
      ]
    : [
        {
          label: t('navGroupCore'),
          items: [
            { id: 'dashboard' as PageId, label: t('navDashboard'), icon: Home },
            { id: 'ponds' as PageId, label: t('navPonds'), icon: Waves },
            { id: 'reports' as PageId, label: t('navReports'), icon: FileText },
            { id: 'daily' as PageId, label: t('navDaily'), icon: ClipboardList },
          ],
        },
        {
          label: t('navGroupSupport'),
          items: [
            { id: 'labs' as PageId, label: t('navLabs'), icon: FlaskConical },
            { id: 'assistant' as PageId, label: t('navAssistant'), icon: MessageSquare },
            { id: 'markets' as PageId, label: t('navMarkets'), icon: TrendingUp },
            { id: 'schemes' as PageId, label: t('navSchemes'), icon: Landmark },
          ],
        },
        {
          label: t('navGroupRecords'),
          items: [
            { id: 'compare' as PageId, label: t('navCompare'), icon: BarChart3 },
            { id: 'calendar' as PageId, label: t('navCalendar'), icon: Calendar },
            { id: 'history' as PageId, label: t('navHistory'), icon: History },
            { id: 'profile' as PageId, label: t('navProfile'), icon: UserIcon },
          ],
        },
      ];

  const handleNav = (id: PageId) => {
    onNavigate(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const mobileShortcuts: Array<{ id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }> = isAdmin
    ? [
        { id: 'admin', label: t('navAdmin'), icon: ShieldCheck },
        { id: 'labs', label: t('navLabs'), icon: FlaskConical },
        { id: 'markets', label: t('navMarkets'), icon: TrendingUp },
        { id: 'schemes', label: t('navSchemes'), icon: Landmark },
        { id: 'profile', label: t('navProfile'), icon: UserIcon },
      ]
    : [
        { id: 'dashboard', label: t('navDashboard'), icon: Home },
        { id: 'ponds', label: t('navPonds'), icon: Waves },
        { id: 'reports', label: t('navReports'), icon: FileText },
        { id: 'daily', label: t('navDaily'), icon: ClipboardList },
        { id: 'assistant', label: t('navAssistant'), icon: MessageSquare },
      ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#14212E]">
      {/* Independent public-service portal notice strip */}
      <div className="bg-[#0A2B4B] text-white/95 text-xs sm:text-sm py-1.5 px-4 no-print">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>{t('portalNotice')}</span>
          <span className="hidden sm:inline text-white/85">
            {user.name}{user.location ? ` · ${user.location}` : ''}
          </span>
        </div>
      </div>

      {/* Main Portal Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#D8E0E8] no-print">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-h-[44px] min-w-[44px] flex items-center justify-center rounded border border-[#D8E0E8] text-[#0E3A63] hover:bg-[#EEF4FA] shrink-0"
              aria-label={t('menu')}
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => handleNav(isAdmin ? 'admin' : 'dashboard')}
              className="flex items-center gap-2.5 text-left min-w-0"
            >
              <AquaLogo className="h-9 sm:h-10 w-auto" />
              <span className="text-lg sm:text-xl font-bold tracking-tight text-[#0E3A63] whitespace-nowrap">
                {t('brandName')}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Mandatory Telugu / English Language Switcher */}
            <div
              className="inline-flex items-center rounded border border-[#0E3A63] overflow-hidden"
              role="group"
              aria-label={t('languageLabel')}
            >
              <button
                type="button"
                onClick={() => onLanguageChange('te')}
                className={`min-h-[38px] px-2.5 sm:px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                  language === 'te'
                    ? 'bg-[#0E3A63] text-white'
                    : 'bg-white text-[#0E3A63] hover:bg-[#EEF4FA]'
                }`}
              >
                తెలుగు
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                className={`min-h-[38px] px-2.5 sm:px-3.5 text-sm font-semibold transition-colors whitespace-nowrap border-l border-[#0E3A63] ${
                  language === 'en'
                    ? 'bg-[#0E3A63] text-white'
                    : 'bg-white text-[#0E3A63] hover:bg-[#EEF4FA]'
                }`}
              >
                English
              </button>
            </div>

            <button
              type="button"
              onClick={() => handleNav('profile')}
              className={`hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded border text-sm font-medium whitespace-nowrap ${
                activePage === 'profile'
                  ? 'border-[#0E3A63] bg-[#EEF4FA] text-[#0E3A63]'
                  : 'border-[#D8E0E8] text-[#14212E] hover:bg-[#EEF4FA]'
              }`}
              title={t('navProfile')}
            >
              <UserIcon className="w-4 h-4 text-[#0E3A63]" />
              <span className="hidden md:inline">{t('navProfile')}</span>
            </button>

            <button
              type="button"
              onClick={() => setModal('help')}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded border border-[#D8E0E8] text-sm font-medium text-[#14212E] hover:bg-[#EEF4FA] whitespace-nowrap"
            >
              <HelpCircle className="w-4 h-4 text-[#0E3A63]" />
              <span className="hidden md:inline">{t('help')}</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded border border-[#D8E0E8] text-sm font-medium text-[#14212E] hover:bg-red-50 hover:text-[#9E1C1C] hover:border-red-200 whitespace-nowrap"
              title={t('signOut')}
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden md:inline">{t('signOut')}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full overflow-y-auto flex flex-col border-r border-[#D8E0E8]">
            <div className="flex items-center justify-between px-4 h-16 border-b border-[#D8E0E8]">
              <div className="flex items-center gap-2 min-w-0">
                <AquaLogo className="h-8 w-auto" />
                <span className="font-bold text-[#0E3A63] whitespace-nowrap">{t('brandName')}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded hover:bg-[#EEF4FA]"
                aria-label={t('close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-3 space-y-5 flex-1">
              {navGroups.map((group) => (
                <div key={group.label}>
                  <p className="px-3 mb-2 text-xs font-semibold text-[#4A5A6A]">
                    {group.label}
                  </p>
                  <div className="space-y-1">
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = activePage === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleNav(item.id)}
                          className={`w-full flex items-center gap-3 px-3 min-h-[46px] rounded text-left text-base font-medium transition-colors ${
                            active
                              ? 'bg-[#0E3A63] text-white'
                              : 'text-[#14212E] hover:bg-[#EEF4FA]'
                          }`}
                        >
                          <Icon className="w-5 h-5 shrink-0" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Body Layout: Desktop Sidebar + Main Content */}
      <div className="flex-1 max-w-7xl w-full mx-auto flex">
        <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-[#D8E0E8] py-5 px-3 no-print">
          <nav className="space-y-6 sticky top-20">
            {navGroups.map((group) => (
              <div key={group.label}>
                <p className="px-3 mb-2 text-xs font-semibold text-[#4A5A6A]">
                  {group.label}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activePage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center gap-2.5 px-3 min-h-[44px] rounded text-left text-[15px] font-medium transition-colors ${
                          active
                            ? 'bg-[#0E3A63] text-white'
                            : 'text-[#14212E] hover:bg-[#EEF4FA]'
                        }`}
                      >
                        <Icon className="w-[18px] h-[18px] shrink-0" />
                        <span className="leading-snug">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10 overflow-x-hidden">
          {children}
        </main>
      </div>

      {/* Footer */}
      <footer className="bg-white border-t border-[#D8E0E8] py-6 px-4 sm:px-6 pb-24 lg:pb-6 no-print">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[#4A5A6A]">
          <div className="flex items-center gap-3">
            <AquaLogo className="h-8 w-auto" />
            <div>
              <p className="font-semibold text-[#0E3A63]">{t('brandName')}</p>
              <p className="mt-0.5">{t('brandTagline')}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setModal('help')}
              className="hover:text-[#0E3A63] underline-offset-4 hover:underline"
            >
              {t('help')}
            </button>
            <button
              type="button"
              onClick={() => setModal('privacy')}
              className="hover:text-[#0E3A63] underline-offset-4 hover:underline"
            >
              {t('privacy')}
            </button>
            <button
              type="button"
              onClick={() => setModal('disclaimer')}
              className="hover:text-[#0E3A63] underline-offset-4 hover:underline"
            >
              {t('disclaimer')}
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Shortcut Strip */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-[#D8E0E8] grid grid-cols-5 h-15 no-print">
        {mobileShortcuts.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`flex flex-col items-center justify-center px-1 text-[11px] font-medium transition-colors ${
                active ? 'text-[#0E3A63] bg-[#EEF4FA]' : 'text-[#4A5A6A]'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Help / Privacy / Disclaimer Modal */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 no-print">
          <div className="bg-white border border-[#D8E0E8] rounded-md max-w-lg w-full p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <h2 className="text-xl font-bold text-[#0E3A63]">
                {modal === 'help'
                  ? t('helpModalTitle')
                  : modal === 'privacy'
                  ? t('privacyModalTitle')
                  : t('disclaimerModalTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded hover:bg-[#EEF4FA]"
                aria-label={t('close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {modal === 'help' ? (
              <ul className="space-y-2.5 text-base text-[#14212E]">
                {tArray('helpSteps').map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            ) : (
              <p className="text-base text-[#14212E] leading-relaxed">
                {modal === 'privacy' ? t('privacyText') : t('disclaimerText')}
              </p>
            )}
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setModal(null)}
                className="min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold hover:bg-[#0A2B4B]"
              >
                {t('close')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
