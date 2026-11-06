import React, { useState, useEffect } from 'react';

/**
 * JobPilot AI Dashboard Stats Component
 * Fetches real data from PHP backend and displays review queue & daily cap
 */

const DashboardStats = ({ token }) => {
  const [applications, setApplications] = useState([]);
  const [queueCounts, setQueueCounts] = useState({
    saved: 0,
    preparing: 0,
    ready: 0,
    approved: 0,
    applied: 0
  });
  const [dailyQuota, setDailyQuota] = useState({
    used: 0,
    total: 15,
    remaining: 15,
    percentage: 0
  });
  const [portalStats, setPortalStats] = useState({
    LinkedIn: 0,
    Naukri: 0,
    Indeed: 0,
    Glassdoor: 0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const API_BASE = 'http://localhost:8000';

  // Fetch applications and analytics
  useEffect(() => {
    if (!token) return;

    const fetchData = async () => {
      setLoading(true);
      setError(null);

      try {
        // Fetch applications (includes queue counts and daily quota in one call)
        const appsResponse = await fetch(`${API_BASE}/api_applications.php`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });

        if (!appsResponse.ok) {
          throw new Error('Failed to fetch applications');
        }

        const appsData = await appsResponse.json();

        if (appsData.success) {
          setApplications(appsData.data.applications);
          setQueueCounts(appsData.data.queue_counts);
          setDailyQuota(appsData.data.daily_quota);

          // Calculate portal breakdown from today's applications only
          const portalBreakdown = {
            LinkedIn: 0,
            Naukri: 0,
            Indeed: 0,
            Glassdoor: 0
          };

          const today = new Date().toDateString();

          appsData.data.applications.forEach(app => {
            const appDate = new Date(app.created_at).toDateString();
            if (appDate === today) {
              const source = app.source || 'Unknown';
              if (portalBreakdown.hasOwnProperty(source)) {
                portalBreakdown[source]++;
              }
            }
          });

          setPortalStats(portalBreakdown);
        }

      } catch (err) {
        setError(err.message);
        console.error('Dashboard fetch error:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchData();

    // Refresh every 30 seconds
    const interval = setInterval(fetchData, 30000);

    return () => clearInterval(interval);
  }, [token]);

  if (loading) {
    return (
      <div className="dashboard-stats loading">
        <p>Loading dashboard data...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dashboard-stats error">
        <p>Error: {error}</p>
      </div>
    );
  }

  return (
    <div className="dashboard-stats">
      {/* Daily Cap Progress Bar */}
      <div className="stat-card daily-cap">
        <h3>Daily Application Cap</h3>
        <div className="progress-bar-container">
          <div className="progress-bar">
            <div 
              className="progress-fill"
              style={{
                width: `${dailyQuota.percentage}%`,
                backgroundColor: dailyQuota.percentage >= 80 ? '#e74c3c' : 
                               dailyQuota.percentage >= 60 ? '#f39c12' : '#667eea'
              }}
            />
          </div>
          <span className="progress-text">
            {dailyQuota.used} / {dailyQuota.total}
          </span>
        </div>
        <p className="stat-subtitle">
          {dailyQuota.remaining} applications remaining today
        </p>
      </div>

      {/* Review Queue Counts */}
      <div className="stat-card review-queue">
        <h3>Review Queue</h3>
        <div className="queue-counts">
          <div className="queue-item">
            <span className="queue-label">Saved</span>
            <span className="queue-count">{queueCounts.saved}</span>
          </div>
          <div className="queue-item">
            <span className="queue-label">Preparing</span>
            <span className="queue-count">{queueCounts.preparing}</span>
          </div>
          <div className="queue-item">
            <span className="queue-label">Ready</span>
            <span className="queue-count">{queueCounts.ready}</span>
          </div>
          <div className="queue-item">
            <span className="queue-label">Approved</span>
            <span className="queue-count">{queueCounts.approved}</span>
          </div>
          <div className="queue-item">
            <span className="queue-label">Applied</span>
            <span className="queue-count">{queueCounts.applied}</span>
          </div>
        </div>
        <p className="stat-subtitle">
          Total Applications: {applications.length}
        </p>
      </div>

      {/* Portal Breakdown */}
      <div className="stat-card portal-breakdown">
        <h3>Portal Breakdown (Today)</h3>
        <div className="portal-counts">
          <div className="portal-item">
            <span className="portal-label">LinkedIn</span>
            <span className="portal-count">{portalStats.LinkedIn}</span>
          </div>
          <div className="portal-item">
            <span className="portal-label">Naukri</span>
            <span className="portal-count">{portalStats.Naukri}</span>
          </div>
          <div className="portal-item">
            <span className="portal-label">Indeed</span>
            <span className="portal-count">{portalStats.Indeed}</span>
          </div>
          <div className="portal-item">
            <span className="portal-label">Glassdoor</span>
            <span className="portal-count">{portalStats.Glassdoor}</span>
          </div>
        </div>
        <p className="stat-subtitle">
          Total Today: {portalStats.LinkedIn + portalStats.Naukri + portalStats.Indeed + portalStats.Glassdoor}
        </p>
      </div>

      {/* Recent Applications List */}
      <div className="stat-card recent-applications">
        <h3>Recent Applications</h3>
        {applications.length === 0 ? (
          <p className="no-data">No applications yet</p>
        ) : (
          <ul className="applications-list">
            {applications.slice(0, 5).map((app) => (
              <li key={app.application_id} className="application-item">
                <div className="app-info">
                  <span className="app-company">{app.company_name}</span>
                  <span className="app-role">{app.role_title}</span>
                  <span className="app-location">{app.location}</span>
                </div>
                <div className="app-meta">
                  <span className={`app-status status-${app.status.toLowerCase()}`}>
                    {app.status}
                  </span>
                  <span className="app-source">{app.source}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default DashboardStats;
