import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendLineChart } from '../components/charts/TrendLineChart.jsx';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { HealthStatusBadge } from '../components/monitors/MonitorStatusBadges.jsx';
import { extractApiErrorMessage } from '../services/apiClient.js';
import { getDashboardRequest } from '../services/dashboardService.js';
import {
  formatDateTime,
  formatDuration,
  formatPercentage,
  formatResponseTime
} from '../utils/formatters.js';
import './DashboardPage.css';

const RANGE_OPTIONS = [
  { value: '24h', label: 'Last 24 hours' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' }
];

export function DashboardPage() {
  const [range, setRange] = useState('24h');
  const [dashboard, setDashboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshCounter, setRefreshCounter] = useState(0);

  useEffect(() => {
    let active = true;
    getDashboardRequest({ range })
      .then((data) => {
        if (active) {
          setDashboard(data);
          setLoadError('');
        }
      })
      .catch((error) => {
        if (active) {
          setLoadError(extractApiErrorMessage(error, 'Failed to load dashboard analytics.'));
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [range, refreshCounter]);

  function handleRangeChange(nextRange) {
    setIsLoading(true);
    setLoadError('');
    setRange(nextRange);
  }

  function handleRefresh() {
    setIsLoading(true);
    setLoadError('');
    setRefreshCounter((c) => c + 1);
  }

  const overview = dashboard?.overview;
  const monitors = overview?.monitors || {
    total: 0,
    up: 0,
    down: 0,
    pending: 0,
    active: 0,
    paused: 0
  };
  const incidentSummary = dashboard?.incidentSummary || {
    openCount: 0,
    resolvedCount: 0,
    totalCount: 0,
    recentIncidents: []
  };
  const recentChecks = dashboard?.recentChecks || [];

  const uptimePoints = (dashboard?.uptimeTrends?.points || []).map((pt) => ({
    timestamp: pt.timestamp,
    value: pt.uptimePercentage
  }));

  const responseTimePoints = (dashboard?.responseTimeTrends?.points || []).map((pt) => ({
    timestamp: pt.timestamp,
    value: pt.avgResponseTimeMs
  }));

  return (
    <div className="dashboard-page">
      <PageHeader
        eyebrow="Overview"
        title="Monitoring Dashboard"
        description="Consolidated uptime, response-time trends, and incident posture across all configured API monitors."
        actions={
          <div className="dashboard-controls">
            <label htmlFor="dashboard-range" className="sr-only">
              Select analytics date range
            </label>
            <select
              id="dashboard-range"
              className="monitor-input"
              value={range}
              onChange={(event) => handleRangeChange(event.target.value)}
              disabled={isLoading}
            >
              {RANGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleRefresh}
              disabled={isLoading}
            >
              Refresh
            </button>
            <Link to="/monitors" className="btn btn-primary">
              Manage Monitors
            </Link>
          </div>
        }
      />

      {isLoading && !dashboard ? (
        <div className="card monitor-state-card" role="status" aria-live="polite">
          Loading monitoring dashboard...
        </div>
      ) : loadError && !dashboard ? (
        <div className="card monitor-state-card">
          <div className="monitor-alert" role="alert">
            {loadError}
          </div>
          <button type="button" className="btn btn-secondary" onClick={handleRefresh}>
            Retry
          </button>
        </div>
      ) : (
        <>
          {loadError ? (
            <div className="monitor-alert" role="alert">
              {loadError}
            </div>
          ) : null}

          <section className="dashboard-kpi-grid" aria-label="Monitoring summary metrics">
            <div className="card dashboard-kpi-slot">
              <p className="dashboard-kpi-label">Total Monitors</p>
              <p className="dashboard-kpi-value mono-text">{monitors.total}</p>
              <p className="dashboard-kpi-hint">
                {monitors.active} active &middot; {monitors.paused} paused
              </p>
            </div>

            <div className="card dashboard-kpi-slot">
              <p className="dashboard-kpi-label">Endpoint Health</p>
              <p className="dashboard-kpi-value mono-text">
                {monitors.up} UP / {monitors.down} DOWN
              </p>
              <p className="dashboard-kpi-hint">{monitors.pending} pending initial check</p>
            </div>

            <div className="card dashboard-kpi-slot">
              <p className="dashboard-kpi-label">Overall Uptime ({range})</p>
              <p className="dashboard-kpi-value mono-text">
                {formatPercentage(overview?.uptimePercentage)}
              </p>
              <p className="dashboard-kpi-hint">
                {overview?.checks?.total ?? 0} total checks recorded
              </p>
            </div>

            <div className="card dashboard-kpi-slot">
              <p className="dashboard-kpi-label">Avg Response Time</p>
              <p className="dashboard-kpi-value mono-text">
                {formatResponseTime(overview?.avgResponseTimeMs)}
              </p>
              <p className="dashboard-kpi-hint">
                {incidentSummary.openCount} open &middot; {incidentSummary.resolvedCount} resolved
                incidents
              </p>
            </div>
          </section>

          {monitors.total === 0 ? (
            <div className="card monitor-state-card">
              <h2>No monitors configured yet</h2>
              <p className="monitor-helper-text">
                Add your first HTTP or HTTPS endpoint to start collecting uptime trends, latency
                metrics, and automated incident history.
              </p>
              <Link to="/monitors/new" className="btn btn-primary">
                Create Monitor
              </Link>
            </div>
          ) : (
            <>
              <div className="dashboard-charts-grid">
                <TrendLineChart
                  title="Uptime Trend"
                  subtitle={`Availability percentage (${range}, UTC buckets)`}
                  points={uptimePoints}
                  bucketUnit={dashboard?.uptimeTrends?.bucketUnit || 'hour'}
                  unit="%"
                  fixedMinY={0}
                  fixedMaxY={100}
                  strokeColor="#15803d"
                  emptyMessage="No check data recorded in this range."
                />
                <TrendLineChart
                  title="Response Time Trend"
                  subtitle={`Average latency in ms (${range}, UTC buckets)`}
                  points={responseTimePoints}
                  bucketUnit={dashboard?.responseTimeTrends?.bucketUnit || 'hour'}
                  unit="ms"
                  fixedMinY={0}
                  strokeColor="#0f766e"
                  emptyMessage="No response-time samples recorded in this range."
                />
              </div>

              <div className="dashboard-activity-grid">
                <section className="card detail-panel" aria-labelledby="recent-incidents-heading">
                  <div className="detail-panel-top">
                    <h2 id="recent-incidents-heading" className="detail-panel-title">
                      Recent Incidents
                    </h2>
                    <Link to="/incidents" className="auth-inline-link">
                      View all
                    </Link>
                  </div>

                  {incidentSummary.recentIncidents.length === 0 ? (
                    <p className="monitor-helper-text">No incidents recorded.</p>
                  ) : (
                    <ul className="dashboard-list">
                      {incidentSummary.recentIncidents.map((inc) => (
                        <li key={inc.id} className="dashboard-list-item">
                          <div>
                            <Link to={`/incidents/${inc.id}`} className="dashboard-item-link">
                              {inc.monitor?.name || 'Monitor'}
                            </Link>
                            <p className="monitor-helper-text">
                              Started {formatDateTime(inc.startedAt)} &middot; Duration{' '}
                              {formatDuration(inc.durationMs)}
                            </p>
                          </div>
                          <span
                            className={`pill ${inc.status === 'OPEN' ? 'pill-danger' : 'pill-success'}`}
                          >
                            {inc.status}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section className="card detail-panel" aria-labelledby="recent-checks-heading">
                  <div className="detail-panel-top">
                    <h2 id="recent-checks-heading" className="detail-panel-title">
                      Recent Check Activity
                    </h2>
                    <Link to="/monitors" className="auth-inline-link">
                      Inspect monitors
                    </Link>
                  </div>

                  {recentChecks.length === 0 ? (
                    <p className="monitor-helper-text">No recent checks recorded.</p>
                  ) : (
                    <ul className="dashboard-list">
                      {recentChecks.map((check) => (
                        <li key={check.id} className="dashboard-list-item">
                          <div>
                            <Link
                              to={`/monitors/${check.monitor?.id}`}
                              className="dashboard-item-link"
                            >
                              {check.monitor?.name || 'Monitor'}
                            </Link>
                            <p className="monitor-helper-text">
                              {formatDateTime(check.checkedAt)} &middot;{' '}
                              <span className="mono-text">
                                {formatResponseTime(check.responseTimeMs)}
                              </span>
                            </p>
                          </div>
                          <HealthStatusBadge status={check.status} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
