import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../src/App.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import * as authService from '../src/services/authService.js';

vi.mock('../src/services/authService.js', () => ({
  loginRequest: vi.fn(),
  registerRequest: vi.fn(),
  logoutRequest: vi.fn(),
  getCurrentUserRequest: vi.fn()
}));

vi.mock('../src/services/dashboardService.js', () => ({
  getDashboardRequest: vi.fn(async () => ({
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
  }))
}));

function renderWithAuth(initialEntry, providerProps = {}) {
  return render(
    <AuthProvider {...providerProps}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthProvider>
  );
}

describe('Frontend Authentication Flows & Route Guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('shows loading state while auth initialization is pending and renders protected route once authenticated', async () => {
    let resolveMe;
    authService.getCurrentUserRequest.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveMe = resolve;
        })
    );

    renderWithAuth('/dashboard');

    expect(screen.getByRole('status')).toHaveTextContent('Verifying your session...');
    expect(authService.getCurrentUserRequest).toHaveBeenCalledTimes(1);

    resolveMe({ id: 'u1', name: 'Alice', email: 'alice@example.com' });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Monitoring Dashboard' })
    ).toBeVisible();
    expect(screen.getAllByText('Alice').length).toBeGreaterThanOrEqual(1);
  });

  it('redirects unauthenticated users from protected routes to login and redirects back after login', async () => {
    const user = userEvent.setup();
    authService.getCurrentUserRequest.mockRejectedValueOnce(new Error('Unauthorized'));
    authService.loginRequest.mockResolvedValueOnce({
      user: { id: 'u1', name: 'Alice', email: 'alice@example.com' },
      accessToken: 'acc-1',
      csrfToken: 'csrf-1'
    });

    renderWithAuth('/monitors');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to CloudPulse' })
    ).toBeVisible();

    await user.type(screen.getByLabelText('Email address'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(authService.loginRequest).toHaveBeenCalledWith({
      email: 'alice@example.com',
      password: 'Password123!'
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Monitors' })).toBeVisible();
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
  });

  it('validates login fields client-side and displays sanitized server error on failed login', async () => {
    const user = userEvent.setup();
    renderWithAuth('/login', { initialUser: null });

    await user.click(screen.getByRole('button', { name: 'Sign In' }));
    expect(screen.getByText('Email address is required')).toBeVisible();
    expect(screen.getByText('Password is required')).toBeVisible();
    expect(authService.loginRequest).not.toHaveBeenCalled();

    authService.loginRequest.mockRejectedValueOnce({
      response: { data: { error: { message: 'Invalid email or password' } } }
    });

    await user.type(screen.getByLabelText('Email address'), 'alice@example.com');
    await user.type(screen.getByLabelText('Password'), 'WrongPass!');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('supports password visibility toggle and successful registration', async () => {
    const user = userEvent.setup();
    authService.registerRequest.mockResolvedValueOnce({
      user: { id: 'u2', name: 'Bob', email: 'bob@example.com' },
      accessToken: 'acc-2',
      csrfToken: 'csrf-2'
    });

    renderWithAuth('/register', { initialUser: null });

    const passwordInput = screen.getByLabelText('Password');
    expect(passwordInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.type(screen.getByLabelText('Full name'), 'Bob');
    await user.type(screen.getByLabelText('Email address'), 'bob@example.com');
    await user.type(passwordInput, 'Password123!');
    await user.click(screen.getByRole('button', { name: 'Create Account' }));

    expect(authService.registerRequest).toHaveBeenCalledWith({
      name: 'Bob',
      email: 'bob@example.com',
      password: 'Password123!'
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Monitoring Dashboard' })
    ).toBeVisible();
  });

  it('redirects authenticated users away from public-only auth routes and supports logout', async () => {
    const user = userEvent.setup();
    authService.logoutRequest.mockResolvedValueOnce();

    renderWithAuth('/login', {
      initialUser: { id: 'u1', name: 'Alice', email: 'alice@example.com' }
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Monitoring Dashboard' })
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Sign Out' }));

    await waitFor(() => {
      expect(authService.logoutRequest).toHaveBeenCalledTimes(1);
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in to CloudPulse' })
    ).toBeVisible();
  });
});
