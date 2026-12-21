import { GoogleGenAI } from '@google/genai';
import type {
  AnalysisResult,
  DailyLog,
  Language,
  ParameterComparison,
  Pond,
  ReferenceRange,
  WaterMeasurements,
  WaterReport,
} from '../shared/types.js';

const MODEL = 'gemini-helium';

function getClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

const SAFETY_SYSTEM_RULES = `
MANDATORY SAFETY RULES FOR AQUAFARM AI (SINGLE CENTRAL AGENT):
1. You are the single AquaFarm AI decision-support agent for both fish and shrimp farmers in India (especially Andhra Pradesh). Do NOT replace laboratories or qualified fisheries professionals.
2. NEVER invent, guess, or fabricate missing laboratory measurements, historical records, or market prices.
3. NEVER recommend chemical dosages, pesticide dosages, antibiotic dosages, or medication dosages.
4. NEVER mix fish and shrimp reference information. Determine whether the context is fish or shrimp from the selected pond/category and conversation, and use ONLY that species' reference data.
5. Clearly separate measured facts, possible explanations, possible risks, and practical follow-up steps.
6. Recommend contacting a qualified fisheries officer or local testing laboratory for sudden mortality, critical readings, uncertain data, or any treatment decision.
7. Write in simple, respectful, everyday language suitable for farmers. If Telugu ('te') is requested, EVERY sentence must be written in natural, simple Andhra Pradesh Telugu (only technical units/abbreviations like pH, DO, mg/L, ppt, °C remain as symbols). If English ('en') is requested, reply strictly in simple English.
8. Do NOT claim government authority or endorsement.
`.trim();

export async function extractWaterReportWithGemini(params: {
  base64Data: string;
  mimeType: string;
  fileName: string;
}): Promise<{
  testingDate: string | null;
  labName: string | null;
  reportRef: string | null;
  measurements: WaterMeasurements;
  extractionNotes: string;
}> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const inputType = params.mimeType === 'application/pdf' ? 'document' : 'image';

  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    system_instruction: `${SAFETY_SYSTEM_RULES}\nExtract only visibly printed water-quality lab values. If a value is missing, blurred, or unreadable, set value to null and confidence to "missing" or "low". Never guess or invent numbers.`,
    input: [
      {
        type: inputType,
        mime_type: params.mimeType,
        data: params.base64Data,
      },
      {
        type: 'text',
        text: `Extract pond water testing report fields from this file (${params.fileName}). Return JSON strictly matching the schema. Set missing values to null.`,
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          testingDate: { type: ['string', 'null'] },
          labName: { type: ['string', 'null'] },
          reportRef: { type: ['string', 'null'] },
          extractionNotes: { type: 'string' },
          measurements: {
            type: 'object',
            properties: {
              ph: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              dissolvedOxygen: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              ammonia: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              nitrite: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              alkalinity: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              salinity: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              temperature: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
            },
            required: ['ph', 'dissolvedOxygen', 'ammonia', 'nitrite', 'alkalinity', 'salinity', 'temperature'],
          },
        },
        required: ['testingDate', 'labName', 'reportRef', 'measurements', 'extractionNotes'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('EMPTY_EXTRACTION_RESPONSE');
  return JSON.parse(text);
}

export async function analyzeWaterQualityWithGemini(params: {
  pond: Pond;
  report: WaterReport;
  comparisons: ParameterComparison[];
  speciesReferences: ReferenceRange[];
  recentLogs: DailyLog[];
  language: Language;
}): Promise<Pick<
  AnalysisResult,
  'measuredSummary' | 'possibleExplanations' | 'possibleRisks' | 'suggestedNextSteps' | 'expertEscalation' | 'missingInfoQuestions'
>> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const langInstruction =
    params.language === 'te'
      ? 'Respond STRICTLY in natural, simple Andhra Pradesh Telugu (keep technical abbreviations like pH, DO, mg/L, ppt, °C clear).'
      : 'Respond STRICTLY in simple, clear, everyday English.';

  const promptPayload = {
    pond: {
      name: params.pond.name,
      species: params.pond.species,
      variety: params.pond.variety,
      areaAcres: params.pond.areaAcres,
      farmingStage: params.pond.farmingStage,
    },
    report: {
      testingDate: params.report.testingDate,
      labName: params.report.labName,
      reportRef: params.report.reportRef,
    },
    backendValidatedComparisons: params.comparisons,
    approvedSpeciesReferencesOnly: params.speciesReferences.map((r) => ({
      parameter: r.parameter,
      expectedUnit: r.expectedUnit,
      minSafe: r.minSafe,
      maxSafe: r.maxSafe,
      minCaution: r.minCaution,
      maxCaution: r.maxCaution,
      source: r.source,
    })),
    recentConfirmedDailyLogs: params.recentLogs.slice(0, 3).map((l) => ({
      date: l.date,
      feedQuantityKg: l.feedQuantityKg,
      feedingResponse: l.feedingResponse,
      mortalityCount: l.mortalityCount,
      waterAppearance: l.waterAppearance,
      aeratorHours: l.aeratorHours,
      observations: l.observations,
    })),
  };

  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    system_instruction: `${SAFETY_SYSTEM_RULES}\n${langInstruction}\nBase your explanations ONLY on backendValidatedComparisons and approvedSpeciesReferencesOnly. Do not alter numeric statuses.`,
    input: `Explain this validated ${params.pond.species} pond water report simply for the farmer:\n${JSON.stringify(promptPayload)}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          measuredSummary: { type: 'string' },
          possibleExplanations: { type: 'array', items: { type: 'string' } },
          possibleRisks: { type: 'array', items: { type: 'string' } },
          suggestedNextSteps: { type: 'array', items: { type: 'string' } },
          expertEscalation: {
            type: 'object',
            properties: {
              recommended: { type: 'boolean' },
              urgency: { type: 'string', enum: ['routine', 'soon', 'urgent'] },
              reason: { type: 'string' },
            },
            required: ['recommended', 'urgency', 'reason'],
          },
          missingInfoQuestions: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'measuredSummary',
          'possibleExplanations',
          'possibleRisks',
          'suggestedNextSteps',
          'expertEscalation',
          'missingInfoQuestions',
        ],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('EMPTY_ANALYSIS_RESPONSE');
  return JSON.parse(text);
}

export async function parseDailyLogVoiceWithGemini(params: {
  transcript: string;
  language: Language;
  pondSpecies: string;
}): Promise<{
  feedQuantityKg: number | null;
  feedingFrequency: number | null;
  feedingResponse: 'good' | 'moderate' | 'poor' | 'none' | null;
  mortalityCount: number | null;
  waterAppearance: 'clear' | 'light_green' | 'dark_green' | 'brownish' | 'cloudy' | 'foamy' | 'foul_smell' | null;
  avgBodyWeightGrams: number | null;
  aeratorHours: number | null;
  waterExchangePct: number | null;
  observations: string;
  uncertainFields: string[];
}> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    system_instruction: `${SAFETY_SYSTEM_RULES}\nExtract ONLY explicitly mentioned daily pond activity values from this farmer's spoken transcript (${params.language === 'te' ? 'Telugu' : 'English'}). Set anything not clearly stated to null and list uncertain fields. Never guess missing numbers.`,
    input: `Pond species: ${params.pondSpecies}. Transcript: "${params.transcript}"`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          feedQuantityKg: { type: ['number', 'null'] },
          feedingFrequency: { type: ['number', 'null'] },
          feedingResponse: { type: ['string', 'null'], enum: ['good', 'moderate', 'poor', 'none', null] },
          mortalityCount: { type: ['number', 'null'] },
          waterAppearance: {
            type: ['string', 'null'],
            enum: ['clear', 'light_green', 'dark_green', 'brownish', 'cloudy', 'foamy', 'foul_smell', null],
          },
          avgBodyWeightGrams: { type: ['number', 'null'] },
          aeratorHours: { type: ['number', 'null'] },
          waterExchangePct: { type: ['number', 'null'] },
          observations: { type: 'string' },
          uncertainFields: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'feedQuantityKg',
          'feedingFrequency',
          'feedingResponse',
          'mortalityCount',
          'waterAppearance',
          'avgBodyWeightGrams',
          'aeratorHours',
          'waterExchangePct',
          'observations',
          'uncertainFields',
        ],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('EMPTY_VOICE_PARSE_RESPONSE');
  return JSON.parse(text);
}

export async function parseWaterReportVoiceWithGemini(params: {
  transcript: string;
  language: Language;
  pondSpecies: string;
}): Promise<{
  testingDate: string | null;
  labName: string | null;
  measurements: WaterMeasurements;
  missingParameters: string[];
  notes: string;
}> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const langHint =
    params.language === 'te'
      ? 'Write the "notes" field strictly in simple Andhra Pradesh Telugu.'
      : 'Write the "notes" field in simple English.';

  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    system_instruction: `${SAFETY_SYSTEM_RULES}\nExtract ONLY explicitly spoken water-quality parameters from the farmer's transcript (${params.language === 'te' ? 'Telugu' : 'English'}). Supported parameters: pH, Dissolved Oxygen (DO, mg/L), Temperature (°C), Salinity (ppt), Ammonia (TAN, mg/L), Nitrite (mg/L), Alkalinity (mg/L). If a parameter is NOT clearly mentioned in the speech, you MUST set its value to null and confidence to "missing" and list it in missingParameters. NEVER guess or assume missing values. ${langHint}`,
    input: `Pond species: ${params.pondSpecies}. Farmer spoken transcript: "${params.transcript}"`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          testingDate: { type: ['string', 'null'] },
          labName: { type: ['string', 'null'] },
          missingParameters: { type: 'array', items: { type: 'string' } },
          notes: { type: 'string' },
          measurements: {
            type: 'object',
            properties: {
              ph: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              dissolvedOxygen: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              ammonia: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              nitrite: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              alkalinity: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              salinity: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
              temperature: {
                type: 'object',
                properties: {
                  value: { type: ['number', 'null'] },
                  unit: { type: 'string' },
                  confidence: { type: 'string', enum: ['high', 'medium', 'low', 'missing'] },
                },
                required: ['value', 'unit', 'confidence'],
              },
            },
            required: ['ph', 'dissolvedOxygen', 'ammonia', 'nitrite', 'alkalinity', 'salinity', 'temperature'],
          },
        },
        required: ['testingDate', 'labName', 'measurements', 'missingParameters', 'notes'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('EMPTY_WATER_VOICE_PARSE_RESPONSE');
  return JSON.parse(text);
}

export async function chatWithAssistantGemini(params: {
  question: string;
  language: Language;
  farmerName: string;
  pond: Pond | null;
  latestReport: WaterReport | null;
  latestLogs: DailyLog[];
  speciesReferences: ReferenceRange[];
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<{ reply: string; suggestExpert: boolean }> {
  const ai = getClient();
  if (!ai) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const langInstruction =
    params.language === 'te'
      ? 'Always reply in natural, simple, everyday Andhra Pradesh Telugu. Short clear sentences.'
      : 'Always reply in simple, everyday English. Short clear sentences.';

  const context = {
    farmerName: params.farmerName,
    selectedPond: params.pond
      ? {
          name: params.pond.name,
          species: params.pond.species,
          variety: params.pond.variety,
          farmingStage: params.pond.farmingStage,
          areaAcres: params.pond.areaAcres,
        }
      : null,
    latestConfirmedReport: params.latestReport
      ? {
          testingDate: params.latestReport.testingDate,
          labName: params.latestReport.labName,
          measurements: params.latestReport.measurements,
        }
      : null,
    approvedSpeciesReferencesOnly: params.pond
      ? params.speciesReferences.map((r) => ({
          parameter: r.parameter,
          expectedUnit: r.expectedUnit,
          minSafe: r.minSafe,
          maxSafe: r.maxSafe,
        }))
      : [],
    recentLogs: params.latestLogs.slice(0, 2).map((l) => ({
      date: l.date,
      feedQuantityKg: l.feedQuantityKg,
      feedingResponse: l.feedingResponse,
      mortalityCount: l.mortalityCount,
      waterAppearance: l.waterAppearance,
    })),
    recentConversation: params.history.slice(-6),
  };

  const interaction = await ai.interactions.create({
    model: MODEL,
    store: false,
    system_instruction: `${SAFETY_SYSTEM_RULES}\n${langInstruction}\nKeep answers concise (3–6 short sentences or brief bullet points). Do not give chemical, pesticide, or antibiotic dosages.`,
    input: `Context:\n${JSON.stringify(context)}\n\nFarmer question: ${params.question}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          suggestExpert: { type: 'boolean' },
        },
        required: ['reply', 'suggestExpert'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) throw new Error('EMPTY_CHAT_RESPONSE');
  return JSON.parse(text);
}
