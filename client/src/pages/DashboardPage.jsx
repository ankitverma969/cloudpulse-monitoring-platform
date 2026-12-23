import { Link } from 'react-router-dom';
import { PageHeader } from '../components/layout/PageHeader.jsx';
import { PlaceholderCard } from '../components/ui/PlaceholderCard.jsx';
import './DashboardPage.css';

const METRIC_SLOTS = [
  {
    label: 'Total Monitors',
    hint: 'Active & paused endpoints'
  },
  {
    label: 'Availability',
    hint: 'UP vs. DOWN ratio'
  },
  {
    label: '24h Uptime',
    hint: 'Aggregated check success rate'
  },
  {
    label: 'Avg Response Time',
    hint: 'Latency across checks'
  }
];

export function DashboardPage() {
  return (
    <div className="dashboard-page">
      <PageHeader
        eyebrow="Overview"
        title="Monitoring Dashboard"
        description="Consolidated uptime, response-time trends, and incident posture across all configured API monitors."
        actions={
          <Link to="/monitors" className="btn btn-primary">
            Manage Monitors
          </Link>
        }
      />

      <section className="dashboard-kpi-grid" aria-label="Key metric slots">
        {METRIC_SLOTS.map((slot) => (
          <div key={slot.label} className="card dashboard-kpi-slot">
            <p className="dashboard-kpi-label">{slot.label}</p>
            <p className="dashboard-kpi-placeholder mono-text">--</p>
            <p className="dashboard-kpi-hint">{slot.hint}</p>
          </div>
        ))}
      </section>

      <div className="dashboard-charts-grid">
        <PlaceholderCard
          title="Uptime Trend (24h / 7d / 30d)"
          description="Inline SVG availability series backed by /api/dashboard/uptime."
          plannedTask="Task 16"
        />
        <PlaceholderCard
          title="Response Time Trend"
          description="Inline SVG latency series backed by /api/dashboard/response-time."
          plannedTask="Task 16"
        />
      </div>

      <PlaceholderCard
        title="Recent Check Activity"
        description="Latest monitor check executions, HTTP status codes, and open incidents."
        plannedTask="Task 16"
      />
    </div>
  );
}
