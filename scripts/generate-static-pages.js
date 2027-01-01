#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { SITE_CONFIG } from '../config/site-config.js';
import { escapeHtml } from './lib/sanitize-html.js';
import { buildBreadcrumbSchema, buildOrganizationSchema } from './lib/seo.js';
import { renderAppCta, renderBreadcrumbs, renderLayout } from './lib/templates.js';

const CALCULATORS = [
  {
    slug: 'period-calculator',
    title: 'Period Calculator',
    description: 'Estimate your next three period start and end dates locally in your browser.',
    calcType: 'period',
    fields: [
      { name: 'lmp', label: 'First day of your last period', type: 'date', required: true },
      { name: 'cycleLength', label: 'Average cycle length (days)', type: 'number', min: 21, max: 45, value: 28, help: 'Typical adult range: 21–35 days.' },
      { name: 'periodLength', label: 'Average period duration (days)', type: 'number', min: 2, max: 10, value: 5, help: 'Typical duration: 2–7 days.' }
    ],
    method: 'Adds your average cycle length (21–45 days) to the first day of your last menstrual period to project the next three cycles.',
    limitations: 'Cycles naturally vary from month to month due to stress, sleep, illness, or life stage. Estimates are not a medical guarantee.',
    references: [
      'American College of Obstetricians and Gynecologists (ACOG). Menstruation in Girls and Adolescents: Using the Menstrual Cycle as a Vital Sign.'
    ],
    ctaHeading: 'Understand your cycle better with WOMA',
    ctaBody: 'Log periods, flow, and symptoms in WOMA for adaptive predictions.'
  },
  {
    slug: 'cycle-length-calculator',
    title: 'Menstrual Cycle Length Calculator',
    description: 'Calculate the exact number of days between two period start dates.',
    calcType: 'cycle-length',
    fields: [
      { name: 'period1', label: 'Start date of earlier period', type: 'date', required: true },
      { name: 'period2', label: 'Start date of most recent period', type: 'date', required: true }
    ],
    method: 'Counts the days from Day 1 (the first day of bleeding) of one period up to the day before Day 1 of the next period.',
    limitations: 'A single cycle can differ from your long-term average. Tracking at least 3–6 cycles gives a clearer picture.',
    references: [
      'ACOG Committee Opinion: Menstrual Cycle Length Variability (21–35 days in adults).'
    ],
    ctaHeading: 'Track your cycle history effortlessly',
    ctaBody: 'WOMA automatically calculates your average cycle length as you log.'
  },
  {
    slug: 'ovulation-calculator',
    title: 'Ovulation Calculator',
    description: 'Estimate your likely ovulation day and fertile window based on your cycle length.',
    calcType: 'ovulation',
    fields: [
      { name: 'lmp', label: 'First day of your last period', type: 'date', required: true },
      { name: 'cycleLength', label: 'Average cycle length (days)', type: 'number', min: 21, max: 45, value: 28, help: 'Ovulation is estimated ~14 days before your next period.' }
    ],
    method: 'Estimates ovulation by subtracting a standard 14-day luteal phase from your expected next period date (LMP + cycle length − 14 days).',
    limitations: 'Luteal phase length can vary (typically 11–17 days). Do NOT use ovulation estimates as contraception or to prevent pregnancy.',
    references: [
      'Wilcox AJ, Weinberg CR, Baird DD. Timing of sexual intercourse in relation to ovulation. NEJM.',
      'NHS: Ovulation and fertility guidance.'
    ],
    ctaHeading: 'Track your cycle and explore your estimated fertile window',
    ctaBody: 'Combine calendar estimates with LH tests, basal temperature, and cervical mucus logs in WOMA.'
  },
  {
    slug: 'fertile-window-calculator',
    title: 'Fertile Window Calculator',
    description: 'Estimate the days in your cycle when conception is most likely.',
    calcType: 'fertile-window',
    fields: [
      { name: 'lmp', label: 'First day of your last period', type: 'date', required: true },
      { name: 'cycleLength', label: 'Average cycle length (days)', type: 'number', min: 21, max: 45, value: 28 }
    ],
    method: 'Identifies the 6–7 day window ending 1 day after estimated ovulation (5 days before ovulation through 1 day after), reflecting sperm survival (up to 5 days) and egg viability (~12–24 hours).',
    limitations: 'Calendar-based fertile windows are estimates only and must NOT be relied upon as birth control or contraception.',
    references: [
      'American Society for Reproductive Medicine (ASRM): Optimizing Natural Fertility.'
    ],
    ctaHeading: 'Track your cycle and explore your estimated fertile window',
    ctaBody: 'Log fertile signs and cycle patterns privately with WOMA.'
  },
  {
    slug: 'pregnancy-due-date-calculator',
    title: 'Pregnancy Due Date Calculator',
    description: 'Estimate your due date (EDD) using Naegele’s rule adjusted for cycle length.',
    calcType: 'due-date',
    fields: [
      { name: 'lmp', label: 'First day of your last menstrual period (LMP)', type: 'date', required: true },
      { name: 'cycleLength', label: 'Average cycle length (days)', type: 'number', min: 21, max: 45, value: 28, help: 'Adjusts the standard 280-day estimate if your cycle differs from 28 days.' }
    ],
    method: 'Uses Naegele’s rule: adds 280 days (40 weeks) to the first day of your last menstrual period, plus an adjustment of (cycle length − 28) days.',
    limitations: 'Only about 4–5% of babies arrive on the exact estimated due date. An early prenatal ultrasound provides the most accurate clinical dating.',
    references: [
      'ACOG Committee Opinion No. 700: Methods for Estimating the Due Date.'
    ],
    ctaHeading: 'Follow your pregnancy journey week by week',
    ctaBody: 'Switch WOMA to Pregnancy Mode for weekly milestones and symptom tracking.'
  },
  {
    slug: 'pregnancy-week-calculator',
    title: 'Pregnancy Week Calculator',
    description: 'Find your estimated gestational age in weeks and days, current trimester, and due date.',
    calcType: 'pregnancy-week',
    fields: [
      { name: 'lmp', label: 'First day of your last menstrual period (LMP)', type: 'date', required: true }
    ],
    method: 'Calculates elapsed days from the first day of your last menstrual period to today, expressed as completed weeks and remaining days.',
    limitations: 'Gestational age assumes a 28-day cycle with ovulation on day 14. Confirm dating with your obstetric care provider.',
    references: [
      'ACOG: How Your Fetus Grows During Pregnancy.'
    ],
    ctaHeading: 'Follow your pregnancy journey week by week',
    ctaBody: 'Track weekly pregnancy milestones and appointments in WOMA.'
  }
];

async function writePage(relDir, html) {
  const dir = path.join(SITE_CONFIG.distDir, relDir);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, 'index.html'), html, 'utf8');
}

export async function generateStaticPages() {
  // 1. Calculators Hub
  const hubCrumbs = [
    { name: 'Home', url: '/' },
    { name: 'Calculators', url: '/calculators/' }
  ];
  const hubHtml = renderLayout({
    title: 'Free Women’s Health Calculators',
    description: 'Private, browser-only calculators for periods, cycle length, ovulation, fertile window, pregnancy due date, and gestational week.',
    urlPath: '/calculators/',
    activeNav: 'calculators',
    schemas: [buildBreadcrumbSchema(hubCrumbs)],
    bodyHtml: `${renderBreadcrumbs(hubCrumbs)}
<section class="lib-hero">
  <h1>Free Women’s Health Calculators</h1>
  <p class="lead">Fast, evidence-based cycle and pregnancy calculators. All calculations run locally in your browser — your dates are never stored or sent to any server.</p>
</section>
<div class="card-grid">
  ${CALCULATORS.map(
    (c) => `<article class="card"><div class="card-body">
      <span class="card-tag">Private Tool</span>
      <h3><a href="/calculators/${c.slug}/">${escapeHtml(c.title)}</a></h3>
      <p>${escapeHtml(c.description)}</p>
      <a href="/calculators/${c.slug}/">Open calculator &rarr;</a>
    </div></article>`
  ).join('')}
</div>
${renderAppCta()}`
  });
  await writePage('calculators', hubHtml);

  // 2. Individual Calculators
  for (const calc of CALCULATORS) {
    const urlPath = `/calculators/${calc.slug}/`;
    const crumbs = [
      { name: 'Home', url: '/' },
      { name: 'Calculators', url: '/calculators/' },
      { name: calc.title, url: urlPath }
    ];
    const fieldsHtml = calc.fields
      .map(
        (f) => `<div class="field">
          <label for="field-${f.name}">${escapeHtml(f.label)}</label>
          <input id="field-${f.name}" name="${f.name}" type="${f.type}"${f.required ? ' required' : ''}${f.min !== undefined ? ` min="${f.min}"` : ''}${f.max !== undefined ? ` max="${f.max}"` : ''}${f.value !== undefined ? ` value="${f.value}"` : ''}>
          ${f.help ? `<div class="field-help">${escapeHtml(f.help)}</div>` : ''}
        </div>`
      )
      .join('');

    const html = renderLayout({
      title: calc.title,
      description: calc.description,
      urlPath,
      activeNav: 'calculators',
      schemas: [buildBreadcrumbSchema(crumbs)],
      scripts: ['/assets/js/calculators.js'],
      bodyHtml: `${renderBreadcrumbs(crumbs)}
<section class="lib-hero">
  <h1>${escapeHtml(calc.title)}</h1>
  <p class="lead">${escapeHtml(calc.description)}</p>
  <span class="privacy-pill">100% local in your browser &bull; No data stored or sent</span>
</section>
<div class="calc-grid">
  <form class="calc-card" data-calc-type="${calc.calcType}">
    ${fieldsHtml}
    <button class="btn" type="submit">Calculate</button>
  </form>
  <div id="calc-output" aria-live="polite">
    <div class="calc-card">
      <h2>Your results will appear here</h2>
      <p>Enter your dates and select <strong>Calculate</strong>. Nothing you type leaves this device.</p>
    </div>
  </div>
</div>
<section class="doc">
  <h2>How this calculation works</h2>
  <p>${escapeHtml(calc.method)}</p>
  <h2>Assumptions &amp; limitations</h2>
  <p>${escapeHtml(calc.limitations)}</p>
  <h2>References</h2>
  <ul>${calc.references.map((r) => `<li>${escapeHtml(r)}</li>`).join('')}</ul>
  <div class="note"><strong>Medical disclaimer:</strong> Results are general educational estimates, not a medical diagnosis or contraception method. See our <a href="/medical-disclaimer/">Medical Disclaimer</a>.</div>
</section>
${renderAppCta({ heading: calc.ctaHeading, body: calc.ctaBody })}`
    });
    await writePage(path.join('calculators', calc.slug), html);
  }

  // 3. About Page
  const aboutCrumbs = [{ name: 'Home', url: '/' }, { name: 'About', url: '/about/' }];
  await writePage(
    'about',
    renderLayout({
      title: 'About WOMA',
      description: 'Learn about WOMA, our women’s health tracking app, privacy commitments, and educational library.',
      urlPath: '/about/',
      activeNav: 'about',
      schemas: [buildOrganizationSchema(), buildBreadcrumbSchema(aboutCrumbs)],
      bodyHtml: `${renderBreadcrumbs(aboutCrumbs)}
<section class="doc">
  <h1>About WOMA</h1>
  <p class="d">Women’s health tracking, cycle literacy, and gentle daily guidance.</p>
  <p>WOMA is a women’s health application designed to help you track periods, ovulation, fertility, pregnancy, postpartum recovery, symptoms, hydration, and cycle-aligned movement in one private space.</p>
  <h2>Our mission</h2>
  <p>We believe reproductive and menstrual health information should be clear, respectful, and easy to understand — without clutter, fear-based messaging, or hidden agendas.</p>
  <h2>Privacy first</h2>
  <p>Cycle and health information is deeply personal. We do not sell your personal data and we do not use your health data for advertising. Read our <a href="/privacy/">Privacy Policy</a> and <a href="/data-consent/">Data Consent</a> pages for full details.</p>
  <h2>Questions or feedback?</h2>
  <p>Reach our team anytime via our <a href="/contact/">Contact page</a> or at <a href="mailto:${escapeHtml(SITE_CONFIG.contactEmail)}">${escapeHtml(SITE_CONFIG.contactEmail)}</a>.</p>
</section>
${renderAppCta()}`
    })
  );

  // 4. Editorial Policy Page
  const edCrumbs = [{ name: 'Home', url: '/' }, { name: 'Editorial Policy', url: '/editorial-policy/' }];
  await writePage(
    'editorial-policy',
    renderLayout({
      title: 'Editorial Policy & Sources',
      description: 'How WOMA researches, cites, updates, and corrects women’s health articles.',
      urlPath: '/editorial-policy/',
      activeNav: 'health',
      schemas: [buildBreadcrumbSchema(edCrumbs)],
      bodyHtml: `${renderBreadcrumbs(edCrumbs)}
<section class="doc">
  <h1>Editorial Policy</h1>
  <p class="d">Transparency in how we create and maintain health content.</p>
  <h2>Our standards</h2>
  <ul>
    <li><strong>Evidence-informed writing:</strong> Articles are grounded in established clinical guidelines and peer-reviewed medical literature (such as ACOG, WHO, NHS, and ASRM) where cited.</li>
    <li><strong>Plain, respectful language:</strong> We explain medical terms clearly without alarmism or judgment.</li>
    <li><strong>No fabricated credentials:</strong> We only display author or reviewer credentials when genuinely verified.</li>
    <li><strong>Clear limitations:</strong> Health articles and calculators are educational tools and never replace individualized care from a qualified clinician.</li>
  </ul>
  <h2>Updates &amp; corrections</h2>
  <p>Each article displays its genuine publication and update dates when available. If you spot an error or outdated reference, please email <a href="mailto:${escapeHtml(SITE_CONFIG.contactEmail)}?subject=Content%20Correction">${escapeHtml(SITE_CONFIG.contactEmail)}</a> so our editorial team can review and correct it.</p>
  <h2>Medical disclaimer</h2>
  <p>Always consult a qualified healthcare professional for diagnosis, treatment, or urgent symptoms. Read our full <a href="/medical-disclaimer/">Medical Disclaimer</a>.</p>
</section>`
    })
  );
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateStaticPages()
    .then(() => console.log('[static-pages] Generated calculators, about, and editorial-policy pages.'))
    .catch((err) => {
      console.error(err);
      process.exitCode = 1;
    });
}
