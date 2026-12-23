import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { MonitorForm } from '../components/monitors/MonitorForm.jsx';
import { extractApiErrorMessage } from '../services/apiClient.js';
import {
  createMonitorRequest,
  getMonitorRequest,
  updateMonitorRequest
} from '../services/monitorService.js';
import { getMonitorId } from '../utils/formatters.js';

export function MonitorFormPage() {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();

  const [monitor, setMonitor] = useState(null);
  const [isLoading, setIsLoading] = useState(isEditMode);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!isEditMode) {
      return undefined;
    }

    let isMounted = true;
    getMonitorRequest(id)
      .then((fetched) => {
        if (isMounted) {
          setMonitor(fetched);
          setLoadError('');
        }
      })
      .catch((error) => {
        if (isMounted) {
          setLoadError(extractApiErrorMessage(error, 'Monitor not found or inaccessible.'));
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [id, isEditMode]);

  async function handleSubmit(payload) {
    if (isEditMode) {
      const updated = await updateMonitorRequest(id, payload);
      navigate(`/monitors/${getMonitorId(updated) || id}`, { replace: true });
      return;
    }

    const result = await createMonitorRequest(payload);
    const createdId = getMonitorId(result?.monitor);
    navigate(createdId ? `/monitors/${createdId}` : '/monitors', { replace: true });
  }

  return (
    <div className="monitors-page">
      <PageHeader
        eyebrow={isEditMode ? 'Configuration' : 'New Endpoint'}
        title={isEditMode ? 'Edit Monitor' : 'Create Monitor'}
        description={
          isEditMode
            ? 'Update endpoint URL, expected status codes, interval, or schedule state.'
            : 'Configure an HTTP/HTTPS endpoint for automated health checks and incident detection.'
        }
        actions={
          <Link to={isEditMode ? `/monitors/${id}` : '/monitors'} className="btn btn-secondary">
            Back
          </Link>
        }
      />

      {isLoading ? (
        <div className="card monitor-state-card" role="status">
          Loading monitor configuration...
        </div>
      ) : loadError ? (
        <div className="card monitor-state-card">
          <div className="monitor-alert" role="alert">
            {loadError}
          </div>
          <Link to="/monitors" className="btn btn-secondary">
            Return to Monitors
          </Link>
        </div>
      ) : (
        <MonitorForm
          mode={isEditMode ? 'edit' : 'create'}
          initialValues={monitor}
          cancelTo={isEditMode ? `/monitors/${id}` : '/monitors'}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}
