export type Language = 'en' | 'te';

export type UserRole = 'farmer' | 'admin';

export type SpeciesType = 'fish' | 'shrimp';

export type FarmingStage =
  | 'preparation'
  | 'stocking'
  | 'grow_out'
  | 'mid_culture'
  | 'pre_harvest'
  | 'harvest';

export type WaterParamKey =
  | 'ph'
  | 'dissolvedOxygen'
  | 'ammonia'
  | 'nitrite'
  | 'alkalinity'
  | 'salinity'
  | 'temperature';

export interface User {
  id: string;
  name: string;
  mobile: string;
  state: string;
  district: string;
  locality: string;
  location: string;
  preferredLanguage: Language;
  role: UserRole;
  createdAt: string;
}

export interface Pond {
  id: string;
  farmerId: string;
  name: string;
  areaAcres: number;
  species: SpeciesType;
  variety: string;
  stockingDate: string;
  initialStockingQty: number;
  farmingStage: FarmingStage;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MeasurementValue {
  value: number | null;
  unit: string;
  confidence?: 'high' | 'medium' | 'low' | 'missing';
  rawText?: string;
}

export type WaterMeasurements = Record<WaterParamKey, MeasurementValue>;

export interface WaterReport {
  id: string;
  farmerId: string;
  pondId: string;
  testingDate: string;
  reportRef: string;
  labName: string;
  sourceFileName?: string;
  extractionMethod: 'gemini_vision' | 'manual_entry' | 'voice_confirmed';
  confirmed: boolean;
  measurements: WaterMeasurements;
  createdAt: string;
}

export interface ReferenceRange {
  species: SpeciesType;
  parameter: WaterParamKey;
  labelEn: string;
  labelTe: string;
  expectedUnit: string;
  minSafe: number;
  maxSafe: number;
  minCaution: number;
  maxCaution: number;
  source: string;
  approvedBy: string;
  updatedAt: string;
  isDemo?: boolean;
}

export type ParamStatus = 'normal' | 'caution' | 'critical' | 'missing' | 'unit_mismatch' | 'no_reference';

export interface ParameterComparison {
  parameter: WaterParamKey;
  measuredValue: number | null;
  measuredUnit: string;
  expectedUnit: string | null;
  minSafe: number | null;
  maxSafe: number | null;
  status: ParamStatus;
  noteEn: string;
  noteTe: string;
}

export interface AnalysisResult {
  id: string;
  farmerId: string;
  pondId: string;
  reportId: string;
  species: SpeciesType;
  language: Language;
  overallStatus: 'normal' | 'caution' | 'critical' | 'incomplete';
  comparisons: ParameterComparison[];
  measuredSummary: string;
  possibleExplanations: string[];
  possibleRisks: string[];
  suggestedNextSteps: string[];
  expertEscalation: {
    recommended: boolean;
    urgency: 'routine' | 'soon' | 'urgent';
    reason: string;
  };
  missingInfoQuestions: string[];
  referenceSourceNote: string;
  aiEngine: 'gemini' | 'deterministic_fallback';
  createdAt: string;
}

export type FeedingResponse = 'good' | 'moderate' | 'poor' | 'none';
export type WaterAppearance = 'clear' | 'light_green' | 'dark_green' | 'brownish' | 'cloudy' | 'foamy' | 'foul_smell';

export interface DailyLog {
  id: string;
  farmerId: string;
  pondId: string;
  date: string;
  feedQuantityKg: number;
  feedingFrequency: number;
  feedingResponse: FeedingResponse;
  mortalityCount: number;
  waterAppearance: WaterAppearance;
  avgBodyWeightGrams: number | null;
  aeratorHours: number;
  waterExchangePct: number;
  observations: string;
  entryMethod: 'manual' | 'voice_confirmed';
  createdAt: string;
}

export interface Laboratory {
  id: string;
  name: string;
  state: string;
  district: string;
  locality: string;
  address: string;
  phone: string;
  services: string[];
  onSiteTestingVerified: boolean;
  verified: boolean;
  lat: number | null;
  lng: number | null;
  timings: string;
  isDemo: boolean;
  updatedAt: string;
}

export interface ExpertContact {
  id: string;
  name: string;
  roleTitle: string;
  category: 'aquaculture_expert' | 'fisheries_officer' | 'lab_specialist' | 'support_helpline';
  specialization: string;
  state: string;
  district: string;
  address: string;
  phone: string;
  verified: boolean;
  isDemo: boolean;
  updatedAt: string;
}

export interface MarketPrice {
  id: string;
  species: SpeciesType;
  variety: string;
  sizeGrade: string;
  marketName: string;
  state: string;
  district: string;
  pricePerKg: number;
  source: string;
  dataStatus: 'live' | 'historical' | 'sample' | 'manual';
  lastUpdated: string;
  isDemo: boolean;
}

export interface GovScheme {
  id: string;
  titleEn: string;
  titleTe: string;
  departmentEn: string;
  departmentTe: string;
  summaryEn: string;
  summaryTe: string;
  eligibilityEn: string;
  eligibilityTe: string;
  benefitsEn: string;
  benefitsTe: string;
  applicationProcessEn: string;
  applicationProcessTe: string;
  officialUrl: string;
  applicationPortalUrl?: string;
  contactInfo?: string;
  source: string;
  authority: string;
  status: 'active' | 'inactive' | 'verify';
  linkVerified: boolean;
  lastUpdated: string;
  lastVerifiedAt?: string;
  httpStatus?: number | null;
  isDemo: boolean;
}

export interface CalendarTask {
  id: string;
  farmerId: string;
  pondId: string;
  title: string;
  type: 'water_test' | 'daily_log' | 'follow_up' | 'growth_check' | 'general';
  dueDate: string;
  completed: boolean;
  notes?: string;
  createdAt: string;
}

export interface AiErrorReport {
  id: string;
  farmerId: string;
  farmerName: string;
  pondId?: string;
  analysisId?: string;
  contextType: 'water_analysis' | 'report_extraction' | 'assistant_chat';
  description: string;
  status: 'open' | 'reviewed' | 'resolved';
  adminNotes?: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  userName: string;
  role: UserRole;
  action: string;
  details: string;
  createdAt: string;
}

export interface WeatherForecastDay {
  date: string;
  tempMin: number;
  tempMax: number;
  rainChancePct: number;
  rainfallMm: number;
  windKmph: number;
  windDeg: number;
  cloudCoverPct: number;
  condition: string;
}

export interface WeatherResponse {
  configured: boolean;
  location: string;
  lat: number | null;
  lng: number | null;
  sourceLabel: string;
  updatedAt: string;
  current?: {
    tempC: number;
    feelsLikeC: number;
    humidityPct: number;
    windKmph: number;
    windDeg: number;
    cloudCoverPct: number;
    rainfallMm: number;
    condition: string;
  };
  forecast: WeatherForecastDay[];
  alerts: Array<{
    level: 'info' | 'caution' | 'warning';
    titleEn: string;
    titleTe: string;
    detailEn: string;
    detailTe: string;
  }>;
  pondRisks: Array<{
    riskEn: string;
    riskTe: string;
    actionEn: string;
    actionTe: string;
  }>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  pondId?: string;
  engine?: 'gemini' | 'fallback';
  suggestExpert?: boolean;
}

export interface BootstrapPayload {
  user: User;
  ponds: Pond[];
  reports: WaterReport[];
  analyses: AnalysisResult[];
  dailyLogs: DailyLog[];
  labs: Laboratory[];
  experts: ExpertContact[];
  marketPrices: MarketPrice[];
  schemes: GovScheme[];
  references: ReferenceRange[];
  calendarTasks: CalendarTask[];
  adminData?: {
    farmers: User[];
    aiErrors: AiErrorReport[];
    activityLogs: ActivityLog[];
  };
  serverCapabilities: {
    geminiConfigured: boolean;
    marketApiConfigured: boolean;
    mongoConfigured: boolean;
    adminSetupNeeded: boolean;
    lastSchemeCheckAt: string | null;
  };
}
