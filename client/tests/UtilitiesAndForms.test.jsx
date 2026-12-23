import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { DeleteMonitorDialog } from '../src/components/monitors/DeleteMonitorDialog.jsx';
import { MonitorForm } from '../src/components/monitors/MonitorForm.jsx';
import { extractApiErrorMessage } from '../src/services/apiClient.js';
import {
  formatDateTime,
  formatDuration,
  formatPercentage,
  formatResponseTime,
  getMonitorId
} from '../src/utils/formatters.js';

describe('Formatters & API Error Extraction', () => {
  it('formats monitor IDs, timestamps, response times, percentages, and durations safely', () => {
    expect(getMonitorId({ _id: 'm1', id: 'm2' })).toBe('m1');
    expect(getMonitorId({ id: 'm2' })).toBe('m2');
    expect(getMonitorId(null)).toBe('');

    expect(formatDateTime(null)).toBe('Never');
    expect(formatDateTime('not-a-date')).toBe('—');
    expect(formatDateTime('2026-12-23T12:00:00.000Z')).not.toBe('—');

    expect(formatResponseTime(null)).toBe('—');
    expect(formatResponseTime(undefined)).toBe('—');
    expect(formatResponseTime(0)).toBe('0 ms');
    expect(formatResponseTime(123.6)).toBe('124 ms');

    expect(formatPercentage(null)).toBe('—');
    expect(formatPercentage(100)).toBe('100%');
    expect(formatPercentage(99.95)).toBe('99.95%');

    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(-5)).toBe('—');
    expect(formatDuration(500)).toBe('< 1s');
    expect(formatDuration(15000)).toBe('15s');
    expect(formatDuration(125000)).toBe('2m 5s');
    expect(formatDuration(3782000)).toBe('1h 3m 2s');
    expect(formatDuration(2 * 86400000 + 4 * 3600000 + 60000)).toBe('2d 4h 1m');
  });

  it('extracts sanitized error messages from structured API responses', () => {
    expect(
      extractApiErrorMessage({
        response: {
          data: {
            error: {
              message: 'Validation failed',
              details: [{ message: 'URL must be http or https' }]
            }
          }
        }
      })
    ).toBe('URL must be http or https');

    expect(
      extractApiErrorMessage({ response: { data: { error: { message: 'Forbidden' } } } })
    ).toBe('Forbidden');
    expect(extractApiErrorMessage({ response: { data: { message: 'Bad request' } } })).toBe(
      'Bad request'
    );
    expect(extractApiErrorMessage({}, 'Fallback message')).toBe('Fallback message');
  });
});

describe('MonitorForm Validation & DeleteMonitorDialog Keyboard/Error Behavior', () => {
  it('validates URL protocol, embedded credentials, status codes, interval, timeout, and supports POST body', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(
      () =>
        new Promise(() => {
          // keep pending to verify duplicate-submission lock
        })
    );

    render(
      <MemoryRouter>
        <MonitorForm onSubmit={onSubmit} />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText('Monitor name'), 'Edge API');
    await user.type(screen.getByLabelText('Target URL'), 'ftp://files.example.com');
    await user.clear(screen.getByLabelText('Expected status codes'));
    await user.type(screen.getByLabelText('Expected status codes'), '999');
    await user.clear(screen.getByLabelText('Interval (minutes)'));
    await user.type(screen.getByLabelText('Interval (minutes)'), '0');
    await user.clear(screen.getByLabelText('Timeout (ms)'));
    await user.type(screen.getByLabelText('Timeout (ms)'), '500');

    await user.click(screen.getByRole('button', { name: 'Create Monitor' }));
    expect(screen.getByText('URL must use http:// or https://')).toBeVisible();
    expect(
      screen.getByText('Enter 1 to 20 comma-separated HTTP status codes between 100 and 599')
    ).toBeVisible();
    expect(
      screen.getByText('Interval must be a whole number between 1 and 1440 minutes')
    ).toBeVisible();
    expect(
      screen.getByText('Timeout must be a whole number between 1000 and 60000 ms')
    ).toBeVisible();

    // Embedded credentials rejected
    await user.clear(screen.getByLabelText('Target URL'));
    await user.type(screen.getByLabelText('Target URL'), 'https://user:pass@api.example.com');
    await user.click(screen.getByRole('button', { name: 'Create Monitor' }));
    expect(screen.getByText('URL must not contain embedded credentials')).toBeVisible();

    // Fix all fields, switch to POST, add body, and verify duplicate submit prevention
    await user.clear(screen.getByLabelText('Target URL'));
    await user.type(screen.getByLabelText('Target URL'), 'https://api.example.com/webhook');
    await user.selectOptions(screen.getByLabelText('HTTP method'), 'POST');
    await user.click(screen.getByLabelText('Request body (optional)'));
    await user.paste('{"ping":true}');
    await user.clear(screen.getByLabelText('Expected status codes'));
    await user.type(screen.getByLabelText('Expected status codes'), '200, 201');
    await user.clear(screen.getByLabelText('Interval (minutes)'));
    await user.type(screen.getByLabelText('Interval (minutes)'), '5');
    await user.clear(screen.getByLabelText('Timeout (ms)'));
    await user.type(screen.getByLabelText('Timeout (ms)'), '5000');

    const submitBtn = screen.getByRole('button', { name: 'Create Monitor' });
    await user.click(submitBtn);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        body: '{"ping":true}',
        expectedStatusCodes: [200, 201]
      })
    );
    expect(screen.getByRole('button', { name: 'Creating monitor...' })).toBeDisabled();
  });

  it('closes DeleteMonitorDialog on Escape and renders deletion errors', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onConfirm = vi.fn();

    render(
      <DeleteMonitorDialog
        monitor={{ name: 'Payments API' }}
        isDeleting={false}
        errorMessage="Delete failed due to server error"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Delete failed due to server error');
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
