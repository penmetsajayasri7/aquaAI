import React from 'react';
import {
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
  ArrowRight,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import { formatVariety } from '../i18n/species';
import type {
  AnalysisResult,
  CalendarTask,
  DailyLog,
  Pond,
  User,
  WaterReport,
} from '../../shared/types';
import type { PageId } from './PortalLayout';

interface FarmerDashboardProps {
  user: User;
  ponds: Pond[];
  reports: WaterReport[];
  analyses: AnalysisResult[];
  dailyLogs: DailyLog[];
  calendarTasks: CalendarTask[];
  selectedPondId: string;
  onSelectPond: (pondId: string) => void;
  onNavigate: (page: PageId) => void;
}

export function FarmerDashboard({
  user,
  ponds,
  reports,
  analyses,
  dailyLogs,
  calendarTasks,
  selectedPondId,
  onSelectPond,
  onNavigate,
}: FarmerDashboardProps) {
  const { language, t } = useLanguage();
  const todayStr = new Date().toISOString().slice(0, 10);

  const hasTodayLog = dailyLogs.some((l) => l.date === todayStr);
  const latestAnalysis = analyses[0];
  const criticalAnalysis = analyses.find((a) => a.overallStatus === 'critical');
  const cautionAnalysis = analyses.find((a) => a.overallStatus === 'caution');
  const pendingTasks = calendarTasks.filter((task) => !task.completed);

  const allServices: Array<{
    id: PageId;
    label: string;
    desc: string;
    when: string;
    how: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    {
      id: 'ponds',
      label: t('navPonds'),
      desc: t('svcDesc_ponds'),
      when: t('svcWhen_ponds'),
      how: t('svcHow_ponds'),
      icon: Waves,
    },
    {
      id: 'reports',
      label: t('navReports'),
      desc: t('svcDesc_reports'),
      when: t('svcWhen_reports'),
      how: t('svcHow_reports'),
      icon: FileText,
    },
    {
      id: 'daily',
      label: t('navDaily'),
      desc: t('svcDesc_daily'),
      when: t('svcWhen_daily'),
      how: t('svcHow_daily'),
      icon: ClipboardList,
    },
    {
      id: 'labs',
      label: t('navLabs'),
      desc: t('svcDesc_labs'),
      when: t('svcWhen_labs'),
      how: t('svcHow_labs'),
      icon: FlaskConical,
    },
    {
      id: 'assistant',
      label: t('navAssistant'),
      desc: t('svcDesc_assistant'),
      when: t('svcWhen_assistant'),
      how: t('svcHow_assistant'),
      icon: MessageSquare,
    },
    {
      id: 'markets',
      label: t('navMarkets'),
      desc: t('svcDesc_markets'),
      when: t('svcWhen_markets'),
      how: t('svcHow_markets'),
      icon: TrendingUp,
    },
    {
      id: 'schemes',
      label: t('navSchemes'),
      desc: t('svcDesc_schemes'),
      when: t('svcWhen_schemes'),
      how: t('svcHow_schemes'),
      icon: Landmark,
    },
    {
      id: 'compare',
      label: t('navCompare'),
      desc: t('svcDesc_compare'),
      when: t('svcWhen_compare'),
      how: t('svcHow_compare'),
      icon: BarChart3,
    },
    {
      id: 'calendar',
      label: t('navCalendar'),
      desc: t('svcDesc_calendar'),
      when: t('svcWhen_calendar'),
      how: t('svcHow_calendar'),
      icon: Calendar,
    },
    {
      id: 'history',
      label: t('navHistory'),
      desc: t('svcDesc_history'),
      when: t('svcWhen_history'),
      how: t('svcHow_history'),
      icon: History,
    },
  ];

  // Deterministic Next Steps derived strictly from real user records
  const nextSteps: Array<{
    title: string;
    desc: string;
    ctaLabel: string;
    page: PageId;
    urgency: 'normal' | 'caution' | 'critical';
  }> = [];

  if (ponds.length === 0) {
    nextSteps.push({
      title: t('stepCreatePondTitle'),
      desc: t('stepCreatePondDesc'),
      ctaLabel: t('pondsAddBtn'),
      page: 'ponds',
      urgency: 'normal',
    });
  } else {
    if (criticalAnalysis) {
      nextSteps.push({
        title: t('stepContactExpertTitle'),
        desc: t('stepContactExpertDesc'),
        ctaLabel: t('navReports'),
        page: 'reports',
        urgency: 'critical',
      });
    } else if (cautionAnalysis) {
      nextSteps.push({
        title: t('stepReviewAnalysisTitle'),
        desc: t('stepReviewAnalysisDesc'),
        ctaLabel: t('navReports'),
        page: 'reports',
        urgency: 'caution',
      });
    }

    if (reports.length === 0) {
      nextSteps.push({
        title: t('stepFindLabTitle'),
        desc: t('stepFindLabDesc'),
        ctaLabel: t('navLabs'),
        page: 'labs',
        urgency: 'normal',
      });
    }

    if (!hasTodayLog) {
      nextSteps.push({
        title: t('stepDailyMissingTitle'),
        desc: t('stepDailyMissingDesc'),
        ctaLabel: t('navDaily'),
        page: 'daily',
        urgency: 'normal',
      });
    }
  }

  if (nextSteps.length === 0) {
    nextSteps.push({
      title: t('stepAllGoodTitle'),
      desc: t('stepAllGoodDesc'),
      ctaLabel: t('navReports'),
      page: 'reports',
      urgency: 'normal',
    });
  }

  const getStageLabel = (stage: Pond['farmingStage']) => {
    const map: Record<Pond['farmingStage'], string> = {
      preparation: t('stagePreparation'),
      stocking: t('stageStocking'),
      grow_out: t('stageGrowOut'),
      mid_culture: t('stageMidCulture'),
      pre_harvest: t('stagePreHarvest'),
      harvest: t('stageHarvest'),
    };
    return map[stage] || stage;
  };

  return (
    <div className="space-y-8 max-w-6xl">
      {/* 1. Welcome Heading Section */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D8E0E8] pb-5">
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-[#4A5A6A]">
            {t('dashGreetingLine')}: <span className="text-[#14212E] font-semibold">{user.name}</span>
            {user.location ? ` · ${user.location}` : ''}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0E3A63] leading-snug">
            {t('dashWelcomeTitle')}
          </h1>
          <p className="text-base text-[#4A5A6A] max-w-3xl leading-relaxed">
            {t('dashWelcomeSubtitle')}
          </p>
        </div>
        {ponds.length > 0 && (
          <div className="text-sm text-[#4A5A6A] tabular-nums shrink-0">
            {t('navPonds')}: <strong className="text-[#14212E]">{ponds.length}</strong> ·{' '}
            {t('navReports')}: <strong className="text-[#14212E]">{reports.length}</strong> ·{' '}
            {t('dashPendingTasks')}: <strong className="text-[#14212E]">{pendingTasks.length}</strong>
          </div>
        )}
      </section>

      {/* Alert Banner (only if latest real analysis needs attention) */}
      {latestAnalysis && (latestAnalysis.overallStatus === 'critical' || latestAnalysis.overallStatus === 'caution') && (
        <section
          role="alert"
          className={`rounded-md p-4 sm:p-5 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            latestAnalysis.overallStatus === 'critical'
              ? 'bg-[#FEF2F2] border-[#F5C2C2] text-[#9E1C1C]'
              : 'bg-[#FFF8EB] border-[#F0D399] text-[#7A4800]'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 shrink-0 mt-0.5" />
            <div>
              <h2 className="font-bold text-base sm:text-lg">{t('dashAlerts')}</h2>
              <p className="text-sm sm:text-base mt-0.5">{latestAnalysis.measuredSummary}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onSelectPond(latestAnalysis.pondId);
              onNavigate('reports');
            }}
            className="min-h-[44px] px-4 rounded bg-white border border-current font-semibold text-sm whitespace-nowrap shrink-0 hover:bg-black/5"
          >
            {t('navReports')}
          </button>
        </section>
      )}

      {/* 2. All 12 Quick Services Tiles */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#14212E]">{t('dashQuickServices')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
          {allServices.map((svc) => {
            const Icon = svc.icon;
            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => onNavigate(svc.id)}
                className="bg-white border border-[#D8E0E8] hover:border-[#0E3A63] hover:bg-[#EEF4FA] rounded-md p-4 text-left transition-colors flex items-start gap-3 min-h-[92px]"
              >
                <div className="w-10 h-10 rounded bg-[#EEF4FA] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5 text-[#0E3A63]" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="font-semibold text-base text-[#0E3A63] leading-snug">
                    {svc.label}
                  </h3>
                  <p className="text-sm text-[#4A5A6A] leading-snug">
                    {svc.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. How To Use These Services Guide (Table on Desktop, Stacked Cards on Mobile) */}
      <section className="space-y-3">
        <div>
          <h2 className="text-xl font-bold text-[#14212E]">{t('dashGuideTitle')}</h2>
          <p className="text-sm sm:text-base text-[#4A5A6A] mt-0.5">{t('dashGuideSubtitle')}</p>
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block bg-white border border-[#D8E0E8] rounded-md overflow-hidden">
          <table className="w-full text-left border-collapse text-sm sm:text-[15px]">
            <thead className="bg-[#F2F5F8] border-b border-[#D8E0E8]">
              <tr>
                <th className="py-3 px-4 font-semibold text-[#14212E] w-1/4">{t('dashGuideColService')}</th>
                <th className="py-3 px-4 font-semibold text-[#14212E] w-1/3">{t('dashGuideColWhen')}</th>
                <th className="py-3 px-4 font-semibold text-[#14212E]">{t('dashGuideColHow')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6ECF2]">
              {allServices.map((svc) => {
                const Icon = svc.icon;
                return (
                  <tr key={svc.id} className="hover:bg-[#F7F9FB]">
                    <td className="py-3 px-4 align-top">
                      <button
                        type="button"
                        onClick={() => onNavigate(svc.id)}
                        className="inline-flex items-center gap-2 font-semibold text-[#0E3A63] hover:underline text-left"
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{svc.label}</span>
                      </button>
                    </td>
                    <td className="py-3 px-4 align-top text-[#14212E]">{svc.when}</td>
                    <td className="py-3 px-4 align-top text-[#4A5A6A]">{svc.how}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Mobile Stacked Cards (zero horizontal scroll) */}
        <div className="md:hidden space-y-3">
          {allServices.map((svc) => {
            const Icon = svc.icon;
            return (
              <div
                key={svc.id}
                className="bg-white border border-[#D8E0E8] rounded-md p-4 space-y-2"
              >
                <button
                  type="button"
                  onClick={() => onNavigate(svc.id)}
                  className="inline-flex items-center gap-2 font-bold text-base text-[#0E3A63]"
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  <span>{svc.label}</span>
                </button>
                <div className="text-sm space-y-1.5">
                  <p>
                    <span className="font-semibold text-[#14212E]">{t('dashGuideColWhen')}: </span>
                    <span className="text-[#4A5A6A]">{svc.when}</span>
                  </p>
                  <p>
                    <span className="font-semibold text-[#14212E]">{t('dashGuideColHow')}: </span>
                    <span className="text-[#4A5A6A]">{svc.how}</span>
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Suggested Next Steps (from real records) */}
      <section className="space-y-3">
        <h2 className="text-xl font-bold text-[#14212E]">{t('dashNextSteps')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {nextSteps.map((step, i) => (
            <div
              key={i}
              className="bg-white border border-[#D8E0E8] rounded-md p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-start gap-2.5">
                  {step.urgency === 'critical' || step.urgency === 'caution' ? (
                    <AlertTriangle
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        step.urgency === 'critical' ? 'text-[#9E1C1C]' : 'text-[#9A5B00]'
                      }`}
                    />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#1B6B4A]" />
                  )}
                  <h3 className="font-semibold text-lg text-[#14212E]">{step.title}</h3>
                </div>
                <p className="text-base text-[#4A5A6A]">{step.desc}</p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate(step.page)}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded bg-[#0E3A63] hover:bg-[#0A2B4B] text-white font-semibold text-sm"
                >
                  <span>{step.ctaLabel}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Concise Real-Record Summary */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-[#14212E]">{t('dashMyPonds')}</h2>
          <button
            type="button"
            onClick={() => onNavigate('ponds')}
            className="text-sm font-semibold text-[#0E3A63] hover:underline"
          >
            {t('pondsAddBtn')}
          </button>
        </div>
        {ponds.length === 0 ? (
          <div className="bg-white border border-[#D8E0E8] rounded-md p-6 text-center space-y-3">
            <Waves className="w-8 h-8 text-[#4A5A6A] mx-auto" />
            <p className="text-base text-[#4A5A6A]">{t('dashNoPonds')}</p>
            <button
              type="button"
              onClick={() => onNavigate('ponds')}
              className="min-h-[44px] px-5 rounded bg-[#0E3A63] text-white font-semibold"
            >
              {t('dashAddFirstPond')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {ponds.map((pond) => {
              const pondReports = reports.filter((r) => r.pondId === pond.id);
              const pondLogs = dailyLogs.filter((l) => l.pondId === pond.id);
              const isSelected = selectedPondId === pond.id;
              const v = formatVariety(pond.variety, language);
              return (
                <div
                  key={pond.id}
                  className={`bg-white rounded-md p-5 border space-y-3 ${
                    isSelected ? 'border-[#0E3A63] ring-1 ring-[#0E3A63]' : 'border-[#D8E0E8]'
                  }`}
                >
                  <div>
                    <h3 className="text-lg font-bold text-[#0E3A63]">{pond.name}</h3>
                    <p className="text-sm text-[#4A5A6A] mt-0.5">
                      {pond.species === 'shrimp' ? t('shrimp') : t('fish')} · {v.primary} ·{' '}
                      <span className="tabular-nums">{pond.areaAcres}</span> {t('acres')}
                    </p>
                    <p className="text-sm text-[#4A5A6A]">{getStageLabel(pond.farmingStage)}</p>
                  </div>
                  <div className="text-sm text-[#14212E] pt-2 border-t border-[#E6ECF2] flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                    <span>{t('navReports')}: {pondReports.length}</span>
                    <span>{t('navDaily')}: {pondLogs.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => { onSelectPond(pond.id); onNavigate('reports'); }}
                      className="min-h-[40px] px-3.5 rounded bg-[#EEF4FA] text-[#0E3A63] font-semibold text-sm hover:bg-[#DCE7F3]"
                    >
                      {t('pondsViewReports')}
                    </button>
                    <button
                      type="button"
                      onClick={() => { onSelectPond(pond.id); onNavigate('daily'); }}
                      className="min-h-[40px] px-3.5 rounded border border-[#D8E0E8] text-[#14212E] font-semibold text-sm hover:bg-[#F2F5F8]"
                    >
                      {t('pondsAddDaily')}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#14212E]">{t('dashRecentReports')}</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-sm font-semibold text-[#0E3A63] hover:underline"
            >
              {t('navHistory')}
            </button>
          </div>
          {reports.length === 0 ? (
            <p className="text-base text-[#4A5A6A]">{t('dashNoReports')}</p>
          ) : (
            <ul className="divide-y divide-[#E6ECF2]">
              {reports.slice(0, 3).map((rep) => {
                const pond = ponds.find((p) => p.id === rep.pondId);
                return (
                  <li key={rep.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-base text-[#14212E] truncate">
                        {pond?.name || rep.pondId}
                      </p>
                      <p className="text-sm text-[#4A5A6A] tabular-nums">
                        {rep.testingDate} · {rep.reportRef}
                      </p>
                    </div>
                    <div className="text-right text-sm text-[#14212E] tabular-nums shrink-0">
                      <div>pH {rep.measurements.ph.value ?? '—'}</div>
                      <div>DO {rep.measurements.dissolvedOxygen.value ?? '—'} mg/L</div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="bg-white border border-[#D8E0E8] rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#14212E]">{t('dashPendingTasks')}</h2>
            <button
              type="button"
              onClick={() => onNavigate('calendar')}
              className="text-sm font-semibold text-[#0E3A63] hover:underline"
            >
              {t('navCalendar')}
            </button>
          </div>
          {pendingTasks.length === 0 ? (
            <p className="text-base text-[#4A5A6A]">{t('dashNoTasks')}</p>
          ) : (
            <ul className="divide-y divide-[#E6ECF2]">
              {pendingTasks.slice(0, 4).map((task) => (
                <li key={task.id} className="py-3 flex items-start gap-2.5">
                  <Calendar className="w-4 h-4 text-[#0E3A63] shrink-0 mt-1" />
                  <div>
                    <p className="font-medium text-base text-[#14212E]">{task.title}</p>
                    <p className="text-sm text-[#4A5A6A] tabular-nums">{task.dueDate}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
