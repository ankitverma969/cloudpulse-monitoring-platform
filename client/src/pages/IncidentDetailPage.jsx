import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { extractApiErrorMessage } from '../services/apiClient.js';
import { getIncidentRequest } from '../services/incidentService.js';
import { formatDateTime, formatDuration } from '../utils/formatters.js';
import './IncidentsPage.css';

export function IncidentDetailPage() {
  const { id } = useParams();
  const [incident, setIncident] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    getIncidentRequest(id)
      .then((data) => {
        if (active) {
          setIncident(data);
          setLoadError('');
        }
      })
      .catch((error) => {
        if (active) {
          setLoadError(extractApiErrorMessage(error, 'Incident not found or inaccessible.'));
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
  }, [id]);

  if (isLoading) {
    return (
      <div className="incidents-page">
        <div className="card monitor-state-card" role="status">
          Loading incident details...
        </div>
      </div>
    );
  }

  if (loadError || !incident) {
    return (
      <div className="incidents-page">
        <PageHeader
          eyebrow="Incident Inspection"
          title="Incident Unavailable"
          actions={
            <Link to="/incidents" className="btn btn-secondary">
              Back to Incidents
            </Link>
          }
        />
        <div className="card monitor-state-card">
          <div className="monitor-alert" role="alert">
            {loadError || 'Incident not found.'}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="incidents-page">
      <PageHeader
        eyebrow="Incident Inspection"
        title={incident.monitor?.name ? `Incident: ${incident.monitor.name}` : 'Incident Details'}
        description={incident.monitor?.url || 'Historical monitor outage record'}
        actions={
          <div className="monitors-header-actions">
            {incident.monitor?.id ? (
              <Link to={`/monitors/${incident.monitor.id}`} className="btn btn-secondary">
                Inspect Monitor
              </Link>
            ) : null}
            <Link to="/incidents" className="btn btn-secondary">
              Back to Incidents
            </Link>
          </div>
        }
      />

      <div className="monitor-detail-grid">
        <section className="card detail-panel" aria-labelledby="incident-timeline-heading">
          <div className="detail-panel-top">
            <h2 id="incident-timeline-heading" className="detail-panel-title">
              Incident Timeline
            </h2>
            <span className={`pill ${incident.status === 'OPEN' ? 'pill-danger' : 'pill-success'}`}>
              {incident.status}
            </span>
          </div>

          <dl className="detail-kv-grid">
            <div>
              <dt>Started At</dt>
              <dd>{formatDateTime(incident.startedAt)}</dd>
            </div>
            <div>
              <dt>Resolved At</dt>
              <dd>{incident.resolvedAt ? formatDateTime(incident.resolvedAt) : 'Ongoing'}</dd>
            </div>
            <div>
              <dt>Duration</dt>
              <dd className="mono-text">{formatDuration(incident.durationMs)}</dd>
            </div>
            <div>
              <dt>Failure Count</dt>
              <dd className="mono-text">{incident.failureCount}</dd>
            </div>
          </dl>
        </section>

        <section className="card detail-panel" aria-labelledby="incident-diagnostics-heading">
          <h2 id="incident-diagnostics-heading" className="detail-panel-title">
            Failure &amp; Recovery Diagnostics
          </h2>

          <dl className="detail-kv-grid">
            <div>
              <dt>Last Failure HTTP Status</dt>
              <dd className="mono-text">{incident.lastFailureStatusCode ?? '—'}</dd>
            </div>
            <div>
              <dt>Recovery HTTP Status</dt>
              <dd className="mono-text">{incident.recoveryStatusCode ?? '—'}</dd>
            </div>
            <div>
              <dt>Failure Reason</dt>
              <dd>{incident.failureReason || '—'}</dd>
            </div>
            <div>
              <dt>Resolution Note</dt>
              <dd>{incident.resolutionNote || '—'}</dd>
            </div>
          </dl>
        </section>
      </div>
    </div>
  );
}
