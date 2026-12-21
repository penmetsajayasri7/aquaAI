import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import {
  WATER_PARAMS,
  generateId,
  hashPassword,
  isValidHttpUrl,
  normalizeUnit,
  store,
  verifyPassword,
} from './server/store.js';
import {
  analyzeWaterQualityWithGemini,
  chatWithAssistantGemini,
  extractWaterReportWithGemini,
  isGeminiConfigured,
  parseDailyLogVoiceWithGemini,
  parseWaterReportVoiceWithGemini,
} from './server/gemini.js';
import type {
  DailyLog,
  GovScheme,
  Language,
  MarketPrice,
  Pond,
  SpeciesType,
  User,
  WaterMeasurements,
  WaterParamKey,
  WaterReport,
} from './shared/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '12mb' }));

interface AuthedRequest extends Request {
  user?: User;
  token?: string;
}

function getBearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  const user = store.getUserByToken(token);
  if (!user || !token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = user;
  req.token = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    next();
  });
}

function cleanString(value: unknown, maxLen = 300): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function safeNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

// Allowlisted official Indian government domains for SSRF-safe scheduled link checks
const ALLOWED_SCHEME_HOSTS = new Set([
  'pmmsy.dof.gov.in',
  'nfdp.dof.gov.in',
  'dof.gov.in',
  'fidf.in',
  'www.fidf.in',
  'nfdb.gov.in',
  'www.nfdb.gov.in',
  'fisheries.ap.gov.in',
]);

async function checkOfficialSchemeUrl(rawUrl: string): Promise<{ ok: boolean; status: number | null }> {
  if (!rawUrl || !isValidHttpUrl(rawUrl)) return { ok: false, status: null };
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, status: null };
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_SCHEME_HOSTS.has(parsed.hostname.toLowerCase())) {
    return { ok: false, status: null };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    let resp = await fetch(parsed.toString(), {
      method: 'HEAD',
      redirect: 'manual',
      signal: controller.signal,
    });
    if (resp.status === 405 || resp.status === 501) {
      resp = await fetch(parsed.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
      });
    }
    const ok = resp.status >= 200 && resp.status < 400;
    return { ok, status: resp.status };
  } catch {
    return { ok: false, status: null };
  } finally {
    clearTimeout(timer);
  }
}

async function verifyOfficialSchemeLinks(): Promise<{ checked: number; lastVerifiedAt: string }> {
  const checkedAt = new Date().toISOString();
  let checked = 0;
  for (const scheme of store.schemes) {
    if (!scheme.officialUrl) continue;
    const result = await checkOfficialSchemeUrl(scheme.officialUrl);
    scheme.httpStatus = result.status;
    scheme.lastVerifiedAt = checkedAt;
    if (result.status !== null) {
      scheme.linkVerified = result.ok;
      scheme.status = result.ok ? 'active' : 'verify';
    }
    checked += 1;
  }
  store.lastSchemeCheckAt = checkedAt;
  return { checked, lastVerifiedAt: checkedAt };
}

// =========================================================================
// AUTH ROUTES (NO PUBLIC DEMO LOGIN)
// =========================================================================

app.get('/api/auth/admin-status', (_req, res) => {
  res.json({
    configured: store.isAdminConfigured(),
    envConfigured: store.isAdminEnvConfigured(),
  });
});

app.post('/api/auth/admin-setup', (req, res) => {
  const password = cleanString(req.body?.password, 128);
  if (password.length < 8) {
    res.status(400).json({ error: 'Admin password must be at least 8 characters long.' });
    return;
  }
  if (!store.claimInitialAdminPassword(password)) {
    res.status(409).json({ error: 'Admin access is already configured.' });
    return;
  }
  const adminUser = store.users.find((u) => u.role === 'admin')!;
  const token = store.createSession(adminUser);
  res.json({ token, user: store.sanitizeUser(adminUser) });
});

app.post('/api/auth/admin-login', (req, res) => {
  if (!store.isAdminConfigured()) {
    res.status(400).json({ error: 'Admin password is not configured yet. Please complete first-run setup.' });
    return;
  }
  const password = cleanString(req.body?.password, 128);
  if (!store.verifyAdminPasscode(password)) {
    res.status(401).json({ error: 'Invalid administrator password.' });
    return;
  }
  const adminUser = store.users.find((u) => u.role === 'admin')!;
  const token = store.createSession(adminUser);
  store.logActivity(adminUser.id, adminUser.name, 'admin', 'Admin sign-in', 'Opened protected admin dashboard.');
  res.json({ token, user: store.sanitizeUser(adminUser) });
});

app.post('/api/auth/register', (req, res) => {
  const name = cleanString(req.body?.name, 100);
  const mobile = cleanString(req.body?.mobile, 20).replace(/[^0-9]/g, '');
  const state = cleanString(req.body?.state, 80) || 'Andhra Pradesh';
  const district = cleanString(req.body?.district, 80);
  const locality = cleanString(req.body?.locality, 80);
  const password = cleanString(req.body?.password, 128);
  const preferredLanguage: Language = req.body?.preferredLanguage === 'en' ? 'en' : 'te';

  if (name.length < 2) {
    res.status(400).json({ error: 'Please enter a valid farmer name.', code: 'INVALID_NAME' });
    return;
  }
  if (mobile.length < 10) {
    res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.', code: 'INVALID_MOBILE' });
    return;
  }
  if (!district) {
    res.status(400).json({ error: 'Please select or enter your district.', code: 'INVALID_DISTRICT' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Please choose a password of at least 6 characters.', code: 'INVALID_PASSWORD' });
    return;
  }
  if (store.users.some((u) => u.role === 'farmer' && u.mobile === mobile)) {
    res.status(409).json({ error: 'A farmer account with this mobile number already exists.', code: 'DUPLICATE_MOBILE' });
    return;
  }

  const location = [locality, district, state].filter(Boolean).join(', ');
  const { hash, salt } = hashPassword(password);
  const newUser = {
    id: generateId('usr'),
    name,
    mobile,
    state,
    district,
    locality,
    location,
    preferredLanguage,
    role: 'farmer' as const, // Never allow public admin self-registration
    passwordHash: hash,
    passwordSalt: salt,
    createdAt: new Date().toISOString(),
  };

  store.users.push(newUser);
  const token = store.createSession(newUser);
  store.logActivity(newUser.id, newUser.name, 'farmer', 'Farmer registered', location);
  res.status(201).json({ token, user: store.sanitizeUser(newUser) });
});

app.post('/api/auth/login', (req, res) => {
  const mobile = cleanString(req.body?.mobile, 20).replace(/[^0-9]/g, '');
  const password = cleanString(req.body?.password, 128);

  const user = store.users.find((u) => u.role === 'farmer' && u.mobile === mobile);
  if (!user || !user.passwordHash || !user.passwordSalt) {
    res.status(401).json({ error: 'Invalid mobile number or password.', code: 'INVALID_CREDENTIALS' });
    return;
  }
  if (!verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid mobile number or password.', code: 'INVALID_CREDENTIALS' });
    return;
  }

  const token = store.createSession(user);
  store.logActivity(user.id, user.name, 'farmer', 'Farmer sign-in', 'Signed in via mobile number.');
  res.json({ token, user: store.sanitizeUser(user) });
});

app.post('/api/auth/logout', (req: AuthedRequest, res) => {
  const token = getBearerToken(req);
  if (token) store.revokeSession(token);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ user: req.user });
});

app.patch('/api/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = store.users.find((u) => u.id === req.user!.id);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (req.body?.name) user.name = cleanString(req.body.name, 100);
  if (req.body?.state) user.state = cleanString(req.body.state, 80);
  if (req.body?.district) user.district = cleanString(req.body.district, 80);
  if (req.body?.locality !== undefined) user.locality = cleanString(req.body.locality, 80);
  user.location = [user.locality, user.district, user.state].filter(Boolean).join(', ');
  if (req.body?.preferredLanguage === 'en' || req.body?.preferredLanguage === 'te') {
    user.preferredLanguage = req.body.preferredLanguage;
  }
  res.json({ user: store.sanitizeUser(user) });
});

// =========================================================================
// BOOTSTRAP DATA
// =========================================================================

app.get('/api/data/bootstrap', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const isAdmin = user.role === 'admin';

  res.json({
    user,
    ponds: isAdmin ? store.ponds : store.ponds.filter((p) => p.farmerId === user.id),
    reports: isAdmin ? store.reports : store.reports.filter((r) => r.farmerId === user.id),
    analyses: isAdmin ? store.analyses : store.analyses.filter((a) => a.farmerId === user.id),
    dailyLogs: isAdmin ? store.dailyLogs : store.dailyLogs.filter((l) => l.farmerId === user.id),
    labs: store.labs,
    experts: store.experts,
    marketPrices: store.marketPrices,
    schemes: store.schemes,
    references: store.references,
    calendarTasks: isAdmin ? store.calendarTasks : store.calendarTasks.filter((t) => t.farmerId === user.id),
    ...(isAdmin
      ? {
          adminData: {
            farmers: store.users.filter((u) => u.role === 'farmer').map((u) => store.sanitizeUser(u)),
            aiErrors: store.aiErrors,
            activityLogs: store.activityLogs,
          },
        }
      : {}),
    serverCapabilities: {
      geminiConfigured: isGeminiConfigured(),
      marketApiConfigured: Boolean(process.env.DATA_GOV_IN_API_KEY?.trim()),
      mongoConfigured: Boolean(process.env.MONGO_URI?.trim()),
      adminSetupNeeded: !store.isAdminConfigured(),
      lastSchemeCheckAt: store.lastSchemeCheckAt,
    },
  });
});

// =========================================================================
// PONDS CRUD (Ownership Verified)
// =========================================================================

app.post('/api/ponds', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const name = cleanString(req.body?.name, 80);
  const areaAcres = safeNumber(req.body?.areaAcres);
  const species = req.body?.species;
  const variety = cleanString(req.body?.variety, 80);
  const stockingDate = cleanString(req.body?.stockingDate, 20);
  const initialStockingQty = safeNumber(req.body?.initialStockingQty);
  const farmingStage = cleanString(req.body?.farmingStage, 40) as Pond['farmingStage'];

  if (!name || !areaAcres || areaAcres <= 0) {
    res.status(400).json({ error: 'Please provide a valid pond name and area in acres.' });
    return;
  }
  if (species !== 'fish' && species !== 'shrimp') {
    res.status(400).json({
      error: 'Please choose either Fish or Shrimp for each pond record.',
    });
    return;
  }

  const now = new Date().toISOString();
  const pond: Pond = {
    id: generateId('pond'),
    farmerId: user.id,
    name,
    areaAcres,
    species: species as SpeciesType,
    variety: variety || (species === 'shrimp' ? 'Vannamei (Litopenaeus vannamei)' : 'Rohu (Labeo rohita)'),
    stockingDate: stockingDate || now.slice(0, 10),
    initialStockingQty: initialStockingQty && initialStockingQty >= 0 ? Math.round(initialStockingQty) : 0,
    farmingStage: farmingStage || 'grow_out',
    notes: cleanString(req.body?.notes, 300),
    createdAt: now,
    updatedAt: now,
  };

  store.ponds.unshift(pond);
  store.logActivity(user.id, user.name, user.role, 'Pond created', `${pond.name} (${pond.species})`);
  res.status(201).json({ pond });
});

app.put('/api/ponds/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const pond = store.ponds.find((p) => p.id === req.params.id);
  if (!pond) {
    res.status(404).json({ error: 'Pond not found.' });
    return;
  }
  if (pond.farmerId !== user.id && user.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }

  if (req.body?.species && req.body.species !== 'fish' && req.body.species !== 'shrimp') {
    res.status(400).json({ error: 'Species must be fish or shrimp.' });
    return;
  }
  if (req.body?.name) pond.name = cleanString(req.body.name, 80);
  const area = safeNumber(req.body?.areaAcres);
  if (area && area > 0) pond.areaAcres = area;
  if (req.body?.species) pond.species = req.body.species;
  if (req.body?.variety !== undefined) pond.variety = cleanString(req.body.variety, 80);
  if (req.body?.stockingDate) pond.stockingDate = cleanString(req.body.stockingDate, 20);
  const qty = safeNumber(req.body?.initialStockingQty);
  if (qty !== null && qty >= 0) pond.initialStockingQty = Math.round(qty);
  if (req.body?.farmingStage) pond.farmingStage = cleanString(req.body.farmingStage, 40) as Pond['farmingStage'];
  if (req.body?.notes !== undefined) pond.notes = cleanString(req.body.notes, 300);
  pond.updatedAt = new Date().toISOString();

  res.json({ pond });
});

app.delete('/api/ponds/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const idx = store.ponds.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Pond not found.' });
    return;
  }
  if (store.ponds[idx].farmerId !== user.id && user.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden.' });
    return;
  }
  store.ponds.splice(idx, 1);
  res.json({ ok: true });
});

// =========================================================================
// WATER REPORT EXTRACTION (GEMINI VISION) & SAVE
// =========================================================================

app.post('/api/reports/extract', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const base64Data = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
    const mimeType = cleanString(req.body?.mimeType, 60);
    const fileName = cleanString(req.body?.fileName, 120) || 'report';

    const allowed = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
    if (!allowed.includes(mimeType)) {
      res.status(400).json({ error: 'Unsupported file format. Please upload PDF, JPG, JPEG, or PNG.' });
      return;
    }
    if (!base64Data || base64Data.length > 11_000_000) {
      res.status(400).json({ error: 'File is empty or exceeds the 8 MB limit.' });
      return;
    }

    const normalizedMime = mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;

    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'Report extraction AI service is not configured on this server. Please enter values manually.',
        code: 'GEMINI_NOT_CONFIGURED',
      });
      return;
    }

    const extracted = await extractWaterReportWithGemini({
      base64Data,
      mimeType: normalizedMime,
      fileName,
    });

    res.json({ extracted, extractionMethod: 'gemini_vision' });
  } catch (err) {
    console.error('Report extraction error:', err);
    res.status(502).json({
      error: 'Could not read this file automatically. Please upload a clearer photo/PDF or enter measurements manually.',
      code: 'EXTRACTION_FAILED',
    });
  }
});

app.post('/api/reports', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const pondId = cleanString(req.body?.pondId, 60);
  const pond = store.ponds.find((p) => p.id === pondId);
  if (!pond || (pond.farmerId !== user.id && user.role !== 'admin')) {
    res.status(404).json({ error: 'Please select one of your saved ponds.' });
    return;
  }
  if (req.body?.confirmed !== true) {
    res.status(400).json({ error: 'Please review and confirm measurements before saving.' });
    return;
  }

  const rawMeas = req.body?.measurements || {};
  const validated = {} as WaterMeasurements;
  for (const key of WATER_PARAMS) {
    const item = rawMeas[key] || {};
    const num = safeNumber(item.value);
    const unit = normalizeUnit(cleanString(item.unit, 20), key);
    if (key === 'ph' && num !== null && (num < 0 || num > 14)) {
      res.status(400).json({ error: 'pH must be between 0 and 14.' });
      return;
    }
    if (num !== null && num < 0) {
      res.status(400).json({ error: `Invalid negative value for ${key}.` });
      return;
    }
    validated[key] = {
      value: num,
      unit: unit || (key === 'salinity' ? 'ppt' : key === 'temperature' ? '°C' : key === 'ph' ? 'pH' : 'mg/L'),
      confidence: num === null ? 'missing' : item.confidence || 'high',
    };
  }

  const extractionMethod: WaterReport['extractionMethod'] =
    req.body?.extractionMethod === 'gemini_vision'
      ? 'gemini_vision'
      : req.body?.extractionMethod === 'voice_confirmed'
        ? 'voice_confirmed'
        : 'manual_entry';

  const report: WaterReport = {
    id: generateId('rep'),
    farmerId: user.id,
    pondId: pond.id,
    testingDate: cleanString(req.body?.testingDate, 20) || new Date().toISOString().slice(0, 10),
    reportRef: cleanString(req.body?.reportRef, 60) || `WR-${Date.now().toString().slice(-5)}`,
    labName: cleanString(req.body?.labName, 120) || 'Farmer Confirmed Entry',
    sourceFileName: cleanString(req.body?.sourceFileName, 120) || undefined,
    extractionMethod,
    confirmed: true,
    measurements: validated,
    createdAt: new Date().toISOString(),
  };

  store.reports.unshift(report);
  store.logActivity(user.id, user.name, user.role, 'Water report confirmed', `${pond.name} — ${report.reportRef}`);
  res.status(201).json({ report });
});

// =========================================================================
// SPECIES-SPECIFIC WATER QUALITY ANALYSIS
// =========================================================================

app.post('/api/analysis', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const reportId = cleanString(req.body?.reportId, 60);
  const language: Language = req.body?.language === 'te' ? 'te' : 'en';

  const report = store.reports.find((r) => r.id === reportId);
  if (!report || (report.farmerId !== user.id && user.role !== 'admin')) {
    res.status(404).json({ error: 'Water report not found.' });
    return;
  }
  const pond = store.ponds.find((p) => p.id === report.pondId);
  if (!pond) {
    res.status(404).json({ error: 'Associated pond not found.' });
    return;
  }

  const fallbackAnalysis = store.buildDeterministicAnalysis(user.id, pond, report, language);
  const speciesReferences = store.references.filter((r) => r.species === pond.species);
  const recentLogs = store.dailyLogs.filter((l) => l.pondId === pond.id);

  if (isGeminiConfigured()) {
    try {
      const aiResult = await analyzeWaterQualityWithGemini({
        pond,
        report,
        comparisons: fallbackAnalysis.comparisons,
        speciesReferences,
        recentLogs,
        language,
      });

      const analysis = {
        ...fallbackAnalysis,
        ...aiResult,
        expertEscalation: {
          recommended: fallbackAnalysis.expertEscalation.recommended || aiResult.expertEscalation.recommended,
          urgency:
            fallbackAnalysis.expertEscalation.urgency === 'urgent'
              ? 'urgent'
              : aiResult.expertEscalation.urgency,
          reason: aiResult.expertEscalation.reason || fallbackAnalysis.expertEscalation.reason,
        },
        aiEngine: 'gemini' as const,
      };
      store.analyses.unshift(analysis);
      store.logActivity(user.id, user.name, user.role, 'Water analysis generated', `${pond.name} (${pond.species})`);
      res.json({ analysis });
      return;
    } catch (err) {
      console.error('Gemini analysis fallback triggered:', err);
      store.analyses.unshift(fallbackAnalysis);
      res.json({
        analysis: fallbackAnalysis,
        warning: language === 'te'
          ? 'AI వివరణ సేవలో తాత్కాలిక సమస్య ఉంది; ధృవీకరించిన ప్రమాణ తనిఖీ చూపించబడుతోంది.'
          : 'AI explanation service had a temporary issue; showing reference-range evaluation.',
      });
      return;
    }
  }

  store.analyses.unshift(fallbackAnalysis);
  res.json({
    analysis: fallbackAnalysis,
    warning: language === 'te'
      ? 'AI సేవ ఇంకా కాన్ఫిగర్ చేయబడలేదు; ప్రమాణ పరిధుల తనిఖీ చూపించబడుతోంది.'
      : 'Live AI service is not configured on this server; showing reference-range evaluation.',
  });
});

// =========================================================================
// DAILY POND ACTIVITY RECORDS
// =========================================================================

app.post('/api/daily-logs', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const pondId = cleanString(req.body?.pondId, 60);
  const pond = store.ponds.find((p) => p.id === pondId);
  if (!pond || (pond.farmerId !== user.id && user.role !== 'admin')) {
    res.status(404).json({ error: 'Please select one of your ponds.' });
    return;
  }

  const feedQuantityKg = safeNumber(req.body?.feedQuantityKg);
  const feedingFrequency = safeNumber(req.body?.feedingFrequency);
  const mortalityCount = safeNumber(req.body?.mortalityCount);
  const avgBodyWeightGrams = safeNumber(req.body?.avgBodyWeightGrams);
  const aeratorHours = safeNumber(req.body?.aeratorHours);
  const waterExchangePct = safeNumber(req.body?.waterExchangePct);

  if (feedQuantityKg === null || feedQuantityKg < 0) {
    res.status(400).json({ error: 'Please enter a valid feed quantity (kg).' });
    return;
  }
  if (feedingFrequency === null || feedingFrequency < 0 || feedingFrequency > 24) {
    res.status(400).json({ error: 'Please enter a valid feeding frequency.' });
    return;
  }
  if (mortalityCount === null || mortalityCount < 0) {
    res.status(400).json({ error: 'Please enter a valid mortality count.' });
    return;
  }
  if (aeratorHours === null || aeratorHours < 0 || aeratorHours > 24) {
    res.status(400).json({ error: 'Aerator hours must be between 0 and 24.' });
    return;
  }
  if (waterExchangePct === null || waterExchangePct < 0 || waterExchangePct > 100) {
    res.status(400).json({ error: 'Water exchange must be between 0% and 100%.' });
    return;
  }

  const log: DailyLog = {
    id: generateId('log'),
    farmerId: user.id,
    pondId: pond.id,
    date: cleanString(req.body?.date, 20) || new Date().toISOString().slice(0, 10),
    feedQuantityKg,
    feedingFrequency: Math.round(feedingFrequency),
    feedingResponse: (['good', 'moderate', 'poor', 'none'].includes(req.body?.feedingResponse)
      ? req.body.feedingResponse
      : 'good') as DailyLog['feedingResponse'],
    mortalityCount: Math.round(mortalityCount),
    waterAppearance: (['clear', 'light_green', 'dark_green', 'brownish', 'cloudy', 'foamy', 'foul_smell'].includes(
      req.body?.waterAppearance
    )
      ? req.body.waterAppearance
      : 'light_green') as DailyLog['waterAppearance'],
    avgBodyWeightGrams: avgBodyWeightGrams !== null && avgBodyWeightGrams >= 0 ? avgBodyWeightGrams : null,
    aeratorHours,
    waterExchangePct,
    observations: cleanString(req.body?.observations, 500),
    entryMethod: req.body?.entryMethod === 'voice_confirmed' ? 'voice_confirmed' : 'manual',
    createdAt: new Date().toISOString(),
  };

  store.dailyLogs.unshift(log);
  store.logActivity(user.id, user.name, user.role, 'Daily activity saved', `${pond.name} — ${log.date}`);
  res.status(201).json({ log });
});

app.post('/api/voice/parse-daily-log', requireAuth, async (req: AuthedRequest, res) => {
  const transcript = cleanString(req.body?.transcript, 600);
  const language: Language = req.body?.language === 'te' ? 'te' : 'en';
  const pondSpecies = req.body?.pondSpecies === 'fish' ? 'fish' : 'shrimp';

  if (!transcript) {
    res.status(400).json({ error: 'No spoken text received.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({
      error: language === 'te'
        ? 'వాయిస్ విశ్లేషణ సేవ ఇంకా కాన్ఫిగర్ చేయబడలేదు. దయచేసి చేతితో నమోదు చేయండి.'
        : 'Voice parsing AI is not configured on this server. Please enter values manually.',
    });
    return;
  }

  try {
    const suggested = await parseDailyLogVoiceWithGemini({ transcript, language, pondSpecies });
    res.json({ suggested });
  } catch (err) {
    console.error('Voice parse error:', err);
    res.status(502).json({
      error: language === 'te'
        ? 'మాటల నుండి వివరాలు తీసుకోవడంలో సమస్య వచ్చింది. దయచేసి చేతితో నమోదు చేయండి.'
        : 'Could not extract daily record values from speech. Please enter manually.',
    });
  }
});

app.post('/api/voice/parse-water-report', requireAuth, async (req: AuthedRequest, res) => {
  const transcript = cleanString(req.body?.transcript, 900);
  const language: Language = req.body?.language === 'te' ? 'te' : 'en';
  const pondSpecies: SpeciesType = req.body?.pondSpecies === 'fish' ? 'fish' : 'shrimp';

  if (!transcript) {
    res.status(400).json({ error: language === 'te' ? 'మాట్లాడిన టెక్స్ట్ అందలేదు.' : 'No spoken text received.' });
    return;
  }
  if (!isGeminiConfigured()) {
    res.status(503).json({
      error: language === 'te'
        ? 'వాయిస్ విశ్లేషణ AI సేవ ఇంకా కాన్ఫిగర్ చేయబడలేదు. దయచేసి చేతితో విలువలు నమోదు చేయండి.'
        : 'Voice extraction AI service is not configured on this server. Please enter values manually.',
    });
    return;
  }

  try {
    const extracted = await parseWaterReportVoiceWithGemini({ transcript, language, pondSpecies });
    res.json({ extracted, transcript, extractionMethod: 'voice_confirmed' });
  } catch (err) {
    console.error('Water report voice parse error:', err);
    res.status(502).json({
      error: language === 'te'
        ? 'మాటల నుండి నీటి పరీక్ష విలువలు తీసుకోవడంలో సమస్య వచ్చింది. దయచేసి చేతితో నమోదు చేయండి.'
        : 'Could not extract water test values from speech. Please enter manually.',
    });
  }
});

// =========================================================================
// BILINGUAL ASSISTANT CHAT
// =========================================================================

app.post('/api/assistant/chat', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const question = cleanString(req.body?.question, 800);
  const language: Language = req.body?.language === 'te' ? 'te' : 'en';
  const pondId = cleanString(req.body?.pondId, 60);
  const history = Array.isArray(req.body?.history)
    ? req.body.history.slice(-6).map((m: { role?: string; text?: string }) => ({
        role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
        text: cleanString(m.text, 500),
      }))
    : [];

  if (!question) {
    res.status(400).json({ error: 'Please enter a question.' });
    return;
  }

  const pond = store.ponds.find((p) => p.id === pondId && p.farmerId === user.id) || null;
  const latestReport = pond
    ? store.reports.find((r) => r.pondId === pond.id && r.confirmed) || null
    : null;
  const latestLogs = pond ? store.dailyLogs.filter((l) => l.pondId === pond.id).slice(0, 3) : [];
  const speciesReferences = pond ? store.references.filter((r) => r.species === pond.species) : [];

  if (!isGeminiConfigured()) {
    const reply =
      language === 'te'
        ? 'లైవ్ AI సేవ ఇంకా సర్వర్‌లో కాన్ఫిగర్ చేయబడలేదు. దయచేసి మీ చెరువు నివేదికను "నీటి పరీక్ష నివేదికలు" పేజీలో సరిచూసుకోండి లేదా సమీప జలపరీక్ష ల్యాబ్ / అర్హతగల మత్స్య అధికారిని సంప్రదించండి.'
        : 'Live AI chat is not configured on this server yet. Please review your validated pond report in Water Reports or contact a nearby testing laboratory or qualified fisheries specialist.';
    res.json({ reply, suggestExpert: true, engine: 'fallback' });
    return;
  }

  try {
    const result = await chatWithAssistantGemini({
      question,
      language,
      farmerName: user.name,
      pond,
      latestReport,
      latestLogs,
      speciesReferences,
      history,
    });
    res.json({ ...result, engine: 'gemini' });
  } catch (err) {
    console.error('Assistant chat error:', err);
    res.status(502).json({
      error: language === 'te'
        ? 'సమాధానం పొందడంలో సమస్య వచ్చింది. దయచేసి మళ్లీ ప్రయత్నించండి.'
        : 'Unable to get a response right now. Please try again shortly.',
    });
  }
});

// =========================================================================
// AI ERROR REPORTS & CALENDAR
// =========================================================================

app.post('/api/ai-errors', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const description = cleanString(req.body?.description, 600);
  if (description.length < 5) {
    res.status(400).json({ error: 'Please describe what looked incorrect or unclear.' });
    return;
  }
  const report = {
    id: generateId('err'),
    farmerId: user.id,
    farmerName: user.name,
    pondId: cleanString(req.body?.pondId, 60) || undefined,
    analysisId: cleanString(req.body?.analysisId, 60) || undefined,
    contextType: (['water_analysis', 'report_extraction', 'assistant_chat'].includes(req.body?.contextType)
      ? req.body.contextType
      : 'water_analysis') as 'water_analysis' | 'report_extraction' | 'assistant_chat',
    description,
    status: 'open' as const,
    createdAt: new Date().toISOString(),
  };
  store.aiErrors.unshift(report);
  store.logActivity(user.id, user.name, user.role, 'AI error reported', report.contextType);
  res.status(201).json({ report });
});

app.post('/api/calendar', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const title = cleanString(req.body?.title, 160);
  const pondId = cleanString(req.body?.pondId, 60);
  const dueDate = cleanString(req.body?.dueDate, 20) || new Date().toISOString().slice(0, 10);
  if (!title) {
    res.status(400).json({ error: 'Please enter a reminder title.' });
    return;
  }
  const task = {
    id: generateId('cal'),
    farmerId: user.id,
    pondId,
    title,
    type: (['water_test', 'daily_log', 'follow_up', 'growth_check', 'general'].includes(req.body?.type)
      ? req.body.type
      : 'general') as 'water_test' | 'daily_log' | 'follow_up' | 'growth_check' | 'general',
    dueDate,
    completed: false,
    notes: cleanString(req.body?.notes, 250),
    createdAt: new Date().toISOString(),
  };
  store.calendarTasks.unshift(task);
  res.status(201).json({ task });
});

app.patch('/api/calendar/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.user!;
  const task = store.calendarTasks.find((t) => t.id === req.params.id);
  if (!task || (task.farmerId !== user.id && user.role !== 'admin')) {
    res.status(404).json({ error: 'Task not found.' });
    return;
  }
  if (typeof req.body?.completed === 'boolean') task.completed = req.body.completed;
  res.json({ task });
});

// =========================================================================
// MARKET DATA REFRESH STATUS (HONEST — NO INVENTED LIVE PRICES)
// =========================================================================

app.post('/api/markets/refresh', requireAuth, async (req: AuthedRequest, res) => {
  const language: Language = req.body?.language === 'te' ? 'te' : 'en';
  const apiKey = process.env.DATA_GOV_IN_API_KEY?.trim();
  if (!apiKey) {
    res.json({
      configured: false,
      prices: store.marketPrices,
      checkedAt: new Date().toISOString(),
      message:
        language === 'te'
          ? 'లైవ్ భారత మార్కెట్ ధరల API (DATA_GOV_IN_API_KEY) ఇంకా సర్వర్‌లో కాన్ఫిగర్ చేయబడలేదు. అంచనా లేదా కల్పిత ధరలు చూపించబడవు.'
          : 'Live India market price API (DATA_GOV_IN_API_KEY) is not configured on this server. No estimated or fabricated prices are displayed.',
    });
    return;
  }
  res.json({
    configured: true,
    prices: store.marketPrices,
    checkedAt: new Date().toISOString(),
    message:
      language === 'te'
        ? 'ప్రస్తుతం అందుబాటులో ఉన్న ధృవీకరించిన మార్కెట్ నమోదులను చూపిస్తున్నాము.'
        : 'Showing currently verified market entries.',
  });
});

// =========================================================================
// PROTECTED ADMIN ROUTES (STRICTLY ROLE-ENFORCED)
// =========================================================================

app.post('/api/admin/labs', requireAdmin, (req: AuthedRequest, res) => {
  const lab = {
    id: generateId('lab'),
    name: cleanString(req.body?.name, 140),
    state: cleanString(req.body?.state, 80) || 'Andhra Pradesh',
    district: cleanString(req.body?.district, 80),
    locality: cleanString(req.body?.locality, 80),
    address: cleanString(req.body?.address, 200),
    phone: cleanString(req.body?.phone, 30),
    services: Array.isArray(req.body?.services)
      ? req.body.services.map((s: unknown) => cleanString(s, 40)).filter(Boolean)
      : cleanString(req.body?.services, 250)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    onSiteTestingVerified: Boolean(req.body?.onSiteTestingVerified),
    verified: Boolean(req.body?.verified),
    lat: safeNumber(req.body?.lat),
    lng: safeNumber(req.body?.lng),
    timings: cleanString(req.body?.timings, 80) || '',
    isDemo: Boolean(req.body?.isDemo),
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  if (!lab.name || !lab.phone || !lab.district) {
    res.status(400).json({ error: 'Laboratory name, district, and phone number are required.' });
    return;
  }
  store.labs.unshift(lab);
  store.logActivity(req.user!.id, req.user!.name, 'admin', 'Lab added', lab.name);
  res.status(201).json({ lab });
});

app.put('/api/admin/labs/:id', requireAdmin, (req: AuthedRequest, res) => {
  const lab = store.labs.find((l) => l.id === req.params.id);
  if (!lab) {
    res.status(404).json({ error: 'Lab not found.' });
    return;
  }
  if (req.body?.name) lab.name = cleanString(req.body.name, 140);
  if (req.body?.state) lab.state = cleanString(req.body.state, 80);
  if (req.body?.district) lab.district = cleanString(req.body.district, 80);
  if (req.body?.locality !== undefined) lab.locality = cleanString(req.body.locality, 80);
  if (req.body?.address !== undefined) lab.address = cleanString(req.body.address, 200);
  if (req.body?.phone) lab.phone = cleanString(req.body.phone, 30);
  if (req.body?.timings !== undefined) lab.timings = cleanString(req.body.timings, 80);
  if (typeof req.body?.verified === 'boolean') lab.verified = req.body.verified;
  if (typeof req.body?.onSiteTestingVerified === 'boolean') {
    lab.onSiteTestingVerified = req.body.onSiteTestingVerified;
  }
  if (typeof req.body?.isDemo === 'boolean') lab.isDemo = req.body.isDemo;
  if (req.body?.lat !== undefined) lab.lat = safeNumber(req.body.lat);
  if (req.body?.lng !== undefined) lab.lng = safeNumber(req.body.lng);
  lab.updatedAt = new Date().toISOString().slice(0, 10);
  store.logActivity(req.user!.id, req.user!.name, 'admin', 'Lab updated', lab.name);
  res.json({ lab });
});

app.delete('/api/admin/labs/:id', requireAdmin, (req: AuthedRequest, res) => {
  const idx = store.labs.findIndex((l) => l.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Lab not found.' });
    return;
  }
  store.labs.splice(idx, 1);
  res.json({ ok: true });
});



app.put('/api/admin/references/:species/:parameter', requireAdmin, (req: AuthedRequest, res) => {
  const species = req.params.species as SpeciesType;
  const parameter = req.params.parameter as WaterParamKey;
  const ref = store.references.find((r) => r.species === species && r.parameter === parameter);
  if (!ref) {
    res.status(404).json({ error: 'Reference entry not found.' });
    return;
  }
  const minSafe = safeNumber(req.body?.minSafe);
  const maxSafe = safeNumber(req.body?.maxSafe);
  const minCaution = safeNumber(req.body?.minCaution);
  const maxCaution = safeNumber(req.body?.maxCaution);
  if (minSafe === null || maxSafe === null || minSafe > maxSafe) {
    res.status(400).json({ error: 'Invalid safe min/max range.' });
    return;
  }
  ref.minSafe = minSafe;
  ref.maxSafe = maxSafe;
  if (minCaution !== null) ref.minCaution = minCaution;
  if (maxCaution !== null) ref.maxCaution = maxCaution;
  if (req.body?.source) ref.source = cleanString(req.body.source, 200);
  if (req.body?.approvedBy) ref.approvedBy = cleanString(req.body.approvedBy, 100);
  ref.isDemo = Boolean(req.body?.isDemo);
  ref.updatedAt = new Date().toISOString().slice(0, 10);
  store.logActivity(
    req.user!.id,
    req.user!.name,
    'admin',
    'Reference updated',
    `${species} / ${parameter}: ${ref.minSafe}–${ref.maxSafe} ${ref.expectedUnit}`
  );
  res.json({ reference: ref });
});

app.post('/api/admin/market-prices', requireAdmin, (req: AuthedRequest, res) => {
  const pricePerKg = safeNumber(req.body?.pricePerKg);
  if (pricePerKg === null || pricePerKg <= 0) {
    res.status(400).json({ error: 'Please enter a valid price per kg.' });
    return;
  }
  const dataStatus: MarketPrice['dataStatus'] = ['live', 'historical', 'sample', 'manual'].includes(req.body?.dataStatus)
    ? req.body.dataStatus
    : 'manual';
  const entry: MarketPrice = {
    id: generateId('mkt'),
    species: (req.body?.species === 'fish' ? 'fish' : 'shrimp') as SpeciesType,
    variety: cleanString(req.body?.variety, 60),
    sizeGrade: cleanString(req.body?.sizeGrade, 60),
    marketName: cleanString(req.body?.marketName, 100),
    state: cleanString(req.body?.state, 80) || 'Andhra Pradesh',
    district: cleanString(req.body?.district, 80),
    pricePerKg,
    source: cleanString(req.body?.source, 160) || 'Admin Entry',
    dataStatus,
    lastUpdated: new Date().toISOString(),
    isDemo: Boolean(req.body?.isDemo),
  };
  store.marketPrices.unshift(entry);
  store.logActivity(req.user!.id, req.user!.name, 'admin', 'Market price added', `${entry.marketName} — ₹${entry.pricePerKg}/kg`);
  res.status(201).json({ price: entry });
});

app.delete('/api/admin/market-prices/:id', requireAdmin, (req: AuthedRequest, res) => {
  const idx = store.marketPrices.findIndex((m) => m.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Market price not found.' });
    return;
  }
  store.marketPrices.splice(idx, 1);
  res.json({ ok: true });
});

app.post('/api/admin/schemes', requireAdmin, (req: AuthedRequest, res) => {
  const officialUrl = cleanString(req.body?.officialUrl, 300);
  const applicationPortalUrl = cleanString(req.body?.applicationPortalUrl, 300);
  if (officialUrl && !isValidHttpUrl(officialUrl)) {
    res.status(400).json({ error: 'Please provide a valid http(s) official link.' });
    return;
  }
  if (applicationPortalUrl && !isValidHttpUrl(applicationPortalUrl)) {
    res.status(400).json({ error: 'Please provide a valid http(s) application portal link.' });
    return;
  }
  const status: GovScheme['status'] = ['active', 'inactive', 'verify'].includes(req.body?.status)
    ? req.body.status
    : 'verify';
  const titleEn = cleanString(req.body?.titleEn, 160);
  const summaryEn = cleanString(req.body?.summaryEn, 500);
  const eligibilityEn = cleanString(req.body?.eligibilityEn, 300);
  const departmentEn = cleanString(req.body?.departmentEn, 160) || cleanString(req.body?.authority, 160) || 'Verify officially';
  const benefitsEn = cleanString(req.body?.benefitsEn, 400);
  const applicationProcessEn = cleanString(req.body?.applicationProcessEn, 400);
  const scheme: GovScheme = {
    id: generateId('sch'),
    titleEn,
    titleTe: cleanString(req.body?.titleTe, 160) || titleEn,
    departmentEn,
    departmentTe: cleanString(req.body?.departmentTe, 160) || departmentEn,
    summaryEn,
    summaryTe: cleanString(req.body?.summaryTe, 500) || summaryEn,
    eligibilityEn,
    eligibilityTe: cleanString(req.body?.eligibilityTe, 300) || eligibilityEn,
    benefitsEn,
    benefitsTe: cleanString(req.body?.benefitsTe, 400) || benefitsEn,
    applicationProcessEn,
    applicationProcessTe: cleanString(req.body?.applicationProcessTe, 400) || applicationProcessEn,
    officialUrl,
    applicationPortalUrl: applicationPortalUrl || undefined,
    contactInfo: cleanString(req.body?.contactInfo, 200) || undefined,
    source: cleanString(req.body?.source, 160) || 'Admin Entry',
    authority: cleanString(req.body?.authority, 160) || departmentEn,
    status,
    linkVerified: Boolean(req.body?.linkVerified),
    lastVerifiedAt: req.body?.lastVerifiedAt ? cleanString(req.body.lastVerifiedAt, 40) : undefined,
    lastUpdated: new Date().toISOString().slice(0, 10),
    isDemo: Boolean(req.body?.isDemo),
  };
  if (!scheme.titleEn) {
    res.status(400).json({ error: 'Scheme title is required.' });
    return;
  }
  store.schemes.unshift(scheme);
  store.logActivity(req.user!.id, req.user!.name, 'admin', 'Scheme added', scheme.titleEn);
  res.status(201).json({ scheme });
});

app.post('/api/admin/schemes/verify', requireAdmin, async (req: AuthedRequest, res) => {
  const result = await verifyOfficialSchemeLinks();
  store.logActivity(req.user!.id, req.user!.name, 'admin', 'Scheme links verified', `${result.checked} official portals checked.`);
  res.json({ ...result, schemes: store.schemes });
});

app.delete('/api/admin/schemes/:id', requireAdmin, (req: AuthedRequest, res) => {
  const idx = store.schemes.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Scheme not found.' });
    return;
  }
  store.schemes.splice(idx, 1);
  res.json({ ok: true });
});

app.patch('/api/admin/ai-errors/:id', requireAdmin, (req: AuthedRequest, res) => {
  const errItem = store.aiErrors.find((e) => e.id === req.params.id);
  if (!errItem) {
    res.status(404).json({ error: 'AI error report not found.' });
    return;
  }
  if (['open', 'reviewed', 'resolved'].includes(req.body?.status)) {
    errItem.status = req.body.status;
  }
  if (req.body?.adminNotes !== undefined) {
    errItem.adminNotes = cleanString(req.body.adminNotes, 400);
  }
  store.logActivity(req.user!.id, req.user!.name, 'admin', 'AI error reviewed', `${errItem.id} -> ${errItem.status}`);
  res.json({ report: errItem });
});

// =========================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC SERVING
// =========================================================================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AquaFarm AI server listening on http://localhost:${PORT}`);
  });

  // Real backend scheduled check of allowlisted official scheme URLs (every 24h)
  const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;
  setInterval(() => {
    verifyOfficialSchemeLinks().catch((err) => console.error('Scheduled scheme verification failed:', err));
  }, TWENTY_FOUR_HOURS_MS).unref();
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
