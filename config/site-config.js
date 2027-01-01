import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * Load environment variables from .env if present (without overwriting existing env vars).
 */
export function loadEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

loadEnv();

const baseUrl = (process.env.SITE_BASE_URL || 'https://bloomcycle.app').replace(/\/+$/, '');

export const SITE_CONFIG = {
  brandName: 'WOMA',
  altBrandName: 'WOMA',
  tagline: 'Period, ovulation, fertility & pregnancy tracker',
  baseUrl,
  distDir: path.join(ROOT_DIR, 'dist'),
  supabaseUrl: (process.env.SUPABASE_URL || 'https://mzlrqjlcoyczztpkqikb.supabase.co').replace(/\/+$/, ''),
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  trustedMediaHosts: (process.env.TRUSTED_MEDIA_HOSTS || 'mzlrqjlcoyczztpkqikb.supabase.co')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean),
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.bloom.app.bloom',
  appStoreUrl: '', // Add only when genuinely available
  contactEmail: 'btechtraders18@gmail.com',
  gaMeasurementId: process.env.GA_MEASUREMENT_ID || '',
  allowAiTrainingBots: process.env.ALLOW_AI_TRAINING_BOTS === 'true',
  articlesPerPage: 12,
  defaultInitialLimit: 100,
    paths: {
    cacheDir: path.join(ROOT_DIR, '.cache'),
    snapshotFile: path.join(ROOT_DIR, '.cache', 'supabase-snapshot.json'),
    manifestFile: path.join(ROOT_DIR, 'config', 'publication-manifest.json'),
    reportsDir: path.join(ROOT_DIR, 'reports'),
    assetsImagesDir: path.join(ROOT_DIR, 'dist', 'assets', 'images', 'articles')
  },
  // Reserved top-level directories that must never be overwritten by generated category/article slugs
  reservedSlugs: new Set([
    'assets',
    'about',
    'articles',
    'calculators',
    'config',
    'contact',
    'data-consent',
    'delete-account',
    'editorial-policy',
    'health',
    'medical-disclaimer',
    'privacy',
    'public',
    'reports',
    'scripts',
    'supabase',
    'templates',
    'terms',
    'tests'
  ]),
  // Canonical category metadata & CTA mapping (only categories with actual approved articles are generated)
  categoryDefinitions: {
    periods: {
      name: 'Periods & Menstrual Cycle',
      shortName: 'Periods',
      description: 'Evidence-informed guides on menstrual cycle phases, period symptoms, cycle length, and when to check in with a doctor.',
      ctaHeading: 'Understand your cycle better with WOMA',
      ctaBody: 'Log periods, flow, and symptoms in seconds to spot patterns across every phase.',
      relatedTools: ['/calculators/period-calculator/', '/calculators/cycle-length-calculator/']
    },
    'menstrual-cycle': {
      name: 'Menstrual Cycle',
      shortName: 'Menstrual Cycle',
      description: 'Learn how the follicular, ovulatory, and luteal phases shape your energy, mood, and physical symptoms.',
      ctaHeading: 'Understand your cycle better with WOMA',
      ctaBody: 'See your cycle day, current phase, and upcoming predictions at a glance.',
      relatedTools: ['/calculators/period-calculator/', '/calculators/cycle-length-calculator/']
    },
    ovulation: {
      name: 'Ovulation',
      shortName: 'Ovulation',
      description: 'Clear explanations of ovulation signs, cervical mucus, basal body temperature, and LH surges.',
      ctaHeading: 'Track your cycle and explore your estimated fertile window',
      ctaBody: 'Log ovulation signs, tests, and basal temperature alongside your daily calendar.',
      relatedTools: ['/calculators/ovulation-calculator/', '/calculators/fertile-window-calculator/']
    },
    fertility: {
      name: 'Fertility & Trying to Conceive',
      shortName: 'Fertility',
      description: 'Practical, science-backed information on fertile windows, cycle tracking, and preparing for conception.',
      ctaHeading: 'Track your cycle and explore your estimated fertile window',
      ctaBody: 'Keep your cycle history, ovulation logs, and symptoms organized in one private place.',
      relatedTools: ['/calculators/fertile-window-calculator/', '/calculators/ovulation-calculator/']
    },
    pregnancy: {
      name: 'Pregnancy',
      shortName: 'Pregnancy',
      description: 'Early pregnancy signs, trimester changes, prenatal care basics, and week-by-week guidance.',
      ctaHeading: 'Follow your pregnancy journey week by week',
      ctaBody: 'Track pregnancy milestones, symptoms, and appointments with WOMA.',
      relatedTools: ['/calculators/pregnancy-due-date-calculator/', '/calculators/pregnancy-week-calculator/']
    },
    postpartum: {
      name: 'Postpartum Recovery',
      shortName: 'Postpartum',
      description: 'Supportive guides on physical recovery after birth, mental wellbeing, and returning cycles.',
      ctaHeading: 'Support your recovery with WOMA',
      ctaBody: 'Track postpartum symptoms, mood, and hydration gently at your own pace.',
      relatedTools: ['/calculators/pregnancy-week-calculator/']
    },
    pcos: {
      name: 'PCOS & Hormonal Conditions',
      shortName: 'PCOS',
      description: 'Information on polycystic ovary syndrome (PCOS), irregular cycles, and symptom tracking.',
      ctaHeading: 'Spot cycle and symptom patterns with WOMA',
      ctaBody: 'Use private symptom check-ins and cycle logs to prepare for your next doctor visit.',
      relatedTools: ['/calculators/cycle-length-calculator/', '/calculators/period-calculator/']
    },
    endometriosis: {
      name: 'Endometriosis',
      shortName: 'Endometriosis',
      description: 'Understanding pelvic pain, endometriosis symptoms, and how structured symptom logs help clinical conversations.',
      ctaHeading: 'Keep a clear record of pain and symptoms',
      ctaBody: 'Log pain levels, cycle timing, and daily notes privately in WOMA.',
      relatedTools: ['/calculators/period-calculator/']
    },
    'sexual-health': {
      name: 'Sexual & Reproductive Health',
      shortName: 'Sexual Health',
      description: 'Respectful, clear information on reproductive health, contraception basics, and vaginal health.',
      ctaHeading: 'Explore personalized wellness insights with WOMA',
      ctaBody: 'Track intimate health logs, tests, and cycle context privately.',
      relatedTools: ['/calculators/fertile-window-calculator/']
    },
    'mental-wellness': {
      name: 'Mental Wellness & Mood',
      shortName: 'Mental Wellness',
      description: 'How hormonal shifts, PMS, PMDD, sleep, and stress interact with emotional wellbeing.',
      ctaHeading: 'Notice mood patterns across your cycle',
      ctaBody: 'Log daily mood, energy, and sleep in one tap to see what helps you feel grounded.',
      relatedTools: ['/calculators/cycle-length-calculator/']
    },
    nutrition: {
      name: 'Nutrition & Hydration',
      shortName: 'Nutrition',
      description: 'Balanced nutrition, iron, hydration, and everyday habits for menstrual and reproductive health.',
      ctaHeading: 'Build gentle daily hydration and care habits',
      ctaBody: 'Set a daily water goal and log glasses in one tap with WOMA.',
      relatedTools: []
    },
    hormones: {
      name: 'Hormonal Health',
      shortName: 'Hormones',
      description: 'Guides to estrogen, progesterone, LH, FSH, and how hormones fluctuate across life stages.',
      ctaHeading: 'Understand your hormonal rhythm with WOMA',
      ctaBody: 'Follow phase-by-phase insights tailored to the logs you choose to share.',
      relatedTools: ['/calculators/ovulation-calculator/']
    },
    yoga: {
      name: 'Cycle-Synced Yoga',
      shortName: 'Yoga',
      description: 'Gentle yoga, mobility, and breathwork practices suited to different phases of your cycle.',
      ctaHeading: 'Train with your cycle in WOMA',
      ctaBody: 'Explore 10 to 45 minute yoga and movement sessions matched to your energy.',
      relatedTools: []
    },
    workouts: {
      name: 'Workouts & Movement',
      shortName: 'Workouts',
      description: 'Strength, cardio, and recovery guidance designed around menstrual cycle energy shifts.',
      ctaHeading: 'Train with your cycle in WOMA',
      ctaBody: 'Set weekly movement goals and follow guided workouts in the WOMA app.',
      relatedTools: []
    },
    lifestyle: {
      name: 'Lifestyle & Self-Care',
      shortName: 'Lifestyle',
      description: 'Sleep, stress management, and everyday self-care habits for women’s health.',
      ctaHeading: 'Explore personalized wellness insights with WOMA',
      ctaBody: 'Track rest, hydration, and daily habits in one calm space.',
      relatedTools: []
    }
  }
};
