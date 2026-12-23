import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendLineChart } from '../components/charts/TrendLineChart.jsx';
import { HealthStatusBadge } from '../components/monitors/MonitorStatusBadges.jsx';
import { extractApiErrorMessage } from '../services/apiClient.js';
import { getDashboardRequest, listRecentChecksRequest } from '../services/dashboardService.js';
import { listIncidentsRequest } from '../services/incidentService.js';
import {
  formatDateTime,
  formatDuration,
  formatPercentage,
  formatResponseTime
} from '../utils/formatters.js';
import './DashboardPage.css';

const FEED_PAGE_LIMIT = 5;

const RANGE_OPTIONS = [
  { value: '24h', label: '24h' },
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' }
];

function getPostureSummary(monitors, openIncidents) {
  if (monitors.total === 0) {
    return {
      tone: 'neutral',
      label: 'No endpoints configured'
    };
  }
  if (monitors.down > 0 || openIncidents > 0) {
    return {
      tone: 'danger',
      label: `${monitors.down} down · ${openIncidents} open ${openIncidents === 1 ? 'incident' : 'incidents'}`
    };
  }
  if (monitors.pending === monitors.total) {
    return {
      tone: 'neutral',
      label: 'Awaiting initial checks'
    };
  }
  return {
    tone: 'success',
    label: 'All monitored systems operational'
  };
}

export function DashboardPage() {
  const [range, setRange] = useState('24h');
  const [dashboard, setDashboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshCounter, setRefreshCounter] = useState(0);

  // Independent lightweight pagination state for Recent Incidents and Latest Checks
  const [incidentsPage, setIncidentsPage] = useState(1);
  const [incidentsFeed, setIncidentsFeed] = useState(null);
  const [isIncidentsLoading, setIsIncidentsLoading] = useState(false);

  const [checksPage, setChecksPage] = useState(1);
  const [checksFeed, setChecksFeed] = useState(null);
  const [isChecksLoading, setIsChecksLoading] = useState(false);

  useEffect(() => {
    let active = true;
    getDashboardRequest({
      range,
      recentIncidentsLimit: FEED_PAGE_LIMIT,
      recentChecksLimit: FEED_PAGE_LIMIT
    })
      .then((data) => {
        if (active) {
          setDashboard(data);
          setLoadError('');
          setIncidentsPage(1);
          setChecksPage(1);
          setIncidentsFeed({
            items: data?.incidentSummary?.recentIncidents || [],
            pagination: {
              page: 1,
              limit: FEED_PAGE_LIMIT,
              total: data?.incidentSummary?.totalCount ?? 0,
              totalPages: Math.ceil((data?.incidentSummary?.totalCount ?? 0) / FEED_PAGE_LIMIT),
              hasPrevPage: false,
              hasNextPage: (data?.incidentSummary?.totalCount ?? 0) > FEED_PAGE_LIMIT
            }
          });
          setChecksFeed({
            items: data?.recentChecks || [],
            pagination: data?.recentChecksPagination || {
              page: 1,
              limit: FEED_PAGE_LIMIT,
              total: (data?.recentChecks || []).length,
              totalPages: 1,
              hasPrevPage: false,
              hasNextPage: false
            }
          });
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
    if (nextRange === range) {
      return;
    }
    setIsLoading(true);
    setLoadError('');
    setRange(nextRange);
  }

  function handleRefresh() {
    setIsLoading(true);
    setLoadError('');
    setRefreshCounter((c) => c + 1);
  }

  async function handleIncidentsPageChange(nextPage) {
    if (isIncidentsLoading || nextPage < 1) {
      return;
    }
    setIsIncidentsLoading(true);
    try {
      const data = await listIncidentsRequest({ page: nextPage, limit: FEED_PAGE_LIMIT });
      setIncidentsPage(nextPage);
      setIncidentsFeed({
        items: data.incidents || [],
        pagination: data.pagination || null
      });
    } catch (error) {
      setLoadError(extractApiErrorMessage(error, 'Unable to load incidents page.'));
    } finally {
      setIsIncidentsLoading(false);
    }
  }

  async function handleChecksPageChange(nextPage) {
    if (isChecksLoading || nextPage < 1) {
      return;
    }
    setIsChecksLoading(true);
    try {
      const data = await listRecentChecksRequest({ page: nextPage, limit: FEED_PAGE_LIMIT });
      setChecksPage(nextPage);
      setChecksFeed({
        items: data.checks || [],
        pagination: data.pagination || null
      });
    } catch (error) {
      setLoadError(extractApiErrorMessage(error, 'Unable to load check activity page.'));
    } finally {
      setIsChecksLoading(false);
    }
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
  const recentIncidents = incidentsFeed?.items ?? incidentSummary.recentIncidents;
  const incidentsPagination = incidentsFeed?.pagination;
  const recentChecks = checksFeed?.items ?? (dashboard?.recentChecks || []);
  const checksPagination = checksFeed?.pagination;

  const posture = getPostureSummary(monitors, incidentSummary.openCount);

  const uptimePoints = useMemo(
    () =>
      (dashboard?.uptimeTrends?.points || []).map((pt) => ({
        timestamp: pt.timestamp,
        value: pt.uptimePercentage
      })),
    [dashboard?.uptimeTrends?.points]
  );

  const responseTimePoints = useMemo(
    () =>
      (dashboard?.responseTimeTrends?.points || []).map((pt) => ({
        timestamp: pt.timestamp,
        value: pt.avgResponseTimeMs
      })),
    [dashboard?.responseTimeTrends?.points]
  );

  return (
    <div className="dashboard-page">
      <header className="dashboard-header">
        <div className="dashboard-header-left">
          <div className="dashboard-title-row">
            <h1 className="dashboard-title">Monitoring Dashboard</h1>
            {dashboard ? (
              <span className={`pill pill-${posture.tone}`}>
                <span className={`posture-dot posture-dot-${posture.tone}`} aria-hidden="true" />
                {posture.label}
              </span>
            ) : null}
          </div>
          <p className="dashboard-subtitle">
            Real-time endpoint availability, response latency, and incident posture.
          </p>
        </div>

        <div className="dashboard-controls">
          <div className="range-segmented" role="group" aria-label="Select analytics date range">
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={`range-segment-btn ${range === opt.value ? 'range-segment-active' : ''}`}
                aria-pressed={range === opt.value}
                onClick={() => handleRangeChange(opt.value)}
                disabled={isLoading}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleRefresh}
            disabled={isLoading}
          >
            {isLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </header>

      {isLoading && !dashboard ? (
        <div className="card state-card" role="status" aria-live="polite">
          Loading monitoring dashboard...
        </div>
      ) : loadError && !dashboard ? (
        <div className="card state-card">
          <div className="alert alert-danger" role="alert">
            {loadError}
          </div>
          <button type="button" className="btn btn-secondary" onClick={handleRefresh}>
            Retry
          </button>
        </div>
      ) : (
        <>
          {loadError ? (
            <div className="alert alert-danger" role="alert">
              {loadError}
            </div>
          ) : null}

          <section className="card telemetry-strip" aria-label="Monitoring summary metrics">
            <div className="telemetry-cell">
              <p className="telemetry-label">Endpoints</p>
              <p className="telemetry-value mono-text">
                {monitors.up} UP / {monitors.down} DOWN
              </p>
              <p className="telemetry-meta">
                {monitors.total} total &middot; {monitors.active} active &middot; {monitors.paused}{' '}
                paused
                {monitors.pending > 0 ? ` · ${monitors.pending} pending initial check` : ''}
              </p>
            </div>

            <div className="telemetry-cell">
              <p className="telemetry-label">Uptime ({range})</p>
              <p className="telemetry-value mono-text">
                {formatPercentage(overview?.uptimePercentage)}
              </p>
              <p className="telemetry-meta">
                {overview?.checks?.total ?? 0} checks ({overview?.checks?.up ?? 0} passed)
              </p>
            </div>

            <div className="telemetry-cell">
              <p className="telemetry-label">Avg Latency ({range})</p>
              <p className="telemetry-value mono-text">
                {formatResponseTime(overview?.avgResponseTimeMs)}
              </p>
              <p className="telemetry-meta">Across valid check responses</p>
            </div>

            <div className="telemetry-cell">
              <p className="telemetry-label">Incidents</p>
              <p
                className={`telemetry-value mono-text ${incidentSummary.openCount > 0 ? 'telemetry-value-alert' : ''}`}
              >
                {incidentSummary.openCount} Open
              </p>
              <p className="telemetry-meta">{incidentSummary.resolvedCount} resolved in history</p>
            </div>
          </section>

          {monitors.total === 0 ? (
            <div className="card state-card">
              <h2>No monitors configured yet</h2>
              <p className="dashboard-empty-copy">
                Add your first HTTP or HTTPS endpoint to start collecting uptime trends, latency
                metrics, and automated incident history.
              </p>
              <Link to="/monitors/new" className="btn btn-primary">
                Create Monitor
              </Link>
            </div>
          ) : (
            <div className="dashboard-workspace-grid">
              <div className="dashboard-trends-col">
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

              <aside className="dashboard-feed-col" aria-label="Operational activity">
                <section className="card feed-panel" aria-labelledby="recent-incidents-heading">
                  <div className="feed-panel-header">
                    <h2 id="recent-incidents-heading" className="feed-panel-title">
                      Recent Incidents
                    </h2>
                    <Link to="/incidents" className="feed-panel-link">
                      All incidents &rarr;
                    </Link>
                  </div>

                  {recentIncidents.length === 0 ? (
                    <p className="feed-empty-text">No incidents recorded.</p>
                  ) : (
                    <ul className="feed-list">
                      {recentIncidents.map((inc) => (
                        <li key={inc.id} className="feed-row">
                          <div className="feed-row-main">
                            <Link to={`/incidents/${inc.id}`} className="feed-row-title">
                              {inc.monitor?.name || 'Monitor'}
                            </Link>
                            <p className="feed-row-meta">
                              {formatDateTime(inc.startedAt)} &middot;{' '}
                              <span className="mono-text">{formatDuration(inc.durationMs)}</span>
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

                  {incidentsPagination && incidentsPagination.totalPages > 1 ? (
                    <div className="feed-pagination">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={!incidentsPagination.hasPrevPage || isIncidentsLoading}
                        onClick={() => void handleIncidentsPageChange(incidentsPage - 1)}
                      >
                        Prev
                      </button>
                      <span className="feed-page-label mono-text">
                        {incidentsPagination.page} / {incidentsPagination.totalPages}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={!incidentsPagination.hasNextPage || isIncidentsLoading}
                        onClick={() => void handleIncidentsPageChange(incidentsPage + 1)}
                      >
                        Next
                      </button>
                    </div>
                  ) : null}
                </section>

                <section className="card feed-panel" aria-labelledby="recent-checks-heading">
                  <div className="feed-panel-header">
                    <h2 id="recent-checks-heading" className="feed-panel-title">
                      Latest Checks
                    </h2>
                    <Link to="/monitors" className="feed-panel-link">
                      All monitors &rarr;
                    </Link>
                  </div>

                  {recentChecks.length === 0 ? (
                    <p className="feed-empty-text">No recent checks recorded.</p>
                  ) : (
                    <ul className="feed-list">
                      {recentChecks.map((check) => (
                        <li key={check.id} className="feed-row">
                          <div className="feed-row-main">
                            <Link to={`/monitors/${check.monitor?.id}`} className="feed-row-title">
                              {check.monitor?.name || 'Monitor'}
                            </Link>
                            <p className="feed-row-meta">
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

                  {checksPagination && checksPagination.totalPages > 1 ? (
                    <div className="feed-pagination">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={!checksPagination.hasPrevPage || isChecksLoading}
                        onClick={() => void handleChecksPageChange(checksPage - 1)}
                      >
                        Prev
                      </button>
                      <span className="feed-page-label mono-text">
                        {checksPagination.page} / {checksPagination.totalPages}
                      </span>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={!checksPagination.hasNextPage || isChecksLoading}
                        onClick={() => void handleChecksPageChange(checksPage + 1)}
                      >
                        Next
                      </button>
                    </div>
                  ) : null}
                </section>
              </aside>
            </div>
          )}
        </>
      )}
    </div>
  );
}
