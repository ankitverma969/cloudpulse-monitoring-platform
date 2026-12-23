import { Link } from 'react-router-dom';
import './AuthPages.css';

export function LoginPage() {
  return (
    <div className="auth-shell">
      <main className="card auth-card">
        <div className="auth-brand">
          <span className="pill pill-info">Task 14 Integration Pending</span>
          <h1 className="auth-title">Sign in to CloudPulse</h1>
          <p className="auth-subtitle">
            Authentication shell route. Credentialed login and JWT refresh interceptors will be
            wired in Task 14.
          </p>
        </div>

        <div className="auth-placeholder-box">
          <p className="auth-placeholder-text">
            Planned endpoint: <code className="mono-text">POST /api/auth/login</code>
          </p>
        </div>

        <div className="auth-actions">
          <Link to="/dashboard" className="btn btn-primary">
            Explore App Shell
          </Link>
          <Link to="/register" className="btn btn-secondary">
            Create Account
          </Link>
        </div>
      </main>
    </div>
  );
}
