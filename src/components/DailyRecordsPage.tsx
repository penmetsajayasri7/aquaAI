import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, CheckCircle2, AlertCircle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { apiRequest, ApiError } from '../api/client';
import type { DailyLog, FeedingResponse, Pond, WaterAppearance } from '../../shared/types';
import type { PageId } from './PortalLayout';

interface DailyRecordsPageProps {
  ponds: Pond[];
  dailyLogs: DailyLog[];
  selectedPondId: string;
  onSelectPond: (id: string) => void;
  onLogsChange: (logs: DailyLog[]) => void;
  onNavigate: (page: PageId) => void;
}

const DRAFT_KEY = 'aquafarm_daily_draft_v1';

interface SpeechRecInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function DailyRecordsPage({
  ponds,
  dailyLogs,
  selectedPondId,
  onSelectPond,
  onLogsChange,
  onNavigate,
}: DailyRecordsPageProps) {
  const { language, t } = useLanguage();
  const activePond = ponds.find((p) => p.id === selectedPondId) || ponds[0] || null;

  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [feedQuantityKg, setFeedQuantityKg] = useState('');
  const [feedingFrequency, setFeedingFrequency] = useState('4');
  const [feedingResponse, setFeedingResponse] = useState<FeedingResponse>('good');
  const [mortalityCount, setMortalityCount] = useState('0');
  const [waterAppearance, setWaterAppearance] = useState<WaterAppearance>('light_green');
  const [avgBodyWeightGrams, setAvgBodyWeightGrams] = useState('');
  const [aeratorHours, setAeratorHours] = useState('12');
  const [waterExchangePct, setWaterExchangePct] = useState('0');
  const [observations, setObservations] = useState('');
  const [entryMethod, setEntryMethod] = useState<'manual' | 'voice_confirmed'>('manual');

  // Voice helper state
  const recRef = useRef<SpeechRecInstance | null>(null);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [parsingVoice, setParsingVoice] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'warn' | 'error'; text: string } | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        if (draft.feedQuantityKg !== undefined) setFeedQuantityKg(draft.feedQuantityKg);
        if (draft.feedingFrequency !== undefined) setFeedingFrequency(draft.feedingFrequency);
        if (draft.mortalityCount !== undefined) setMortalityCount(draft.mortalityCount);
        if (draft.observations !== undefined) setObservations(draft.observations);
      }
    } catch {
      // ignore
    }
  }, []);

  const startVoice = () => {
    if (!speechSupported) return;
    setVoiceNote(null);
    const Ctor =
      (window as unknown as Record<string, new () => SpeechRecInstance>).SpeechRecognition ||
      (window as unknown as Record<string, new () => SpeechRecInstance>).webkitSpeechRecognition;
    const rec = new Ctor();
    rec.lang = language === 'te' ? 'te-IN' : 'en-IN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      const texts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        texts.push(event.results[i][0].transcript);
      }
      setTranscript(texts.join(' '));
    };
    rec.onerror = (evt) => {
      setListening(false);
      if (evt?.error === 'not-allowed' || evt?.error === 'permission-denied') {
        setVoiceNote(t('permMicDenied'));
      }
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceNote(t('permMicDenied'));
    }
  };

  const stopVoice = () => {
    recRef.current?.stop();
    setListening(false);
  };

  const parseVoiceTranscript = async () => {
    if (!transcript.trim() || !activePond) return;
    setParsingVoice(true);
    setVoiceNote(null);
    try {
      const res = await apiRequest<{
        suggested: {
          feedQuantityKg: number | null;
          feedingFrequency: number | null;
          feedingResponse: FeedingResponse | null;
          mortalityCount: number | null;
          waterAppearance: WaterAppearance | null;
          avgBodyWeightGrams: number | null;
          aeratorHours: number | null;
          waterExchangePct: number | null;
          observations: string;
          uncertainFields: string[];
        };
      }>('/api/voice/parse-daily-log', {
        method: 'POST',
        body: JSON.stringify({
          transcript,
          language,
          pondSpecies: activePond.species,
        }),
      });
      const s = res.suggested;
      if (s.feedQuantityKg !== null) setFeedQuantityKg(String(s.feedQuantityKg));
      if (s.feedingFrequency !== null) setFeedingFrequency(String(s.feedingFrequency));
      if (s.feedingResponse !== null) setFeedingResponse(s.feedingResponse);
      if (s.mortalityCount !== null) setMortalityCount(String(s.mortalityCount));
      if (s.waterAppearance !== null) setWaterAppearance(s.waterAppearance);
      if (s.avgBodyWeightGrams !== null) setAvgBodyWeightGrams(String(s.avgBodyWeightGrams));
      if (s.aeratorHours !== null) setAeratorHours(String(s.aeratorHours));
      if (s.waterExchangePct !== null) setWaterExchangePct(String(s.waterExchangePct));
      if (s.observations) setObservations(s.observations);
      setEntryMethod('voice_confirmed');
      setVoiceNote(t('dailyVoiceReviewNote'));
    } catch (err) {
      setVoiceNote(err instanceof ApiError ? err.message : t('networkError'));
    } finally {
      setParsingVoice(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePond) return;
    setSaving(true);
    setStatusMsg(null);

    const payload = {
      pondId: activePond.id,
      date,
      feedQuantityKg: Number(feedQuantityKg || 0),
      feedingFrequency: Number(feedingFrequency || 0),
      feedingResponse,
      mortalityCount: Number(mortalityCount || 0),
      waterAppearance,
      avgBodyWeightGrams: avgBodyWeightGrams.trim() === '' ? null : Number(avgBodyWeightGrams),
      aeratorHours: Number(aeratorHours || 0),
      waterExchangePct: Number(waterExchangePct || 0),
      observations,
      entryMethod,
    };

    try {
      const res = await apiRequest<{ log: DailyLog }>('/api/daily-logs', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onLogsChange([res.log, ...dailyLogs]);
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }
      setFeedQuantityKg('');
      setObservations('');
      setTranscript('');
      setVoiceNote(null);
      setEntryMethod('manual');
      setStatusMsg({ type: 'success', text: t('dailySavedMsg') });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NETWORK_ERROR') {
        try {
          window.localStorage.setItem(
            DRAFT_KEY,
            JSON.stringify({ feedQuantityKg, feedingFrequency, mortalityCount, observations })
          );
        } catch {
          // ignore
        }
        setStatusMsg({ type: 'warn', text: t('offlineDraftSaved') });
      } else {
        setStatusMsg({
          type: 'error',
          text: err instanceof ApiError ? err.message : t('networkError'),
        });
      }
    } finally {
      setSaving(false);
    }
  };

  if (ponds.length === 0) {
    return (
      <div className="max-w-3xl bg-white border border-[#D8E0E8] rounded-md p-8 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#0E3A63]">{t('dailyTitle')}</h1>
        <p className="text-base text-[#4A5A6A]">{t('dashNoPonds')}</p>
        <button
          type="button"
          onClick={() => onNavigate('ponds')}
          className="min-h-[46px] px-6 rounded bg-[#0E3A63] text-white font-semibold"
        >
          {t('dashAddFirstPond')}
        </button>
      </div>
    );
  }

  const pondLogs = activePond ? dailyLogs.filter((l) => l.pondId === activePond.id) : [];

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#D8E0E8] pb-5">
        <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('dailyTitle')}</h1>
        <p className="mt-1 text-base text-[#4A5A6A]">{t('dailySubtitle')}</p>
      </div>

      {/* Voice Entry Helper */}
      <section className="bg-[#EEF4FA] border border-[#C6D8EC] rounded-md p-5 space-y-3">
        <h2 className="text-lg font-bold text-[#0E3A63]">{t('dailyVoiceTitle')}</h2>
        <p className="text-sm sm:text-base text-[#14212E]">{t('dailyVoiceDesc')}</p>
        <p className="text-xs text-[#4A5A6A]">{t('permMicDesc')}</p>

        {!speechSupported ? (
          <p className="text-sm text-[#7A4800] bg-[#FFF8EB] border border-[#F0D399] rounded p-3">
            {t('dailyVoiceUnsupported')}
          </p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3">
              {!listening ? (
                <button
                  type="button"
                  onClick={startVoice}
                  className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded bg-[#0E3A63] text-white font-semibold"
                >
                  <Mic className="w-5 h-5" />
                  <span>{t('dailyStartVoice')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopVoice}
                  className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded bg-[#9E1C1C] text-white font-semibold"
                >
                  <MicOff className="w-5 h-5" />
                  <span>{t('dailyStopVoice')}</span>
                </button>
              )}

              {transcript.trim() && (
                <button
                  type="button"
                  disabled={parsingVoice}
                  onClick={parseVoiceTranscript}
                  className="min-h-[46px] px-4 rounded bg-[#1B6B4A] text-white font-semibold text-sm"
                >
                  {parsingVoice ? t('loading') : t('dailyParseVoice')}
                </button>
              )}
            </div>

            <textarea
              rows={2}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder={t('dailyVoicePlaceholder')}
              className="w-full p-3 rounded border border-[#B9C6D3] bg-white text-base"
            />
          </div>
        )}

        {voiceNote && (
          <p className="text-sm font-medium text-[#7A4800] bg-[#FFF8EB] border border-[#F0D399] rounded p-3">
            {voiceNote}
          </p>
        )}
      </section>

      {statusMsg && (
        <div
          role={statusMsg.type === 'error' ? 'alert' : 'status'}
          className={`p-4 rounded border flex items-center gap-2.5 ${
            statusMsg.type === 'success'
              ? 'bg-[#EDF6F1] border-[#B8DEC9] text-[#145339]'
              : statusMsg.type === 'warn'
              ? 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]'
              : 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* 9-Field Manual / Confirmed Form */}
      <form onSubmit={handleSave} className="bg-white border border-[#D8E0E8] rounded-md p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="daily-pond" className="block text-sm font-semibold mb-1.5">{t('selectPond')}</label>
            <select
              id="daily-pond"
              value={activePond?.id || ''}
              onChange={(e) => onSelectPond(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
            >
              {ponds.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.species === 'shrimp' ? t('shrimp') : t('fish')})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="daily-date" className="block text-sm font-semibold mb-1.5">{t('dailyDate')}</label>
            <input
              id="daily-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-[#E6ECF2]">
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyFeedQty')}</label>
            <input
              type="number"
              step="0.1"
              min="0"
              required
              value={feedQuantityKg}
              onChange={(e) => setFeedQuantityKg(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyFeedFreq')}</label>
            <input
              type="number"
              min="0"
              max="24"
              required
              value={feedingFrequency}
              onChange={(e) => setFeedingFrequency(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyFeedResp')}</label>
            <select
              value={feedingResponse}
              onChange={(e) => setFeedingResponse(e.target.value as FeedingResponse)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
            >
              <option value="good">{t('resp_good')}</option>
              <option value="moderate">{t('resp_moderate')}</option>
              <option value="poor">{t('resp_poor')}</option>
              <option value="none">{t('resp_none')}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyMortality')}</label>
            <input
              type="number"
              min="0"
              required
              value={mortalityCount}
              onChange={(e) => setMortalityCount(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyWaterApp')}</label>
            <select
              value={waterAppearance}
              onChange={(e) => setWaterAppearance(e.target.value as WaterAppearance)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] bg-white text-base"
            >
              <option value="clear">{t('app_clear')}</option>
              <option value="light_green">{t('app_light_green')}</option>
              <option value="dark_green">{t('app_dark_green')}</option>
              <option value="brownish">{t('app_brownish')}</option>
              <option value="cloudy">{t('app_cloudy')}</option>
              <option value="foamy">{t('app_foamy')}</option>
              <option value="foul_smell">{t('app_foul_smell')}</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyAvgWeight')}</label>
            <input
              type="number"
              step="0.1"
              min="0"
              value={avgBodyWeightGrams}
              onChange={(e) => setAvgBodyWeightGrams(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyAeratorHrs')}</label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="24"
              required
              value={aeratorHours}
              onChange={(e) => setAeratorHours(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold mb-1.5">{t('dailyWaterExch')}</label>
            <input
              type="number"
              min="0"
              max="100"
              required
              value={waterExchangePct}
              onChange={(e) => setWaterExchangePct(e.target.value)}
              className="w-full min-h-[46px] px-3.5 rounded border border-[#B9C6D3] tabular-nums text-base"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-semibold mb-1.5">{t('dailyObservations')}</label>
          <textarea
            rows={3}
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            className="w-full p-3 rounded border border-[#B9C6D3] text-base"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="min-h-[48px] px-6 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-60 text-white font-semibold text-base"
        >
          {saving ? t('loading') : t('dailySaveBtn')}
        </button>
      </form>

      {/* Recent Logs */}
      <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
        <h2 className="text-lg font-bold text-[#14212E]">{t('dailyHistoryTitle')}</h2>
        {pondLogs.length === 0 ? (
          <p className="text-base text-[#4A5A6A]">{t('dashNoLogs')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm sm:text-base">
              <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">{t('dailyDate')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('kg')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('dailyFeedResp')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('dailyMortality')}</th>
                  <th className="py-2.5 px-3 font-semibold">{t('hours')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6ECF2]">
                {pondLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">{l.date}</td>
                    <td className="py-2.5 px-3 tabular-nums">{l.feedQuantityKg}</td>
                    <td className="py-2.5 px-3">{t(`resp_${l.feedingResponse}`)}</td>
                    <td className="py-2.5 px-3 tabular-nums">{l.mortalityCount}</td>
                    <td className="py-2.5 px-3 tabular-nums">{l.aeratorHours}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
