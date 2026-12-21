import React, { useRef, useState } from 'react';
import { Mic, MicOff, Volume2, VolumeX, Send, Flag, AlertCircle } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatVariety } from '../i18n/species';
import { apiRequest, ApiError } from '../api/client';
import type { ChatMessage, Pond } from '../../shared/types';
import type { PageId } from './PortalLayout';

interface AssistantPageProps {
  ponds: Pond[];
  selectedPondId: string;
  onSelectPond: (id: string) => void;
  onNavigate: (page: PageId) => void;
}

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

export function AssistantPage({
  ponds,
  selectedPondId,
  onSelectPond,
  onNavigate,
}: AssistantPageProps) {
  const { language, t } = useLanguage();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [flaggedMsg, setFlaggedMsg] = useState<string | null>(null);
  const recRef = useRef<SpeechRecInstance | null>(null);

  const speechRecSupported =
    typeof window !== 'undefined' &&
    ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const suggestions =
    language === 'te'
      ? [
          'నా తాజా నీటి పరీక్ష నివేదికను సులభంగా వివరించండి.',
          'కరిగిన ఆక్సిజన్ (DO) తక్కువగా ఉంటే ఏమి జరుగుతుంది?',
          'అమ్మోనియా పెరిగితే ఎలాంటి జాగ్రత్తలు తీసుకోవాలి?',
          'ఏ సందర్భంలో నిపుణులను వెంటనే సంప్రదించాలి?',
        ]
      : [
          'Explain my latest water report in simple words.',
          'What does low dissolved oxygen mean for my pond?',
          'What general precautions help when ammonia rises?',
          'When should I contact a fisheries expert right away?',
        ];

  const sendMessage = async (textOverride?: string) => {
    const question = (textOverride ?? input).trim();
    if (!question || sending) return;
    setError(null);

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: question,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      pondId: selectedPondId,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);

    try {
      const res = await apiRequest<{
        reply: string;
        suggestExpert: boolean;
        engine: 'gemini' | 'fallback';
      }>('/api/assistant/chat', {
        method: 'POST',
        body: JSON.stringify({
          question,
          language,
          pondId: selectedPondId,
          history: nextHistory.slice(-6).map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const assistantMsg: ChatMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        pondId: selectedPondId,
        engine: res.engine,
        suggestExpert: res.suggestExpert,
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('networkError'));
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceInput = () => {
    if (!speechRecSupported) return;
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor =
      (window as unknown as Record<string, new () => SpeechRecInstance>).SpeechRecognition ||
      (window as unknown as Record<string, new () => SpeechRecInstance>).webkitSpeechRecognition;
    const rec = new Ctor();
    rec.lang = language === 'te' ? 'te-IN' : 'en-IN';
    rec.continuous = false;
    rec.interimResults = false;
    rec.onresult = (e) => {
      const text = e.results[0]?.[0]?.transcript || '';
      if (text) setInput((prev) => (prev ? `${prev} ${text}` : text));
    };
    rec.onerror = (evt) => {
      setListening(false);
      if (evt?.error === 'not-allowed' || evt?.error === 'permission-denied') {
        setError(t('permMicDenied'));
      }
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    try {
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setError(t('permMicDenied'));
    }
  };

  const speakText = (msg: ChatMessage) => {
    if (!ttsSupported) return;
    if (speakingId === msg.id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(msg.text);
    utter.lang = language === 'te' ? 'te-IN' : 'en-IN';
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  const flagReply = async (msg: ChatMessage) => {
    try {
      await apiRequest('/api/ai-errors', {
        method: 'POST',
        body: JSON.stringify({
          pondId: selectedPondId,
          contextType: 'assistant_chat',
          description: `${t('assistantFlaggedPrefix')}: ${msg.text.slice(0, 200)}`,
        }),
      });
      setFlaggedMsg(msg.id);
    } catch {
      // ignore quietly
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="border-b border-[#D8E0E8] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63]">{t('assistantTitle')}</h1>
          <p className="mt-1 text-base text-[#4A5A6A]">{t('assistantSubtitle')}</p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              if (ttsSupported) window.speechSynthesis.cancel();
              setSpeakingId(null);
            }}
            className="min-h-[40px] px-3.5 rounded border border-[#D8E0E8] text-sm font-medium hover:bg-[#F2F5F8]"
          >
            {t('assistantClear')}
          </button>
        )}
      </div>

      {/* Pond Context Selector */}
      <div className="bg-white border border-[#D8E0E8] rounded-md p-4 flex flex-col sm:flex-row sm:items-center gap-3">
        <label htmlFor="assistant-pond" className="text-sm font-semibold text-[#14212E] whitespace-nowrap">
          {t('assistantContextLabel')}:
        </label>
        <select
          id="assistant-pond"
          value={selectedPondId}
          onChange={(e) => onSelectPond(e.target.value)}
          className="flex-1 min-h-[44px] px-3 rounded border border-[#B9C6D3] bg-white text-base"
        >
          <option value="">{t('assistantNoPondContext')}</option>
          {ponds.map((p) => {
            const v = formatVariety(p.variety, language);
            return (
              <option key={p.id} value={p.id}>
                {p.name} ({p.species === 'shrimp' ? t('shrimp') : t('fish')} — {v.primary})
              </option>
            );
          })}
        </select>
      </div>

      {/* Conversation Container */}
      <section className="bg-white border border-[#D8E0E8] rounded-md flex flex-col min-h-[380px]">
        <div className="flex-1 p-4 sm:p-5 space-y-4 overflow-y-auto max-h-[520px]">
          {messages.length === 0 ? (
            <div className="space-y-4 py-4">
              <p className="text-sm font-semibold text-[#4A5A6A]">
                {t('assistantSuggestionsTitle')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {suggestions.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => sendMessage(q)}
                    className="p-3.5 text-left rounded border border-[#D8E0E8] hover:border-[#0E3A63] hover:bg-[#EEF4FA] text-base text-[#14212E] transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[90%] sm:max-w-[80%] rounded-md p-4 space-y-2 ${
                    msg.role === 'user'
                      ? 'bg-[#0E3A63] text-white'
                      : 'bg-[#F2F5F8] border border-[#D8E0E8] text-[#14212E]'
                  }`}
                >
                  <p className="text-base whitespace-pre-line leading-relaxed">{msg.text}</p>
                  <div
                    className={`flex flex-wrap items-center justify-between gap-3 pt-1 text-xs ${
                      msg.role === 'user' ? 'text-white/75' : 'text-[#4A5A6A]'
                    }`}
                  >
                    <span className="tabular-nums">{msg.timestamp}</span>
                    {msg.role === 'assistant' && (
                      <div className="flex items-center gap-3">
                        {ttsSupported && (
                          <button
                            type="button"
                            onClick={() => speakText(msg)}
                            className="inline-flex items-center gap-1 font-medium text-[#0E3A63] hover:underline"
                          >
                            {speakingId === msg.id ? (
                              <>
                                <VolumeX className="w-3.5 h-3.5" />
                                <span>{t('assistantStopSpeak')}</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="w-3.5 h-3.5" />
                                <span>{t('assistantListen')}</span>
                              </>
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => flagReply(msg)}
                          className="inline-flex items-center gap-1 text-[#9E1C1C] hover:underline"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          <span>{flaggedMsg === msg.id ? t('reportErrorSuccess') : t('analysisReportErrorBtn')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                  {msg.suggestExpert && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => onNavigate('labs')}
                        className="text-sm font-semibold text-[#0E3A63] underline"
                      >
                        {t('navLabs')}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
          {sending && (
            <div className="text-sm text-[#4A5A6A]">{t('loading')}</div>
          )}
        </div>

        {error && (
          <div role="alert" className="mx-4 mb-3 p-3 rounded bg-[#FEF2F2] border border-[#F5C2C2] text-[#9E1C1C] text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage();
          }}
          className="border-t border-[#D8E0E8] p-3 sm:p-4 flex flex-wrap sm:flex-nowrap gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('assistantPlaceholder')}
            className="flex-1 min-w-[200px] min-h-[46px] px-3.5 rounded border border-[#B9C6D3] text-base"
          />
          {speechRecSupported && (
            <button
              type="button"
              onClick={toggleVoiceInput}
              className={`min-h-[46px] px-3.5 rounded border font-semibold inline-flex items-center gap-1.5 ${
                listening
                  ? 'bg-[#9E1C1C] text-white border-[#9E1C1C]'
                  : 'border-[#0E3A63] text-[#0E3A63] hover:bg-[#EEF4FA]'
              }`}
              title={t('assistantSpeak')}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              <span className="hidden sm:inline">{listening ? t('dailyStopVoice') : t('assistantSpeak')}</span>
            </button>
          )}
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="min-h-[46px] px-5 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            <span>{t('assistantSend')}</span>
          </button>
        </form>
      </section>

      {!speechRecSupported && (
        <p className="text-xs text-[#7A4800]">{t('assistantVoiceUnavailable')}</p>
      )}
      <p className="text-xs text-[#4A5A6A]">{t('permMicDesc')}</p>
      <p className="text-xs text-[#4A5A6A]">{t('assistantSafetyNote')}</p>
    </div>
  );
}
