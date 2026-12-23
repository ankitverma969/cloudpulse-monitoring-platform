import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect } from 'vitest';
import { AppRoutes } from '../src/App.jsx';

describe('AppLayout Accessibility & Responsive Drawer', () => {
  it('exposes skip link and main landmark', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skipLink).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
  });

  it('toggles mobile navigation drawer and closes on Escape key', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppRoutes />
      </MemoryRouter>
    );

    const toggleButton = screen.getByRole('button', { name: 'Toggle navigation menu' });
    const sidebar = screen.getByLabelText('Sidebar');

    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(sidebar).not.toHaveClass('sidebar-open');

    await user.click(toggleButton);
    expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
    expect(sidebar).toHaveClass('sidebar-open');

    await user.keyboard('{Escape}');
    expect(toggleButton).toHaveAttribute('aria-expanded', 'false');
    expect(sidebar).not.toHaveClass('sidebar-open');
  });
});
