import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { DeleteMonitorDialog } from '../components/monitors/DeleteMonitorDialog.jsx';
import {
  ActiveStateBadge,
  HealthStatusBadge
} from '../components/monitors/MonitorStatusBadges.jsx';
import { extractApiErrorMessage } from '../services/apiClient.js';
import {
  deleteMonitorRequest,
  getMonitorRequest,
  listMonitorChecksRequest,
  pauseMonitorRequest,
  resumeMonitorRequest
} from '../services/monitorService.js';
import { formatDateTime, formatResponseTime } from '../utils/formatters.js';
import './MonitorDetailPage.css';

export function MonitorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [monitor, setMonitor] = useState(null);
  const [isLoadingMonitor, setIsLoadingMonitor] = useState(true);
  const [monitorError, setMonitorError] = useState('');

  const [checks, setChecks] = useState([]);
  const [checksPagination, setChecksPagination] = useState(null);
  const [checksPage, setChecksPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [isLoadingChecks, setIsLoadingChecks] = useState(true);
  const [checksError, setChecksError] = useState('');

  const [isToggling, setIsToggling] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    let active = true;
    getMonitorRequest(id)
      .then((data) => {
        if (active) {
          setMonitor(data);
          setMonitorError('');
        }
      })
      .catch((error) => {
        if (active) {
          setMonitorError(extractApiErrorMessage(error, 'Monitor not found or inaccessible.'));
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingMonitor(false);
        }
      });

    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!monitor || monitorError) {
      return undefined;
    }

    let active = true;
    Promise.resolve(
      listMonitorChecksRequest(id, {
        page: checksPage,
        limit: 10,
        status: statusFilter || undefined
      })
    )
      .then((data) => {
        if (active) {
          setChecks(data.checks || []);
          setChecksPagination(data.pagination || null);
          setChecksError('');
        }
      })
      .catch((error) => {
        if (active) {
          setChecksError(extractApiErrorMessage(error, 'Unable to load check history.'));
        }
      })
      .finally(() => {
        if (active) {
          setIsLoadingChecks(false);
        }
      });

    return () => {
      active = false;
    };
  }, [id, checksPage, statusFilter, monitor, monitorError]);

  async function handleToggleActive() {
    if (!monitor || isToggling) {
      return;
    }
    setIsToggling(true);
    setActionError('');
    try {
      const updated = monitor.isActive
        ? await pauseMonitorRequest(id)
        : await resumeMonitorRequest(id);
      if (updated) {
        setMonitor(updated);
      }
    } catch (error) {
      setActionError(extractApiErrorMessage(error, 'Unable to update monitor state.'));
    } finally {
      setIsToggling(false);
    }
  }

  async function handleConfirmDelete() {
    if (isDeleting) {
      return;
    }
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteMonitorRequest(id);
      setShowDeleteDialog(false);
      navigate('/monitors', { replace: true });
    } catch (error) {
      setDeleteError(extractApiErrorMessage(error, 'Unable to delete monitor.'));
    } finally {
      setIsDeleting(false);
    }
  }

  if (isLoadingMonitor) {
    return (
      <div className="monitor-detail-page">
        <div className="card monitor-state-card" role="status">
          Loading monitor details...
        </div>
      </div>
    );
  }

  if (monitorError || !monitor) {
    return (
      <div className="monitor-detail-page">
        <PageHeader
          eyebrow="Endpoint Inspection"
          title="Monitor Unavailable"
          actions={
            <Link to="/monitors" className="btn btn-secondary">
              Back to Monitors
            </Link>
          }
        />
        <div className="card monitor-state-card">
          <div className="monitor-alert" role="alert">
            {monitorError || 'Monitor not found.'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="monitor-detail-page">
      <header className="detail-header">
        <div className="detail-header-identity">
          <div className="detail-title-row">
            <h1 className="detail-title">{monitor.name}</h1>
            <div className="monitor-card-badges">
              <HealthStatusBadge status={monitor.lastStatus} />
              <ActiveStateBadge isActive={monitor.isActive} />
            </div>
          </div>
          <p className="detail-url mono-text">{monitor.url}</p>
        </div>

        <div className="monitors-header-actions">
          <Link to="/monitors" className="btn btn-secondary btn-sm">
            Back to Monitors
          </Link>
          <Link to={`/monitors/${id}/edit`} className="btn btn-secondary btn-sm">
            Edit
          </Link>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => void handleToggleActive()}
            disabled={isToggling}
          >
            {isToggling ? 'Updating...' : monitor.isActive ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            className="btn btn-danger-subtle btn-sm"
            onClick={() => {
              setDeleteError('');
              setShowDeleteDialog(true);
            }}
          >
            Delete
          </button>
        </div>
      </header>

      {actionError ? (
        <div className="alert alert-danger" role="alert">
          {actionError}
        </div>
      ) : null}

      <section className="card detail-telemetry-strip" aria-label="Current health metrics">
        <div className="detail-telemetry-cell">
          <p className="detail-telemetry-label">Last Checked</p>
          <p className="detail-telemetry-value">{formatDateTime(monitor.lastCheckAt)}</p>
        </div>
        <div className="detail-telemetry-cell">
          <p className="detail-telemetry-label">Response Time</p>
          <p className="detail-telemetry-value mono-text">
            {formatResponseTime(monitor.lastResponseTimeMs)}
          </p>
        </div>
        <div className="detail-telemetry-cell">
          <p className="detail-telemetry-label">Last HTTP Status</p>
          <p className="detail-telemetry-value mono-text">{monitor.lastStatusCode ?? '—'}</p>
        </div>
        <div className="detail-telemetry-cell">
          <p className="detail-telemetry-label">Consecutive Failures</p>
          <p
            className={`detail-telemetry-value mono-text ${(monitor.consecutiveFailures ?? 0) > 0 ? 'detail-telemetry-alert' : ''}`}
          >
            {monitor.consecutiveFailures ?? 0}
          </p>
        </div>
      </section>

      <section className="card detail-config-bar" aria-label="Monitor configuration">
        <div className="detail-config-item">
          <span className="detail-config-label">Method</span>
          <span className="detail-config-value mono-text">{monitor.method || 'GET'}</span>
        </div>
        <div className="detail-config-item">
          <span className="detail-config-label">Interval</span>
          <span className="detail-config-value">Every {monitor.intervalMinutes || 5} minutes</span>
        </div>
        <div className="detail-config-item">
          <span className="detail-config-label">Timeout</span>
          <span className="detail-config-value mono-text">{monitor.timeoutMs || 10000} ms</span>
        </div>
        <div className="detail-config-item">
          <span className="detail-config-label">Expected Statuses</span>
          <span className="detail-config-value mono-text">
            {Array.isArray(monitor.expectedStatusCodes)
              ? monitor.expectedStatusCodes.join(', ')
              : '200'}
          </span>
        </div>
      </section>

      <section className="card detail-panel" aria-labelledby="check-history-heading">
        <div className="detail-panel-top">
          <div>
            <h2 id="check-history-heading" className="detail-panel-title">
              Check History
            </h2>
            <p className="monitor-helper-text">Paginated execution history retained for 30 days.</p>
          </div>
          <div className="monitors-filters">
            <label htmlFor="history-status-filter" className="sr-only">
              Filter check history by status
            </label>
            <select
              id="history-status-filter"
              className="monitor-input detail-filter-select"
              value={statusFilter}
              onChange={(event) => {
                setChecksPage(1);
                setStatusFilter(event.target.value);
              }}
            >
              <option value="">All Results</option>
              <option value="UP">UP</option>
              <option value="DOWN">DOWN</option>
            </select>
          </div>
        </div>

        {isLoadingChecks ? (
          <p className="monitor-helper-text" role="status">
            Loading check history...
          </p>
        ) : checksError ? (
          <div className="monitor-alert" role="alert">
            {checksError}
          </div>
        ) : checks.length === 0 ? (
          <p className="monitor-helper-text">No check results recorded for this filter.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table data-table-responsive">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>HTTP Code</th>
                  <th>Response Time</th>
                  <th>Checked At</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((check) => (
                  <tr key={check.id}>
                    <td data-label="Status">
                      <HealthStatusBadge status={check.status} />
                    </td>
                    <td data-label="HTTP Code" className="mono-text">
                      {check.statusCode ?? '—'}
                    </td>
                    <td data-label="Response Time" className="mono-text">
                      {formatResponseTime(check.responseTimeMs)}
                    </td>
                    <td data-label="Checked At">{formatDateTime(check.checkedAt)}</td>
                    <td data-label="Details" className="history-error-cell">
                      {check.errorCategory || check.errorMessage ? (
                        <span>
                          {check.errorCategory ? (
                            <strong className="mono-text">{check.errorCategory}: </strong>
                          ) : null}
                          {check.errorMessage || 'Check failed'}
                        </span>
                      ) : (
                        'OK'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {checksPagination && checksPagination.totalPages > 1 ? (
          <div className="pagination-bar">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!checksPagination.hasPrevPage || isLoadingChecks}
              onClick={() => setChecksPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="pagination-info">
              Page {checksPagination.page} of {checksPagination.totalPages} (
              {checksPagination.total} checks)
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={!checksPagination.hasNextPage || isLoadingChecks}
              onClick={() => setChecksPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        ) : null}
      </section>

      <DeleteMonitorDialog
        monitor={showDeleteDialog ? monitor : null}
        isDeleting={isDeleting}
        errorMessage={deleteError}
        onCancel={() => {
          setDeleteError('');
          setShowDeleteDialog(false);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
