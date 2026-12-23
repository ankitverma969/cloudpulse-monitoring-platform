import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import * as dashboardService from '../src/services/dashboardService.js';
import * as incidentService from '../src/services/incidentService.js';
import * as monitorService from '../src/services/monitorService.js';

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

vi.mock('../src/services/dashboardService.js', () => ({
  getDashboardRequest: vi.fn(),
  listRecentChecksRequest: vi.fn()
}));

vi.mock('../src/services/incidentService.js', () => ({
  listIncidentsRequest: vi.fn(),
  getIncidentRequest: vi.fn()
}));

const TEST_USER = { id: 'u1', name: 'Alice', email: 'alice@example.com' };

function renderRoute(initialEntry) {
  return render(
    <AuthProvider initialUser={TEST_USER}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Frontend Workflow Edge Cases (Filters, Pagination, Stale Requests & Optional Fields)', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('supports monitor search, status/active filters, pagination, and ignores stale responses', async () => {
    const user = userEvent.setup();

    let resolveStale;
    monitorService.listMonitorsRequest
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveStale = resolve;
          })
      )
      .mockResolvedValueOnce({
        monitors: [
          {
            _id: 'm-filtered',
            name: 'Filtered DOWN API',
            url: 'https://down.example.com',
            isActive: false,
            lastStatus: 'DOWN'
          }
        ],
        pagination: {
          page: 1,
          limit: 12,
          total: 2,
          totalPages: 2,
          hasNextPage: true,
          hasPrevPage: false
        }
      })
      .mockResolvedValueOnce({
        monitors: [
          {
            _id: 'm-page-2',
            name: 'Page 2 API',
            url: 'https://page2.example.com',
            isActive: false,
            lastStatus: 'DOWN'
          }
        ],
        pagination: {
          page: 2,
          limit: 12,
          total: 2,
          totalPages: 2,
          hasNextPage: false,
          hasPrevPage: true
        }
      });

    renderRoute('/monitors');

    // Trigger filter change while initial request is still in-flight
    await user.selectOptions(screen.getByLabelText('Filter by health status'), 'DOWN');
    expect(await screen.findByText('Filtered DOWN API')).toBeVisible();

    // Now resolve the stale first request; UI must NOT revert to stale data
    resolveStale({
      monitors: [
        {
          _id: 'm-stale',
          name: 'Stale Monitor',
          url: 'https://stale.example.com',
          isActive: true,
          lastStatus: 'UP'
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
    await Promise.resolve();
    expect(screen.queryByText('Stale Monitor')).not.toBeInTheDocument();
    expect(screen.getByText('Filtered DOWN API')).toBeVisible();

    // Paginate to page 2
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(monitorService.listMonitorsRequest).toHaveBeenLastCalledWith({
      page: 2,
      limit: 12,
      status: 'DOWN',
      isActive: undefined,
      search: undefined
    });
    expect(await screen.findByText('Page 2 API')).toBeVisible();
  });

  it('handles incident API error recovery, pagination, and missing monitor fields', async () => {
    const user = userEvent.setup();
    incidentService.listIncidentsRequest
      .mockRejectedValueOnce({
        response: { data: { error: { message: 'Incident store unavailable' } } }
      })
      .mockResolvedValueOnce({
        incidents: [
          {
            id: 'inc-p1',
            monitor: { id: 'm-del', name: null, url: null },
            status: 'OPEN',
            startedAt: '2026-12-23T11:00:00.000Z',
            resolvedAt: null,
            durationMs: 60000,
            failureCount: 2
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
            id: 'inc-p2',
            monitor: { id: 'm-2', name: 'Page 2 Monitor', url: 'https://p2.example.com' },
            status: 'RESOLVED',
            startedAt: '2026-12-23T09:00:00.000Z',
            resolvedAt: '2026-12-23T09:05:00.000Z',
            durationMs: 300000,
            failureCount: 3
          }
        ],
        pagination: {
          page: 2,
          limit: 10,
          total: 2,
          totalPages: 2,
          hasNextPage: false,
          hasPrevPage: true
        }
      });

    renderRoute('/incidents');
    expect(await screen.findByRole('alert')).toHaveTextContent('Incident store unavailable');

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Deleted Monitor')).toBeVisible();
    expect(screen.getByText('Ongoing')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(incidentService.listIncidentsRequest).toHaveBeenLastCalledWith({
      page: 2,
      limit: 10,
      status: undefined
    });
    expect(await screen.findByText('Page 2 Monitor')).toBeVisible();
  });

  it('renders dashboard safely when optional metrics and monitor metadata are null', async () => {
    dashboardService.getDashboardRequest.mockResolvedValueOnce({
      overview: {
        monitors: { total: 1, up: 0, down: 0, pending: 1, active: 1, paused: 0 },
        checks: { total: 0, up: 0, down: 0 },
        uptimePercentage: null,
        avgResponseTimeMs: null
      },
      uptimeTrends: { bucketUnit: 'hour', points: [] },
      responseTimeTrends: { bucketUnit: 'hour', points: [] },
      incidentSummary: { openCount: 0, resolvedCount: 0, totalCount: 0, recentIncidents: [] },
      recentChecks: [
        {
          id: 'chk-opt',
          monitor: { id: 'm1', name: null },
          status: 'UP',
          responseTimeMs: null,
          checkedAt: '2026-12-23T12:00:00.000Z'
        }
      ]
    });

    renderRoute('/dashboard');
    expect(await screen.findByText(/1 pending initial check/)).toBeVisible();
    expect(screen.getByText('No check data recorded in this range.')).toBeVisible();
    expect(screen.getByText('No response-time samples recorded in this range.')).toBeVisible();
    expect(screen.getByText('No incidents recorded.')).toBeVisible();
  });
});
