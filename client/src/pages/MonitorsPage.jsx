import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { PlaceholderCard } from '../components/ui/PlaceholderCard.jsx';
import './MonitorsPage.css';

export function MonitorsPage() {
  return (
    <div className="monitors-page">
      <PageHeader
        eyebrow="Endpoints"
        title="Monitors"
        description="Configure HTTP/HTTPS targets, expected status codes, check intervals, and pause/resume schedules."
        actions={
          <Link to="/monitors/sample-monitor" className="btn btn-secondary">
            Preview Monitor Detail
          </Link>
        }
      />

      <PlaceholderCard
        title="Monitor Inventory & Create/Edit Workflows"
        description="Paginated list of user-owned monitors with SSRF-validated endpoint configuration and toggle controls."
        plannedTask="Task 15"
      >
        <div className="monitors-shell-row">
          <span className="pill pill-neutral">GET / POST / PATCH / DELETE /api/monitors</span>
          <span className="pill pill-neutral">Default interval: 5 minutes</span>
        </div>
      </PlaceholderCard>
    </div>
  );
}
