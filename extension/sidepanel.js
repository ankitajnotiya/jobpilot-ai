// JobPilot AI Side Panel Script
// Zero-dependency vanilla JavaScript

const API_BASE = JP_CONFIG.API_BASE; // set in config.js
const DASHBOARD_URL = JP_CONFIG.DASHBOARD_URL || 'http://localhost:3000';
const RING_LENGTH = 213.63; // 2 * PI * r (r = 34)

// Quota numbers shown in the ring. The bigger of backend and local count wins (both reset at midnight IST).
let backendUsed = 0;
let localUsed = 0;
let quotaTotal = JP_CONFIG.MAX_APPLICATIONS_PER_PORTAL;
let backendPortalUsed = {};
let localPortalUsed = {};
let activePortal = JP_CONFIG.AUTOMATION_PORTALS[0];
let backendOnline = null; // null = unknown
let lastPortalSwitchNoticeId = null;

// Platform detection patterns
const PLATFORM_PATTERNS = {
  linkedin: { url: 'linkedin.com', badge: 'LinkedIn', class: 'platform-linkedin' },
  indeed: { url: 'indeed.com', badge: 'Indeed', class: 'platform-indeed' },
  naukri: { url: 'naukri.com', badge: 'Naukri', class: 'platform-naukri' },
  glassdoor: { url: 'glassdoor.com', badge: 'Glassdoor', class: 'platform-glassdoor' },
  internshala: { url: 'internshala.com', badge: 'Internshala', class: 'platform-internshala' }
};

const $ = (id) => document.getElementById(id);

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
  $('linkApplied').href = `${DASHBOARD_URL}/applications`;
  $('linkDashboard').href = `${DASHBOARD_URL}/dashboard`;

  loadSavedToken();
  checkCurrentTab();
  setupEventListeners();
  loadProfile();
  loadRecencySettings();
  renderQuota();
  refreshAutoStatus();
  setInterval(refreshAutoStatus, 2000);
  setInterval(() => withToken(fetchSummary), 15000);

  // Re-check the page whenever the user switches tab or the page finishes loading.
  chrome.tabs.onActivated.addListener(checkCurrentTab);
  chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (tab.active && (info.status === 'complete' || info.url)) checkCurrentTab();
  });
});

function withToken(fn) {
  chrome.storage.local.get(['apiToken'], (result) => {
    if (result.apiToken) fn(result.apiToken);
  });
}

// ---------- Token / connection ----------
function setAuthTag(text, ok) {
  const tag = $('authTag');
  tag.textContent = text;
  tag.className = `tag ${ok ? 'tag-ok' : 'tag-warn'}`;
}

function loadSavedToken() {
  chrome.storage.local.get(['apiToken'], (result) => {
    if (result.apiToken) {
      $('apiToken').value = result.apiToken;
      setAuthTag('Connecting…', false);
      fetchSummary(result.apiToken);
    } else {
      setAuthTag('Token needed', false);
      $('authSection').open = true;
    }
  });
}

function saveToken() {
  const token = $('apiToken').value.trim();
  if (!token) {
    showError('Please enter an API token');
    return;
  }

  chrome.storage.local.set({ apiToken: token }, () => {
    $('authSection').open = false;
    setAuthTag('Connecting…', false);
    fetchSummary(token);
    showSuccess('Token saved');

    // If auto apply stopped only because of the token, continue by itself.
    chrome.storage.local.get(['jpState'], (r) => {
      const reason = r.jpState && r.jpState.pausedReason;
      if (reason === 'auth_failed' || reason === 'no_token') {
        chrome.runtime.sendMessage({ action: 'jp_resume' }, refreshAutoStatus);
      }
    });
  });
}

// ---------- Quota ring ----------
function renderQuota() {
  const total = Math.max(1, quotaTotal);
  const portalKey = activePortal.toLowerCase();
  const used = Math.max(
    backendPortalUsed[activePortal] || backendPortalUsed[portalKey] || 0,
    localPortalUsed[portalKey] || 0
  );
  const left = Math.max(0, total - used);
  const share = Math.min(used / total, 1);

  $('quotaRing').style.strokeDashoffset = String(RING_LENGTH * (1 - share));
  $('quotaRingWrap').classList.toggle('full', used >= total);
  $('quotaRingWrap').setAttribute('aria-label', `${activePortal}: ${used} of ${total} applications done today`);
  $('quotaUsed').textContent = String(used);
  $('quotaOf').textContent = `of ${total}`;
  $('quotaLeft').textContent = used >= total ? 'Limit reached' : `${left} left`;
  $('quotaText').textContent = `${used} of ${total} applied on ${activePortal} today`;
  $('todayTitle').textContent = activePortal;
}

function renderChips(counts) {
  const chips = $('chips');
  chips.textContent = '';
  const add = (text, warn) => {
    const el = document.createElement('span');
    el.className = warn ? 'chip chip-warn' : 'chip';
    el.textContent = text;
    chips.appendChild(el);
  };
  if (backendOnline === false) {
    add('Backend offline', true);
    return;
  }
  if (!counts) return;
  add(`${counts.pending + counts.applying} waiting`, false);
  if (counts.needs_review > 0) add(`${counts.needs_review} need your answer`, true);
  add(`${counts.applied_total} total`, false);
}

function renderReview(queue, counts) {
  const banner = $('reviewBanner');
  if (!counts || counts.needs_review === 0) {
    banner.hidden = true;
    return;
  }
  const item = (queue || []).find((q) => q.status === 'failed' && (q.reason || '').startsWith('needs_review'));
  const question = item ? item.reason.replace(/^needs_review:?\s*/, '').trim() : '';
  $('reviewTitle').textContent = counts.needs_review === 1 ? 'A job needs your answer' : `${counts.needs_review} jobs need your answer`;
  $('reviewText').textContent = question ? `Question: ${question}` : 'A form asked something that has no saved answer.';
  banner.hidden = false;
}

// Fetch quota from the backend.
async function fetchSummary(token) {
  try {
    const response = await fetch(`${API_BASE}/api_analytics.php`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });

    if (response.status === 401) {
      backendOnline = true;
      setAuthTag('Token expired', false);
      $('authSection').open = true;
      return;
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    if (data.success) {
      const queueResponse = await fetch(`${API_BASE}/api_job_queue.php?summary=1`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!queueResponse.ok) throw new Error(`Queue summary HTTP ${queueResponse.status}`);
      const queueData = await queueResponse.json();
      if (!queueData.success) throw new Error('Queue summary request failed');

      backendOnline = true;
      backendUsed = data.data.used;
      backendPortalUsed = data.data.portal_used || {};
      quotaTotal = Number(data.data.portal_total) || JP_CONFIG.MAX_APPLICATIONS_PER_PORTAL;
      setAuthTag('Connected', true);
      renderQuota();
      const portalQueues = queueData.data.queue_by_portal || {};
      const allQueues = JP_CONFIG.AUTOMATION_PORTALS.map((portal) => portalQueues[portal] || {});
      renderChips({
        pending: allQueues.reduce((total, queue) => total + (queue.pending || 0), 0),
        applying: allQueues.reduce((total, queue) => total + (queue.applying || 0), 0),
        needs_review: allQueues.reduce((total, queue) => total + (queue.needs_review || 0), 0),
        applied_total: data.data.used
      });
    }
  } catch (error) {
    backendOnline = false;
    setAuthTag('Backend offline', false);
    renderChips(null);
    console.error('Summary fetch error:', error);
  }
}

// ---------- Platform of the current tab ----------
function checkCurrentTab() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      const platform = detectPlatform(tabs[0].url);
      updatePlatformUI(platform);

      if (platform) {
        chrome.tabs.sendMessage(tabs[0].id, { action: 'getJobInfo' }, (response) => {
          if (chrome.runtime.lastError) return;
          if (response && response.jobInfo) displayJobInfo(response.jobInfo);
        });
      }
    }
  });
}

function detectPlatform(url) {
  if (!url) return null;
  let hostname;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch (error) {
    return null;
  }
  for (const [key, pattern] of Object.entries(PLATFORM_PATTERNS)) {
    if (hostname === pattern.url || hostname.endsWith(`.${pattern.url}`)) return { key, ...pattern };
  }
  return null;
}

function updatePlatformUI(platform) {
  const badgeContainer = $('platformBadge');
  const hint = $('noPlatform');
  const canCollect = !!platform && ['naukri', 'linkedin', 'indeed', 'internshala'].includes(platform.key);

  badgeContainer.textContent = '';
  const badge = document.createElement('span');
  badge.className = `platform-badge ${platform ? platform.class : 'platform-unknown'}`;
  badge.textContent = platform ? platform.badge : 'Not a job site';
  badgeContainer.appendChild(badge);

  $('assistant').style.display = platform ? 'block' : 'none';
  $('collectJobs').disabled = !canCollect;
  $('clearPendingJobs').disabled = !canCollect;
  hint.style.display = canCollect ? 'none' : 'inline';
  hint.textContent = platform ? 'Auto-apply does 20 jobs per portal, then moves on (up to 80 total per day).' : 'Open a Naukri, LinkedIn, Indeed, or Internshala search page to add jobs.';
}

function loadRecencySettings() {
  chrome.storage.local.get(['maxJobAgeDays', 'apiToken'], async (result) => {
    let age = Number(result.maxJobAgeDays) || JP_CONFIG.MAX_JOB_AGE_DAYS;
    if (result.apiToken) {
      try {
        const response = await fetch(`${API_BASE}/api_job_filters.php`, {
          headers: { 'Authorization': `Bearer ${jpNormalizeApiToken(result.apiToken)}` }
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || `Settings request failed (${response.status})`);
        age = Number(data.data.max_job_age_days) || age;
        chrome.storage.local.set({ maxJobAgeDays: age });
      } catch (error) {
        console.error('Unable to load saved job age setting:', error);
      }
    }
    const preset = ['1', '2', '3', '7', '14', '21'].includes(String(age)) ? String(age) : 'custom';
    $('maxJobAgePreset').value = preset;
    $('maxJobAgeCustom').value = String(age);
    $('customAgeGroup').hidden = preset !== 'custom';
    $('recencyTag').textContent = `${age} ${age === 1 ? 'day' : 'days'}`;
  });
}

function saveRecencySettings() {
  const selected = $('maxJobAgePreset').value;
  const custom = Number($('maxJobAgeCustom').value);
  const maxJobAgeDays = selected === 'custom' ? custom : Number(selected);
  if (!Number.isInteger(maxJobAgeDays) || maxJobAgeDays < 1 || maxJobAgeDays > 365) {
    showError('Choose a job age between 1 and 365 days');
    return;
  }
  chrome.storage.local.get(['apiToken'], async (result) => {
    if (!result.apiToken) {
      showError('Connect the extension before saving this setting');
      return;
    }
    try {
      const response = await fetch(`${API_BASE}/api_job_filters.php`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${jpNormalizeApiToken(result.apiToken)}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ max_job_age_days: maxJobAgeDays })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || `Settings request failed (${response.status})`);
      chrome.storage.local.set({ maxJobAgeDays });
      JP_CONFIG.MAX_JOB_AGE_DAYS = maxJobAgeDays;
      $('recencyTag').textContent = `${maxJobAgeDays} ${maxJobAgeDays === 1 ? 'day' : 'days'}`;
      showSuccess('Job age filter saved');
    } catch (error) {
      showError(error instanceof Error ? error.message : 'Could not save job age filter');
    }
  });
}

function displayJobInfo(jobInfo) {
  if (jobInfo.company) $('company').value = jobInfo.company;
  if (jobInfo.role) $('role').value = jobInfo.role;
  if (jobInfo.location) $('location').value = jobInfo.location;

  $('coverLetter').value = generateCoverLetter(jobInfo);
  $('quickAnswers').value = generateQuickAnswers();
}

function generateCoverLetter(jobInfo) {
  const company = jobInfo.company || '[Company]';
  const role = jobInfo.role || '[Role]';

  return `Dear Hiring Manager,

I am writing to express my strong interest in the ${role} position at ${company}. With my experience and skills, I am confident in my ability to contribute effectively to your team.

I am particularly drawn to this opportunity because...

Best regards,
[Your Name]`;
}

function generateQuickAnswers() {
  return `Q: Tell me about yourself.
A: I am a professional with experience in...

Q: Why do you want to work here?
A: I am excited about the opportunity to...

Q: What are your strengths?
A: My key strengths include...`;
}

// ---------- Events ----------
function setupEventListeners() {
  $('saveToken').addEventListener('click', saveToken);
  $('fillForm').addEventListener('click', fillForm);
  $('copyData').addEventListener('click', copyData);
  $('syncJob').addEventListener('click', syncJobToDashboard);
  $('saveProfile').addEventListener('click', saveProfile);
  $('maxJobAgePreset').addEventListener('change', () => {
    $('customAgeGroup').hidden = $('maxJobAgePreset').value !== 'custom';
  });
  $('saveRecency').addEventListener('click', saveRecencySettings);
  $('autoStart').addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'jp_start' }, refreshAutoStatus);
  });
  $('autoPause').addEventListener('click', () => {
    chrome.runtime.sendMessage({ action: 'jp_pause' }, refreshAutoStatus);
  });
  $('collectJobs').addEventListener('click', collectJobsToQueue);
  $('clearPendingJobs').addEventListener('click', clearPendingJobsForCurrentPortal);
  $('reviewOpen').addEventListener('click', () => {
    $('profileSection').open = true;
    $('pAnswers').scrollIntoView({ behavior: 'smooth', block: 'center' });
    $('pAnswers').focus();
  });
}

// ---------- Profile & answers (stored only in this browser) ----------
function setProfileTag(complete) {
  const tag = $('profileTag');
  tag.textContent = complete ? 'Saved' : 'Not saved';
  tag.className = `tag ${complete ? 'tag-ok' : 'tag-warn'}`;
}

function loadProfile() {
  chrome.storage.local.get(['userProfile'], (result) => {
    const p = result.userProfile || {};
    $('pAnswers').value = p.answersText || '';

    const complete = !!p.answersText && p.answersText.trim().length > 0;
    setProfileTag(complete);
    $('profileSection').open = !complete; // collapsed once saved
  });
}

function saveProfile() {
  const userProfile = {
    answersText: $('pAnswers').value
  };
  chrome.storage.local.set({ userProfile }, () => {
    const complete = !!userProfile.answersText && userProfile.answersText.trim().length > 0;
    setProfileTag(complete);
    showSuccess('Answers saved');
  });
}

// ---------- Auto apply status ----------
function refreshAutoStatus() {
  chrome.storage.local.get(['jpState'], (result) => {
    const s = result.jpState || {};
    if (s.portalSwitchNotice) showPortalSwitchNotice(s.portalSwitchNotice);
    const portalAtIndex = JP_CONFIG.AUTOMATION_PORTALS[s.currentPortalIndex];
    if (portalAtIndex) activePortal = portalAtIndex;
    localPortalUsed = s.portalApplied || {};
    if (s.activeJob && s.activeJob.portal_name) activePortal = s.activeJob.portal_name;
    const running = !!s.enabled && !s.pausedReason;
    const paused = !!s.pausedReason;

    // pill
    const pill = $('statePill');
    pill.className = `pill ${running ? 'pill-running' : paused ? 'pill-paused' : 'pill-stopped'}`;
    $('stateLabel').textContent = running ? 'Running' : paused ? 'Paused' : 'Stopped';

    // buttons
    $('autoStart').disabled = running;
    $('autoPause').disabled = !running;
    $('startLabel').textContent = running ? 'Running' : paused ? 'Resume' : 'Start';

    // status note (+ short countdown to the next application)
    let text = s.note && s.note !== 'Stopped' ? s.note : (running ? 'Running' : 'Press Start. Keep your portal accounts logged in.');
    const wait = Math.ceil(((s.nextAllowedAt || 0) - Date.now()) / 1000);
    if (running && !s.activeJob && wait > 0 && wait < 300 && /^Waiting \d+s/.test(text)) {
      text = `Short break, next application in ${wait}s`;
    }
    const note = $('autoStatus');
    note.textContent = text;
    note.className = `note ${running ? 'running' : paused ? 'paused' : ''}`.trim();

    localUsed = s.appliedToday || 0;
    renderQuota();
  });
}

function clearPendingJobsForCurrentPortal() {
  const button = $('clearPendingJobs');
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs[0];
    const platform = tab && detectPlatform(tab.url);
    if (!platform || !['naukri', 'linkedin', 'indeed', 'internshala'].includes(platform.key)) {
      showError('Open the portal whose waiting jobs you want to clear');
      return;
    }

    if (!window.confirm(`Remove all waiting ${platform.badge} jobs? In-progress and applied jobs will not be removed.`)) return;

    chrome.storage.local.get(['apiToken'], async (result) => {
      if (!result.apiToken) {
        showError('Save your API token first');
        $('authSection').open = true;
        return;
      }

      button.disabled = true;
      try {
        const response = await fetch(`${API_BASE}/api_job_queue.php?portal_name=${encodeURIComponent(platform.badge)}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${result.apiToken}` }
        });
        const data = await response.json();
        if (!response.ok || !data.success) {
          throw new Error(data.error || `Could not clear waiting jobs (${response.status})`);
        }
        showSuccess(`${data.data.removed} waiting ${platform.badge} jobs removed. You can add jobs again.`);
        withToken(fetchSummary);
      } catch (error) {
        showError(error instanceof Error ? error.message : 'Could not clear waiting jobs');
      } finally {
        button.disabled = false;
      }
    });
  });
}

// ---------- Collect jobs from supported search pages into the queue ----------
function collectJobsToQueue() {
  const button = $('collectJobs');
  chrome.storage.local.get(['apiToken'], (result) => {
    if (!result.apiToken) {
      showError('Save your API token first');
      $('authSection').open = true;
      return;
    }
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (!tabs[0]) return;
      button.disabled = true;
      requestPageJobs(tabs[0], false).then(async ({ response, error }) => {
        const done = () => { button.disabled = false; };
        if (error || !response) {
          showError(error || 'Could not read jobs from this page. Refresh LinkedIn and try again.');
          return done();
        }
        if (!response.jobs || response.jobs.length === 0) {
          showError('No jobs found on this page');
          return done();
        }
        try {
          const ageResponse = await fetch(`${API_BASE}/api_job_filters.php`, {
            headers: { 'Authorization': `Bearer ${jpNormalizeApiToken(result.apiToken)}` }
          });
          const ageData = await ageResponse.json();
          if (!ageResponse.ok || !ageData.success) {
            throw new Error(ageData.error || `Could not load age filter (${ageResponse.status})`);
          }
          const maxJobAgeDays = Number(ageData.data.max_job_age_days) || JP_CONFIG.MAX_JOB_AGE_DAYS;
          let feedSyncCount = 0;
          let feedSyncError = '';
          try {
            const feedResponse = await fetch(`${API_BASE}/api_portal_job_sync.php`, {
              method: 'POST',
              headers: { 'Authorization': `Bearer ${result.apiToken}`, 'Content-Type': 'application/json' },
              body: JSON.stringify({ jobs: response.jobs })
            });
            const feedData = await feedResponse.json();
            if (!feedResponse.ok || !feedData.success) {
              throw new Error(feedData.error || `Job Feed sync failed (${feedResponse.status})`);
            }
            feedSyncCount = Number(feedData.data?.synced) || 0;
          } catch (error) {
            feedSyncError = error instanceof Error ? error.message : 'Job Feed sync failed';
            console.error(feedSyncError);
          }

          const res = await fetch(`${API_BASE}/api_job_queue.php`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${result.apiToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ jobs: response.jobs, max_job_age_days: maxJobAgeDays })
          });
          const data = await res.json();
          if (data.success) {
            const d = data.data;
            const results = [`${d.inserted} new added`];
            if (d.already_queued) results.push(`${d.already_queued} already queued`);
            if (d.already_applied) results.push(`${d.already_applied} already applied`);
            if (d.filtered) results.push(`${d.filtered} filtered out`);
            if (d.outdated) results.push(`${d.outdated} outdated skipped`);
            const unclassifiedSkipped = d.skipped - d.already_queued - d.already_applied - d.filtered - d.outdated;
            if (unclassifiedSkipped > 0) results.push(`${unclassifiedSkipped} duplicates skipped`);
            if (d.invalid) results.push(`${d.invalid} invalid`);
            results.push(`${feedSyncCount} synced to Job Feed`);
            showSuccess(results.join(', '));
            if (feedSyncError) showError(feedSyncError);
            fetchSummary(result.apiToken);
          } else {
            showError(data.error || 'Could not add jobs');
          }
        } catch (e) {
          showError(e instanceof Error ? e.message : 'Backend not reachable');
        }
        done();
      });
    });
  });
}

function requestPageJobs(tab, injected) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tab.id, { action: 'collectJobs' }, (response) => {
      const messageError = chrome.runtime.lastError;
      if (!messageError && response) {
        resolve({ response, error: null });
        return;
      }

      const platform = detectPlatform(tab.url);
      if (injected || !platform || !['naukri', 'linkedin', 'indeed', 'internshala'].includes(platform.key)) {
        resolve({
          response: null,
          error: messageError
            ? `JobPilot page helper is not loaded on ${platform ? platform.badge : 'this tab'}. Reload the extension and refresh the page.`
            : null
        });
        return;
      }

      chrome.scripting.executeScript(
        { target: { tabId: tab.id }, files: ['config.js', 'content.js'] },
        () => {
          const injectionError = chrome.runtime.lastError;
          if (injectionError) {
            resolve({ response: null, error: `Could not start JobPilot on this page: ${injectionError.message}` });
            return;
          }
          window.setTimeout(() => {
            requestPageJobs(tab, true).then(resolve);
          }, 100);
        }
      );
    });
  });
}

// Fill form fields on the page
function fillForm() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      const data = {
        company: $('company').value,
        role: $('role').value,
        location: $('location').value,
        coverLetter: $('coverLetter').value,
        quickAnswers: $('quickAnswers').value
      };

      chrome.tabs.sendMessage(tabs[0].id, { action: 'fillForm', data }, (response) => {
        if (response && response.success) {
          showSuccess('Form filled');
        } else {
          showError('Failed to fill form');
        }
      });
    }
  });
}

// Copy data to clipboard
function copyData() {
  const data = {
    company: $('company').value,
    role: $('role').value,
    location: $('location').value,
    coverLetter: $('coverLetter').value,
    quickAnswers: $('quickAnswers').value
  };

  navigator.clipboard.writeText(JSON.stringify(data, null, 2)).then(() => {
    showSuccess('Copied to clipboard');
  }).catch(() => {
    showError('Failed to copy');
  });
}

// ---------- Toast messages ----------
let toastTimer = null;
function showToast(message, type, durationMs = 3200) {
  const toast = $('toast');
  toast.textContent = message;
  toast.className = `${type} show`;
  clearTimeout(toastTimer);
  toast.style.setProperty('--toast-duration', `${durationMs}ms`);
  toastTimer = setTimeout(() => { toast.className = type; }, durationMs);
}
function showError(message) { showToast(message, 'err'); }
function showSuccess(message) { showToast(message, 'ok'); }

function showPortalSwitchNotice(notice) {
  if (!notice || !notice.id || notice.id === lastPortalSwitchNoticeId) return;
  lastPortalSwitchNoticeId = notice.id;
  const remainingMs = 10000 - (Date.now() - notice.createdAt);
  if (remainingMs <= 0) return;
  showToast(
    `${notice.fromPortal} ke ${notice.completedApplications} applications complete. Ab ${notice.toPortal} par automatically switch ho raha hai.`,
    'portal-switch',
    remainingMs
  );
}

// Sync job to dashboard
async function syncJobToDashboard() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      chrome.tabs.sendMessage(tabs[0].id, { action: 'syncJob' }, (response) => {
        if (response && response.success) {
          showSuccess('Job synced to dashboard');
        } else {
          showError('Failed to sync job');
        }
      });
    }
  });
}

// Listen for messages from content script and background
chrome.runtime.onMessage.addListener((request) => {
  if (request.action === 'portalSwitched') {
    activePortal = request.notice.toPortal;
    localPortalUsed[activePortal.toLowerCase()] = 0;
    renderQuota();
    showPortalSwitchNotice(request.notice);
  }

  if (request.action === 'jobInfoUpdated') {
    displayJobInfo(request.jobInfo);
  }

  if (request.action === 'countdownTick') {
    const note = $('autoStatus');
    note.textContent = `Next job in ${request.seconds}s...`;
    note.className = 'note running';
  }

  if (request.action === 'countdownComplete') {
    refreshAutoStatus();
  }

  if (request.action === 'jobCompleted') {
    localUsed = request.appliedToday || localUsed + 1;
    renderQuota();
    refreshAutoStatus();
  }
});
