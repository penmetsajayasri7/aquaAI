import React, { useState } from 'react';
import { Navigation, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  AP_DISTRICTS,
  INDIAN_STATES,
  OTHER_STATE_DISTRICTS,
  findNearestAPDistrict,
  resolveDistrictCoords,
} from '../../shared/locations';

export interface LocationValue {
  state: string;
  district: string;
  locality: string;
  lat?: number | null;
  lng?: number | null;
}

interface LocationSelectorProps {
  value: LocationValue;
  onChange: (next: LocationValue) => void;
  showUseMyLocation?: boolean;
  allowAllDistricts?: boolean;
  compact?: boolean;
  requiredDistrict?: boolean;
}

export function LocationSelector({
  value,
  onChange,
  showUseMyLocation = true,
  allowAllDistricts = false,
  compact = false,
  requiredDistrict = false,
}: LocationSelectorProps) {
  const { language, t } = useLanguage();
  const [locating, setLocating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const isAP =
    value.state === 'Andhra Pradesh' || value.state === 'AP' || value.state === 'ఆంధ్రప్రదేశ్';

  const selectedDistrictObj = AP_DISTRICTS.find(
    (d) =>
      d.nameEn.toLowerCase() === value.district.trim().toLowerCase() ||
      d.nameTe === value.district.trim() ||
      d.id === value.district.trim().toLowerCase()
  );

  const handleStateChange = (newStateEn: string) => {
    setStatusMsg(null);
    onChange({
      state: newStateEn,
      district: '',
      locality: '',
      lat: null,
      lng: null,
    });
  };

  const handleDistrictChange = (newDistrictEn: string) => {
    setStatusMsg(null);
    const coords = newDistrictEn ? resolveDistrictCoords(newDistrictEn) : null;
    onChange({
      ...value,
      state: value.state || 'Andhra Pradesh',
      district: newDistrictEn,
      locality: '',
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
    });
  };

  const handleLocalityChange = (newLocality: string) => {
    const coords =
      isAP && value.district
        ? resolveDistrictCoords(value.district, newLocality)
        : value.lat && value.lng
        ? { lat: value.lat, lng: value.lng }
        : null;
    onChange({
      ...value,
      locality: newLocality,
      lat: coords?.lat ?? value.lat ?? null,
      lng: coords?.lng ?? value.lng ?? null,
    });
  };

  const handleUseMyLocation = () => {
    setStatusMsg(null);
    if (!navigator.geolocation) {
      setStatusMsg({ type: 'err', text: t('locDenied') });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const nearest = findNearestAPDistrict(lat, lng);
        onChange({
          state: 'Andhra Pradesh',
          district: nearest.nameEn,
          locality: language === 'te' ? nearest.hqTe : nearest.hqEn,
          lat,
          lng,
        });
        setStatusMsg({ type: 'ok', text: t('locDetectedMsg') });
        setLocating(false);
      },
      () => {
        setStatusMsg({ type: 'err', text: t('permLocationDenied') });
        setLocating(false);
      },
      { timeout: 10000 }
    );
  };

  const datalistId = `localities-${selectedDistrictObj?.id || 'none'}`;
  const stateDistrictSuggestions = OTHER_STATE_DISTRICTS[value.state] || [];
  const districtListId = `districts-${(value.state || 'india').replace(/\s+/g, '-').toLowerCase()}`;

  return (
    <div className="space-y-3">
      <p className="text-xs font-medium text-[#4A5A6A]">
        {t('locCountryIndia')} → {t('stateLabel')} → {t('districtLabel')} → {t('localityLabel')}
      </p>
      <div
        className={`grid grid-cols-1 ${
          compact ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3'
        } gap-3`}
      >
        {/* State */}
        <div>
          <label className="block text-sm font-semibold text-[#14212E] mb-1">
            {t('stateLabel')}
          </label>
          <select
            value={value.state || 'Andhra Pradesh'}
            onChange={(e) => handleStateChange(e.target.value)}
            className="w-full min-h-[46px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
          >
            {INDIAN_STATES.map((st) => (
              <option key={st.code} value={st.nameEn}>
                {language === 'te' ? st.nameTe : st.nameEn}
              </option>
            ))}
          </select>
        </div>

        {/* District */}
        <div>
          <label className="block text-sm font-semibold text-[#14212E] mb-1">
            {t('districtLabel')}
          </label>
          {isAP ? (
            <select
              required={requiredDistrict}
              value={selectedDistrictObj ? selectedDistrictObj.nameEn : ''}
              onChange={(e) => handleDistrictChange(e.target.value)}
              className="w-full min-h-[46px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
            >
              <option value="">
                {allowAllDistricts ? t('locAllDistricts') : t('locSelectDistrict')}
              </option>
              {AP_DISTRICTS.map((d) => (
                <option key={d.id} value={d.nameEn}>
                  {language === 'te' ? d.nameTe : d.nameEn}
                </option>
              ))}
            </select>
          ) : (
            <>
              <input
                type="text"
                list={stateDistrictSuggestions.length > 0 ? districtListId : undefined}
                required={requiredDistrict}
                value={value.district}
                onChange={(e) => handleDistrictChange(e.target.value)}
                placeholder={t('locEnterDistrict')}
                className="w-full min-h-[46px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
              />
              {stateDistrictSuggestions.length > 0 && (
                <datalist id={districtListId}>
                  {stateDistrictSuggestions.map((dName) => (
                    <option key={dName} value={dName} />
                  ))}
                </datalist>
              )}
            </>
          )}
        </div>

        {/* Town / Mandal / Locality */}
        <div className={compact ? '' : 'sm:col-span-2 lg:col-span-1'}>
          <label className="block text-sm font-semibold text-[#14212E] mb-1">
            {t('localityLabel')}
          </label>
          <input
            type="text"
            list={selectedDistrictObj ? datalistId : undefined}
            value={value.locality}
            onChange={(e) => handleLocalityChange(e.target.value)}
            placeholder={t('locLocalityPlaceholder')}
            className="w-full min-h-[46px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
          />
          {selectedDistrictObj && (
            <datalist id={datalistId}>
              {selectedDistrictObj.sampleLocalities.map((loc) => (
                <option
                  key={loc.nameEn}
                  value={language === 'te' ? loc.nameTe : loc.nameEn}
                />
              ))}
            </datalist>
          )}
        </div>
      </div>

      {showUseMyLocation && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={locating}
              onClick={handleUseMyLocation}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded border border-[#0E3A63] text-[#0E3A63] bg-white hover:bg-[#EEF4FA] font-semibold text-sm disabled:opacity-60"
            >
              <Navigation className="w-4 h-4 shrink-0" />
              <span>{locating ? t('locDetecting') : t('locUseMyLocation')}</span>
            </button>
            {isAP && (
              <span className="text-xs text-[#4A5A6A]">{t('locApVerifiedNote')}</span>
            )}
          </div>
          <p className="text-xs text-[#4A5A6A]">{t('permLocationDesc')}</p>
        </div>
      )}

      {statusMsg && (
        <div
          role={statusMsg.type === 'err' ? 'alert' : 'status'}
          className={`p-3 rounded border text-sm flex items-start gap-2 ${
            statusMsg.type === 'ok'
              ? 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
              : 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]'
          }`}
        >
          {statusMsg.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}
    </div>
  );
}
