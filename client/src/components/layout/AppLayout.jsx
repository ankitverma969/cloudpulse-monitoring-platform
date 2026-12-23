import { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar.jsx';
import './AppLayout.css';

function resolveBreadcrumbs(pathname) {
  if (pathname.startsWith('/monitors/new')) {
    return [
      { label: 'Monitors', to: '/monitors' },
      { label: 'New Monitor', to: null }
    ];
  }
  if (/^\/monitors\/[^/]+\/edit/.test(pathname)) {
    const id = pathname.split('/')[2];
    return [
      { label: 'Monitors', to: '/monitors' },
      { label: 'Monitor', to: `/monitors/${id}` },
      { label: 'Edit', to: null }
    ];
  }
  if (/^\/monitors\/[^/]+/.test(pathname)) {
    return [
      { label: 'Monitors', to: '/monitors' },
      { label: 'Details', to: null }
    ];
  }
  if (pathname.startsWith('/monitors')) {
    return [{ label: 'Monitors', to: null }];
  }
  if (/^\/incidents\/[^/]+/.test(pathname)) {
    return [
      { label: 'Incidents', to: '/incidents' },
      { label: 'Details', to: null }
    ];
  }
  if (pathname.startsWith('/incidents')) {
    return [{ label: 'Incidents', to: null }];
  }
  if (pathname.startsWith('/dashboard')) {
    return [{ label: 'Dashboard', to: null }];
  }
  return [{ label: 'Overview', to: null }];
}

export function AppLayout() {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const { pathname } = useLocation();
  const breadcrumbs = resolveBreadcrumbs(pathname);
  const isOnCreatePage = pathname.startsWith('/monitors/new');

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

            <nav className="topbar-breadcrumbs" aria-label="Breadcrumb">
              <Link to="/dashboard" className="topbar-crumb-root">
                CloudPulse
              </Link>
              {breadcrumbs.map((crumb) => (
                <span key={crumb.label} className="topbar-crumb-item">
                  <span className="topbar-crumb-sep" aria-hidden="true">
                    /
                  </span>
                  {crumb.to ? (
                    <Link to={crumb.to} className="topbar-crumb-link">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="topbar-crumb-current" aria-current="page">
                      {crumb.label}
                    </span>
                  )}
                </span>
              ))}
            </nav>
          </div>

          <div className="topbar-right">
            <span className="topbar-engine-pill">
              <span className="topbar-status-dot" aria-hidden="true" />
              <span>5m check cadence</span>
            </span>
            {!isOnCreatePage ? (
              <Link to="/monitors/new" className="btn btn-primary btn-sm">
                New Monitor
              </Link>
            ) : null}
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
