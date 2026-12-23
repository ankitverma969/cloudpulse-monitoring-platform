import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { extractApiErrorMessage } from '../services/apiClient.js';
import { listIncidentsRequest } from '../services/incidentService.js';
import { formatDateTime, formatDuration } from '../utils/formatters.js';
import './IncidentsPage.css';

export function IncidentsPage() {
  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshCounter, setRefreshCounter] = useState(0);

  useEffect(() => {
    let active = true;
    listIncidentsRequest({
      page,
      limit: 10,
      status: statusFilter || undefined
    })
      .then((data) => {
        if (active) {
          setIncidents(data.incidents || []);
          setPagination(data.pagination || null);
          setLoadError('');
        }
      })
      .catch((error) => {
        if (active) {
          setLoadError(extractApiErrorMessage(error, 'Failed to load incidents.'));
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
  }, [page, statusFilter, refreshCounter]);

  function handleStatusChange(nextStatus) {
    setIsLoading(true);
    setPage(1);
    setStatusFilter(nextStatus);
  }

  function handleRefresh() {
    setIsLoading(true);
    setLoadError('');
    setRefreshCounter((c) => c + 1);
  }

  return (
    <div className="incidents-page">
      <PageHeader
        eyebrow="Reliability"
        title="Incidents"
        description="Outages automatically opened after two consecutive failed checks and resolved on endpoint recovery."
        actions={
          <div className="monitors-header-actions">
            <label htmlFor="incident-status-filter" className="sr-only">
              Filter incidents by status
            </label>
            <select
              id="incident-status-filter"
              className="monitor-input"
              value={statusFilter}
              onChange={(event) => handleStatusChange(event.target.value)}
            >
              <option value="">All Incidents</option>
              <option value="OPEN">OPEN</option>
              <option value="RESOLVED">RESOLVED</option>
            </select>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleRefresh}
              disabled={isLoading}
            >
              Refresh
            </button>
            <Link to="/dashboard" className="btn btn-secondary">
              Back to Dashboard
            </Link>
          </div>
        }
      />

      {isLoading ? (
        <div className="card monitor-state-card" role="status" aria-live="polite">
          Loading incidents...
        </div>
      ) : loadError ? (
        <div className="card monitor-state-card">
          <div className="monitor-alert" role="alert">
            {loadError}
          </div>
          <button type="button" className="btn btn-secondary" onClick={handleRefresh}>
            Retry
          </button>
        </div>
      ) : incidents.length === 0 ? (
        <div className="card monitor-state-card">
          <h2>No incidents found</h2>
          <p className="monitor-helper-text">
            {statusFilter
              ? `No ${statusFilter} incidents match this filter.`
              : 'All monitored endpoints are operating without recorded outages.'}
          </p>
        </div>
      ) : (
        <div className="card detail-panel">
          <div className="table-wrap">
            <table className="data-table data-table-responsive">
              <thead>
                <tr>
                  <th>Monitor</th>
                  <th>Status</th>
                  <th>Started</th>
                  <th>Resolved</th>
                  <th>Duration</th>
                  <th>Failures</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((incident) => (
                  <tr key={incident.id}>
                    <td data-label="Monitor">
                      <div className="incident-monitor-cell">
                        <span className="incident-monitor-name">
                          {incident.monitor?.name || 'Deleted Monitor'}
                        </span>
                        {incident.monitor?.url ? (
                          <span className="incident-monitor-url mono-text">
                            {incident.monitor.url}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td data-label="Status">
                      <span
                        className={`pill ${incident.status === 'OPEN' ? 'pill-danger' : 'pill-success'}`}
                      >
                        {incident.status}
                      </span>
                    </td>
                    <td data-label="Started">{formatDateTime(incident.startedAt)}</td>
                    <td data-label="Resolved">
                      {incident.resolvedAt ? formatDateTime(incident.resolvedAt) : 'Ongoing'}
                    </td>
                    <td data-label="Duration" className="mono-text">
                      {formatDuration(incident.durationMs)}
                    </td>
                    <td data-label="Failures" className="mono-text">
                      {incident.failureCount}
                    </td>
                    <td data-label="Details">
                      <Link to={`/incidents/${incident.id}`} className="btn btn-secondary btn-sm">
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <div className="pagination-bar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!pagination.hasPrevPage || isLoading}
            onClick={() => {
              setIsLoading(true);
              setPage((p) => Math.max(1, p - 1));
            }}
          >
            Previous
          </button>
          <span className="pagination-info">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} incidents)
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!pagination.hasNextPage || isLoading}
            onClick={() => {
              setIsLoading(true);
              setPage((p) => p + 1);
            }}
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
