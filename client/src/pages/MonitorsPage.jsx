import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { DeleteMonitorDialog } from '../components/monitors/DeleteMonitorDialog.jsx';
import {
  ActiveStateBadge,
  HealthStatusBadge
} from '../components/monitors/MonitorStatusBadges.jsx';
import { extractApiErrorMessage } from '../services/apiClient.js';
import {
  deleteMonitorRequest,
  listMonitorsRequest,
  pauseMonitorRequest,
  resumeMonitorRequest
} from '../services/monitorService.js';
import { formatDateTime, formatResponseTime, getMonitorId } from '../utils/formatters.js';
import './MonitorsPage.css';

export function MonitorsPage() {
  const [monitors, setMonitors] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [togglingId, setTogglingId] = useState('');

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const fetchMonitors = useCallback(async () => {
    setIsLoading(true);
    setLoadError('');
    try {
      const data = await listMonitorsRequest({
        page,
        limit: 12,
        status: statusFilter || undefined,
        isActive: activeFilter || undefined,
        search: searchQuery || undefined
      });
      setMonitors(data.monitors || []);
      setPagination(data.pagination || null);
    } catch (error) {
      setLoadError(extractApiErrorMessage(error, 'Failed to load monitors.'));
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter, activeFilter, searchQuery]);

  useEffect(() => {
    let active = true;
    listMonitorsRequest({
      page,
      limit: 12,
      status: statusFilter || undefined,
      isActive: activeFilter || undefined,
      search: searchQuery || undefined
    })
      .then((data) => {
        if (active) {
          setMonitors(data.monitors || []);
          setPagination(data.pagination || null);
          setLoadError('');
        }
      })
      .catch((error) => {
        if (active) {
          setLoadError(extractApiErrorMessage(error, 'Failed to load monitors.'));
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
  }, [page, statusFilter, activeFilter, searchQuery]);

  function handleSearchSubmit(event) {
    event.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  }

  async function handleToggleActive(monitor) {
    const id = getMonitorId(monitor);
    if (!id || togglingId === id) {
      return;
    }

    setActionError('');
    setTogglingId(id);
    try {
      const updated = monitor.isActive
        ? await pauseMonitorRequest(id)
        : await resumeMonitorRequest(id);
      if (updated) {
        setMonitors((prev) => prev.map((item) => (getMonitorId(item) === id ? updated : item)));
      }
    } catch (error) {
      setActionError(extractApiErrorMessage(error, 'Unable to update monitor state.'));
    } finally {
      setTogglingId('');
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || isDeleting) {
      return;
    }
    const id = getMonitorId(deleteTarget);
    setIsDeleting(true);
    setDeleteError('');
    try {
      await deleteMonitorRequest(id);
      setDeleteTarget(null);
      await fetchMonitors();
    } catch (error) {
      setDeleteError(extractApiErrorMessage(error, 'Unable to delete monitor.'));
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="monitors-page">
      <PageHeader
        eyebrow="Endpoints"
        title="Monitors"
        description="Manage HTTP/HTTPS endpoints, inspect health status, and control monitoring schedules."
        actions={
          <div className="monitors-header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void fetchMonitors()}
              disabled={isLoading}
            >
              Refresh
            </button>
            <Link to="/monitors/new" className="btn btn-primary">
              Create Monitor
            </Link>
          </div>
        }
      />

      <div className="card monitors-toolbar">
        <form className="monitors-search-form" onSubmit={handleSearchSubmit}>
          <label htmlFor="monitor-search" className="sr-only">
            Search monitors
          </label>
          <input
            id="monitor-search"
            type="search"
            className="monitor-input"
            placeholder="Search by name or URL..."
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
          <button type="submit" className="btn btn-secondary">
            Search
          </button>
        </form>

        <div className="monitors-filters">
          <label htmlFor="filter-health-status" className="sr-only">
            Filter by health status
          </label>
          <select
            id="filter-health-status"
            className="monitor-input"
            value={statusFilter}
            onChange={(event) => {
              setPage(1);
              setStatusFilter(event.target.value);
            }}
          >
            <option value="">All Health</option>
            <option value="UP">UP</option>
            <option value="DOWN">DOWN</option>
          </select>

          <label htmlFor="filter-active-state" className="sr-only">
            Filter by schedule state
          </label>
          <select
            id="filter-active-state"
            className="monitor-input"
            value={activeFilter}
            onChange={(event) => {
              setPage(1);
              setActiveFilter(event.target.value);
            }}
          >
            <option value="">All States</option>
            <option value="true">Active</option>
            <option value="false">Paused</option>
          </select>
        </div>
      </div>

      {actionError ? (
        <div className="monitor-alert" role="alert">
          {actionError}
        </div>
      ) : null}

      {isLoading ? (
        <div className="card monitor-state-card" role="status" aria-live="polite">
          Loading monitors...
        </div>
      ) : loadError ? (
        <div className="card monitor-state-card">
          <div className="monitor-alert" role="alert">
            {loadError}
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => void fetchMonitors()}>
            Retry
          </button>
        </div>
      ) : monitors.length === 0 ? (
        <div className="card monitor-state-card">
          <h2>No monitors found</h2>
          <p className="monitor-helper-text">
            {searchQuery || statusFilter || activeFilter
              ? 'Try clearing your search or status filters.'
              : 'Create your first endpoint monitor to start tracking uptime and response latency.'}
          </p>
          <Link to="/monitors/new" className="btn btn-primary">
            Create Monitor
          </Link>
        </div>
      ) : (
        <div className="monitors-grid">
          {monitors.map((monitor) => {
            const id = getMonitorId(monitor);
            const isToggling = togglingId === id;

            return (
              <article key={id} className="card monitor-card">
                <div className="monitor-card-header">
                  <div className="monitor-card-title-group">
                    <Link to={`/monitors/${id}`} className="monitor-card-title">
                      {monitor.name}
                    </Link>
                    <p className="monitor-card-url mono-text">{monitor.url}</p>
                  </div>
                  <div className="monitor-card-badges">
                    <HealthStatusBadge status={monitor.lastStatus} />
                    <ActiveStateBadge isActive={monitor.isActive} />
                  </div>
                </div>

                <dl className="monitor-card-meta">
                  <div>
                    <dt>Method</dt>
                    <dd className="mono-text">{monitor.method || 'GET'}</dd>
                  </div>
                  <div>
                    <dt>Interval</dt>
                    <dd>Every {monitor.intervalMinutes || 5}m</dd>
                  </div>
                  <div>
                    <dt>Response Time</dt>
                    <dd className="mono-text">{formatResponseTime(monitor.lastResponseTimeMs)}</dd>
                  </div>
                  <div>
                    <dt>Last Checked</dt>
                    <dd>{formatDateTime(monitor.lastCheckAt)}</dd>
                  </div>
                </dl>

                <div className="monitor-card-actions">
                  <Link to={`/monitors/${id}`} className="btn btn-secondary btn-sm">
                    Details
                  </Link>
                  <Link to={`/monitors/${id}/edit`} className="btn btn-secondary btn-sm">
                    Edit
                  </Link>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleToggleActive(monitor)}
                    disabled={isToggling}
                  >
                    {isToggling ? 'Updating...' : monitor.isActive ? 'Pause' : 'Resume'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-subtle btn-sm"
                    onClick={() => {
                      setDeleteError('');
                      setDeleteTarget(monitor);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <div className="pagination-bar">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!pagination.hasPrevPage || isLoading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span className="pagination-info">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} monitors)
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={!pagination.hasNextPage || isLoading}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      ) : null}

      <DeleteMonitorDialog
        monitor={deleteTarget}
        isDeleting={isDeleting}
        errorMessage={deleteError}
        onCancel={() => {
          setDeleteError('');
          setDeleteTarget(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />
    </div>
  );
}
