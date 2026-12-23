import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AppRoutes } from '../src/App.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import * as dashboardService from '../src/services/dashboardService.js';
import * as incidentService from '../src/services/incidentService.js';
import * as monitorService from '../src/services/monitorService.js';

vi.mock('../src/services/dashboardService.js', () => ({
  getDashboardRequest: vi.fn(),
  listRecentChecksRequest: vi.fn()
}));

vi.mock('../src/services/incidentService.js', () => ({
  listIncidentsRequest: vi.fn(),
  getIncidentRequest: vi.fn()
}));

vi.mock('../src/services/monitorService.js', () => ({
  listMonitorsRequest: vi.fn(),
  getMonitorRequest: vi.fn(),
  createMonitorRequest: vi.fn(),
  updateMonitorRequest: vi.fn(),
  pauseMonitorRequest: vi.fn(),
  resumeMonitorRequest: vi.fn(),
  deleteMonitorRequest: vi.fn(),
  listMonitorChecksRequest: vi.fn()
}));

const TEST_USER = { id: 'u1', name: 'Test User', email: 'test@example.com' };

function renderAtRoute(initialEntry, initialUser = TEST_USER) {
  return render(
    <AuthProvider initialUser={initialUser}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('CloudPulse App Routing Shell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dashboardService.getDashboardRequest.mockResolvedValue({
      overview: {
        monitors: { total: 0, up: 0, down: 0, pending: 0, active: 0, paused: 0 },
        checks: { total: 0, up: 0, down: 0 },
        uptimePercentage: null,
        avgResponseTimeMs: null
      },
      uptimeTrends: { bucketUnit: 'hour', points: [] },
      responseTimeTrends: { bucketUnit: 'hour', points: [] },
      incidentSummary: { openCount: 0, resolvedCount: 0, totalCount: 0, recentIncidents: [] },
      recentChecks: []
    });
    incidentService.listIncidentsRequest.mockResolvedValue({
      incidents: [],
      pagination: {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false
      }
    });
    monitorService.listMonitorsRequest.mockResolvedValue({
      monitors: [
        {
          _id: 'sample-monitor',
          name: 'Sample API',
          url: 'https://api.example.com',
          isActive: true
        }
      ],
      pagination: {
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false
      }
    });
    monitorService.getMonitorRequest.mockResolvedValue({
      _id: 'mon-42',
      name: 'Monitor mon-42',
      url: 'https://mon42.example.com',
      isActive: true
    });
    monitorService.listMonitorChecksRequest.mockResolvedValue({
      checks: [],
      pagination: {
        page: 1,
        limit: 10,
        total: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false
      }
    });
  });

  it('redirects root "/" to "/dashboard" and shows primary navigation', () => {
    renderAtRoute('/');

    expect(screen.getByRole('heading', { level: 1, name: 'Monitoring Dashboard' })).toBeVisible();

    const dashboardLink = screen.getByRole('link', { name: 'Dashboard' });
    expect(dashboardLink).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Monitors' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Incidents' })).toBeInTheDocument();
  });

  it('navigates between Dashboard, Monitors, Monitor Detail, and Incidents', async () => {
    const user = userEvent.setup();
    renderAtRoute('/dashboard');

    await user.click(screen.getByRole('link', { name: 'Monitors' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Monitors' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Monitors' })).toHaveAttribute('aria-current', 'page');

    await user.click(await screen.findByRole('link', { name: 'Sample API' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Monitor mon-42' })).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Incidents' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Incidents' })).toBeVisible();
  });

  it('resolves dynamic monitor route parameters', async () => {
    renderAtRoute('/monitors/mon-42');

    expect(await screen.findByRole('heading', { level: 1, name: 'Monitor mon-42' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Back to Monitors' })).toHaveAttribute(
      'href',
      '/monitors'
    );
  });

  it('renders login and registration shell routes with navigation links', () => {
    renderAtRoute('/login', null);
    expect(screen.getByRole('heading', { level: 1, name: 'Sign in to CloudPulse' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register'
    );
  });

  it('renders register page and 404 fallback page', () => {
    const { unmount } = renderAtRoute('/register', null);
    expect(
      screen.getByRole('heading', { level: 1, name: 'Create your CloudPulse account' })
    ).toBeVisible();
    unmount();

    renderAtRoute('/does-not-exist');
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Return to Dashboard' })).toHaveAttribute(
      'href',
      '/dashboard'
    );
  });
});
