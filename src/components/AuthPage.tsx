import React, { useEffect, useState } from 'react';
import { ShieldCheck, UserCheck, AlertCircle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { AquaLogo } from './PortalLayout';
import { LocationSelector, type LocationValue } from './LocationSelector';
import { apiRequest, ApiError } from '../api/client';
import type { Language, User } from '../../shared/types';

interface AuthPageProps {
  onAuthenticated: (token: string, user: User) => void;
}

export function AuthPage({ onAuthenticated }: AuthPageProps) {
  const { language, setLanguage, t } = useLanguage();
  const [tab, setTab] = useState<'login' | 'register' | 'admin'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adminConfigured, setAdminConfigured] = useState<boolean>(true);

  // Login fields
  const [loginMobile, setLoginMobile] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regMobile, setRegMobile] = useState('');
  const [regLocation, setRegLocation] = useState<LocationValue>({
    state: 'Andhra Pradesh',
    district: '',
    locality: '',
  });
  const [regPassword, setRegPassword] = useState('');
  const [regLang, setRegLang] = useState<Language>(language);

  // Admin fields
  const [adminPassword, setAdminPassword] = useState('');

  useEffect(() => {
    setRegLang(language);
  }, [language]);

  useEffect(() => {
    apiRequest<{ configured: boolean }>('/api/auth/admin-status')
      .then((res) => setAdminConfigured(res.configured))
      .catch(() => {
        // leave default true if check fails
      });
  }, [tab]);

  const handleFarmerLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (loginMobile.replace(/[^0-9]/g, '').length < 10) {
      setError(t('authErrInvalidMobile'));
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile: loginMobile, password: loginPassword }),
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.code === 'NETWORK_ERROR'
            ? t('networkError')
            : err.message
          : t('networkError')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (regMobile.replace(/[^0-9]/g, '').length < 10) {
      setError(t('authErrInvalidMobile'));
      return;
    }
    if (!regLocation.district.trim()) {
      setError(t('authErrDistrictRequired'));
      return;
    }
    if (regPassword.length < 6) {
      setError(t('authErrPasswordMin'));
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: User }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName.trim(),
          mobile: regMobile,
          state: regLocation.state || 'Andhra Pradesh',
          district: regLocation.district.trim(),
          locality: regLocation.locality.trim(),
          password: regPassword,
          preferredLanguage: regLang,
        }),
      });
      setLanguage(regLang);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.code === 'NETWORK_ERROR'
            ? t('networkError')
            : err.message
          : t('networkError')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = adminConfigured ? '/api/auth/admin-login' : '/api/auth/admin-setup';
      const res = await apiRequest<{ token: string; user: User }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ password: adminPassword }),
      });
      setAdminConfigured(true);
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.code === 'NETWORK_ERROR'
            ? t('networkError')
            : err.message
          : t('networkError')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F9FB] text-[#14212E]">
      {/* Notice Strip */}
      <div className="bg-[#0A2B4B] text-white/95 text-xs sm:text-sm py-1.5 px-4">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>{t('portalNotice')}</span>
          <span className="text-white/80">{t('brandTagline')}</span>
        </div>
      </div>

      {/* Simple Top Header */}
      <header className="bg-white border-b border-[#D8E0E8]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <AquaLogo className="h-9 sm:h-10 w-auto" />
            <span className="text-xl font-bold text-[#0E3A63] whitespace-nowrap">
              {t('brandName')}
            </span>
          </div>

          <div
            className="inline-flex items-center rounded border border-[#0E3A63] overflow-hidden"
            role="group"
            aria-label={t('languageLabel')}
          >
            <button
              type="button"
              onClick={() => setLanguage('te')}
              className={`min-h-[40px] px-3.5 text-sm font-semibold transition-colors ${
                language === 'te' ? 'bg-[#0E3A63] text-white' : 'bg-white text-[#0E3A63] hover:bg-[#EEF4FA]'
              }`}
            >
              తెలుగు
            </button>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`min-h-[40px] px-3.5 text-sm font-semibold transition-colors border-l border-[#0E3A63] ${
                language === 'en' ? 'bg-[#0E3A63] text-white' : 'bg-white text-[#0E3A63] hover:bg-[#EEF4FA]'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Informational Panel */}
          <section className="lg:col-span-5 space-y-6">
            <div className="space-y-3">
              <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63] leading-snug text-balance">
                {t('dashWelcomeTitle')}
              </h1>
              <p className="text-base text-[#14212E] leading-relaxed">
                {t('dashWelcomeSubtitle')}
              </p>
              <p className="text-sm text-[#4A5A6A] leading-relaxed">
                {t('authSubtitle')}
              </p>
            </div>

            <div className="rounded-md overflow-hidden border border-[#D8E0E8] bg-[#E8EEF3]">
              <img
                src="/src/assets/images/andhra_aquaculture_pond_1797762981589.jpg"
                alt={t('brandTagline')}
                className="w-full h-56 sm:h-64 object-cover"
                referrerPolicy="no-referrer"
              />
            </div>

            <p className="text-sm text-[#4A5A6A]">
              {t('authDisclaimerShort')}
            </p>
          </section>

          {/* Right Auth Form Panel */}
          <section className="lg:col-span-7 bg-white border border-[#D8E0E8] rounded-md overflow-hidden">
            <div className="grid grid-cols-3 border-b border-[#D8E0E8] bg-[#F2F5F8]">
              <button
                type="button"
                onClick={() => { setTab('login'); setError(null); }}
                className={`min-h-[48px] px-2 text-sm font-semibold border-b-2 transition-colors ${
                  tab === 'login'
                    ? 'bg-white border-[#0E3A63] text-[#0E3A63]'
                    : 'border-transparent text-[#4A5A6A] hover:text-[#14212E]'
                }`}
              >
                {t('authTabFarmerLogin')}
              </button>
              <button
                type="button"
                onClick={() => { setTab('register'); setError(null); }}
                className={`min-h-[48px] px-2 text-sm font-semibold border-b-2 transition-colors ${
                  tab === 'register'
                    ? 'bg-white border-[#0E3A63] text-[#0E3A63]'
                    : 'border-transparent text-[#4A5A6A] hover:text-[#14212E]'
                }`}
              >
                {t('authTabRegister')}
              </button>
              <button
                type="button"
                onClick={() => { setTab('admin'); setError(null); }}
                className={`min-h-[48px] px-2 text-sm font-semibold border-b-2 transition-colors ${
                  tab === 'admin'
                    ? 'bg-white border-[#0E3A63] text-[#0E3A63]'
                    : 'border-transparent text-[#4A5A6A] hover:text-[#14212E]'
                }`}
              >
                {t('authTabAdmin')}
              </button>
            </div>

            <div className="p-6">
              {error && (
                <div
                  role="alert"
                  className="mb-5 flex items-start gap-2.5 p-3.5 rounded bg-[#FEF2F2] border border-[#F5C2C2] text-[#9E1C1C] text-sm sm:text-base"
                >
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {tab === 'login' && (
                <form onSubmit={handleFarmerLogin} className="space-y-4">
                  <div className="flex items-center gap-2 text-[#0E3A63] font-semibold text-lg">
                    <UserCheck className="w-5 h-5" />
                    <span>{t('authTabFarmerLogin')}</span>
                  </div>
                  <div>
                    <label htmlFor="login-mobile" className="block text-sm font-semibold mb-1.5">
                      {t('authMobile')}
                    </label>
                    <input
                      id="login-mobile"
                      type="tel"
                      required
                      value={loginMobile}
                      onChange={(e) => setLoginMobile(e.target.value)}
                      placeholder={t('authMobilePlaceholder')}
                      className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="login-password" className="block text-sm font-semibold mb-1.5">
                      {t('authPassword')}
                    </label>
                    <input
                      id="login-password"
                      type="password"
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={t('authPasswordPlaceholder')}
                      className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-base"
                  >
                    {loading ? t('loading') : t('authLoginBtn')}
                  </button>
                </form>
              )}

              {tab === 'register' && (
                <form onSubmit={handleRegister} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="reg-name" className="block text-sm font-semibold mb-1.5">
                        {t('authName')}
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        minLength={2}
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder={t('authNamePlaceholder')}
                        className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-mobile" className="block text-sm font-semibold mb-1.5">
                        {t('authMobile')}
                      </label>
                      <input
                        id="reg-mobile"
                        type="tel"
                        required
                        value={regMobile}
                        onChange={(e) => setRegMobile(e.target.value)}
                        placeholder={t('authMobilePlaceholder')}
                        className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="pt-1 space-y-1.5">
                    <p className="text-sm font-semibold text-[#14212E]">{t('authLocation')}</p>
                    <LocationSelector
                      value={regLocation}
                      onChange={setRegLocation}
                      showUseMyLocation
                      requiredDistrict
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="reg-lang" className="block text-sm font-semibold mb-1.5">
                        {t('authPreferredLang')}
                      </label>
                      <select
                        id="reg-lang"
                        value={regLang}
                        onChange={(e) => setRegLang(e.target.value as Language)}
                        className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
                      >
                        <option value="te">తెలుగు (Telugu)</option>
                        <option value="en">English</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="reg-password" className="block text-sm font-semibold mb-1.5">
                        {t('authPassword')}
                      </label>
                      <input
                        id="reg-password"
                        type="password"
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder={t('authPasswordPlaceholder')}
                        className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-base"
                  >
                    {loading ? t('loading') : t('authRegisterBtn')}
                  </button>
                </form>
              )}

              {tab === 'admin' && (
                <form onSubmit={handleAdminSubmit} className="space-y-4">
                  <div className="flex items-center gap-2 text-[#0E3A63] font-semibold text-lg">
                    <ShieldCheck className="w-5 h-5" />
                    <span>{adminConfigured ? t('authTabAdmin') : t('authAdminSetupTitle')}</span>
                  </div>
                  <p className="text-sm text-[#4A5A6A] leading-relaxed">
                    {adminConfigured ? t('authAdminLoginNote') : t('authAdminSetupDesc')}
                  </p>
                  <div>
                    <label htmlFor="admin-password" className="block text-sm font-semibold mb-1.5">
                      {t('authPassword')}
                    </label>
                    <input
                      id="admin-password"
                      type="password"
                      required
                      minLength={adminConfigured ? 1 : 8}
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder={t('authPasswordPlaceholder')}
                      className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full min-h-[48px] rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-base"
                  >
                    {loading ? t('loading') : adminConfigured ? t('authLoginBtn') : t('authAdminSetupBtn')}
                  </button>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
