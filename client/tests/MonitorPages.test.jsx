import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';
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

const TEST_USER = { id: 'u1', name: 'Alice', email: 'alice@example.com' };

function renderMonitorRoute(initialEntry, initialUser = TEST_USER) {
  return render(
    <AuthProvider initialUser={initialUser}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Monitor Management UI', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('protects monitor routes when unauthenticated', async () => {
    renderMonitorRoute('/monitors/new', null);

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to CloudPulse' })
    ).toBeVisible();
  });

  it('renders loading state, monitor list, empty state, and retries on API error', async () => {
    const user = userEvent.setup();
    monitorService.listMonitorsRequest.mockRejectedValueOnce({
      response: { data: { error: { message: 'Service temporarily unavailable' } } }
    });

    renderMonitorRoute('/monitors');

    expect(screen.getByRole('status')).toHaveTextContent('Loading monitors...');
    expect(await screen.findByRole('alert')).toHaveTextContent('Service temporarily unavailable');

    // Retry succeeds with empty list
    monitorService.listMonitorsRequest.mockResolvedValueOnce({
      monitors: [],
      pagination: {
        page: 1,
        limit: 12,
        total: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false
      }
    });

    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: 'No monitors found' })
    ).toBeVisible();
  });

  it('supports pause/resume toggle and delete confirmation workflow on monitor list', async () => {
    const user = userEvent.setup();
    const activeMonitor = {
      _id: 'mon-1',
      name: 'Checkout API',
      url: 'https://checkout.example.com/health',
      method: 'GET',
      intervalMinutes: 5,
      isActive: true,
      lastStatus: 'UP',
      lastResponseTimeMs: 145,
      lastCheckAt: '2026-12-23T12:00:00.000Z'
    };

    monitorService.listMonitorsRequest.mockResolvedValueOnce({
      monitors: [activeMonitor],
      pagination: {
        page: 1,
        limit: 12,
        total: 1,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false
      }
    });
    monitorService.pauseMonitorRequest.mockResolvedValueOnce({
      ...activeMonitor,
      isActive: false
    });
    monitorService.resumeMonitorRequest.mockResolvedValueOnce({
      ...activeMonitor,
      isActive: true
    });

    renderMonitorRoute('/monitors');

    expect(await screen.findByText('Checkout API')).toBeVisible();
    const card = screen.getByRole('article');
    expect(within(card).getByText('UP')).toBeVisible();
    expect(within(card).getByText('Active')).toBeVisible();
    expect(within(card).getByText('145 ms')).toBeVisible();

    await user.click(within(card).getByRole('button', { name: 'Pause' }));
    expect(monitorService.pauseMonitorRequest).toHaveBeenCalledWith('mon-1');
    expect(await within(card).findByText('Paused')).toBeVisible();

    await user.click(within(card).getByRole('button', { name: 'Resume' }));
    expect(monitorService.resumeMonitorRequest).toHaveBeenCalledWith('mon-1');
    expect(await within(card).findByText('Active')).toBeVisible();

    // Open delete modal and confirm
    monitorService.deleteMonitorRequest.mockResolvedValueOnce({ id: 'mon-1' });
    monitorService.listMonitorsRequest.mockResolvedValueOnce({
      monitors: [],
      pagination: {
        page: 1,
        limit: 12,
        total: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false
      }
    });

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Delete Monitor' }));

    await waitFor(() => {
      expect(monitorService.deleteMonitorRequest).toHaveBeenCalledWith('mon-1');
    });
    expect(
      await screen.findByRole('heading', { level: 2, name: 'No monitors found' })
    ).toBeVisible();
  });

  it('validates create monitor form and navigates to monitor detail on success', async () => {
    const user = userEvent.setup();
    renderMonitorRoute('/monitors/new');

    // Empty submit triggers client-side validation
    await user.click(screen.getByRole('button', { name: 'Create Monitor' }));
    expect(screen.getByText('Monitor name is required')).toBeVisible();
    expect(screen.getByText('Target URL is required')).toBeVisible();
    expect(monitorService.createMonitorRequest).not.toHaveBeenCalled();

    // Blocked security header validation
    await user.type(screen.getByLabelText('Monitor name'), 'Auth Endpoint');
    await user.type(screen.getByLabelText('Target URL'), 'https://api.example.com/health');
    await user.click(screen.getByRole('button', { name: 'Add Header' }));
    await user.type(screen.getByLabelText('Header name 1'), 'Authorization');
    await user.type(screen.getByLabelText('Header value 1'), 'Bearer secret');
    await user.click(screen.getByRole('button', { name: 'Create Monitor' }));
    expect(
      screen.getByText('Header "Authorization" is blocked for security reasons')
    ).toBeVisible();

    // Fix header and submit successfully
    await user.click(screen.getByRole('button', { name: 'Remove' }));

    const createdMonitor = {
      _id: 'mon-new',
      name: 'Auth Endpoint',
      url: 'https://api.example.com/health',
      method: 'GET',
      intervalMinutes: 5,
      timeoutMs: 10000,
      expectedStatusCodes: [200],
      isActive: true,
      lastStatus: 'UP'
    };
    monitorService.createMonitorRequest.mockResolvedValueOnce({
      monitor: createdMonitor,
      immediateCheck: null
    });
    monitorService.getMonitorRequest.mockResolvedValueOnce(createdMonitor);
    monitorService.listMonitorChecksRequest.mockResolvedValueOnce({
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

    await user.click(screen.getByRole('button', { name: 'Create Monitor' }));

    expect(monitorService.createMonitorRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Auth Endpoint',
        url: 'https://api.example.com/health',
        method: 'GET',
        expectedStatusCodes: [200],
        intervalMinutes: 5,
        timeoutMs: 10000,
        isActive: true
      })
    );
    expect(await screen.findByRole('heading', { level: 1, name: 'Auth Endpoint' })).toBeVisible();
  });

  it('loads and updates an existing monitor in edit mode', async () => {
    const user = userEvent.setup();
    const existing = {
      _id: 'mon-edit',
      name: 'Old Name',
      url: 'https://old.example.com',
      method: 'GET',
      expectedStatusCodes: [200],
      intervalMinutes: 5,
      timeoutMs: 10000,
      isActive: true
    };

    monitorService.getMonitorRequest.mockResolvedValue(existing);
    monitorService.updateMonitorRequest.mockResolvedValueOnce({
      ...existing,
      name: 'Updated Name'
    });
    monitorService.listMonitorChecksRequest.mockResolvedValueOnce({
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

    renderMonitorRoute('/monitors/mon-edit/edit');

    const nameInput = await screen.findByLabelText('Monitor name');
    expect(nameInput).toHaveValue('Old Name');

    await user.clear(nameInput);
    await user.type(nameInput, 'Updated Name');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    expect(monitorService.updateMonitorRequest).toHaveBeenCalledWith(
      'mon-edit',
      expect.objectContaining({ name: 'Updated Name' })
    );
  });

  it('renders monitor detail with paginated check history and handles not-found monitors', async () => {
    const user = userEvent.setup();
    monitorService.getMonitorRequest.mockRejectedValueOnce({
      response: { data: { error: { message: 'Monitor not found' } } }
    });

    const { unmount } = renderMonitorRoute('/monitors/missing-id');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Monitor Unavailable' })
    ).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent('Monitor not found');
    unmount();

    // Now test populated detail + check history pagination
    monitorService.getMonitorRequest.mockResolvedValueOnce({
      _id: 'mon-det',
      name: 'Billing API',
      url: 'https://billing.example.com',
      method: 'POST',
      intervalMinutes: 10,
      timeoutMs: 5000,
      expectedStatusCodes: [200, 201],
      isActive: true,
      lastStatus: 'DOWN',
      lastStatusCode: 502,
      lastResponseTimeMs: 410,
      consecutiveFailures: 2,
      lastCheckAt: '2026-12-23T12:00:00.000Z'
    });
    monitorService.listMonitorChecksRequest
      .mockResolvedValueOnce({
        checks: [
          {
            id: 'chk-1',
            status: 'DOWN',
            statusCode: 502,
            responseTimeMs: 410,
            errorCategory: 'HTTP_STATUS_MISMATCH',
            errorMessage: 'Expected status [200, 201] but received 502',
            checkedAt: '2026-12-23T12:00:00.000Z'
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
        checks: [
          {
            id: 'chk-2',
            status: 'UP',
            statusCode: 200,
            responseTimeMs: 95,
            errorCategory: null,
            errorMessage: null,
            checkedAt: '2026-12-23T11:50:00.000Z'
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

    renderMonitorRoute('/monitors/mon-det');

    expect(await screen.findByRole('heading', { level: 1, name: 'Billing API' })).toBeVisible();
    expect(await screen.findByText(/HTTP_STATUS_MISMATCH/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(monitorService.listMonitorChecksRequest).toHaveBeenLastCalledWith('mon-det', {
      page: 2,
      limit: 10,
      status: undefined
    });
    expect(await screen.findByText('95 ms')).toBeVisible();
  });
});
