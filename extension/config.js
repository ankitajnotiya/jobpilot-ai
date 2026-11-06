// JobPilot AI - Extension config (single source of truth).
// Loaded by background.js (importScripts), content.js (manifest) and sidepanel.html.
// Change values here only. Reload the extension after editing.

var JP_CONFIG = {
  API_BASE: 'http://localhost:8000',

  // Daily limit of SUCCESSFUL applications across all portals (20 per portal, 80 total).
  // Lower this for cautious testing; production default is 80 across four portals.
  DAILY_LIMIT: 80,

  // Skip listings older than this many days. The side panel can override this value.
  MAX_JOB_AGE_DAYS: 1,

  // Random wait between two applications (seconds).
  MIN_DELAY_SEC: 10,
  MAX_DELAY_SEC: 30,

  // Automation runs only inside these hours (IST, 24h clock).
  WORK_HOURS: { start: 9, end: 21 },
  UTC_OFFSET_MIN: 330, // IST

  // After this many failures in a row the automation pauses until you press Resume.
  MAX_CONSECUTIVE_FAILURES: 10,

  // Max time one job may take before it is marked failed (seconds).
  JOB_TIMEOUT_SEC: 180,

  // Max form steps per job (Next / Continue / Submit rounds).
  MAX_STEPS: 8,

  // Process one portal at a time in this order.
  AUTOMATION_PORTALS: ['Naukri', 'LinkedIn', 'Indeed', 'Internshala'],
  MAX_APPLICATIONS_PER_PORTAL: 20,
  PORTAL_HOSTS: {
    Naukri: ['naukri.com'],
    LinkedIn: ['linkedin.com'],
    Indeed: ['indeed.com'],
    Internshala: ['internshala.com']
  },

  // Failures that do NOT count towards the "failures in a row" pause.
  NEUTRAL_FAIL_REASONS: ['needs_review', 'external_apply', 'already_applied', 'apply_button_not_found', 'tab closed', 'ats_low_match'],

  // Portal selectors / texts. Prefer visible text and ids over auto-generated class names.
  SELECTORS: {
    naukri: {
      // search results page (collecting jobs)
      cardSelectors: ['.srp-jobtuple-wrapper', 'article.jobTuple', '.cust-job-tuple'],
      cardTitleSelectors: ['a.title', '.title a', 'a[href*="job-listings-"]'],
      cardCompanySelectors: ['a.comp-name', '.comp-name', '.subTitle'],
      cardPostedDateSelectors: ['.job-post-day', '[class*="job-post-day" i]', '[class*="posted" i]', 'time'],
      cardSalarySelectors: ['.sal-wrap', '[class*="sal-wrap" i]', '[class*="salary" i]', '[data-testid*="salary" i]'],
      cardSkillSelectors: ['.tags-gt li', '.job-key-skills li', '[class*="key-skill" i]'],
      jobLinkSelector: 'a[href*="job-listings-"]',

      // job page (applying)
      applyButtonSelectors: ['#apply-button', '.apply-btn', '[class*="apply-button" i]', '[class*="applyButton" i]', '[data-testid*="apply" i]', 'button[class*="apply" i]', 'a[class*="apply" i]', '[role="button"][class*="apply" i]', 'button[type="submit"]', '.jd-container button', '.styles_apply-button__', 'button[class*="primary" i]', 'button[class*="btn" i]', 'button[class*="Apply" i]'],
      applyButtonTexts: ['apply', 'apply now', 'easy apply', 'click to apply', 'apply to this job'],
      externalApplyTexts: ['apply on company site', 'apply on company website', 'company site'],
      loginTexts: ['login to apply', 'register to apply'],
      loginUrlParts: ['nlogin', '/login'],
      stepButtonTexts: ['save', 'save and continue', 'next', 'continue', 'submit', 'send', 'proceed'],
      dialogSelectors: ['[role="dialog"]', '[class*="chatbot" i]', '[class*="drawer" i]', '[class*="modal" i]'],
      botMessageSelectors: ['[class*="botMsg" i]', '[class*="bot-msg" i]', '[class*="botItem" i]'],
      choiceSelectors: ['[class*="chip" i]'],

      // success / safety detection (lowercase text)
      successPhrases: ['applied successfully', 'successfully applied', 'application submitted', 'application sent', 'you have applied'],
      appliedButtonText: 'applied',
      captchaPhrases: ['verify you are human', 'are you a robot', 'unusual activity', 'access denied'],
      // Only real challenge frames (the invisible reCAPTCHA badge is ignored on purpose).
      captchaSelectors: ['iframe[src*="recaptcha/api2/bframe"]', 'iframe[src*="hcaptcha.com"]']
    },
    linkedin: {
      cardSelectors: ['.jobs-search-results__list-item', '.base-card[data-entity-urn]', '[data-occludable-job-id]', '.job-card-container'],
      cardTitleSelectors: ['.artdeco-entity-lockup__title', '.base-search-card__title', '.job-card-list__title', '.job-card-container__link'],
      cardCompanySelectors: ['.artdeco-entity-lockup__subtitle', '.base-search-card__subtitle', '.job-card-container__primary-description', '.job-card-list__company-name', '[class*="company-name" i]'],
      cardPostedDateSelectors: ['time', '.job-search-card__listdate', '[class*="listed" i]', '[class*="footer-item" i]'],
      cardSalarySelectors: ['[class*="salary" i]', '[data-testid*="salary" i]', '.job-card-container__metadata-item'],
      cardSkillSelectors: ['[class*="skill" i]'],
      jobLinkSelector: 'a.base-card__full-link, a.job-card-container__link, a[href*="/jobs/view/"]',
      company: '.job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name',
      role: '.job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title',
      description: '.jobs-description__content',
      applyButtonSelectors: ['.jobs-apply-button', 'button[aria-label*="Easy Apply" i]'],
      applyButtonTexts: ['easy apply'],
      externalApplyTexts: ['apply on company website', 'external application'],
      loginTexts: ['sign in to apply', 'join to apply'],
      loginUrlParts: ['/login', '/checkpoint/', '/authwall'],
      stepButtonTexts: ['next', 'review', 'continue'],
      finalSubmitTexts: ['submit application'],
      dialogSelectors: ['.jobs-easy-apply-modal', '[role="dialog"]'],
      botMessageSelectors: [],
      choiceSelectors: [],
      successPhrases: ['application sent', 'your application was sent', 'application submitted'],
      appliedButtonText: 'applied',
      captchaPhrases: ['verify you are human', 'security verification', 'unusual activity'],
      captchaSelectors: ['iframe[src*="recaptcha/api2/bframe"]', 'iframe[src*="hcaptcha.com"]']
    },
    indeed: {
      cardSelectors: ['.job_seen_beacon', '[data-jk]'],
      cardTitleSelectors: ['[data-testid="job-title"] a', 'h2 a'],
      cardCompanySelectors: ['[data-testid="company-name"]', '[data-testid="company-name"] a'],
      cardPostedDateSelectors: ['[data-testid*="myJobsStateDate"]', 'time', '[class*="date" i]'],
      cardSalarySelectors: ['[data-testid*="salary" i]', '[class*="salary" i]'],
      cardSkillSelectors: ['[class*="skill" i]'],
      jobLinkSelector: 'a[href*="/viewjob"], a[href*="/rc/clk"], a[data-jk], [data-jk] h2 a',
      company: '[data-testid="inlineHeader-companyName"], [data-testid="companyName"]',
      role: 'h1[data-testid="jobsearch-JobInfoHeader-title"], h1',
      description: '#jobDescriptionText',
      applyButtonSelectors: ['button[data-testid*="ApplyButton"]', 'a[data-testid*="indeedApplyButton"]'],
      applyButtonTexts: ['apply now', 'apply'],
      externalApplyTexts: ['apply on company site', 'apply on company website'],
      loginTexts: ['sign in to apply', 'create an account to apply'],
      loginUrlParts: ['/account/login', '/auth'],
      stepButtonTexts: ['continue', 'next'],
      finalSubmitTexts: ['submit application', 'submit your application'],
      dialogSelectors: ['[data-testid*="modal"]', '[role="dialog"]', '#ia-container form'],
      botMessageSelectors: [],
      choiceSelectors: [],
      successPhrases: ['your application has been submitted', 'application submitted', 'application sent successfully', 'you have successfully applied'],
      appliedButtonText: 'applied',
      captchaPhrases: ['verify you are human', 'security check', 'unusual traffic'],
      captchaSelectors: ['iframe[src*="recaptcha/api2/bframe"]', 'iframe[src*="hcaptcha.com"]']
    },
    internshala: {
      cardSelectors: ['.individual_internship', '.internship_meta'],
      cardTitleSelectors: ['.job-internship-name', '.profile', 'a[href*="/job/detail/"]'],
      cardCompanySelectors: ['.company-name', '.company_name', '.company'],
      cardPostedDateSelectors: ['.status-success', '[class*="posted" i]', 'time'],
      cardSalarySelectors: ['[class*="stipend" i]', '[class*="salary" i]'],
      cardSkillSelectors: ['[class*="skill" i]'],
      jobLinkSelector: 'a[href*="/job/detail/"], a[href*="/internship/detail/"]',
      company: '.company_name, .heading_6 a',
      role: '.heading_4_5, h1',
      description: '#details_container, .internship_details',
      applyButtonSelectors: ['.apply_now', 'button[class*="apply" i]', 'a[class*="apply" i]'],
      applyButtonTexts: ['apply now', 'apply'],
      externalApplyTexts: ['apply on company site', 'external application'],
      loginTexts: ['login to apply', 'sign in to apply'],
      loginUrlParts: ['/registration/', '/login'],
      stepButtonTexts: ['continue', 'next', 'save and continue'],
      finalSubmitTexts: ['submit application', 'submit'],
      dialogSelectors: ['.modal', '[role="dialog"]'],
      botMessageSelectors: [],
      choiceSelectors: [],
      successPhrases: ['application submitted', 'applied successfully', 'application sent'],
      appliedButtonText: 'applied',
      captchaPhrases: ['verify you are human', 'security check', 'unusual activity'],
      captchaSelectors: ['iframe[src*="recaptcha/api2/bframe"]', 'iframe[src*="hcaptcha.com"]']
    }
  }
};

function parseRelativeDateToDays(dateString) {
  if (typeof dateString !== 'string' || !dateString.trim()) return null;
  const text = dateString.toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\b(just now|today|few minutes ago|moments ago)\b/.test(text)) return 0;

  const match = text.match(/(\d+(?:\.\d+)?)\s*\+?\s*(minute|min|hour|hr|day|week|month|year)s?\b/);
  if (match) {
    const value = Number(match[1]);
    const unit = match[2];
    if (unit.startsWith('min')) return value / 1440;
    if (unit.startsWith('h')) return value / 24;
    if (unit.startsWith('d')) return value;
    if (unit.startsWith('w')) return value * 7;
    if (unit.startsWith('m')) return value * 30;
    return value * 365;
  }

  const timestamp = Date.parse(dateString);
  return Number.isNaN(timestamp) ? null : Math.max(0, (Date.now() - timestamp) / 86400000);
}

function extractSalaryText(card, selectors) {
  if (!card || !selectors || !selectors.length) return '';
  const salaryPattern = /(?:\b(?:lpa|lakhs?|lacs?|per\s+(?:month|year)|monthly|annual|annum|\/\s*(?:mo|month|yr|year)|p\.?\s*a\.?)\b|₹|\brs\.?\b|\binr\b)/i;
  for (const selector of selectors) {
    const element = card.querySelector(selector);
    const text = (element?.innerText || element?.textContent || '').replace(/\s+/g, ' ').trim();
    if (text && salaryPattern.test(text)) return text;
  }
  return '';
}

function extractCardSkills(card, selectors) {
  if (!card || !selectors || !selectors.length) return [];
  const skills = new Set();
  selectors.forEach((selector) => {
    card.querySelectorAll(selector).forEach((element) => {
      (element.innerText || element.textContent || '')
        .split(/[,·\n]/)
        .map((skill) => skill.replace(/\s+/g, ' ').trim())
        .filter((skill) => skill && skill.length <= 100)
        .forEach((skill) => skills.add(skill));
    });
  });
  return [...skills].slice(0, 30);
}

function jpNormalizeApiToken(value) {
  if (typeof value !== 'string') return '';

  let token = value.trim().replace(/^["']|["']$/g, '').trim();
  token = token.replace(/^Bearer\s+/i, '').trim();
  token = token.replace(/^["']|["']$/g, '').trim();
  return token;
}
