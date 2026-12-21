import React, { useMemo, useState } from 'react';
import { Phone, MapPin, CheckCircle2, FlaskConical, Search } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { LocationSelector, type LocationValue } from './LocationSelector';
import type { Laboratory } from '../../shared/types';

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

interface LabsPageProps {
  labs: Laboratory[];
  defaultState?: string;
  defaultDistrict?: string;
}

export function LabsPage({
  labs,
  defaultState = 'Andhra Pradesh',
  defaultDistrict = '',
}: LabsPageProps) {
  const { t } = useLanguage();
  const [search, setSearch] = useState('');
  const [loc, setLoc] = useState<LocationValue>({
    state: defaultState,
    district: defaultDistrict,
    locality: '',
    lat: null,
    lng: null,
  });
  const [appliedQuery, setAppliedQuery] = useState('');
  const [appliedLoc, setAppliedLoc] = useState<LocationValue>({
    state: defaultState,
    district: defaultDistrict,
    locality: '',
    lat: null,
    lng: null,
  });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedQuery(search);
    setAppliedLoc(loc);
  };

  const filtered = useMemo(() => {
    const q = appliedQuery.trim().toLowerCase();
    const dFilter = appliedLoc.district.trim().toLowerCase();
    const lFilter = appliedLoc.locality.trim().toLowerCase();
    return labs
      .filter((lab) => {
        if (appliedLoc.state && lab.state && lab.state.toLowerCase() !== appliedLoc.state.toLowerCase()) {
          return false;
        }
        if (dFilter && !lab.district.toLowerCase().includes(dFilter)) {
          return false;
        }
        if (
          lFilter &&
          !`${lab.locality} ${lab.address} ${lab.name}`.toLowerCase().includes(lFilter)
        ) {
          return false;
        }
        if (q) {
          return `${lab.name} ${lab.district} ${lab.locality} ${lab.address}`
            .toLowerCase()
            .includes(q);
        }
        return true;
      })
      .map((lab) => ({
        ...lab,
        distanceKm:
          appliedLoc.lat !== null &&
          appliedLoc.lat !== undefined &&
          appliedLoc.lng !== null &&
          appliedLoc.lng !== undefined &&
          lab.lat !== null &&
          lab.lng !== null
            ? haversineKm(appliedLoc.lat, appliedLoc.lng, lab.lat, lab.lng)
            : null,
      }))
      .sort((a, b) => {
        if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
        return a.name.localeCompare(b.name);
      });
  }, [labs, appliedLoc, appliedQuery]);

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('labsTitle')}</h1>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('labsSubtitle')}</p>
      </div>

      <p className="text-sm sm:text-base bg-[#EEF4FA] border border-[#C6D8EC] text-[#0E3A63] rounded p-4">
        {t('labsWorkflowNote')}
      </p>

      {/* Centralized Location Selector + Explicit Search Button */}
      <form
        onSubmit={handleSearchSubmit}
        className="bg-white border border-[#D8E0E8] rounded-md p-4 sm:p-5 space-y-4"
      >
        <LocationSelector
          value={loc}
          onChange={setLoc}
          showUseMyLocation
          allowAllDistricts
          compact
        />
        <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-[#E6ECF2]">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('labsSearchPlaceholder')}
            className="flex-1 min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold whitespace-nowrap"
          >
            <Search className="w-4 h-4" />
            <span>{t('searchBtn')}</span>
          </button>
          {(loc.district || loc.locality || search || appliedLoc.district || appliedQuery) && (
            <button
              type="button"
              onClick={() => {
                const reset = { state: loc.state, district: '', locality: '', lat: null, lng: null };
                setSearch('');
                setAppliedQuery('');
                setLoc(reset);
                setAppliedLoc(reset);
              }}
              className="min-h-[46px] px-4 rounded border border-[#D8E0E8] text-sm font-semibold hover:bg-[#F2F5F8] whitespace-nowrap"
            >
              {t('clearFilter')}
            </button>
          )}
        </div>
      </form>

      {/* Honest Directory Listing */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#D8E0E8] rounded-md p-8 text-center space-y-2.5">
          <FlaskConical className="w-10 h-10 text-[#4A5A6A] mx-auto" />
          <h2 className="text-lg font-bold text-[#14212E]">{t('labsEmptyTitle')}</h2>
          <p className="text-sm sm:text-base text-[#4A5A6A] max-w-2xl mx-auto">
            {t('labsEmptyDesc')}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((lab) => (
            <article key={lab.id} className="bg-white border border-[#D8E0E8] rounded-md p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div>
                  <h2 className="text-lg font-bold text-[#0E3A63] leading-snug">{lab.name}</h2>
                  <p className="text-sm text-[#4A5A6A] mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span>{[lab.locality, lab.district].filter(Boolean).join(', ')}</span>
                    <span aria-hidden="true">·</span>
                    <span className={lab.verified ? 'text-[#145339] font-semibold' : 'text-[#7A4800]'}>
                      {lab.verified ? t('verified') : t('unverified')}
                    </span>
                    {lab.isDemo && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#7A4800]">{t('demoData')}</span>
                      </>
                    )}
                  </p>
                </div>

                <p className="text-sm sm:text-base text-[#14212E] flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#4A5A6A] shrink-0 mt-1" />
                  <span>
                    {lab.address}
                    {lab.distanceKm !== null && (
                      <span className="block text-sm text-[#4A5A6A] tabular-nums">
                        ~{lab.distanceKm} {t('labsDistanceUnit')}
                      </span>
                    )}
                  </span>
                </p>

                {lab.timings && (
                  <p className="text-sm text-[#4A5A6A]">
                    <span className="font-semibold text-[#14212E]">{t('labsTimings')}:</span> {lab.timings}
                  </p>
                )}

                {lab.services.length > 0 && (
                  <p className="text-sm text-[#4A5A6A]">
                    <span className="font-semibold text-[#14212E]">{t('labsServices')}:</span>{' '}
                    {lab.services.join(', ')}
                  </p>
                )}

                <p className="text-sm flex items-center gap-1.5 text-[#14212E]">
                  {lab.onSiteTestingVerified ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#1B6B4A] shrink-0" />
                      <span>{t('onSiteYes')}</span>
                    </>
                  ) : (
                    <span className="text-[#4A5A6A]">{t('onSiteNo')}</span>
                  )}
                </p>
              </div>

              <div className="pt-3 border-t border-[#E6ECF2]">
                <a
                  href={`tel:${lab.phone.replace(/[^0-9+]/g, '')}`}
                  className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 w-full sm:w-auto rounded bg-[#1B6B4A] hover:bg-[#145339] text-white font-semibold"
                >
                  <Phone className="w-4 h-4" />
                  <span className="tabular-nums">{t('callNow')} · {lab.phone}</span>
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
