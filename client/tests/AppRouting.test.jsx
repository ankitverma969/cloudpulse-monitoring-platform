import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import { AppRoutes } from '../src/App.jsx';
import { AuthProvider } from '../src/context/AuthContext.jsx';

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
    expect(screen.getByRole('heading', { level: 1, name: 'Monitors' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Monitors' })).toHaveAttribute('aria-current', 'page');

    await user.click(screen.getByRole('link', { name: 'Preview Monitor Detail' }));
    expect(
      screen.getByRole('heading', { level: 1, name: 'Monitor: sample-monitor' })
    ).toBeVisible();

    await user.click(screen.getByRole('link', { name: 'Incidents' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Incidents' })).toBeVisible();
  });

  it('resolves dynamic monitor route parameters', () => {
    renderAtRoute('/monitors/mon-42');

    expect(screen.getByRole('heading', { level: 1, name: 'Monitor: mon-42' })).toBeVisible();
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
