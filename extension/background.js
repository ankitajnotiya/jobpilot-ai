// JobPilot AI Background Service Worker
// Runs the auto-apply loop: one job at a time, random delays, work hours, daily limit,
// stop on captcha/login, pause after repeated failures. State is kept in chrome.storage
// so it survives service worker restarts.

importScripts('config.js');

const ALARM_NAME = 'jp-poll';
const PENDING_REPORTS_KEY = 'jpPendingReports';

// ------------------------------------------------------------
// Time helpers (IST)
// ------------------------------------------------------------
function istDate() {
  return new Date(Date.now() + JP_CONFIG.UTC_OFFSET_MIN * 60000);
}
function automationPortals() {
  return JP_CONFIG.AUTOMATION_PORTALS.map((portal) => portal.toLowerCase());
}
function portalName(portal) {
  return JP_CONFIG.AUTOMATION_PORTALS.find((item) => item.toLowerCase() === String(portal || '').toLowerCase()) || null;
}
function isPortalUrlAllowed(value, portal) {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    const configuredName = portalName(portal);
    const domains = configuredName && JP_CONFIG.PORTAL_HOSTS[configuredName];
    return !!domains && domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
  } catch (error) {
    return false;
  }
}
function currentPortal(state) {
  const portals = JP_CONFIG.AUTOMATION_PORTALS;
  const index = Number.isInteger(state.currentPortalIndex) ? state.currentPortalIndex : 0;
  return portals[index] || portals[0];
}
async function advancePortal(state) {
  const portals = JP_CONFIG.AUTOMATION_PORTALS;
  const nextIndex = (state.currentPortalIndex + 1) % portals.length;
  await setState({ currentPortalIndex: nextIndex });
  return portals[nextIndex];
}
function todayKey() {
  return istDate().toISOString().slice(0, 10);
}
function inWorkHours() {
  const hour = istDate().getUTCHours();
  return hour >= JP_CONFIG.WORK_HOURS.start && hour < JP_CONFIG.WORK_HOURS.end;
}
function dailyLimit() {
  return Math.min(80, JP_CONFIG.DAILY_LIMIT); // 20 per supported portal, at most 80 total
}
function randomDelayMs() {
  const sec = JP_CONFIG.MIN_DELAY_SEC + Math.random() * (JP_CONFIG.MAX_DELAY_SEC - JP_CONFIG.MIN_DELAY_SEC);
  return Math.round(sec * 1000);
}
function makePortalSwitchNotice(fromPortal, toPortal) {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    fromPortal,
    toPortal,
    completedApplications: JP_CONFIG.MAX_APPLICATIONS_PER_PORTAL,
    createdAt: Date.now()
  };
}
function publishPortalSwitchNotice(notice) {
  chrome.runtime.sendMessage({ action: 'portalSwitched', notice }).catch((error) => {
    if (!error.message.includes('Receiving end does not exist')) {
      console.warn('Portal switch notification could not be delivered:', error);
    }
  });
}

// ------------------------------------------------------------
// State
// ------------------------------------------------------------
const DEFAULT_STATE = {
  enabled: false,
  pausedReason: null,
  consecutiveFailures: 0,
  day: '',
  appliedToday: 0,
  currentPortalIndex: 0,
  portalApplied: {},
  nextAllowedAt: 0,
  activeJob: null, // { id, tabId, portal_name, startedAt, messageSent }
  note: 'Stopped'
};

async function getState() {
  const { jpState } = await chrome.storage.local.get(['jpState']);
  const state = Object.assign({}, DEFAULT_STATE, jpState || {});
  if (state.day !== todayKey()) {
    state.day = todayKey();
    state.appliedToday = 0;
    state.portalApplied = {};
    state.currentPortalIndex = 0;
  }
  return state;
}

async function setState(patch) {
  const state = Object.assign(await getState(), patch);
  await chrome.storage.local.set({ jpState: state });
  return state;
}

async function getToken() {
  const { apiToken, apiUrl } = await chrome.storage.local.get(['apiToken', 'apiUrl']);
  const token = jpNormalizeApiToken(apiToken);
  if (token && token !== apiToken) {
    await chrome.storage.local.set({ apiToken: token });
  }
  if (apiUrl && JP_CONFIG.API_BASE !== apiUrl) {
    JP_CONFIG.API_BASE = apiUrl;
  }
  return token || null;
}

async function savePortalConnection(portalName, status) {
  const token = await getToken();
  if (!token) {
    console.warn('Portal status was not synced: no API token is configured');
    return;
  }

  const response = await fetch(`${JP_CONFIG.API_BASE}/api/dashboard/portals`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ portal_name: portalName, status })
  });

  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || `Portal status sync failed (${response.status})`);
  }
}

// ------------------------------------------------------------
// Lifecycle
// ------------------------------------------------------------
chrome.action.onClicked.addListener((tab) => {
  chrome.sidePanel.open({ windowId: tab.windowId });
});

// ------------------------------------------------------------
// Main loop (runs after Start and after each job completion)
// ------------------------------------------------------------
let ticking = false;
let flushingReports = false;

async function tick() {
  if (ticking) {
    console.log('Tick already running, skipping');
    return;
  }
  ticking = true;
  console.log('Tick started');
  try {
    await flushPendingReports();
    let state = await getState();
    console.log('Tick state check:', { enabled: state.enabled, pausedReason: state.pausedReason, activeJob: !!state.activeJob });
    if (!state.enabled || state.pausedReason) {
      console.log('Tick stopped: enabled=', state.enabled, 'pausedReason=', state.pausedReason);
      return;
    }

    // Watchdog: a job that takes too long is failed.
    if (state.activeJob) {
      if (state.activeJob.messageSent) {
        try {
          const confirmation = await chrome.tabs.sendMessage(state.activeJob.tabId, { action: 'verifyApplySuccess' });
          if (confirmation && confirmation.success) {
            await finishJob(true);
            return;
          }
        } catch (error) {
          if (Date.now() - state.activeJob.startedAt > JP_CONFIG.JOB_TIMEOUT_SEC * 1000) {
            console.warn('Could not verify the active application before its timeout:', error);
          }
        }
      }
      if (Date.now() - state.activeJob.startedAt > JP_CONFIG.JOB_TIMEOUT_SEC * 1000) {
        await finishJob(false, 'timeout');
      } else {
        setTimeout(() => tick(), 5000);
      }
      return;
    }

    if (!inWorkHours()) {
      await setState({ note: `Waiting: outside work hours (${JP_CONFIG.WORK_HOURS.start}:00-${JP_CONFIG.WORK_HOURS.end}:00 IST)` });
      // Still retry every 30 seconds to check if work hours started
      setTimeout(() => tick(), 30000);
      return;
    }
    if (state.appliedToday >= dailyLimit()) {
      await setState({ note: `Daily limit reached (${state.appliedToday}/${dailyLimit()}). Resumes tomorrow.` });
      // Still retry every 5 minutes to check if limit reset
      setTimeout(() => tick(), 300000);
      return;
    }
    if (Date.now() < state.nextAllowedAt) {
      const wait = Math.ceil((state.nextAllowedAt - Date.now()) / 1000);
      await setState({ note: `Waiting ${wait}s before next application` });
      // Schedule tick when wait is over
      setTimeout(() => tick(), state.nextAllowedAt - Date.now());
      return;
    }

    const token = await getToken();
    if (!token) {
      await setState({ enabled: false, pausedReason: 'no_token', note: 'Paused: save your API token in the side panel' });
      return;
    }

    const portal = currentPortal(state);
    if (!portal) {
      await setState({ enabled: false, pausedReason: 'no_portals_configured', note: 'Paused: no automation portals are configured' });
      return;
    }

    const response = await fetch(`${JP_CONFIG.API_BASE}/api_job_queue.php?portal_name=${encodeURIComponent(portal)}`, {
      method: 'GET',
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (response.status === 401) {
      await setState({ enabled: false, pausedReason: 'auth_failed', note: 'Paused: API token invalid or expired' });
      return;
    }
    const data = await response.json();
    if (!response.ok || !data.success) {
      await setState({ note: 'Backend error, will retry in 5s' });
      setTimeout(() => tick(), 5000);
      return;
    }

    const quota = data.data.daily_quota;
    if (quota) {
      const portalApplied = Object.assign({}, state.portalApplied || {});
      if (Number.isFinite(quota.portal_used)) portalApplied[portal.toLowerCase()] = quota.portal_used;
      state.portalApplied = portalApplied;
      await setState({ appliedToday: quota.used, portalApplied });
    }

    if (data.data.reason === 'daily_limit_reached') {
      await setState({ note: `Daily limit reached (${quota.used}/${quota.total}). Resumes tomorrow.` });
      // Retry after 5 minutes in case limit resets
      setTimeout(() => tick(), 300000);
      return;
    }
    if (data.data.reason === 'portal_limit_reached') {
      const currentIndex = JP_CONFIG.AUTOMATION_PORTALS.findIndex((item) => item.toLowerCase() === portal.toLowerCase());
      const nextIndex = (currentIndex + 1) % JP_CONFIG.AUTOMATION_PORTALS.length;
      const portalApplied = Object.assign({}, state.portalApplied || {});
      portalApplied[portal.toLowerCase()] = JP_CONFIG.MAX_APPLICATIONS_PER_PORTAL;
      const notice = makePortalSwitchNotice(portal, JP_CONFIG.AUTOMATION_PORTALS[nextIndex]);
      await setState({
        currentPortalIndex: nextIndex,
        portalApplied,
        portalSwitchNotice: notice,
        note: `${portal} limit reached (${JP_CONFIG.MAX_APPLICATIONS_PER_PORTAL}). Moving to ${JP_CONFIG.AUTOMATION_PORTALS[nextIndex]}.`
      });
      publishPortalSwitchNotice(notice);
      setTimeout(() => tick(), 1000);
      return;
    }
    if (data.data.jobs.length === 0) {
      if (data.data.reason === 'busy') {
        await setState({ note: 'Waiting: another job is in progress' });
        setTimeout(() => tick(), 5000);
        return;
      }

      const nextPortal = await advancePortal(state);
      const completedPass = nextPortal === JP_CONFIG.AUTOMATION_PORTALS[0];
      await setState({
        note: completedPass
          ? 'No queued jobs found on any portal. Collect jobs from supported search pages.'
          : `No ${portal} jobs queued. Checking ${nextPortal} next.`
      });
      setTimeout(() => tick(), completedPass ? 30000 : 1000);
      return;
    }

    const job = data.data.jobs[0];
    if (String(job.portal_name || '').toLowerCase() !== portal.toLowerCase() || !isPortalUrlAllowed(job.job_url, portal)) {
      console.error('Ignoring queue item with mismatched portal or URL:', { job_id: job.id, portal });
      const report = {
        job_id: job.id,
        status: 'failed',
        portal_name: job.portal_name,
        reason: 'external_apply'
      };
      await queuePendingReport(report);
      await flushPendingReports();
      await setState({ note: `Skipped unsafe ${portal} queue item; checking the next job.` });
      setTimeout(() => tick(), 1000);
      return;
    }
    await startJob(job);
  } catch (error) {
    console.error('JobPilot tick error:', error);
    await setState({ note: 'Backend not reachable, will retry' });
  } finally {
    ticking = false;
  }
}

// ------------------------------------------------------------
// One job
// ------------------------------------------------------------
async function startJob(job) {
  const portal = portalName(job.portal_name);
  if (!portal || !isPortalUrlAllowed(job.job_url, portal)) {
    throw new Error('Queue returned a job URL outside its configured portal');
  }
  const tab = await chrome.tabs.create({ active: false, url: job.job_url });
  await setState({
    activeJob: { id: job.id, tabId: tab.id, portal_name: job.portal_name, startedAt: Date.now(), messageSent: false, ats_analysis: null },
    note: `Applying: ${job.job_title} at ${job.company}`
  });
}

// When the job tab finishes loading, tell its content script to start. Also catches redirects off-portal.
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  const state = await getState();
  const job = state.activeJob;
  if (!job || job.tabId !== tabId) return;

  if (changeInfo.url && !isPortalUrlAllowed(changeInfo.url, job.portal_name)) {
    await finishJob(false, 'external_apply');
    return;
  }

  if (changeInfo.status === 'complete' && job.messageSent) {
    try {
      const result = await chrome.tabs.sendMessage(tabId, { action: 'verifyApplySuccess' });
      if (result && result.success) await finishJob(true);
    } catch (error) {
      console.warn(`Unable to verify ${portalName(job.portal_name)} application confirmation:`, error);
    }
    if (isApplyConfirmationUrl(tab.url || changeInfo.url)) return;
  }

  if (changeInfo.status === 'complete' && !job.messageSent) {
    await setState({ activeJob: Object.assign({}, job, { messageSent: true }) });
    sendStartMessage(tabId, job, 0);
  }
});

function isApplyConfirmationUrl(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (url.hostname === 'naukri.com' || url.hostname.endsWith('.naukri.com')) &&
      url.pathname.toLowerCase().includes('/myapply/saveapply');
  } catch (error) {
    return false;
  }
}

function sendStartMessage(tabId, job, attempt) {
  chrome.tabs.sendMessage(tabId, { action: 'startAutomation', jobData: { id: job.id, portal_name: job.portal_name } })
    .catch(async () => {
      if (attempt < 5) {
        setTimeout(() => sendStartMessage(tabId, job, attempt + 1), 1500);
      } else {
        await finishJob(false, 'error: page script did not start');
      }
    });
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const state = await getState();
  if (state.activeJob && state.activeJob.tabId === tabId) {
    await finishJob(false, 'error: tab closed');
  }
});

async function postComplete(job, status, reason) {
  const token = await getToken();
  if (!token) return { ok: false, status: 0 };
  const jobId = job.id || job.job_id;
  let lastResult = { ok: false, status: 0 };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(`${JP_CONFIG.API_BASE}/api_job_queue_complete.php`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          job_id: jobId,
          status,
          portal_name: job.portal_name,
          reason: reason || '',
          ats_analysis: job.ats_analysis || null
        })
      });
      const data = await response.json().catch(() => ({}));
      lastResult = { ok: response.ok, status: response.status, data };
      if (response.ok || response.status < 500) return lastResult;
    } catch (error) {
      console.warn('Unable to report application result:', error);
    }
    if (attempt < 2) {
      await new Promise(r => setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  return lastResult;
}

async function queuePendingReport(report) {
  const stored = await chrome.storage.local.get([PENDING_REPORTS_KEY]);
  const reports = Array.isArray(stored[PENDING_REPORTS_KEY]) ? stored[PENDING_REPORTS_KEY] : [];
  const remaining = reports.filter(item => item.job_id !== report.job_id);
  remaining.push(report);
  await chrome.storage.local.set({ [PENDING_REPORTS_KEY]: remaining });
}

async function flushPendingReports() {
  if (flushingReports) return null;
  flushingReports = true;
  let currentResult = null;
  try {
    const stored = await chrome.storage.local.get([PENDING_REPORTS_KEY]);
    const reports = Array.isArray(stored[PENDING_REPORTS_KEY]) ? stored[PENDING_REPORTS_KEY] : [];
    for (const report of reports) {
      const result = await postComplete(report, report.status, report.reason);
      if (report.status === 'applied') currentResult = result;
      if (!result.ok && result.status !== 429) {
        console.error('Application result is still awaiting backend confirmation:', {
          job_id: report.job_id,
          status: result.status,
          error: result.data && result.data.error
        });
        continue;
      }

      const latest = await chrome.storage.local.get([PENDING_REPORTS_KEY]);
      const remaining = (Array.isArray(latest[PENDING_REPORTS_KEY]) ? latest[PENDING_REPORTS_KEY] : [])
        .filter(item => item.job_id !== report.job_id ||
          item.status !== report.status || item.reason !== report.reason);
      await chrome.storage.local.set({ [PENDING_REPORTS_KEY]: remaining });
      if (report.status === 'applied' && result.data && result.data.data && result.data.data.daily_quota) {
        await setState({ appliedToday: result.data.data.daily_quota.used });
      }
    }
  } finally {
    flushingReports = false;
  }
  return currentResult;
}

// Finish the active job: report to backend, close the tab, update counters, apply safety rules.
async function finishJob(success, reason) {
  const state = await getState();
  const job = state.activeJob;
  if (!job) return;

  const report = {
    job_id: job.id,
    status: success ? 'applied' : (String(reason || '').startsWith('ats_low_match:') ? 'skipped' : 'failed'),
    portal_name: job.portal_name,
    reason: String(reason || '').replace(/^ats_low_match:\s*/, ''),
    ats_analysis: job.ats_analysis || null
  };
  try {
    await queuePendingReport(report);
  } catch (error) {
    console.error('Unable to save application result for retry:', error);
    await setState({ note: 'Could not save result locally; job remains active for retry.' });
    return;
  }

  // Clear first so a second event (tab closed etc.) cannot finish the same job twice.
  await setState({ activeJob: null });
  chrome.tabs.remove(job.tabId).catch(() => {});

  const result = await flushPendingReports();
  const patch = { nextAllowedAt: 0 }; // Remove delay, let countdown handle timing

  if (success) {
    const appliedPortal = String(job.portal_name || '').toLowerCase();
    const portalApplied = Object.assign({}, state.portalApplied || {});
    portalApplied[appliedPortal] = (portalApplied[appliedPortal] || 0) + 1;
    const perPortalLimit = JP_CONFIG.MAX_APPLICATIONS_PER_PORTAL;
    let completedPortal = portalApplied[appliedPortal] >= perPortalLimit;
    const nextPortalIndex = completedPortal
      ? (state.currentPortalIndex + 1) % automationPortals().length
      : state.currentPortalIndex;
    patch.portalApplied = portalApplied;
    patch.currentPortalIndex = nextPortalIndex;
    if (result.status === 429) {
      // Backend says the daily limit is already used up.
      const error = result.data && result.data.error;
      const responseQuota = result.data && result.data.data && result.data.data.daily_quota;
      patch.appliedToday = responseQuota ? responseQuota.used : state.appliedToday;
      if (error === 'portal_limit_reached') {
        const index = JP_CONFIG.AUTOMATION_PORTALS.findIndex((item) => item.toLowerCase() === appliedPortal);
        const nextIndex = (index + 1) % JP_CONFIG.AUTOMATION_PORTALS.length;
        portalApplied[appliedPortal] = perPortalLimit;
        completedPortal = true;
        patch.portalApplied = portalApplied;
        patch.currentPortalIndex = nextIndex;
        patch.note = `${portalName(job.portal_name)} limit reached (${perPortalLimit}). Moving to ${JP_CONFIG.AUTOMATION_PORTALS[nextIndex]}.`;
      } else {
        patch.appliedToday = dailyLimit();
        patch.note = 'Daily limit reached. Resumes tomorrow.';
      }
    } else {
      // Use backend count if available, otherwise increment local count
      const backendCount = result.ok && result.data && result.data.data ? result.data.data.daily_quota.used : null;
      patch.appliedToday = backendCount !== null ? backendCount : state.appliedToday + 1;
      patch.consecutiveFailures = 0;
      patch.note = result.ok
        ? patch.appliedToday >= dailyLimit()
          ? `Daily limit reached (${patch.appliedToday}/${dailyLimit()}). Resumes tomorrow.`
          : completedPortal
            ? `Completed ${perPortalLimit} on ${portalName(job.portal_name)}. Moving to ${JP_CONFIG.AUTOMATION_PORTALS[nextPortalIndex]}.`
            : `Applied on ${portalName(job.portal_name)} (${patch.appliedToday}/${dailyLimit()} today). Next job in 20s...`
        : `Applied on ${portalName(job.portal_name)}; syncing the result to your dashboard.`;
    }
    let switchNotice = null;
    if (completedPortal && patch.appliedToday < dailyLimit()) {
      switchNotice = makePortalSwitchNotice(
        portalName(job.portal_name),
        JP_CONFIG.AUTOMATION_PORTALS[patch.currentPortalIndex]
      );
      patch.portalSwitchNotice = switchNotice;
    }
    await setState(patch);
    if (switchNotice) publishPortalSwitchNotice(switchNotice);
    // Notify sidepanel to refresh immediately
    chrome.runtime.sendMessage({ action: 'jobCompleted', appliedToday: patch.appliedToday });
    // Start countdown for next job
    startCountdown(20);
    return;
  }

  const reasonText = reason || 'unknown_error';

  // Captcha / login: stop everything now. This protects the account.
  if (reasonText.startsWith('captcha') || reasonText.startsWith('login_required')) {
    await setState(Object.assign(patch, {
      enabled: false,
      pausedReason: reasonText,
      note: reasonText.startsWith('captcha')
        ? `STOPPED: captcha / human check detected on ${portalName(job.portal_name)}. Solve it manually, then press Resume.`
        : `STOPPED: login needed on ${portalName(job.portal_name)}. Log in manually, then press Resume.`
    }));
    return;
  }

  const neutral = JP_CONFIG.NEUTRAL_FAIL_REASONS.some(r => reasonText.startsWith(r) || reasonText.includes(r));
  if (!neutral) {
    const failures = state.consecutiveFailures + 1;
    patch.consecutiveFailures = failures;
    // Don't stop on consecutive failures, just log
    console.warn(`Consecutive failures: ${failures}, last reason: ${reasonText}`);
  }
  patch.note = `Skipped job (${reasonText.slice(0, 80)}). Moving on.`;
  await setState(patch);

  // Always try next job - never stop automatically
  console.log('Starting countdown for next job');
  startCountdown(20);
}

// ------------------------------------------------------------
// Messages
// ------------------------------------------------------------
// Countdown timer for skipped jobs
let countdownInterval = null;
let countdownSeconds = 0;

function startCountdown(seconds = 20) {
  countdownSeconds = seconds;
  if (countdownInterval) clearInterval(countdownInterval);

  console.log('Starting countdown for next job:', countdownSeconds);

  countdownInterval = setInterval(() => {
    countdownSeconds--;
    chrome.runtime.sendMessage({ action: 'countdownTick', seconds: countdownSeconds });

    if (countdownSeconds <= 0) {
      clearInterval(countdownInterval);
      countdownInterval = null;
      chrome.runtime.sendMessage({ action: 'countdownComplete' });
      tick();
    }
  }, 1000);
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'portalConnectionStatus') {
    const portalByHost = {
      'naukri.com': 'naukri',
      'linkedin.com': 'linkedin',
      'indeed.com': 'indeed'
    };
    let portalName = null;
    try {
      const hostname = new URL(sender.tab && sender.tab.url || '').hostname.toLowerCase();
      portalName = Object.entries(portalByHost).find(([domain]) =>
        hostname === domain || hostname.endsWith(`.${domain}`)
      )?.[1] || null;
    } catch (error) {
      console.warn('Ignoring portal status from an invalid tab URL:', error);
    }

    if (!portalName || !['connected', 'disconnected', 'reauth_required'].includes(request.status)) {
      sendResponse({ ok: false });
      return false;
    }

    savePortalConnection(portalName, request.status)
      .then(() => sendResponse({ ok: true }))
      .catch((error) => {
        console.error(`Unable to sync ${portalName} connection status:`, error);
        sendResponse({ ok: false, error: error.message });
      });
    return true;
  }

  // Job page script reports result. Accept only from the active job's own tab.
  if (request.action === 'automationComplete' || request.action === 'automationFailed') {
    (async () => {
      const state = await getState();
      const job = state.activeJob;
      if (job && sender.tab && sender.tab.id === job.tabId &&
          request.job_id === job.id &&
          String(request.portal_name || '').toLowerCase() === String(job.portal_name || '').toLowerCase()) {
        if (request.ats_analysis) {
          await setState({ activeJob: Object.assign({}, job, { ats_analysis: request.ats_analysis }) });
        }
        await finishJob(request.action === 'automationComplete', request.error);
      }
    })();
    return false;
  }

  if (request.action === 'jobInfoUpdated') {
    chrome.storage.local.set({ currentJobInfo: request.jobInfo });
    return false;
  }

  // Controls from the side panel.
  if (request.action === 'jp_start' || request.action === 'jp_resume') {
    setState({ enabled: true, pausedReason: null, consecutiveFailures: 0, nextAllowedAt: 0, note: 'Running' }).then(() => {
      tick();
      sendResponse({ ok: true });
    });
    return true;
  }

  if (request.action === 'jp_pause') {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    setState({ enabled: false, pausedReason: null, note: 'Paused by you' }).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (request.action === 'jp_wake') {
    getState().then((state) => {
      if (state.enabled && !state.pausedReason) tick();
      sendResponse({ ok: true });
    });
    return true;
  }

  // Countdown timer for skipped jobs
  if (request.action === 'startCountdown') {
    startCountdown(request.seconds || 20);
    return false;
  }

  if (request.action === 'cancelCountdown') {
    if (countdownInterval) {
      clearInterval(countdownInterval);
      countdownInterval = null;
    }
    return false;
  }

  return false;
});

// ------------------------------------------------------------
// Recruiter Views Scraper
// ------------------------------------------------------------
async function scrapeRecruiterViews() {
  const token = await getToken();
  if (!token) return;

  const naukriViews = await scrapeNaukriViews();
  const linkedinViews = await scrapeLinkedInViews();

  const allViews = [...naukriViews, ...linkedinViews];

  for (const view of allViews) {
    try {
      await fetch(`${JP_CONFIG.API_BASE}/api/analytics/recruiter-views.php`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(view)
      });
    } catch (error) {
      console.error('Failed to send recruiter view:', error);
    }
  }
}

async function scrapeNaukriViews() {
  const views = [];
  try {
    const tab = await chrome.tabs.create({ active: false, url: 'https://www.naukri.com/mnjuser/profile-views' });
    await new Promise(resolve => setTimeout(resolve, 3000));

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractNaukriViewsData
    });

    if (results && results[0] && results[0].result) {
      views.push(...results[0].result);
    }

    await chrome.tabs.remove(tab.id);
  } catch (error) {
    console.error('Failed to scrape Naukri views:', error);
  }
  return views;
}

async function scrapeLinkedInViews() {
  const views = [];
  try {
    const tab = await chrome.tabs.create({ active: false, url: 'https://www.linkedin.com/me/recruiter-views' });
    await new Promise(resolve => setTimeout(resolve, 3000));

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractLinkedInViewsData
    });

    if (results && results[0] && results[0].result) {
      views.push(...results[0].result);
    }

    await chrome.tabs.remove(tab.id);
  } catch (error) {
    console.error('Failed to scrape LinkedIn views:', error);
  }
  return views;
}

function extractNaukriViewsData() {
  const views = [];
  const viewItems = document.querySelectorAll('.view-item, .profile-view-card, [class*="view"]');

  viewItems.forEach(item => {
    const companyName = item.querySelector('.company-name, [class*="company"]')?.textContent?.trim() || '';
    const recruiterName = item.querySelector('.recruiter-name, [class*="recruiter"]')?.textContent?.trim() || '';
    const recruiterTitle = item.querySelector('.recruiter-title, [class*="title"]')?.textContent?.trim() || '';
    const timestamp = item.querySelector('.view-date, [class*="date"], [class*="time"]')?.textContent?.trim() || '';
    const keywords = item.querySelector('.search-keywords, [class*="keyword"]')?.textContent?.trim() || '';

    if (companyName || recruiterName) {
      views.push({
        portal_name: 'naukri',
        company_name: companyName,
        recruiter_name: recruiterName,
        recruiter_title: recruiterTitle,
        searched_keywords: keywords,
        viewed_at: timestamp ? new Date(timestamp).toISOString() : new Date().toISOString()
      });
    }
  });

  return views;
}

function extractLinkedInViewsData() {
  const views = [];
  const viewItems = document.querySelectorAll('.artdeco-list, .profile-viewer, [class*="view"]');

  viewItems.forEach(item => {
    const companyName = item.querySelector('.company-name, [class*="company"]')?.textContent?.trim() || '';
    const recruiterName = item.querySelector('.name, [class*="recruiter"]')?.textContent?.trim() || '';
    const recruiterTitle = item.querySelector('.headline, [class*="title"]')?.textContent?.trim() || '';
    const timestamp = item.querySelector('.time, [class*="date"]')?.textContent?.trim() || '';
    const keywords = item.querySelector('.search-keywords, [class*="keyword"]')?.textContent?.trim() || '';

    if (companyName || recruiterName) {
      views.push({
        portal_name: 'linkedin',
        company_name: companyName,
        recruiter_name: recruiterName,
        recruiter_title: recruiterTitle,
        searched_keywords: keywords,
        viewed_at: timestamp ? new Date(timestamp).toISOString() : new Date().toISOString()
      });
    }
  });

  return views;
}

// Schedule recruiter views scraping every 30 minutes
chrome.alarms.create('recruiter-views-scraper', { periodInMinutes: 30 });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'recruiter-views-scraper') {
    scrapeRecruiterViews();
  }
});
