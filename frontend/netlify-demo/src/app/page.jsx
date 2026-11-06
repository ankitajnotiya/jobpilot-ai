"use client";

import { useEffect, useMemo, useState } from "react";
import DemoBanner from "../components/DemoBanner";
import { getApiData } from "../services/apiService";

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: "▦" },
  { id: "jobs", label: "Job Feed", icon: "⌕" },
  { id: "applications", label: "Applications", icon: "▤" },
  { id: "review", label: "Review Queue", icon: "✓" },
  { id: "tracker", label: "Tracker", icon: "☷" },
  { id: "resume", label: "Resume", icon: "▧" },
  { id: "portals", label: "Portals", icon: "◎" },
  { id: "analytics", label: "Analytics", icon: "▥" },
  { id: "notifications", label: "Notifications", icon: "♧" },
  { id: "rules", label: "Auto-Apply Rules", icon: "ϟ" },
  { id: "settings", label: "Settings", icon: "⚙" },
];

const PAGE_TITLES = {
  dashboard: ["Your dashboard", "A clear view of your job search, all in one place."],
  jobs: ["Job feed", "Relevant opportunities, matched to your experience."],
  applications: ["Applications", "Keep track of every application and its progress."],
  review: ["Review queue", "Take a look before anything moves forward."],
  tracker: ["Application tracker", "Follow your progress from saved to interview."],
  resume: ["Your resumes", "Choose the right version for every opportunity."],
  portals: ["Connected portals", "Manage the sources that bring jobs into your feed."],
  analytics: ["Your analytics", "A little more insight into your job search."],
  notifications: ["Notifications", "The latest updates from your job search."],
  rules: ["Auto-apply rules", "Set the guardrails that keep your search yours."],
  settings: ["Settings", "Your demo profile and notification preferences."],
};

const INITIAL_DATA = {
  dashboard: null,
  appliedHistory: [],
  recruiterAnalytics: null,
  jobFeed: [],
  reviewQueue: [],
  tracker: null,
  resumes: [],
  portals: [],
  rules: [],
  notifications: [],
  settings: null,
};

function Icon({ children, className = "" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function StatCard({ label, value, note, icon, tone = "indigo" }) {
  return (
    <article className="stat-card">
      <div className="stat-card__top">
        <span className="muted">{label}</span>
        <span className={`stat-icon stat-icon--${tone}`} aria-hidden="true">{icon}</span>
      </div>
      <strong className="stat-card__value">{value}</strong>
      <span className="stat-card__note">{note}</span>
    </article>
  );
}

function Status({ children }) {
  const tone = String(children).toLowerCase().replaceAll(" ", "-");
  return <span className={`status status--${tone}`}>{children}</span>;
}

function SectionTitle({ title, action, onAction }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {action && <button className="text-button" type="button" onClick={onAction}>{action}</button>}
    </div>
  );
}

function AppTable({ rows }) {
  return (
    <div className="table-scroll">
      <table>
        <thead><tr><th>Company / role</th><th>Portal</th><th>Date</th><th>Status</th><th>ATS</th></tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td><strong>{row.company}</strong><span className="table-subtitle">{row.role}</span></td>
              <td>{row.portal}</td>
              <td>{new Date(`${row.date}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
              <td><Status>{row.status}</Status></td>
              <td><span className="score">{row.atsScore}%</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EmptyState({ title, detail }) {
  return <div className="empty-state"><span className="empty-state__icon">✦</span><strong>{title}</strong><p>{detail}</p></div>;
}

export default function DemoHome() {
  const [page, setPage] = useState("dashboard");
  const [data, setData] = useState(INITIAL_DATA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");

  useEffect(() => {
    const resources = Object.keys(INITIAL_DATA);
    Promise.all(resources.map((resource) => getApiData(resource)))
      .then((values) => setData(Object.fromEntries(resources.map((resource, index) => [resource, values[index]]))))
      .catch((loadError) => setError(loadError instanceof Error ? loadError.message : "Could not load demo data."))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const unreadCount = useMemo(() => data.notifications.filter((item) => !item.read).length, [data.notifications]);
  const filteredApplications = useMemo(() => {
    let rows = data.appliedHistory;
    if (filter === "Success" || filter === "Failed") rows = rows.filter((item) => item.status === filter);
    const query = search.trim().toLowerCase();
    if (query) rows = rows.filter((item) => `${item.company} ${item.role} ${item.portal}`.toLowerCase().includes(query));
    return rows;
  }, [data.appliedHistory, filter, search]);
  const filteredJobs = useMemo(() => data.jobFeed.filter((job) =>
    `${job.company} ${job.role} ${job.location} ${job.skills.join(" ")}`.toLowerCase().includes(search.trim().toLowerCase())
  ), [data.jobFeed, search]);

  function navigate(nextPage) {
    setPage(nextPage);
    setFilter("All");
    setSearch("");
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function notify(message) {
    setToast(message);
  }

  function toggleNotification(id) {
    setData((current) => ({
      ...current,
      notifications: current.notifications.map((item) => item.id === id ? { ...item, read: true } : item),
    }));
  }

  function toggleRule(id) {
    setData((current) => ({
      ...current,
      rules: current.rules.map((rule) => rule.id === id ? { ...rule, enabled: !rule.enabled } : rule),
    }));
  }

  const [title, subtitle] = PAGE_TITLES[page];

  return (
    <>
      <DemoBanner />
      <div className="app-shell">
        <button className={`mobile-scrim ${menuOpen ? "mobile-scrim--visible" : ""}`} type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />
        <aside className={`sidebar ${menuOpen ? "sidebar--open" : ""}`}>
          <div className="brand">
            <span className="brand__mark"><Icon><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 2v3" /></Icon></span>
            <span className="brand__name">JobPilot AI</span>
            <button type="button" className="icon-button sidebar__close" aria-label="Close menu" onClick={() => setMenuOpen(false)}>×</button>
          </div>
          <div className="workspace-label">WORKSPACE</div>
          <nav className="nav-list" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => (
              <button key={item.id} type="button" className={`nav-item ${page === item.id ? "nav-item--active" : ""}`} onClick={() => navigate(item.id)} aria-current={page === item.id ? "page" : undefined}>
                <span className="nav-item__icon" aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
                {item.id === "notifications" && unreadCount > 0 && <span className="nav-badge">{unreadCount}</span>}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="quota-card">
              <div className="quota-card__row"><strong>Today's activity</strong><span>{data.dashboard?.stats.applicationsToday ?? "—"} / {data.dashboard?.stats.dailyLimit ?? "—"}</span></div>
              <div className="progress-track"><span style={{ width: `${Math.min(((data.dashboard?.stats.applicationsToday ?? 0) / (data.dashboard?.stats.dailyLimit ?? 1)) * 100, 100)}%` }} /></div>
              <p>Applications used today</p>
            </div>
            <button type="button" className="user-card" onClick={() => navigate("settings")}>
              <span className="avatar">AS</span>
              <span className="user-card__text"><strong>{data.dashboard?.user.name ?? "Demo User"}</strong><small>Demo workspace</small></span>
              <span className="user-card__more">···</span>
            </button>
          </div>
        </aside>

        <main className="main-area">
          <header className="topbar">
            <button type="button" className="icon-button menu-button" aria-label="Open menu" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
              <Icon><path d="M4 7h16M4 12h16M4 17h16" /></Icon>
            </button>
            <div className="breadcrumb"><span>Workspace</span><span className="breadcrumb__slash">/</span><strong>{title}</strong></div>
            <div className="topbar__actions">
              <span className="topbar-date">Thursday, November 6</span>
              <button type="button" className="icon-button notification-button" aria-label={`${unreadCount} unread notifications`} onClick={() => navigate("notifications")}>
                <Icon><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></Icon>
                {unreadCount > 0 && <span className="notification-dot" />}
              </button>
              <span className="avatar avatar--small">AS</span>
            </div>
          </header>

          <div className="page-content">
            <div className="page-heading">
              <div><p className="eyebrow">YOUR JOB SEARCH</p><h1>{title}</h1><p className="page-subtitle">{subtitle}</p></div>
              {page === "jobs" && <button type="button" className="button button--primary" onClick={() => notify("Demo sync complete — your sample feed is up to date.")}><span aria-hidden="true">↻</span> Sync jobs</button>}
              {page === "applications" && <button type="button" className="button button--primary" onClick={() => navigate("jobs")}><span aria-hidden="true">＋</span> Find jobs</button>}
            </div>

            {loading ? (
              <div className="loading-panel"><span className="spinner" /><span>Loading your demo workspace…</span></div>
            ) : error ? (
              <div className="error-panel" role="alert"><strong>Could not load demo data</strong><p>{error}</p></div>
            ) : (
              <>
                {page === "dashboard" && <DashboardView data={data} onNavigate={navigate} />}
                {page === "jobs" && <JobsView jobs={filteredJobs} search={search} onSearch={setSearch} onNotify={notify} />}
                {page === "applications" && <ApplicationsView rows={filteredApplications} filter={filter} onFilter={setFilter} search={search} onSearch={setSearch} />}
                {page === "review" && <ReviewView rows={data.reviewQueue} onNotify={notify} />}
                {page === "tracker" && <TrackerView tracker={data.tracker} />}
                {page === "resume" && <ResumeView resumes={data.resumes} onNotify={notify} />}
                {page === "portals" && <PortalsView portals={data.portals} onNotify={notify} />}
                {page === "analytics" && <AnalyticsView analytics={data.recruiterAnalytics} />}
                {page === "notifications" && <NotificationsView notifications={data.notifications} unreadCount={unreadCount} onRead={toggleNotification} onReadAll={() => setData((current) => ({ ...current, notifications: current.notifications.map((item) => ({ ...item, read: true })) }))} />}
                {page === "rules" && <RulesView rules={data.rules} onToggle={toggleRule} />}
                {page === "settings" && <SettingsView settings={data.settings} onNotify={notify} />}
              </>
            )}
            <footer className="page-footer"><span>Made for your next opportunity.</span><span>LAKSHYA · DEMO WORKSPACE</span></footer>
          </div>
        </main>
      </div>
      {toast && <div className="toast" role="status"><span>✓</span>{toast}</div>}
    </>
  );
}

function DashboardView({ data, onNavigate }) {
  const stats = data.dashboard.stats;
  const maxActivity = Math.max(...data.dashboard.weeklyActivity.map((item) => item.count));
  return (
    <div className="view-stack">
      <section className="welcome-card">
        <div><span className="welcome-card__tag"><span className="live-dot" /> YOUR SEARCH IS MOVING</span><h2>Small steps.<br /><span>Better opportunities.</span></h2><p>You have {stats.dailyLimit - stats.applicationsToday} applications left in today&apos;s demo activity.</p><button className="button button--light" type="button" onClick={() => onNavigate("jobs")}>Explore job matches <span>→</span></button></div>
        <div className="welcome-orbit" aria-hidden="true"><div className="orbit-ring orbit-ring--one" /><div className="orbit-ring orbit-ring--two" /><span className="orbit-star">✦</span><span className="orbit-dot orbit-dot--one" /><span className="orbit-dot orbit-dot--two" /></div>
      </section>
      <section className="stats-grid">
        <StatCard label="Applications today" value={stats.applicationsToday} note={`of ${stats.dailyLimit} daily limit`} icon="↗" tone="blue" />
        <StatCard label="Total applications" value={stats.totalApplications} note="Across all connected portals" icon="▤" />
        <StatCard label="Interviews" value={stats.interviews} note="You’re making progress" icon="✦" tone="green" />
        <StatCard label="Profile views" value={stats.profileViews} note="Recruiters discovered you" icon="◉" tone="purple" />
      </section>
      <div className="content-grid content-grid--wide">
        <section className="panel">
          <SectionTitle title="Application activity" action="View tracker" onAction={() => onNavigate("tracker")} />
          <p className="panel-subtitle">A little progress every day adds up.</p>
          <div className="activity-chart" role="img" aria-label="Applications submitted by day this week">
            {data.dashboard.weeklyActivity.map((item) => (
              <div className="activity-chart__column" key={item.day}><span className="activity-chart__value">{item.count}</span><div className="activity-chart__track"><span style={{ height: `${Math.max((item.count / maxActivity) * 100, 8)}%` }} /></div><span className="activity-chart__day">{item.day}</span></div>
            ))}
          </div>
        </section>
        <section className="panel">
          <SectionTitle title="Recent activity" action="See all" onAction={() => onNavigate("applications")} />
          <div className="activity-list">
            {data.dashboard.activity.map((item) => <div className="activity-item" key={item.title}><span className={`activity-item__marker activity-item__marker--${item.tone}`} /><div><strong>{item.title}</strong><p>{item.detail}</p><small>{item.time}</small></div></div>)}
          </div>
        </section>
      </div>
      <section className="panel">
        <SectionTitle title="Recent applications" action="View all" onAction={() => onNavigate("applications")} />
        <AppTable rows={data.appliedHistory.slice(0, 4)} />
      </section>
    </div>
  );
}

function JobsView({ jobs, search, onSearch, onNotify }) {
  return (
    <div className="view-stack">
      <section className="panel filter-panel"><label className="search-field"><Icon><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></Icon><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Search role, company, or skill" /></label><span className="result-count">{jobs.length} sample matches</span></section>
      <div className="job-grid">{jobs.map((job) => <article className="job-card" key={job.id}><div className="job-card__top"><span className="company-mark">{job.company.slice(0, 1)}</span><button type="button" className="icon-button save-button" aria-label={`Save ${job.role} at ${job.company}`} onClick={() => onNotify(`${job.role} at ${job.company} saved to your demo list.`)}>♡</button></div><span className="match-label">{job.match}% match</span><h2>{job.role}</h2><p className="job-card__company">{job.company}</p><div className="job-meta"><span>⌖ {job.location}</span><span>◷ {job.posted}</span></div><div className="skill-list">{job.skills.map((skill) => <span key={skill}>{skill}</span>)}</div><div className="job-card__bottom"><strong>{job.salary}</strong><button type="button" className="button button--small" onClick={() => onNotify(`Demo: ${job.role} at ${job.company} added to your review queue.`)}>Review role <span>→</span></button></div></article>)}</div>{jobs.length === 0 && <EmptyState title="No jobs match that search" detail="Try a different title, company, or skill." />}
    </div>
  );
}

function ApplicationsView({ rows, filter, onFilter, search, onSearch }) {
  return <section className="panel"><div className="table-controls"><div className="filter-tabs">{["All", "Success", "Failed"].map((item) => <button key={item} type="button" className={filter === item ? "filter-tab filter-tab--active" : "filter-tab"} onClick={() => onFilter(item)}>{item}</button>)}</div><label className="search-field search-field--compact"><Icon><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></Icon><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Find an application" /></label></div><AppTable rows={rows} />{rows.length === 0 && <EmptyState title="No applications found" detail="Try another search or status filter." />}<div className="table-footnote">Showing {rows.length} sample applications</div></section>;
}

function ReviewView({ rows, onNotify }) {
  return <div className="view-stack"><div className="info-strip"><span>✦</span><p><strong>You’re in control.</strong> These sample applications are waiting for your review. Nothing is submitted in demo mode.</p></div><div className="review-list">{rows.map((item) => <article className="review-card" key={item.id}><div className="review-card__main"><span className="company-mark">{item.company.slice(0, 1)}</span><div><h2>{item.role}</h2><p>{item.company} · {item.reason}</p><span className="resume-chip">▧ {item.resume}</span></div></div><div className="review-card__actions"><span className="match-label">{item.match}% match</span><button className="button button--primary" type="button" onClick={() => onNotify(`Demo review completed for ${item.company}.`)}>Review application</button></div></article>)}</div></div>;
}

function TrackerView({ tracker }) {
  return <div className="view-stack"><section className="stage-grid">{tracker.stages.map((stage) => <article className="stage-card" key={stage.label}><span className={`stage-card__dot stage-card__dot--${stage.tone}`} /><span>{stage.label}</span><strong>{stage.count}</strong></article>)}</section><section className="panel"><SectionTitle title="Latest updates" /><div className="timeline">{tracker.events.map((event) => <article className="timeline-item" key={event.company}><span className="timeline-item__dot" /><div className="timeline-item__body"><div className="timeline-item__head"><div><strong>{event.role}</strong><p>{event.company} · {event.note}</p></div><Status>{event.status}</Status></div><small>{new Date(`${event.date}T12:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}</small></div></article>)}</div></section></div>;
}

function ResumeView({ resumes, onNotify }) {
  return <div className="view-stack"><div className="info-strip"><span>✦</span><p>Keep role-specific resumes ready. Your selected resume is only shown as a preference in this demo.</p></div><div className="resume-grid">{resumes.map((resume) => <article className={`resume-card ${resume.primary ? "resume-card--primary" : ""}`} key={resume.id}><div className="resume-card__top"><span className="resume-file-icon">▤</span>{resume.primary && <span className="primary-label">DEFAULT</span>}<button type="button" className="icon-button" aria-label={`More options for ${resume.name}`} onClick={() => onNotify(`Demo options for ${resume.name}.`)}>···</button></div><h2>{resume.name}</h2><p>{resume.role}</p><div className="resume-score"><div className="resume-score__ring" style={{ "--score": `${resume.score}%` }}><span>{resume.score}</span></div><div><strong>ATS compatibility</strong><small>Updated {resume.updated}</small></div></div><div className="skill-list">{resume.skills.map((skill) => <span key={skill}>{skill}</span>)}</div><button type="button" className={resume.primary ? "button button--primary button--full" : "button button--full"} onClick={() => onNotify(`${resume.name} selected in demo mode.`)}>{resume.primary ? "Selected resume" : "Use this resume"}</button></article>)}</div><button type="button" className="button upload-button" onClick={() => onNotify("Resume upload is disabled in this demo.")}><span>＋</span> Add a resume</button></div>;
}

function PortalsView({ portals, onNotify }) {
  return <div className="view-stack"><div className="info-strip"><span>ⓘ</span><p>Portal connections below are sample states. Connect or sync actions won’t access any real account.</p></div><div className="portal-grid">{portals.map((portal) => <article className="portal-card" key={portal.name}><div className="portal-card__head"><span className={`portal-logo portal-logo--${portal.tone}`}>{portal.initials}</span><Status>{portal.status}</Status></div><h2>{portal.name}</h2><p>{portal.lastSync}</p><div className="portal-card__footer"><span>{portal.jobsFound ? `${portal.jobsFound} sample jobs found` : "Job discovery source"}</span><button type="button" className="text-button" onClick={() => onNotify(`${portal.name}: demo connection action.`)}>{portal.status === "Connected" ? "Manage" : "Connect"} <span>→</span></button></div></article>)}</div></div>;
}

function AnalyticsView({ analytics }) {
  const maxKeyword = Math.max(...analytics.topKeywords.map((item) => item.count));
  return <div className="view-stack"><section className="stats-grid stats-grid--three"><StatCard label="Recruiter profile views" value={analytics.totalViews} note="Views on your public profile" icon="◉" tone="blue" /><StatCard label="This week" value={`+${analytics.weeklyGainPercent}%`} note="Compared with last week" icon="↗" tone="green" /><StatCard label="Top skill searched" value={analytics.topKeywords[0].keyword} note={`${analytics.topKeywords[0].count} recruiter searches`} icon="✦" tone="purple" /></section><div className="content-grid"><section className="panel"><SectionTitle title="What recruiters searched" /><p className="panel-subtitle">Skills and keywords in profile discovery.</p><div className="keyword-list">{analytics.topKeywords.map((item) => <div className="keyword-item" key={item.keyword}><div className="keyword-item__head"><strong>{item.keyword}</strong><span>{item.count} searches</span></div><div className="progress-track"><span style={{ width: `${(item.count / maxKeyword) * 100}%` }} /></div></div>)}</div></section><section className="panel"><SectionTitle title="Profile views" /><p className="panel-subtitle">Recruiters who recently discovered you.</p><div className="views-feed">{analytics.viewsFeed.map((view) => <article className="view-feed-item" key={`${view.company}-${view.date}`}><span className="company-mark company-mark--small">{view.company.slice(0, 1)}</span><div><strong>{view.company}</strong><p>{view.role}</p></div><time>{new Date(view.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</time></article>)}</div></section></div></div>;
}

function NotificationsView({ notifications, unreadCount, onRead, onReadAll }) {
  return <section className="panel"><div className="section-title"><div><h2>Recent updates</h2><p className="panel-subtitle">{unreadCount ? `${unreadCount} unread notifications` : "You’re all caught up."}</p></div>{unreadCount > 0 && <button type="button" className="text-button" onClick={onReadAll}>Mark all as read</button>}</div>{notifications.length ? <div className="notification-list">{notifications.map((item) => <button type="button" key={item.id} className={`notification-item ${item.read ? "" : "notification-item--unread"}`} onClick={() => onRead(item.id)}><span className={`notification-icon notification-icon--${item.type}`}>{item.type === "profile" ? "◉" : item.type === "job" ? "✦" : item.type === "resume" ? "▧" : "✓"}</span><span className="notification-item__body"><strong>{item.title}</strong><span>{item.message}</span><small>{item.time}</small></span>{!item.read && <span className="unread-dot" aria-label="Unread" />}</button>)}</div> : <EmptyState title="No notifications yet" detail="New job and application updates will appear here." />}</section>;
}

function RulesView({ rules, onToggle }) {
  return <div className="view-stack"><div className="info-strip"><span>◈</span><p><strong>Your guardrails, your choice.</strong> These demo switches only change the screen. They don’t start real applications.</p></div><section className="panel rule-list">{rules.map((rule) => <article className="rule-row" key={rule.id}><span className="rule-icon">ϟ</span><div className="rule-row__copy"><strong>{rule.title}</strong><p>{rule.description}</p><span>{rule.value}</span></div><button type="button" role="switch" aria-checked={rule.enabled} aria-label={`${rule.title}: ${rule.enabled ? "on" : "off"}`} className={`toggle ${rule.enabled ? "toggle--on" : ""}`} onClick={() => onToggle(rule.id)}><span /></button></article>)}</section></div>;
}

function SettingsView({ settings, onNotify }) {
  return <div className="settings-layout"><div className="view-stack"><section className="panel"><SectionTitle title="Profile details" /><div className="profile-details"><span className="avatar avatar--large">AS</span><div><strong>{settings.profile.name}</strong><p>{settings.profile.email}</p></div></div><div className="settings-fields"><label>Role<input readOnly value={settings.profile.role} /></label><label>Location<input readOnly value={settings.profile.location} /></label></div><button type="button" className="button" onClick={() => onNotify("Profile editing is a demo-only preview.")}>Edit profile</button></section><section className="panel"><SectionTitle title="Notifications" /><div className="preference-list">{settings.preferences.map((preference) => <Preference key={preference.id} preference={preference} />)}</div></section></div><aside className="privacy-card"><span className="privacy-card__icon">◇</span><h2>Demo privacy</h2><p>This standalone preview uses sample data in your browser. It does not sign in, submit applications, or update your real profile.</p><span className="privacy-card__label"><span className="live-dot" /> SAMPLE DATA ONLY</span></aside></div>;
}

function Preference({ preference }) {
  const [enabled, setEnabled] = useState(preference.enabled);
  return <div className="preference-row"><div><strong>{preference.title}</strong><p>{preference.description}</p></div><button type="button" role="switch" aria-checked={enabled} aria-label={preference.title} className={`toggle ${enabled ? "toggle--on" : ""}`} onClick={() => setEnabled((value) => !value)}><span /></button></div>;
}
