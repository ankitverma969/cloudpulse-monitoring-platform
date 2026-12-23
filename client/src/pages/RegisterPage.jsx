import { Link } from 'react-router-dom';
import './AuthPages.css';

export function RegisterPage() {
  return (
    <div className="auth-shell">
      <main className="card auth-card">
        <div className="auth-brand">
          <span className="pill pill-info">Task 14 Integration Pending</span>
          <h1 className="auth-title">Create your CloudPulse account</h1>
          <p className="auth-subtitle">
            Registration shell route. Account creation and validation will be connected in Task 14.
          </p>
        </div>

        <div className="auth-placeholder-box">
          <p className="auth-placeholder-text">
            Planned endpoint: <code className="mono-text">POST /api/auth/register</code>
          </p>
        </div>

        <div className="auth-actions">
          <Link to="/dashboard" className="btn btn-primary">
            Explore App Shell
          </Link>
          <Link to="/login" className="btn btn-secondary">
            Already have an account? Sign In
          </Link>
        </div>
      </main>
    </div>
  );
}
