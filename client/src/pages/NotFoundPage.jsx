import { Link } from 'react-router-dom';
import './NotFoundPage.css';

export function NotFoundPage() {
  return (
    <section className="card not-found-card" aria-labelledby="not-found-title">
      <p className="not-found-code mono-text">404</p>
      <h1 id="not-found-title" className="not-found-title">
        Page not found
      </h1>
      <p className="not-found-description">
        The requested route does not match any CloudPulse monitoring view.
      </p>
      <div>
        <Link to="/dashboard" className="btn btn-primary">
          Return to Dashboard
        </Link>
      </div>
    </section>
  );
}
