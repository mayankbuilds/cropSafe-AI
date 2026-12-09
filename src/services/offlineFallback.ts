import { SCHEMA_LIMITS, WEATHER_THRESHOLDS } from '../domain/constants.js';
import type { ContactKey } from '../domain/contacts.js';
import type { GeminiExtraction, Language, WeatherSnapshot } from '../domain/schema.js';

function buildExposureFallback(
  snippet: string,
  contacts: ContactKey[],
  cropHint?: string,
): GeminiExtraction {
  return {
    severity: 'critical',
    cropOrContext: cropHint ?? 'Chemical Exposure Emergency',
    summaryEn:
      'Possible pesticide exposure detected. Stop spraying immediately, move to fresh air, wash affected skin/eyes for 15 minutes, and contact Poison Control (1800-116-117) or Ambulance (108).',
    summaryHi:
      'संभावित कीटनाशक विषाक्तता का संकेत। तुरंत छिड़काव रोकें, खुली हवा में जाएं, त्वचा/आंखें 15 मिनट साफ पानी से धोएं और तुरंत 1800-116-117 या 108 पर कॉल करें।',
    summaryBn:
      'সম্ভাব্য কীটনাশক বিষক্রিয়ার ঝুঁকি। অবিলম্বে স্প্রে বন্ধ করুন, খোলা বাতাসে যান, ১৫ মিনিট পরিষ্কার জলে ধুয়ে নিন এবং ১৮০০-১১৬-১১৭ বা ১০৮ নম্বরে কল করুন।',
    stepsEn: [
      'Move the person away from spray fumes to fresh air.',
      'Remove contaminated clothing and wash skin/eyes with clean water.',
      'Call AIIMS Poison Control (1800-116-117) or Ambulance (108) with the bottle label.',
    ],
    stepsHi: [
      'प्रभावित व्यक्ति को तुरंत खुली हवा में ले जाएं।',
      'दूषित कपड़े हटाएं और साफ पानी से त्वचा/आंखें धोएं।',
      'बोतल का लेबल साथ रखकर 1800-116-117 या 108 पर कॉल करें।',
    ],
    stepsBn: [
      'আক্রান্ত ব্যক্তিকে খোলা বাতাসে নিয়ে যান।',
      'দূষিত কাপড় খুলে পরিষ্কার জলে ত্বক ও চোখ ধুয়ে নিন।',
      'বোতলের লেবেল সহ ১৮০০-১১৬-১১৭ বা ১০৮ নম্বরে কল করুন।',
    ],
    facts: [{ claim: 'Farmer reported exposure symptoms', evidenceQuote: snippet }],
    recommendedContactKeys: contacts,
    sprayIntended: true,
  };
}

function buildSprayBlockedFallback(
  snippet: string,
  weather: WeatherSnapshot,
  contacts: ContactKey[],
  cropHint?: string,
): GeminiExtraction {
  return {
    severity: 'high',
    cropOrContext: cropHint ?? 'Weather-Blocked Spraying Advisory',
    summaryEn: `Hold spraying in ${weather.districtName}: ${weather.rainProbabilityPct}% rain chance and ${weather.windSpeedKmh} km/h wind will wash away or drift chemicals.`,
    summaryHi: `${weather.districtName} में अभी छिड़काव न करें: ${weather.rainProbabilityPct}% बारिश की संभावना और ${weather.windSpeedKmh} किमी/घंटा हवा से दवा बह जाएगी।`,
    summaryBn: `${weather.districtName}-এ এখনই স্প্রে করবেন না: ${weather.rainProbabilityPct}% বৃষ্টির সম্ভাবনা এবং ${weather.windSpeedKmh} কিমি/ঘণ্টা বাতাসে ওষুধ নষ্ট হবে।`,
    stepsEn: [
      'Postpone chemical spraying until rain probability drops below 30% and wind is calm.',
      'Consult Kisan Call Center (1800-180-1551) for safe crop-specific alternatives.',
      'If already sprayed and washed out by storm damage, check PMFBY (14447).',
    ],
    stepsHi: [
      'बारिश की संभावना 30% से कम और हवा शांत होने तक छिड़काव टालें।',
      'सही विकल्प के लिए किसान कॉल सेंटर (1800-180-1551) पर बात करें।',
      'फसल नुकसान होने पर 72 घंटे के भीतर 14447 (PMFBY) पर सूचना दें।',
    ],
    stepsBn: [
      'বৃষ্টির সম্ভাবনা ৩০%-এর নিচে না নামা পর্যন্ত স্প্রে স্থগিত রাখুন।',
      'সঠিক পরামর্শের জন্য কিষাণ কল সেন্টারে (1800-180-1551) কথা বলুন।',
      'ফসলের ক্ষতি হলে ৭২ ঘণ্টার মধ্যে ১৪৪৪৭ (PMFBY) নম্বরে জানান।',
    ],
    facts: [{ claim: 'Farmer asked about spraying decision', evidenceQuote: snippet }],
    recommendedContactKeys: contacts,
    sprayIntended: true,
  };
}

interface GeneralFallbackParams {
  snippet: string;
  weather: WeatherSnapshot;
  contacts: ContactKey[];
  isCropLoss: boolean;
  isSpray: boolean;
  cropHint?: string;
}

function buildGeneralFallback(params: GeneralFallbackParams): GeminiExtraction {
  const { snippet, weather, contacts, isCropLoss, isSpray, cropHint } = params;
  const copy = isCropLoss
    ? {
        severity: 'high' as const,
        cropOrContext: cropHint ?? 'Crop Loss & Insurance Action',
        summaryEn: `Document crop damage immediately with geo-tagged photos and notify PMFBY (14447) within 72 hours. Live weather in ${weather.districtName}: ${weather.temperatureC}°C.`,
        summaryHi: `फसल नुकसान की तुरंत फोटो लें और 72 घंटे के भीतर PMFBY (14447) पर दर्ज करें। ${weather.districtName} का मौसम: ${weather.temperatureC}°C।`,
        summaryBn: `ফসলের ক্ষতির ছবি তুলে ৭২ ঘণ্টার মধ্যে PMFBY (14447)-এ জানান। ${weather.districtName}: ${weather.temperatureC}°C।`,
        step3En: 'Report crop loss to PMFBY (14447) within 72 hours.',
        step3Hi: '72 घंटे के भीतर 14447 पर फसल बीमा सूचना दें।',
        step3Bn: '৭২ ঘণ্টার মধ্যে ১৪৪৪৭ নম্বরে ফসল বিমা দাবি জানান।',
      }
    : {
        severity: 'moderate' as const,
        cropOrContext: cropHint ?? 'Crop & Weather Care',
        summaryEn: `Review symptoms with Kisan Call Center (1800-180-1551) before applying any chemical. Live weather in ${weather.districtName}: ${weather.temperatureC}°C, ${weather.rainProbabilityPct}% rain chance.`,
        summaryHi: `कोई भी दवा डालने से पहले किसान कॉल सेंटर (1800-180-1551) से सलाह लें। ${weather.districtName}: ${weather.temperatureC}°C, बारिश ${weather.rainProbabilityPct}%।`,
        summaryBn: `যেকোনো ওষুধ প্রয়োগের আগে কিষাণ কল সেন্টার (1800-180-1551)-এ পরামর্শ নিন। ${weather.districtName}: ${weather.temperatureC}°C, বৃষ্টি ${weather.rainProbabilityPct}%।`,
        step3En: 'Wear gloves and mask before handling any farm chemical.',
        step3Hi: 'दवा छूते समय दस्ताने और मास्क पहनें।',
        step3Bn: 'ওষুধ ব্যবহারের সময় গ্লাভস ও মাস্ক পরুন।',
      };
  return {
    severity: copy.severity,
    cropOrContext: copy.cropOrContext,
    summaryEn: copy.summaryEn,
    summaryHi: copy.summaryHi,
    summaryBn: copy.summaryBn,
    stepsEn: [
      'Inspect affected leaves/stems in daylight and keep photos ready.',
      'Call Kisan Call Center (1800-180-1551) in your local language for verified dosage.',
      copy.step3En,
    ],
    stepsHi: [
      'दिन की रोशनी में प्रभावित पत्तियों की साफ फोटो रखें।',
      'सही मात्रा जानने के लिए किसान कॉल सेंटर (1800-180-1551) पर कॉल करें।',
      copy.step3Hi,
    ],
    stepsBn: [
      'দিনের আলোয় আক্রান্ত পাতার পরিষ্কার ছবি তুলে রাখুন।',
      'সঠিক মাত্রা জানতে কিষাণ কল সেন্টারে (1800-180-1551) কল করুন।',
      copy.step3Bn,
    ],
    facts: [{ claim: 'Farmer input recorded for triage', evidenceQuote: snippet }],
    recommendedContactKeys: contacts,
    sprayIntended: isSpray,
  };
}

/** Build a deterministic tri-lingual extraction when Gemini is unavailable. */
export function buildOfflineExtraction(
  message: string,
  weather: WeatherSnapshot,
  cropHint?: string,
): GeminiExtraction {
  const lower = message.toLowerCase();
  const isExposure = /(inhaled|swallow|vomit|dizzy|chakkar|behosh|burn|poison|zeher)/i.test(lower);
  const isSpray =
    /(spray|chidkav|chhidkav|pesticide|insecticide|fungicide|herbicide|dawai|sprey)/i.test(lower);
  const isCropLoss = /(hail|ola|flood|baadh|destroyed|ruined|loss|bima)/i.test(lower);

  const snippet = message.trim().slice(0, SCHEMA_LIMITS.SNIPPET_MAX_CHARS);
  const contacts: ContactKey[] = ['KCC'];
  if (isExposure) {
    contacts.push('NPIC', 'AMBULANCE');
  }
  if (isCropLoss) {
    contacts.push('PMFBY');
  }

  if (isExposure) {
    return buildExposureFallback(snippet, contacts, cropHint);
  }
  const weatherUnsafe =
    weather.rainProbabilityPct >= WEATHER_THRESHOLDS.RAIN_AVOID_PCT ||
    weather.windSpeedKmh >= WEATHER_THRESHOLDS.WIND_AVOID_KMH;
  if (isSpray && weatherUnsafe) {
    return buildSprayBlockedFallback(snippet, weather, contacts, cropHint);
  }
  return buildGeneralFallback({ snippet, weather, contacts, isCropLoss, isSpray, cropHint });
}

/** Build a deterministic tri-lingual follow-up reply when Gemini is unavailable. */
export function buildOfflineChatReply(
  question: string,
  weather: WeatherSnapshot,
  language: Language,
): string {
  const q = question.toLowerCase();
  const isNeem = /neem|organic|bio|natural/.test(q);
  const isPpe = /ppe|mask|glove|safe|gear/.test(q);
  const replyTable: Record<Language, { neem: string; ppe: string; def: string }> = {
    hi: {
      neem: `नीम आधारित स्प्रे शाम के समय (हवा शांत होने पर) सुरक्षित विकल्प हो सकता है। ${weather.districtName} में अभी ${weather.rainProbabilityPct}% बारिश और ${weather.windSpeedKmh} किमी/घंटा हवा है।`,
      ppe: 'छिड़काव के समय रासायनिक-रोधी दस्ताने, मास्क, पूरी बाजू के कपड़े और चश्मा पहनें; काम के बाद हाथ-मुंह साबुन से धोएं।',
      def: `${weather.districtName} का मौसम (${weather.temperatureC}°C, बारिश ${weather.rainProbabilityPct}%, हवा ${weather.windSpeedKmh} किमी/घंटा) देखकर ही छिड़काव करें। आपात स्थिति में 1800-116-117 या 1800-180-1551 पर संपर्क करें।`,
    },
    bn: {
      neem: `বাতাস শান্ত থাকলে বিকেলে নিম-ভিত্তিক স্প্রে নিরাপদ বিকল্প হতে পারে। ${weather.districtName}-এ এখন ${weather.rainProbabilityPct}% বৃষ্টি এবং ${weather.windSpeedKmh} কিমি/ঘণ্টা বাতাস রয়েছে।`,
      ppe: 'স্প্রে করার সময় গ্লাভস, মাস্ক, ফুলহাতা পোশাক ও চশমা পরুন এবং কাজ শেষে সাবান দিয়ে ভালোভাবে হাত ধুয়ে নিন।',
      def: `${weather.districtName}-এর আবহাওয়া (${weather.temperatureC}°C, বৃষ্টি ${weather.rainProbabilityPct}%, বাতাস ${weather.windSpeedKmh} কিমি/ঘণ্টা) দেখে স্প্রে করুন। জরুরি প্রয়োজনে ১৮০০-১১৬-১১৭ বা ১৮০০-১৮০-১৫৫১ নম্বরে কল করুন।`,
    },
    en: {
      neem: `Neem-based or biological sprays are safer during calm evening hours when bees are inactive. In ${weather.districtName}, current rain chance is ${weather.rainProbabilityPct}% with ${weather.windSpeedKmh} km/h wind.`,
      ppe: 'Wear chemical-resistant gloves, a respirator/mask, long sleeves, and eye protection; wash hands and spray clothes separately immediately after finishing.',
      def: `Check ${weather.districtName}'s live window (${weather.temperatureC}°C, ${weather.rainProbabilityPct}% rain, ${weather.windSpeedKmh} km/h wind) before spraying. For verified dosage or emergencies, call 1800-180-1551 or 1800-116-117.`,
    },
  };
  const group = replyTable[language];
  if (isNeem) {
    return group.neem;
  }
  if (isPpe) {
    return group.ppe;
  }
  return group.def;
}
