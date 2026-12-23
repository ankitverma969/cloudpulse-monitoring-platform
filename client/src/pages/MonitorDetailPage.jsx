import { Link, useParams } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { PlaceholderCard } from '../components/ui/PlaceholderCard.jsx';
import './MonitorDetailPage.css';

export function MonitorDetailPage() {
  const { id } = useParams();

  return (
    <div className="monitor-detail-page">
      <PageHeader
        eyebrow="Endpoint Inspection"
        title={`Monitor: ${id}`}
        description="Detailed monitor settings, paginated check history, and incident timeline for this endpoint."
        actions={
          <Link to="/monitors" className="btn btn-secondary">
            Back to Monitors
          </Link>
        }
      />

      <div className="monitor-detail-grid">
        <PlaceholderCard
          title="Configuration & Current State"
          description={`Route parameter resolved for monitor "${id}".`}
          plannedTask="Task 15"
        />
        <PlaceholderCard
          title="Paginated Check History"
          description="Filterable execution log from /api/monitors/:id/history (status and date range)."
          plannedTask="Task 15"
        />
      </div>
    </div>
  );
}
