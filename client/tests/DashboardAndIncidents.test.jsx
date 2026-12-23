import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App.jsx';
import { TrendLineChart } from '../src/components/charts/TrendLineChart.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import * as dashboardService from '../src/services/dashboardService.js';
import * as incidentService from '../src/services/incidentService.js';

vi.mock('../src/services/dashboardService.js', () => ({
  getDashboardRequest: vi.fn(),
  listRecentChecksRequest: vi.fn()
}));

vi.mock('../src/services/incidentService.js', () => ({
  listIncidentsRequest: vi.fn(),
  getIncidentRequest: vi.fn()
}));

const TEST_USER = { id: 'u1', name: 'Alice', email: 'alice@example.com' };

function renderRoute(initialEntry, initialUser = TEST_USER) {
  return render(
    <AuthProvider initialUser={initialUser}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Dashboard, Native SVG Charts & Incident Pages', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('protects dashboard and incident routes when unauthenticated', async () => {
    renderRoute('/incidents', null);
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to CloudPulse' })
    ).toBeVisible();
  });

  it('handles dashboard loading, API error, retry, and empty state', async () => {
    const user = userEvent.setup();
    dashboardService.getDashboardRequest.mockRejectedValueOnce({
      response: { data: { error: { message: 'Analytics temporarily unavailable' } } }
    });

    renderRoute('/dashboard');

    expect(screen.getByRole('status')).toHaveTextContent('Loading monitoring dashboard...');
    expect(await screen.findByRole('alert')).toHaveTextContent('Analytics temporarily unavailable');

    dashboardService.getDashboardRequest.mockResolvedValueOnce({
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

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'No monitors configured yet' })
    ).toBeVisible();
  });

  it('renders populated dashboard summary, charts, recent activity, and refetches on range change', async () => {
    const user = userEvent.setup();
    dashboardService.getDashboardRequest
      .mockResolvedValueOnce({
        overview: {
          monitors: { total: 3, up: 2, down: 1, pending: 0, active: 3, paused: 0 },
          checks: { total: 20, up: 18, down: 2 },
          uptimePercentage: 90,
          avgResponseTimeMs: 185
        },
        uptimeTrends: {
          bucketUnit: 'hour',
          points: [
            { timestamp: '2026-12-23T10:00:00.000Z', uptimePercentage: 100 },
            { timestamp: '2026-12-23T11:00:00.000Z', uptimePercentage: null },
            { timestamp: '2026-12-23T12:00:00.000Z', uptimePercentage: 80 }
          ]
        },
        responseTimeTrends: {
          bucketUnit: 'hour',
          points: [
            { timestamp: '2026-12-23T10:00:00.000Z', avgResponseTimeMs: 150 },
            { timestamp: '2026-12-23T11:00:00.000Z', avgResponseTimeMs: null },
            { timestamp: '2026-12-23T12:00:00.000Z', avgResponseTimeMs: 220 }
          ]
        },
        incidentSummary: {
          openCount: 1,
          resolvedCount: 2,
          totalCount: 3,
          recentIncidents: [
            {
              id: 'inc-1',
              monitor: { id: 'm1', name: 'Checkout API' },
              status: 'OPEN',
              startedAt: '2026-12-23T11:30:00.000Z',
              durationMs: 600000
            }
          ]
        },
        recentChecks: [
          {
            id: 'chk-1',
            monitor: { id: 'm1', name: 'Checkout API' },
            status: 'UP',
            responseTimeMs: 185,
            checkedAt: '2026-12-23T12:00:00.000Z'
          }
        ]
      })
      .mockResolvedValueOnce({
        overview: {
          monitors: { total: 3, up: 3, down: 0, pending: 0, active: 3, paused: 0 },
          checks: { total: 100, up: 99, down: 1 },
          uptimePercentage: 99,
          avgResponseTimeMs: 140
        },
        uptimeTrends: {
          bucketUnit: 'day',
          points: [{ timestamp: '2026-12-22T00:00:00.000Z', uptimePercentage: 99 }]
        },
        responseTimeTrends: {
          bucketUnit: 'day',
          points: [{ timestamp: '2026-12-22T00:00:00.000Z', avgResponseTimeMs: 140 }]
        },
        incidentSummary: { openCount: 0, resolvedCount: 1, totalCount: 1, recentIncidents: [] },
        recentChecks: []
      });

    renderRoute('/dashboard');

    expect(await screen.findByText('90%')).toBeVisible();
    expect(screen.getAllByText('185 ms').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('2 UP / 1 DOWN')).toBeVisible();
    expect(screen.getByRole('img', { name: /Uptime Trend/ })).toBeVisible();
    expect(screen.getByRole('img', { name: /Response Time Trend/ })).toBeVisible();

    await user.click(screen.getByRole('button', { name: '7d' }));
    expect(dashboardService.getDashboardRequest).toHaveBeenLastCalledWith({
      range: '7d',
      recentIncidentsLimit: 5,
      recentChecksLimit: 5
    });
    expect(await screen.findByText('99%')).toBeVisible();
  });

  it('renders native SVG charts accurately for zero, one, and gapped null data points', () => {
    const { rerender, container } = render(
      <TrendLineChart
        title="Uptime Trend"
        points={[
          { timestamp: '2026-12-23T10:00:00.000Z', value: null },
          { timestamp: '2026-12-23T11:00:00.000Z', value: null }
        ]}
        unit="%"
        emptyMessage="No points"
      />
    );
    expect(screen.getByText('No points')).toBeVisible();
    expect(container.querySelector('svg')).toBeNull();

    // Single valid point renders 1 circle and 0 line paths
    rerender(
      <TrendLineChart
        title="Uptime Trend"
        points={[{ timestamp: '2026-12-23T10:00:00.000Z', value: 98.5 }]}
        unit="%"
        fixedMinY={0}
        fixedMaxY={100}
      />
    );
    expect(screen.getByRole('img', { name: /Uptime Trend/ })).toBeVisible();
    expect(container.querySelectorAll('circle')).toHaveLength(1);
    expect(container.querySelectorAll('path')).toHaveLength(0);

    // Gapped points split into 2 separate SVG paths without bridging the null gap
    rerender(
      <TrendLineChart
        title="Response Time Trend"
        points={[
          { timestamp: '2026-12-23T09:00:00.000Z', value: 100 },
          { timestamp: '2026-12-23T10:00:00.000Z', value: 120 },
          { timestamp: '2026-12-23T11:00:00.000Z', value: null },
          { timestamp: '2026-12-23T12:00:00.000Z', value: 200 },
          { timestamp: '2026-12-23T13:00:00.000Z', value: 210 }
        ]}
        unit="ms"
      />
    );
    expect(container.querySelectorAll('path')).toHaveLength(2);
    expect(container.querySelectorAll('circle')).toHaveLength(4);
  });

  it('lists incidents with status filtering, pagination, detail lookup, and not-found handling', async () => {
    const user = userEvent.setup();
    incidentService.listIncidentsRequest
      .mockResolvedValueOnce({
        incidents: [
          {
            id: 'inc-1',
            monitor: { id: 'm1', name: 'Billing API', url: 'https://billing.example.com' },
            status: 'OPEN',
            startedAt: '2026-12-23T11:00:00.000Z',
            resolvedAt: null,
            durationMs: 900000,
            failureCount: 3
          }
        ],
        pagination: {
          page: 1,
          limit: 10,
          total: 2,
          totalPages: 2,
          hasNextPage: true,
          hasPrevPage: false
        }
      })
      .mockResolvedValueOnce({
        incidents: [
          {
            id: 'inc-2',
            monitor: { id: 'm2', name: 'Auth API', url: 'https://auth.example.com' },
            status: 'RESOLVED',
            startedAt: '2026-12-23T08:00:00.000Z',
            resolvedAt: '2026-12-23T08:10:00.000Z',
            durationMs: 600000,
            failureCount: 2
          }
        ],
        pagination: {
          page: 1,
          limit: 10,
          total: 1,
          totalPages: 1,
          hasNextPage: false,
          hasPrevPage: false
        }
      });

    renderRoute('/incidents');

    expect(await screen.findByText('Billing API')).toBeVisible();
    expect(screen.getByText('15m')).toBeVisible();

    await user.selectOptions(screen.getByLabelText('Filter incidents by status'), 'RESOLVED');
    expect(incidentService.listIncidentsRequest).toHaveBeenLastCalledWith({
      page: 1,
      limit: 10,
      status: 'RESOLVED'
    });
    expect(await screen.findByText('Auth API')).toBeVisible();

    // Navigate to incident detail
    incidentService.getIncidentRequest.mockResolvedValueOnce({
      id: 'inc-2',
      monitor: { id: 'm2', name: 'Auth API', url: 'https://auth.example.com' },
      status: 'RESOLVED',
      startedAt: '2026-12-23T08:00:00.000Z',
      resolvedAt: '2026-12-23T08:10:00.000Z',
      durationMs: 600000,
      failureCount: 2,
      lastFailureStatusCode: 503,
      recoveryStatusCode: 200,
      failureReason: 'Expected status [200] but received 503',
      resolutionNote: 'Recovered after successful health check'
    });

    await user.click(screen.getByRole('link', { name: 'View' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Incident: Auth API' })
    ).toBeVisible();
    expect(screen.getByText('Recovered after successful health check')).toBeVisible();

    // Not-found incident detail
    incidentService.getIncidentRequest.mockRejectedValueOnce({
      response: { data: { error: { message: 'Incident not found' } } }
    });
    renderRoute('/incidents/missing-inc');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Incident Unavailable' })
    ).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('Incident not found');
  });

  it('paginates Recent Incidents and Latest Checks on dashboard independently without refetching analytics', async () => {
    const user = userEvent.setup();
    dashboardService.getDashboardRequest.mockResolvedValueOnce({
      overview: {
        monitors: { total: 1, up: 1, down: 0, pending: 0, active: 1, paused: 0 },
        checks: { total: 8, up: 8, down: 0 },
        uptimePercentage: 100,
        avgResponseTimeMs: 110
      },
      uptimeTrends: {
        bucketUnit: 'hour',
        points: [{ timestamp: '2026-12-23T12:00:00.000Z', uptimePercentage: 100 }]
      },
      responseTimeTrends: {
        bucketUnit: 'hour',
        points: [{ timestamp: '2026-12-23T12:00:00.000Z', avgResponseTimeMs: 110 }]
      },
      incidentSummary: {
        openCount: 0,
        resolvedCount: 6,
        totalCount: 6,
        recentIncidents: [
          {
            id: 'inc-p1',
            monitor: { id: 'm1', name: 'Incident Page 1' },
            status: 'RESOLVED',
            startedAt: '2026-12-23T10:00:00.000Z',
            durationMs: 60000
          }
        ]
      },
      recentChecks: [
        {
          id: 'chk-p1',
          monitor: { id: 'm1', name: 'Check Page 1' },
          status: 'UP',
          responseTimeMs: 110,
          checkedAt: '2026-12-23T12:00:00.000Z'
        }
      ],
      recentChecksPagination: {
        page: 1,
        limit: 5,
        total: 8,
        totalPages: 2,
        hasPrevPage: false,
        hasNextPage: true
      }
    });

    incidentService.listIncidentsRequest.mockResolvedValueOnce({
      incidents: [
        {
          id: 'inc-p2',
          monitor: { id: 'm1', name: 'Incident Page 2' },
          status: 'RESOLVED',
          startedAt: '2026-12-23T08:00:00.000Z',
          durationMs: 120000
        }
      ],
      pagination: {
        page: 2,
        limit: 5,
        total: 6,
        totalPages: 2,
        hasPrevPage: true,
        hasNextPage: false
      }
    });

    dashboardService.listRecentChecksRequest.mockResolvedValueOnce({
      checks: [
        {
          id: 'chk-p2',
          monitor: { id: 'm1', name: 'Check Page 2' },
          status: 'UP',
          responseTimeMs: 130,
          checkedAt: '2026-12-23T11:30:00.000Z'
        }
      ],
      pagination: {
        page: 2,
        limit: 5,
        total: 8,
        totalPages: 2,
        hasPrevPage: true,
        hasNextPage: false
      }
    });

    renderRoute('/dashboard');
    expect(await screen.findByText('Incident Page 1')).toBeVisible();
    expect(screen.getByText('Check Page 1')).toBeVisible();

    const nextButtons = screen.getAllByRole('button', { name: 'Next' });
    await user.click(nextButtons[0]);
    expect(incidentService.listIncidentsRequest).toHaveBeenCalledWith({ page: 2, limit: 5 });
    expect(await screen.findByText('Incident Page 2')).toBeVisible();

    await user.click(nextButtons[1]);
    expect(dashboardService.listRecentChecksRequest).toHaveBeenCalledWith({ page: 2, limit: 5 });
    expect(await screen.findByText('Check Page 2')).toBeVisible();
    expect(dashboardService.getDashboardRequest).toHaveBeenCalledTimes(1);
  });
});
