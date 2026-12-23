import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { PlaceholderCard } from '../components/ui/PlaceholderCard.jsx';
import './IncidentsPage.css';

export function IncidentsPage() {
  return (
    <div className="incidents-page">
      <PageHeader
        eyebrow="Reliability"
        title="Incidents"
        description="Outages automatically opened after two consecutive failed checks and resolved on endpoint recovery."
        actions={
          <Link to="/dashboard" className="btn btn-secondary">
            Back to Dashboard
          </Link>
        }
      />

      <PlaceholderCard
        title="Incident Log & Status Filters"
        description="Filterable list of OPEN and RESOLVED incidents with failure count and total downtime duration."
        plannedTask="Task 16"
      >
        <div className="incidents-shell-tags">
          <span className="pill pill-neutral">OPEN / RESOLVED filtering</span>
          <span className="pill pill-neutral">One active OPEN incident per monitor</span>
        </div>
      </PlaceholderCard>
    </div>
  );
}
