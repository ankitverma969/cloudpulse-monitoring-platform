export function HealthStatusBadge({ status }) {
  if (status === 'UP') {
    return <span className="pill pill-success">UP</span>;
  }
  if (status === 'DOWN') {
    return <span className="pill pill-danger">DOWN</span>;
  }
  return <span className="pill pill-neutral">Pending</span>;
}

export function ActiveStateBadge({ isActive }) {
  return isActive ? (
    <span className="pill pill-info">Active</span>
  ) : (
    <span className="pill pill-warning">Paused</span>
  );
}
