// JobPilot AI Content Script
// Scraping + portal auto-apply. All apply selectors/texts live in config.js (JP_CONFIG.SELECTORS).

console.log('JobPilot AI Content Script loaded');

const PLATFORM_SELECTORS = {
  naukri: {
    company: '.jd-header-comp-name, .styles_jd-header-comp-name__3X3F3',
    role: '.jd-header-title, .styles_jd-header-title__3dGrw',
    location: '.location, .styles_location__3WpKv',
    description: '.dang-inner-html, [class*="dang-inner-html"], .styles_description__2r7f9',
    salary: '.salaries, .styles_salaries__3WQ30',
    experience: '.exp, .styles_exp__3rjXt',
    datePosted: '.job-post-day, [class*="posted" i], time',
    skills: '.key-skill, [class*="skill" i]',
    recruiterEmail: 'a[href^="mailto:"]'
  },
  linkedin: {
    company: '.job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name',
    role: '.job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title',
    description: '.jobs-description__content',
    location: '.job-details-jobs-unified-top-card__primary-description-container',
    datePosted: 'time',
    skills: '.job-details-preferences-and-skills__pill',
    recruiterEmail: 'a[href^="mailto:"]'
  },
  indeed: {
    company: '[data-testid="inlineHeader-companyName"], [data-testid="companyName"]',
    role: 'h1[data-testid="jobsearch-JobInfoHeader-title"], h1',
    description: '#jobDescriptionText',
    location: '[data-testid="inlineHeader-companyLocation"]',
    datePosted: 'time',
    skills: '[class*="skill" i]',
    recruiterEmail: 'a[href^="mailto:"]'
  },
  internshala: {
    company: '.company_name, .heading_6 a',
    role: '.heading_4_5, h1',
    description: '#details_container, .internship_details',
    location: '[class*="location" i]',
    datePosted: '.status-success, [class*="posted" i], time',
    skills: '[class*="skill" i]',
    recruiterEmail: 'a[href^="mailto:"]'
  }
};

function detectPortal(url = window.location.href) {
  let hostname;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
  if (hostname === 'naukri.com' || hostname.endsWith('.naukri.com')) return 'naukri';
  if (hostname === 'linkedin.com' || hostname.endsWith('.linkedin.com')) return 'linkedin';
  if (hostname === 'indeed.com' || hostname.endsWith('.indeed.com')) return 'indeed';
  if (hostname === 'internshala.com' || hostname.endsWith('.internshala.com')) return 'internshala';
  return null;
}

function detectPlatform() {
  return detectPortal();
}

function getPortalSessionStatus(portal) {
  const url = window.location.href.toLowerCase();
  const loginUrl = {
    naukri: /\/nlogin(?:\/|$)|\/login(?:\/|$)/,
    linkedin: /\/login(?:\/|$)|\/uas\/login/,
    indeed: /\/account\/login|\/auth(?:\/|$)/
  };
  if (loginUrl[portal].test(url)) return 'disconnected';

  const loginSelectors = {
    naukri: ['.nI-gNb-lg-rg__login', 'a[href*="nlogin"]'],
    linkedin: ['a[href*="/login"]', 'button[aria-label*="Sign in" i]'],
    indeed: ['a[href*="/account/login"]', 'button[aria-label*="Sign in" i]']
  };
  if (loginSelectors[portal].some((selector) => document.querySelector(selector))) {
    return 'disconnected';
  }

  const accountSelectors = {
    naukri: ['[class*="userAvatar"]', '[class*="user-name"]', '[class*="userName"]', 'a[href*="mnjuser/homepage"]', 'a[href*="logout"]'],
    linkedin: ['[data-test-global-nav-link="identity"]', '.global-nav__me', 'button[aria-label^="Me" i]'],
    indeed: ['[data-testid*="user-menu" i]', '[data-testid*="userMenu"]', 'a[href*="/account/profile"]']
  };
  return accountSelectors[portal].some((selector) => document.querySelector(selector)) ? 'connected' : null;
}

let lastPortalStatus = null;
function syncPortalSession() {
  const portal = detectPortal();
  const status = portal && portal !== 'internshala' && getPortalSessionStatus(portal);
  if (!status || status === lastPortalStatus) return;
  lastPortalStatus = status;
  chrome.runtime.sendMessage({ action: 'portalConnectionStatus', status }).catch((error) => {
    console.warn('Portal session status could not be sent to JobPilot:', error);
  });
}

const sessionObserver = new MutationObserver(syncPortalSession);
sessionObserver.observe(document.documentElement, { childList: true, subtree: true });
window.setTimeout(syncPortalSession, 1000);

const trackedActivityKeys = new Set();
let activityScanPending = false;

function classifyPortalActivity(text) {
  if (/\b(resume|cv)\b.{0,60}\bdownloaded\b|\bdownloaded\b.{0,60}\b(resume|cv)\b/i.test(text)) {
    return 'resume_downloaded';
  }
  if (/\b(resume|cv)\b.{0,60}\b(viewed|seen)\b|\b(viewed)\b.{0,60}\b(resume|cv)\b/i.test(text)) {
    return 'resume_viewed';
  }
  if (/\b(contact details|phone number|email address)\b.{0,40}\b(viewed|seen)\b|\b(viewed|seen)\b.{0,40}\b(contact details|phone number|email address)\b/i.test(text)) {
    return 'contact_viewed';
  }
  if (/\b(profile|your profile)\b.{0,60}\b(viewed|visited|seen)\b|\b(viewed|visited)\b.{0,60}\b(profile|your profile)\b/i.test(text)) {
    return 'profile_viewed';
  }
  if (/\bprofile bookmarked\b/i.test(text)) return 'profile_bookmarked';
  if (/\bnvite sent\b/i.test(text)) return 'nvite_sent';
  return null;
}

async function recordPortalActivity(portal, eventType, eventText) {
  let eventKey;
  try {
    const stored = await chrome.storage.local.get(['apiToken']);
    if (!stored.apiToken) return;

    const eventKeyBytes = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`${portal}|${eventType}|${eventText.toLowerCase().replace(/\s+/g, ' ').trim()}`)
    );
    eventKey = [...new Uint8Array(eventKeyBytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    if (trackedActivityKeys.has(eventKey)) return;
    trackedActivityKeys.add(eventKey);

    const response = await fetch(`${JP_CONFIG.API_BASE}/api_analytics_recruiter_views.php`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${stored.apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        portal_name: portal,
        event_type: eventType,
        event_text: eventText,
        event_key: eventKey,
        viewed_at: new Date().toISOString()
      })
    });
    if (!response.ok) throw new Error(`Activity sync failed (${response.status})`);
  } catch (error) {
    if (eventKey) trackedActivityKeys.delete(eventKey);
    console.error('Could not sync portal activity:', error);
  }
}

function scanPortalActivity() {
  const portal = detectPortal();
  if (!portal || !['naukri', 'linkedin', 'indeed'].includes(portal)) return;

  const candidateNodes = document.querySelectorAll(
    'li, article, [role="listitem"], [data-testid*="notification" i], [class*="notification" i], [class*="activity" i], [class*="history" i]'
  );
  const lines = new Set();
  for (const element of candidateNodes) {
    if (!isVisible(element)) continue;
    for (const line of (element.innerText || '').split(/\n+/)) {
      const text = line.replace(/\s+/g, ' ').trim();
      if (text && classifyPortalActivity(text)) lines.add(text);
    }
  }

  if (lines.size === 0) {
    for (const line of document.body.innerText.split(/\n+/)) {
      const text = line.replace(/\s+/g, ' ').trim();
      if (text && classifyPortalActivity(text)) lines.add(text);
    }
  }

  for (const text of lines) {
    const eventType = classifyPortalActivity(text);
    if (eventType) void recordPortalActivity(portal, eventType, text);
  }
}

function schedulePortalActivityScan() {
  if (activityScanPending) return;
  activityScanPending = true;
  window.setTimeout(() => {
    activityScanPending = false;
    scanPortalActivity();
  }, 500);
}

new MutationObserver(schedulePortalActivityScan).observe(document.documentElement, {
  childList: true,
  subtree: true,
  characterData: true
});
window.setTimeout(scanPortalActivity, 1500);

function extractTextBySelectors(selectors) {
  if (!selectors) return '';
  if (typeof selectors === 'string') {
    selectors = [selectors];
  }

  for (const selector of selectors) {
    const element = document.querySelector(selector);
    if (element && element.textContent.trim()) {
      return element.textContent.trim();
    }
  }
  return '';
}

class BasePortalAdapter {
  constructor(portal) {
    this.portal = portal;
    this.selectors = JP_CONFIG.SELECTORS[portal];
  }

  detectPortal(url = window.location.href) {
    return detectPortal(url) === this.portal;
  }

  extractJobDetails() {
    const selectors = PLATFORM_SELECTORS[this.portal];
    if (!selectors) return null;
    const datePosted = extractTextBySelectors(selectors.datePosted);
    const skillText = extractTextBySelectors(selectors.skills);
    return {
      portal_name: this.portal,
      url: window.location.href,
      title: extractTextBySelectors(selectors.role),
      company: extractTextBySelectors(selectors.company),
      recruiter_email: document.querySelector(selectors.recruiterEmail)?.getAttribute('href')?.replace(/^mailto:/i, '') || '',
      date_posted: datePosted,
      job_age_days: parseRelativeDateToDays(datePosted),
      required_skills: skillText ? skillText.split(/[,·\n]/).map((skill) => skill.trim()).filter(Boolean) : [],
      location: extractTextBySelectors(selectors.location),
      description: extractTextBySelectors(selectors.description),
      salary: extractTextBySelectors(selectors.salary),
      experience: extractTextBySelectors(selectors.experience),
      scraped_at: new Date().toISOString()
    };
  }

  async fillApplicationForm(candidateProfile) {
    const S = this.selectors;
    const scope = findDialog(S) || document.querySelector('#ia-container form, form[action*="apply" i], form[class*="apply" i]') || document.body;
    if (this.portal === 'internshala') {
      const requiredResume = scope.querySelector('input[type="file"][required]');
      if (requiredResume && !requiredResume.files?.length) throw needsReview('resume upload');
    }
    const answers = buildAnswers(candidateProfile);
    await fillStep(scope, answers, true);
    if (S.choiceSelectors.length) await answerChoiceChips(scope, S, answers, true);
    return true;
  }

  async submitApplication() {
    const submit = findButton(this.selectors.finalSubmitTexts, findDialog(this.selectors) || document, 'exact', this.selectors.externalApplyTexts);
    if (!submit) return false;
    submit.click();
    return true;
  }
}

class NaukriAdapter extends BasePortalAdapter {
  constructor() { super('naukri'); }
}

class LinkedInAdapter extends BasePortalAdapter {
  constructor() { super('linkedin'); }
}

class IndeedAdapter extends BasePortalAdapter {
  constructor() { super('indeed'); }
}

class InternshalaAdapter extends BasePortalAdapter {
  constructor() { super('internshala'); }
}

const PORTAL_ADAPTERS = [
  new NaukriAdapter(),
  new LinkedInAdapter(),
  new IndeedAdapter(),
  new InternshalaAdapter()
];

function createPortalAdapter(url = window.location.href) {
  return PORTAL_ADAPTERS.find((adapter) => adapter.detectPortal(url)) || null;
}

function extractJobInfo() {
  const adapter = createPortalAdapter();
  const jobInfo = adapter?.extractJobDetails();
  if (!jobInfo) return null;
  jobInfo.platform = adapter.portal;
  jobInfo.role = jobInfo.title;

  const urlMatch = window.location.href.match(/jobs\/view\/(\d+)|job\/(\d+)|view\/(\d+)/);
  if (urlMatch) {
    jobInfo.source_job_id = urlMatch[1] || urlMatch[2] || urlMatch[3];
  }

  return jobInfo;
}

// ============================================================
// Helpers
// ============================================================
function norm(t) {
  return (t || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function randomSleep(minMs, maxMs) {
  return sleep(minMs + Math.random() * (maxMs - minMs));
}

async function waitFor(fn, timeoutMs, stepMs = 500) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const value = fn();
    if (value) return value;
    await sleep(stepMs);
  }
  return null;
}

function isVisible(el) {
  if (!el || el.disabled) return false;
  const rect = el.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = getComputedStyle(el);
  return style.visibility !== 'hidden' && style.display !== 'none';
}

// Find a visible button by its text. mode: 'exact' or 'includes'.
function findButton(texts, scope, mode, excludeTexts) {
  const els = (scope || document).querySelectorAll('button, [role="button"], a, input[type="button"], input[type="submit"]');
  for (const el of els) {
    if (!isVisible(el)) continue;
    const label = norm(el.innerText || el.value || el.getAttribute('aria-label') || '');
    if (!label) continue;
    if (excludeTexts && excludeTexts.some(x => label.includes(x))) continue;
    const hit = mode === 'includes' ? texts.some(x => label.includes(x)) : texts.includes(label);
    if (hit) return el;
  }
  return null;
}

// ============================================================
// Profile and answers
// ============================================================
async function getUserProfile() {
  const result = await chrome.storage.local.get(['userProfile']);
  return result.userProfile || {};
}

// Builds {keyword: answer}. Your own "keyword = answer" lines override the built-in ones.
function buildAnswers(profile) {
  const answers = {};
  const set = (keys, value) => { if (value) keys.forEach(k => { answers[k] = String(value); }); };
  set(['first name', 'firstname'], profile.firstName);
  set(['last name', 'lastname'], profile.lastName);
  set(['email', 'e-mail'], profile.email);
  set(['mobile', 'phone', 'contact number'], profile.phone);
  set(['cover letter'], profile.coverLetter);
  set(['professional summary', 'resume summary', 'about yourself', 'tell me about yourself'], profile.summary);

  (profile.answersText || '').split('\n').forEach(line => {
    const i = line.indexOf('=');
    if (i > 0) {
      const key = norm(line.slice(0, i));
      const value = line.slice(i + 1).trim();
      if (key && value) answers[key] = value;
    }
  });
  return answers;
}

// Longest matching keyword wins. Returns null when nothing matches (never guesses).
function lookupAnswer(questionText, answers) {
  const q = norm(questionText);
  const keys = Object.keys(answers).sort((a, b) => b.length - a.length);
  for (const key of keys) {
    if (q.includes(key)) return answers[key];
  }
  return null;
}

function getQuestionText(el) {
  const parts = [];
  const add = t => { t = norm(t); if (t) parts.push(t); };
  add(el.getAttribute('aria-label'));
  add(el.getAttribute('placeholder'));
  add(el.getAttribute('name'));
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (label) add(label.innerText);
  }
  const wrap = el.closest('label');
  if (wrap) add(wrap.innerText);
  let parent = el.parentElement;
  for (let i = 0; i < 3 && parent; i++, parent = parent.parentElement) {
    const text = norm(parent.innerText);
    if (text && text.length <= 300) { add(text); break; }
  }
  return parts.join(' | ').slice(0, 500);
}

function setValue(el, value) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype
    : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype
    : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
}

function needsReview(question) {
  return new Error('needs_review: ' + (question || 'unknown field').slice(0, 150));
}

// Fills the visible fields of one form step.
// strict = true: a required field without a saved answer STOPS the job (needs_review). No guessing.
async function fillStep(scope, answers, strict) {
  let filled = 0;
  const isRequired = el => el.required || el.getAttribute('aria-required') === 'true';

  // text / number / textarea / select
  const controls = [...scope.querySelectorAll(
    'input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]):not([type="file"]):not([type="submit"]):not([type="button"]), textarea, select'
  )].filter(isVisible);

  for (const el of controls) {
    const isSelect = el.tagName === 'SELECT';
    if (el.value && el.value.trim()) continue; // already filled

    const question = getQuestionText(el);
    let answer = null;
    if (el.type === 'email') answer = answers['email'] || null;
    else if (el.type === 'tel') answer = answers['phone'] || null;
    if (!answer) answer = lookupAnswer(question, answers);

    if (!answer) {
      if (strict && isRequired(el)) throw needsReview(question);
      continue;
    }

    if (isSelect) {
      const wanted = norm(answer);
      const option = [...el.options].find(o => norm(o.text) === wanted) || [...el.options].find(o => norm(o.text).includes(wanted));
      if (!option) {
        if (strict && isRequired(el)) throw needsReview(question);
        continue;
      }
      setValue(el, option.value);
    } else {
      setValue(el, answer);
    }
    filled++;
    await randomSleep(300, 900);
  }

  // radio groups
  const groups = {};
  scope.querySelectorAll('input[type="radio"]').forEach(r => {
    if (r.disabled) return;
    (groups[r.name || r.id] = groups[r.name || r.id] || []).push(r);
  });
  for (const radios of Object.values(groups)) {
    if (radios.some(r => r.checked)) continue;
    let container = radios[0].parentElement;
    for (let i = 0; i < 4 && container && container.querySelectorAll('input[type="radio"]').length < radios.length; i++) {
      container = container.parentElement;
    }
    const question = norm(container ? container.innerText : '').slice(0, 300);
    const answer = lookupAnswer(question, answers);
    const labelOf = r => (r.id && document.querySelector(`label[for="${CSS.escape(r.id)}"]`)) || r.closest('label') || r.parentElement;
    const wanted = answer ? norm(answer) : null;
    const pick = wanted
      ? (radios.find(r => norm(labelOf(r)?.innerText) === wanted) || radios.find(r => norm(labelOf(r)?.innerText).includes(wanted)))
      : null;
    if (!pick) {
      if (strict && radios.some(isRequired)) throw needsReview(question);
      continue;
    }
    (labelOf(pick) || pick).click();
    filled++;
    await randomSleep(300, 900);
  }

  if (strict) {
    const uncheckedRequired = [...scope.querySelectorAll('input[type="checkbox"][required], input[type="checkbox"][aria-required="true"]')]
      .find((checkbox) => isVisible(checkbox) && !checkbox.checked);
    if (uncheckedRequired) throw needsReview(getQuestionText(uncheckedRequired));
  }

  return filled;
}

// Chat-style questions with answer chips (only inside a popup/dialog).
async function answerChoiceChips(scope, S, answers, strict) {
  const chips = [...scope.querySelectorAll(S.choiceSelectors.join(','))].filter(isVisible);
  if (chips.length === 0) return 0;

  let question = '';
  for (const sel of S.botMessageSelectors) {
    const msgs = [...scope.querySelectorAll(sel)].filter(isVisible);
    if (msgs.length) { question = norm(msgs[msgs.length - 1].innerText); break; }
  }
  if (!question) question = norm(scope.innerText).slice(-250);

  const answer = lookupAnswer(question, answers);
  const wanted = answer ? norm(answer) : null;
  const pick = wanted
    ? (chips.find(c => norm(c.innerText) === wanted) || chips.find(c => norm(c.innerText).includes(wanted)))
    : null;
  if (!pick) {
    if (strict) throw needsReview(question);
    return 0;
  }
  pick.click();
  await randomSleep(600, 1400);
  return 1;
}

// ============================================================
// Page state checks
// ============================================================
function findDialog(S) {
  for (const sel of S.dialogSelectors) {
    const els = [...document.querySelectorAll(sel)].filter(isVisible);
    if (els.length) return els[els.length - 1];
  }
  return null;
}

function findApplyButton(S) {
  for (const sel of S.applyButtonSelectors) {
    for (const el of document.querySelectorAll(sel)) {
      if (!isVisible(el)) continue;
      const label = norm(el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title'));
      const blocked = S.externalApplyTexts.concat(S.loginTexts).some(x => label.includes(x));
      const isApplyAction = S.applyButtonTexts.some(text => label === norm(text));
      if (!blocked && isApplyAction && label !== S.appliedButtonText) return el;
    }
  }
  return findButton(S.applyButtonTexts, document, 'exact', S.externalApplyTexts.concat(S.loginTexts));
}

// Applied ONLY when the page really says so. No guessing.
function detectSuccess(S) {
  const body = norm(document.body.innerText);
  if (
    location.pathname.toLowerCase().includes('/myapply/saveapply') &&
    /\bapplied to\b/.test(body)
  ) return true;
  if (S.successPhrases.some(p => body.includes(p))) return true;
  for (const sel of S.applyButtonSelectors) {
    const el = document.querySelector(sel);
    if (el && norm(el.innerText) === S.appliedButtonText) return true;
  }
  return false;
}

function detectCaptcha(S) {
  if (S.captchaSelectors.some(sel => [...document.querySelectorAll(sel)].some(isVisible))) return true;
  const body = norm(document.body.innerText).slice(0, 4000);
  return S.captchaPhrases.some(p => body.includes(p));
}

function isLoginPage(S) {
  const url = location.href.toLowerCase();
  if (S.loginUrlParts.some(p => url.includes(p))) return true;
  return !!findButton(S.loginTexts, document, 'includes');
}

// ============================================================
// Naukri: apply to one job
// ============================================================
let jpAutomationRunning = false;

async function executeAutomation(jobData) {
  if (jpAutomationRunning) return;
  jpAutomationRunning = true;

  let atsAnalysis = null;
  const report = (action, reason) => {
    const msg = { action, job_id: jobData.id, portal_name: jobData.portal_name };
    if (reason) msg.error = reason;
    if (atsAnalysis) msg.ats_analysis = atsAnalysis;
    chrome.runtime.sendMessage(msg).catch(() => {});
  };
  const fail = reason => { console.log('JobPilot: failed ->', reason); report('automationFailed', reason); };

  try {
    const adapter = createPortalAdapter();
    const jobPortal = String(jobData.portal_name || '').toLowerCase();
    if (!adapter || adapter.portal !== jobPortal) return fail('portal_not_supported');
    await waitFor(() => document.readyState === 'complete', 15000);
    await randomSleep(2500, 5000); // let the page settle, behave like a person

    const S = adapter.selectors;
    if (detectCaptcha(S)) return fail('captcha');
    if (isLoginPage(S)) return fail('login_required');
    if (detectSuccess(S)) return fail('already_applied');

    const jobInfo = extractJobInfo();
    const stored = await chrome.storage.local.get(['apiToken']);
    const atsResponse = await fetch(`${JP_CONFIG.API_BASE}/api_ats_analyze.php`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${jpNormalizeApiToken(stored.apiToken)}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        job_description: jobInfo.description,
        job_title: jobInfo.title || jobData.job_title || '',
        company_name: jobInfo.company || jobData.company || ''
      })
    }).catch((error) => {
      console.warn('ATS analysis request failed; continuing with application:', error);
      return null;
    });
    const atsData = atsResponse ? await atsResponse.json().catch(() => ({})) : {};
    if (!atsResponse || !atsResponse.ok || !atsData.success || !atsData.data) {
      console.warn('ATS analysis unavailable; continuing with application:', atsData.error || `ATS check failed (${atsResponse?.status || 'network error'})`);
    } else {
      atsAnalysis = atsData.data;
    }

    if (adapter.portal !== 'naukri') {
      return await executeAdapterAutomation(jobData, adapter, report, fail, atsAnalysis);
    }

    const applyButton = await waitFor(() => findApplyButton(S), 12000);
    if (!applyButton) {
      if (findButton(S.externalApplyTexts, document, 'includes')) return fail('external_apply');
      return fail('apply_button_not_found');
    }

    const profile = await getUserProfile();
    if (atsAnalysis?.tailored_summary) profile.summary = atsAnalysis.tailored_summary;
    if (atsAnalysis?.cover_letter) profile.coverLetter = atsAnalysis.cover_letter;
    const answers = buildAnswers(profile);

    await randomSleep(1000, 3000);
    applyButton.click();

    let lastSignature = '';
    let stuck = 0;

    for (let step = 1; step <= JP_CONFIG.MAX_STEPS; step++) {
      await randomSleep(1800, 3500);

      if (detectCaptcha(S)) return fail('captcha');
      if (isLoginPage(S)) return fail('login_required');
      if (detectSuccess(S)) {
        report('automationComplete');
        return;
      }
      if (!location.hostname.endsWith('naukri.com')) return fail('external_apply');

      const dialog = findDialog(S);
      const scope = dialog || document.body;

      await fillStep(scope, answers, !!dialog);
      if (dialog) await answerChoiceChips(dialog, S, answers, true);

      const next = findButton(S.stepButtonTexts, scope, 'exact', S.externalApplyTexts);
      if (next) {
        await randomSleep(800, 2000);
        next.click();
      }

      // No progress (same screen, nothing clicked) twice in a row -> stop.
      const signature = norm(scope.innerText).slice(0, 400);
      stuck = (signature === lastSignature && !next) ? stuck + 1 : 0;
      lastSignature = signature;
      if (stuck >= 2) return fail('not_confirmed: form did not progress');
    }

    await randomSleep(1500, 2500);
    if (detectSuccess(S)) {
      report('automationComplete');
      return;
    }
    return fail('not_confirmed');
  } catch (error) {
    const message = (error && error.message) || String(error);
    console.error('JobPilot automation error:', message);
    return fail(message.startsWith('needs_review') ? message : 'error: ' + message.slice(0, 200));
  } finally {
    jpAutomationRunning = false;
  }
}

async function executeAdapterAutomation(jobData, adapter, report, fail, atsAnalysis) {
  const S = adapter.selectors;
  await waitFor(() => document.readyState === 'complete', 15000);
  await randomSleep(2500, 5000);

  if (detectCaptcha(S)) return fail('captcha');
  if (isLoginPage(S)) return fail('login_required');
  if (detectSuccess(S)) return fail('already_applied');

  const applyButton = await waitFor(() => findApplyButton(S), 12000);
  if (!applyButton) {
    if (findButton(S.externalApplyTexts, document, 'includes')) return fail('external_apply');
    return fail('apply_button_not_found');
  }

  const profile = await getUserProfile();
  if (atsAnalysis?.tailored_summary) profile.summary = atsAnalysis.tailored_summary;
  if (atsAnalysis?.cover_letter) profile.coverLetter = atsAnalysis.cover_letter;
  await randomSleep(1000, 3000);
  applyButton.click();

  let lastSignature = '';
  let stuck = 0;
  for (let step = 1; step <= JP_CONFIG.MAX_STEPS; step++) {
    await randomSleep(1800, 3500);
    if (detectCaptcha(S)) return fail('captcha');
    if (isLoginPage(S)) return fail('login_required');
    if (detectSuccess(S)) {
      report('automationComplete');
      return;
    }
    if (!adapter.detectPortal()) return fail('external_apply');

    const scope = findDialog(S) || document.querySelector('#ia-container form, form[action*="apply" i], form[class*="apply" i]') || document.body;
    try {
      await adapter.fillApplicationForm(profile);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('needs_review:')) return fail(error.message);
      throw error;
    }

    const next = findButton(S.stepButtonTexts, scope, 'exact', S.externalApplyTexts.concat(S.finalSubmitTexts));
    if (next) {
      await randomSleep(800, 2000);
      next.click();
    } else {
      const submitted = await adapter.submitApplication();
      if (!submitted) return fail('needs_review: final submit button not found');
      await randomSleep(2000, 4000);
      if (detectSuccess(S)) {
        report('automationComplete');
        return;
      }
    }

    const signature = norm(scope.innerText).slice(0, 400);
    stuck = signature === lastSignature && !next ? stuck + 1 : 0;
    lastSignature = signature;
    if (stuck >= 2) return fail('not_confirmed: form did not progress');
  }

  await randomSleep(1500, 2500);
  if (detectSuccess(S)) {
    report('automationComplete');
    return;
  }
  return fail('not_confirmed');
}

// ============================================================
// Naukri: collect jobs from a search results page
// ============================================================
function collectNaukriJobs() {
  const S = JP_CONFIG.SELECTORS.naukri;
  const seen = new Set();
  const jobs = [];

  const add = (title, company, href, card) => {
    title = (title || '').replace(/\s+/g, ' ').trim();
    company = (company || '').replace(/\s+/g, ' ').trim();
    if (!title || !company || !href) return;

    // Pre-filter: skip external company site apply links
    const cardText = card ? card.innerText.toLowerCase() : '';
    if (S.externalApplyTexts.some(text => cardText.includes(text))) {
      return; // Skip external apply jobs
    }

    let url;
    try { url = new URL(href, location.href); } catch (e) { return; }
    if (detectPortal(url.href) !== 'naukri' || !url.pathname.includes('job-listings-')) return;
    const clean = url.origin + url.pathname;
    if (seen.has(clean)) return;
    seen.add(clean);
    const postedDateText = card
      ? [...card.querySelectorAll(S.cardPostedDateSelectors.join(','))]
        .map((element) => (element.innerText || element.textContent || element.getAttribute('datetime') || element.getAttribute('aria-label') || element.getAttribute('title') || '').trim())
        .find(Boolean) || ''
      : '';
    const salaryText = extractSalaryText(card, S.cardSalarySelectors);
    const requiredSkills = extractCardSkills(card, S.cardSkillSelectors);
    jobs.push({
      job_title: title,
      company,
      portal_name: 'Naukri',
      job_url: clean,
      posted_date_text: postedDateText,
      job_age_days: parseRelativeDateToDays(postedDateText),
      salary_text: salaryText,
      required_skills: requiredSkills
    });
  };

  document.querySelectorAll(S.cardSelectors.join(',')).forEach(card => {
    const a = card.querySelector(S.cardTitleSelectors.join(','));
    const c = card.querySelector(S.cardCompanySelectors.join(','));
    if (a && a.href) add(a.innerText || a.title, c ? c.innerText : '', a.href, card);
  });

  if (jobs.length === 0) {
    document.querySelectorAll(S.jobLinkSelector).forEach(a => {
      const card = a.closest('article, div[class*="tuple" i], div[class*="job" i]');
      const c = card ? card.querySelector(S.cardCompanySelectors.join(',')) : null;
      add(a.innerText || a.title, c ? c.innerText : '', a.href, card);
    });
  }

  return jobs.slice(0, 50);
}

function collectJobsForPortal(portal) {
  if (portal === 'naukri') return collectNaukriJobs();
  const selectors = JP_CONFIG.SELECTORS[portal];
  if (!selectors) return [];
  const portalNames = { linkedin: 'LinkedIn', indeed: 'Indeed', internshala: 'Internshala' };
  const cards = new Set(document.querySelectorAll(selectors.cardSelectors.join(',')));
  if (portal === 'indeed') {
    cards.forEach((card) => {
      if (card.tagName === 'A') cards.delete(card);
    });
  }
  document.querySelectorAll(selectors.jobLinkSelector).forEach((link) => {
    const card = portal === 'indeed'
      ? link.closest('.job_seen_beacon') || link.closest('li') || link.closest('[data-jk]')
      : link.closest('li[data-occludable-job-id], li, article, [data-jk], .job-card-container, .base-card, .individual_internship');
    if (card) cards.add(card);
  });
  const seen = new Set();
  const jobs = [];
  cards.forEach((card) => {
    const link = card.querySelector(selectors.jobLinkSelector);
    const title = card.querySelector(selectors.cardTitleSelectors.join(','));
    const company = card.querySelector(selectors.cardCompanySelectors.join(','));
    const posted = [...card.querySelectorAll(selectors.cardPostedDateSelectors.join(','))]
      .map((element) => (element.innerText || element.textContent || element.getAttribute('datetime') || element.getAttribute('aria-label') || element.getAttribute('title') || '').trim())
      .find(Boolean) || '';
    const salaryText = extractSalaryText(card, selectors.cardSalarySelectors);
    const requiredSkills = extractCardSkills(card, selectors.cardSkillSelectors);
    const jobTitle = title?.innerText || title?.textContent || link?.innerText || link?.getAttribute('aria-label') || '';
    const companyName = company?.innerText || company?.textContent || '';
    if (!link || !jobTitle.trim() || !companyName.trim() || !link.href) return;
    const url = new URL(link.href, location.href);
    if (detectPortal(url.href) !== portal) return;
    let clean;
    if (portal === 'indeed') {
      const jobKey = card.getAttribute('data-jk') ||
        card.querySelector('[data-jk]')?.getAttribute('data-jk') ||
        link.getAttribute('data-jk') ||
        url.searchParams.get('jk');
      if (!jobKey) return;
      clean = `${location.origin}/viewjob?jk=${encodeURIComponent(jobKey)}`;
    } else {
      clean = `${url.origin}${url.pathname}`;
    }
    if (seen.has(clean)) return;
    seen.add(clean);
    jobs.push({
      job_title: jobTitle.trim(),
      company: companyName.trim(),
      portal_name: portalNames[portal],
      job_url: clean,
      posted_date_text: posted,
      job_age_days: parseRelativeDateToDays(posted),
      salary_text: salaryText,
      required_skills: requiredSkills
    });
  });
  return jobs.slice(0, 50);
}

// ============================================================
// Messages from background / side panel
// ============================================================
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getJobInfo') {
    sendResponse({ jobInfo: extractJobInfo() });
    return false;
  }

  if (request.action === 'syncJob') {
    syncJobInfo(extractJobInfo()).then(result => sendResponse(result));
    return true;
  }

  if (request.action === 'fillForm') {
    (async () => {
      try {
        const S = JP_CONFIG.SELECTORS.naukri;
        const answers = buildAnswers(await getUserProfile());
        await fillStep(findDialog(S) || document.body, answers, false); // manual fill: never throws
        sendResponse({ success: true });
      } catch (e) {
        sendResponse({ success: false });
      }
    })();
    return true;
  }

  if (request.action === 'collectJobs') {
    const portal = detectPortal();
    sendResponse({ jobs: portal ? collectJobsForPortal(portal) : [] });
    return false;
  }

  if (request.action === 'verifyApplySuccess') {
    const adapter = createPortalAdapter();
    sendResponse({ success: !!adapter && detectSuccess(adapter.selectors) });
    return false;
  }

  if (request.action === 'startAutomation') {
    executeAutomation(request.jobData);
    sendResponse({ success: true });
    return false;
  }

  return false;
});

// Send job info to backend API
async function syncJobInfo(jobInfo) {
  const API_BASE = JP_CONFIG.API_BASE;

  try {
    const result = await chrome.storage.local.get(['apiToken']);
    const token = result.apiToken;

    if (!token) {
      console.log('No API token found. Please set it in the side panel.');
      return { success: false, message: 'No API token' };
    }

    const response = await fetch(`${API_BASE}/api_applications.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(jobInfo)
    });

    const data = await response.json();
    console.log('Job synced successfully:', data);
    return data;

  } catch (error) {
    console.error('Failed to sync job:', error);
    return { success: false, message: error.message };
  }
}

// Auto-detect and sync job info when page loads
window.addEventListener('load', () => {
  const jobInfo = extractJobInfo();
  if (jobInfo && (jobInfo.company || jobInfo.role)) {
    console.log('Job info detected:', jobInfo);

    chrome.runtime.sendMessage({
      action: 'jobInfoDetected',
      jobInfo: jobInfo
    });
  }
});

// Also detect on URL changes (for SPA navigation)
let lastUrl = location.href;
new MutationObserver(() => {
  const url = location.href;
  if (url !== lastUrl) {
    lastUrl = url;
    const jobInfo = extractJobInfo();
    if (jobInfo && (jobInfo.company || jobInfo.role)) {
      console.log('Job info detected on navigation:', jobInfo);
      chrome.runtime.sendMessage({
        action: 'jobInfoDetected',
        jobInfo: jobInfo
      });
    }
  }
}).observe(document, { subtree: true, childList: true });
