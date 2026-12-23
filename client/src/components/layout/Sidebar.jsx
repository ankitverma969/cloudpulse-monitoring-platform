import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import './Sidebar.css';

const PRIMARY_NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/monitors', label: 'Monitors', icon: 'monitors', end: true },
  { to: '/monitors/new', label: 'New Monitor', icon: 'add' },
  { to: '/incidents', label: 'Incidents', icon: 'incidents' }
];

const ACCOUNT_NAV_ITEMS = [
  { to: '/login', label: 'Sign In', icon: 'login' },
  { to: '/register', label: 'Create Account', icon: 'register' }
];

function NavIcon({ name }) {
  switch (name) {
    case 'dashboard':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="sidebar-icon">
          <rect x="3" y="3" width="8" height="8" rx="1.5" />
          <rect x="13" y="3" width="8" height="5" rx="1.5" />
          <rect x="13" y="10" width="8" height="11" rx="1.5" />
          <rect x="3" y="13" width="8" height="8" rx="1.5" />
        </svg>
      );
    case 'monitors':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="sidebar-icon">
          <path d="M3 12h4l2.5-6 4 12 2.5-6H21" />
        </svg>
      );
    case 'add':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="sidebar-icon">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8" />
          <path d="M8 12h8" />
        </svg>
      );
    case 'incidents':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="sidebar-icon">
          <path d="M12 4L3 20h18L12 4z" />
          <path d="M12 10v4" />
          <circle cx="12" cy="17" r="0.8" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'login':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="sidebar-icon">
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <path d="M10 17l5-5-5-5" />
          <path d="M15 12H3" />
        </svg>
      );
    case 'register':
      return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className="sidebar-icon">
          <circle cx="10" cy="8" r="4" />
          <path d="M3 20a7 7 0 0 1 14 0" />
          <path d="M19 8v6" />
          <path d="M16 11h6" />
        </svg>
      );
    default:
      return null;
  }
}

function getInitials(name) {
  if (!name) {
    return 'U';
  }
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function Sidebar({ isOpen, onClose }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    onClose?.();
    navigate('/login', { replace: true });
  }

  return (
    <aside
      id="primary-sidebar"
      className={`sidebar ${isOpen ? 'sidebar-open' : ''}`}
      aria-label="Sidebar"
    >
      <div className="sidebar-header">
        <NavLink to="/dashboard" className="sidebar-brand" onClick={onClose}>
          <span className="sidebar-brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" className="sidebar-brand-svg">
              <path d="M3 12h4.5l2.5-6 4 12 2.5-6H21" />
            </svg>
          </span>
          <span className="sidebar-brand-text">
            <span className="sidebar-brand-name">CloudPulse</span>
            <span className="sidebar-brand-tag">API Reliability</span>
          </span>
        </NavLink>

        <button
          type="button"
          className="sidebar-close-btn"
          onClick={onClose}
          aria-label="Close navigation menu"
        >
          &times;
        </button>
      </div>

      <div className="sidebar-body">
        <div className="sidebar-section">
          <p className="sidebar-section-label">Workspace</p>
          <nav aria-label="Primary navigation">
            <ul className="sidebar-nav-list">
              {PRIMARY_NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onClose}
                    className={({ isActive }) =>
                      `sidebar-nav-link ${isActive ? 'sidebar-nav-link-active' : ''}`
                    }
                  >
                    <NavIcon name={item.icon} />
                    <span>{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        {!user ? (
          <div className="sidebar-section">
            <p className="sidebar-section-label">Account</p>
            <nav aria-label="Account navigation">
              <ul className="sidebar-nav-list">
                {ACCOUNT_NAV_ITEMS.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `sidebar-nav-link ${isActive ? 'sidebar-nav-link-active' : ''}`
                      }
                    >
                      <NavIcon name={item.icon} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        ) : null}
      </div>

      {user ? (
        <div className="sidebar-footer">
          <div className="sidebar-account-row">
            <span className="sidebar-avatar" aria-hidden="true">
              {getInitials(user.name)}
            </span>
            <div className="sidebar-account-meta">
              <p className="sidebar-user-name">{user.name}</p>
              <p className="sidebar-user-email" title={user.email}>
                {user.email}
              </p>
            </div>
          </div>
          <button type="button" className="sidebar-logout-btn" onClick={handleLogout}>
            Sign Out
          </button>
        </div>
      ) : null}
    </aside>
  );
}
