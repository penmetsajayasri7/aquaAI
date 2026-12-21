import React, { useMemo, useState } from 'react';
import {
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useLanguage } from '../i18n/LanguageContext';
import { formatVariety } from '../i18n/species';
import { apiRequest, ApiError } from '../api/client';
import type {
  BootstrapPayload,
  GovScheme,
  MarketPrice,
  SpeciesType,
} from '../../shared/types';

function formatDateTime(raw: string | undefined): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  if (raw.length <= 10) return raw;
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MarketsPage({
  marketPrices,
  serverCapabilities,
  onPricesChange,
}: {
  marketPrices: MarketPrice[];
  serverCapabilities?: BootstrapPayload['serverCapabilities'];
  onPricesChange?: (prices: MarketPrice[]) => void;
}) {
  const { language, t } = useLanguage();
  const [refreshing, setRefreshing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const shrimpPrices = useMemo(
    () => marketPrices.filter((m) => m.species === 'shrimp'),
    [marketPrices]
  );
  const fishPrices = useMemo(
    () => marketPrices.filter((m) => m.species === 'fish'),
    [marketPrices]
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    setStatusMsg(null);
    try {
      const res = await apiRequest<{
        configured: boolean;
        prices: MarketPrice[];
        message: string;
      }>('/api/markets/refresh', {
        method: 'POST',
        body: JSON.stringify({ language }),
      });
      if (onPricesChange && Array.isArray(res.prices)) {
        onPricesChange(res.prices);
      }
      setStatusMsg(res.message);
    } catch (err) {
      setStatusMsg(err instanceof ApiError ? err.message : t('networkError'));
    } finally {
      setRefreshing(false);
    }
  };

  const renderSection = (species: SpeciesType, rows: MarketPrice[], heading: string) => {
    const chartData = rows.slice(0, 8).map((m) => ({
      name: `${m.marketName.split(' ')[0]} (${m.sizeGrade || m.variety})`,
      price: m.pricePerKg,
    }));

    return (
      <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6ECF2] pb-3">
          <h2 className="text-xl font-bold text-[#0E3A63]">{heading}</h2>
          <span className="text-xs font-medium text-[#4A5A6A] tabular-nums">
            {rows.length} {language === 'te' ? 'నమోదులు' : 'entries'}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="py-6 text-center space-y-2">
            <TrendingUp className="w-8 h-8 text-[#4A5A6A] mx-auto" />
            <p className="text-base font-semibold text-[#14212E]">{t('marketsPriceUnavailable')}</p>
            <p className="text-sm text-[#4A5A6A] max-w-xl mx-auto">{t('marketsEmptyDesc')}</p>
          </div>
        ) : (
          <>
            {chartData.length > 0 && (
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 5, right: 16, left: 0, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E6ECF2" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#4A5A6A' }} interval={0} angle={-10} textAnchor="end" />
                    <YAxis tick={{ fontSize: 12, fill: '#4A5A6A' }} />
                    <Tooltip formatter={(val) => [`₹${val}/kg`, t('marketsTablePrice')]} />
                    <Bar
                      dataKey="price"
                      fill={species === 'shrimp' ? '#0E3A63' : '#1B6B4A'}
                      radius={[3, 3, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm sm:text-base">
                <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsTableMarket')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsStateLabel')} / {t('districtLabel')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsTableSpecies')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsTableGrade')}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">{t('marketsTablePrice')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsTableUpdated')}</th>
                    <th className="py-2.5 px-3 font-semibold">{t('marketsTableSource')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6ECF2]">
                  {rows.map((m) => {
                    const statusKey = `marketsStatus_${m.dataStatus || (m.isDemo ? 'sample' : 'manual')}` as const;
                    return (
                      <tr key={m.id}>
                        <td className="py-2.5 px-3 font-medium">{m.marketName}</td>
                        <td className="py-2.5 px-3 text-sm text-[#4A5A6A]">
                          {[m.district, m.state || 'Andhra Pradesh'].filter(Boolean).join(', ')}
                        </td>
                        <td className="py-2.5 px-3">
                          {formatVariety(m.variety, language).primary}
                        </td>
                        <td className="py-2.5 px-3">{m.sizeGrade || '—'}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#0E3A63] tabular-nums whitespace-nowrap">
                          {m.pricePerKg > 0 ? `₹${m.pricePerKg}` : t('marketsPriceUnavailable')}
                        </td>
                        <td className="py-2.5 px-3 text-xs tabular-nums whitespace-nowrap">
                          {formatDateTime(m.lastUpdated)}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#4A5A6A]">
                          <div>{m.source}</div>
                          <div className="font-semibold text-[#14212E]">{t(statusKey)}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    );
  };

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="border-b border-[#D8E0E8] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('marketsTitle')}</h1>
          <p className="mt-1 text-base text-[#4A5A6A]">{t('marketsSubtitle')}</p>
        </div>
        <button
          type="button"
          disabled={refreshing}
          onClick={handleRefresh}
          className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 rounded border border-[#0E3A63] text-[#0E3A63] bg-white hover:bg-[#EEF4FA] font-semibold text-sm whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? t('marketsChecking') : t('marketsRefreshBtn')}</span>
        </button>
      </div>

      <div className="p-4 rounded bg-[#FFF8EB] border border-[#F0D399] text-[#7A4800] text-sm space-y-1">
        <p className="font-medium">
          {serverCapabilities && !serverCapabilities.marketApiConfigured
            ? t('marketsApiUnconfigured')
            : t('marketsHonestNote')}
        </p>
        {statusMsg && <p className="text-xs font-semibold">{statusMsg}</p>}
      </div>

      {/* Clearly Separated A. Shrimp Market & B. Fish Market */}
      {renderSection('shrimp', shrimpPrices, t('marketsShrimpTitle'))}
      {renderSection('fish', fishPrices, t('marketsFishTitle'))}
    </div>
  );
}

export function SchemesPage({
  schemes,
  serverCapabilities,
}: {
  schemes: GovScheme[];
  serverCapabilities?: BootstrapPayload['serverCapabilities'];
}) {
  const { language, t } = useLanguage();

  const isSafeExternal = (url: string) => {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
      return false;
    }
  };

  const schemeStatusStyle = (status?: GovScheme['status']) => {
    if (status === 'active') return 'text-[#145339] bg-[#EDF6F1]';
    if (status === 'inactive') return 'text-[#9E1C1C] bg-[#FEF2F2]';
    return 'text-[#7A4800] bg-[#FFF8EB]';
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('schemesTitle')}</h1>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('schemesSubtitle')}</p>
        {serverCapabilities?.lastSchemeCheckAt && (
          <p className="mt-1.5 text-xs text-[#4A5A6A] tabular-nums">
            {t('adminLastSchemeCheck')}: {formatDateTime(serverCapabilities.lastSchemeCheckAt)}
          </p>
        )}
      </div>

      <p className="p-3.5 rounded bg-[#EEF4FA] border border-[#C6D8EC] text-[#0E3A63] text-sm sm:text-base">
        {t('schemesDisclaimer')}
      </p>

      {schemes.length === 0 ? (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-8 text-center text-[#4A5A6A]">
          {t('schemesEmpty')}
        </div>
      ) : (
        <div className="space-y-4">
          {schemes.map((scheme) => {
            const dept = language === 'te' ? scheme.departmentTe || scheme.authority : scheme.departmentEn || scheme.authority;
            const benefits = language === 'te' ? scheme.benefitsTe : scheme.benefitsEn;
            const process = language === 'te' ? scheme.applicationProcessTe : scheme.applicationProcessEn;
            const status = scheme.status || (scheme.linkVerified ? 'active' : 'verify');

            return (
              <article key={scheme.id} className="bg-white border border-[#D8E0E8] rounded-md p-6 space-y-3.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h2 className="text-xl font-bold text-[#0E3A63]">
                      {language === 'te' ? scheme.titleTe : scheme.titleEn}
                    </h2>
                    <span className={`px-2.5 py-1 rounded text-xs font-semibold ${schemeStatusStyle(status)}`}>
                      {t(`schemesStatus_${status}`)}
                    </span>
                  </div>
                  <p className="text-sm text-[#4A5A6A] flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>
                      <span className="font-semibold text-[#14212E]">{t('schemesDepartment')}:</span>{' '}
                      {dept}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {t('schemesLastUpdated')}: {scheme.lastUpdated}
                    </span>
                    {scheme.lastVerifiedAt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {t('schemesLastVerified')}: {formatDateTime(scheme.lastVerifiedAt)}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    {scheme.linkVerified ? (
                      <span className="inline-flex items-center gap-1 text-[#145339] font-semibold">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t('schemesLinkVerified')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#7A4800]">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {t('schemesLinkUnverified')}
                      </span>
                    )}
                  </p>
                </div>

                <p className="text-base text-[#14212E] leading-relaxed">
                  {language === 'te' ? scheme.summaryTe : scheme.summaryEn}
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm sm:text-base text-[#14212E] pt-1">
                  <div className="bg-[#F7F9FB] border border-[#E6ECF2] rounded p-3">
                    <p className="font-semibold text-[#0E3A63] mb-0.5">{t('schemesEligibility')}</p>
                    <p>{language === 'te' ? scheme.eligibilityTe : scheme.eligibilityEn}</p>
                  </div>
                  {benefits && (
                    <div className="bg-[#F7F9FB] border border-[#E6ECF2] rounded p-3">
                      <p className="font-semibold text-[#0E3A63] mb-0.5">{t('schemesBenefits')}</p>
                      <p>{benefits}</p>
                    </div>
                  )}
                </div>

                {process && (
                  <p className="text-sm sm:text-base text-[#14212E]">
                    <span className="font-semibold">{t('schemesHowToApply')}:</span> {process}
                  </p>
                )}

                {scheme.contactInfo && (
                  <p className="text-sm text-[#4A5A6A]">
                    <span className="font-semibold text-[#14212E]">{t('schemesContact')}:</span> {scheme.contactInfo}
                  </p>
                )}

                <div className="flex flex-wrap gap-3 pt-2">
                  {scheme.officialUrl && isSafeExternal(scheme.officialUrl) && (
                    <a
                      href={scheme.officialUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold text-sm"
                    >
                      <span>{t('schemesOfficialLink')}</span>
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  {scheme.applicationPortalUrl &&
                    scheme.applicationPortalUrl !== scheme.officialUrl &&
                    isSafeExternal(scheme.applicationPortalUrl) && (
                      <a
                        href={scheme.applicationPortalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded border border-[#0E3A63] text-[#0E3A63] hover:bg-[#EEF4FA] font-semibold text-sm"
                      >
                        <span>{t('schemesApplyPortal')}</span>
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
