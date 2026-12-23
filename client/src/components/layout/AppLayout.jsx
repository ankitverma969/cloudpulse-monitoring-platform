import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar.jsx';
import './AppLayout.css';

const ROUTE_TITLES = [
  { prefix: '/dashboard', label: 'Dashboard' },
  { prefix: '/monitors', label: 'Monitors' },
  { prefix: '/incidents', label: 'Incidents' }
];

function resolveSectionLabel(pathname) {
  const match = ROUTE_TITLES.find((item) => pathname.startsWith(item.prefix));
  return match ? match.label : 'CloudPulse';
}

export function AppLayout() {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const { pathname } = useLocation();
  const currentSection = resolveSectionLabel(pathname);

  useEffect(() => {
    if (!isMobileNavOpen) {
      return undefined;
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setIsMobileNavOpen(false);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileNavOpen]);

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <Sidebar isOpen={isMobileNavOpen} onClose={() => setIsMobileNavOpen(false)} />

      {isMobileNavOpen && (
        <div
          className="app-backdrop"
          aria-hidden="true"
          onClick={() => setIsMobileNavOpen(false)}
        />
      )}

      <div className="app-workspace">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="topbar-menu-btn"
              aria-label="Toggle navigation menu"
              aria-expanded={isMobileNavOpen}
              aria-controls="primary-sidebar"
              onClick={() => setIsMobileNavOpen((prev) => !prev)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" className="topbar-menu-icon">
                <path d="M4 7h16" />
                <path d="M4 12h16" />
                <path d="M4 17h16" />
              </svg>
            </button>

            <span className="topbar-section">{currentSection}</span>
          </div>

          <div className="topbar-right">
            <span className="pill pill-neutral">5 min default interval</span>
            <Link to="/login" className="btn btn-secondary topbar-auth-link">
              Sign In
            </Link>
          </div>
        </header>

        <main id="main-content" className="app-main" tabIndex={-1}>
          <div className="page-container">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
