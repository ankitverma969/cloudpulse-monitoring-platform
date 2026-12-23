import { useState } from 'react';
import { Link } from 'react-router-dom';
import { extractApiErrorMessage } from '../../services/apiClient.js';
import './MonitorForm.css';

const ALLOWED_METHODS = ['GET', 'POST', 'HEAD'];
const BLOCKED_HEADERS = ['authorization', 'cookie', 'host', 'proxy-authorization'];

function parseInitialHeaders(headers) {
  if (!headers || typeof headers !== 'object') {
    return [];
  }
  return Object.entries(headers).map(([key, value]) => ({
    key,
    value: String(value ?? '')
  }));
}

function parseExpectedStatusCodes(input) {
  const parts = String(input || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0 || parts.length > 20) {
    return null;
  }

  const codes = parts.map((part) => Number(part));
  if (codes.some((code) => !Number.isInteger(code) || code < 100 || code > 599)) {
    return null;
  }
  return [...new Set(codes)];
}

export function MonitorForm({
  mode = 'create',
  initialValues = null,
  cancelTo = '/monitors',
  onSubmit
}) {
  const [name, setName] = useState(initialValues?.name ?? '');
  const [url, setUrl] = useState(initialValues?.url ?? '');
  const [method, setMethod] = useState(initialValues?.method ?? 'GET');
  const [expectedStatusCodesInput, setExpectedStatusCodesInput] = useState(
    Array.isArray(initialValues?.expectedStatusCodes)
      ? initialValues.expectedStatusCodes.join(', ')
      : '200'
  );
  const [intervalMinutes, setIntervalMinutes] = useState(
    String(initialValues?.intervalMinutes ?? 5)
  );
  const [timeoutMs, setTimeoutMs] = useState(String(initialValues?.timeoutMs ?? 10000));
  const [headers, setHeaders] = useState(() => parseInitialHeaders(initialValues?.headers));
  const [body, setBody] = useState(initialValues?.body ?? '');
  const [isActive, setIsActive] = useState(initialValues?.isActive ?? true);

  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function addHeaderRow() {
    setHeaders((prev) => [...prev, { key: '', value: '' }]);
  }

  function updateHeaderRow(index, field, value) {
    setHeaders((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  function removeHeaderRow(index) {
    setHeaders((prev) => prev.filter((_, idx) => idx !== index));
  }

  function validateForm() {
    const errors = {};
    const trimmedName = name.trim();
    const trimmedUrl = url.trim();

    if (!trimmedName) {
      errors.name = 'Monitor name is required';
    } else if (trimmedName.length > 120) {
      errors.name = 'Monitor name cannot exceed 120 characters';
    }

    if (!trimmedUrl) {
      errors.url = 'Target URL is required';
    } else {
      try {
        const parsed = new URL(trimmedUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          errors.url = 'URL must use http:// or https://';
        } else if (parsed.username || parsed.password) {
          errors.url = 'URL must not contain embedded credentials';
        }
      } catch {
        errors.url = 'Enter a valid HTTP or HTTPS URL';
      }
    }

    const parsedCodes = parseExpectedStatusCodes(expectedStatusCodesInput);
    if (!parsedCodes) {
      errors.expectedStatusCodes =
        'Enter 1 to 20 comma-separated HTTP status codes between 100 and 599';
    }

    const parsedInterval = Number(intervalMinutes);
    if (!Number.isInteger(parsedInterval) || parsedInterval < 1 || parsedInterval > 1440) {
      errors.intervalMinutes = 'Interval must be a whole number between 1 and 1440 minutes';
    }

    const parsedTimeout = Number(timeoutMs);
    if (!Number.isInteger(parsedTimeout) || parsedTimeout < 1000 || parsedTimeout > 60000) {
      errors.timeoutMs = 'Timeout must be a whole number between 1000 and 60000 ms';
    }

    const headerMap = {};
    for (const row of headers) {
      const key = row.key.trim();
      const value = row.value.trim();
      if (!key && !value) {
        continue;
      }
      if (!key) {
        errors.headers = 'Every custom header must have a header name';
        break;
      }
      if (BLOCKED_HEADERS.includes(key.toLowerCase())) {
        errors.headers = `Header "${key}" is blocked for security reasons`;
        break;
      }
      headerMap[key] = value;
    }

    if (body && body.length > 16384) {
      errors.body = 'Request body cannot exceed 16384 characters';
    }

    return {
      errors,
      payload: {
        name: trimmedName,
        url: trimmedUrl,
        method,
        expectedStatusCodes: parsedCodes || [200],
        intervalMinutes: parsedInterval,
        timeoutMs: parsedTimeout,
        headers: headerMap,
        body: method === 'POST' && body.trim() ? body : null,
        isActive
      }
    };
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setServerError('');
    const { errors, payload } = validateForm();
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (error) {
      setServerError(extractApiErrorMessage(error, 'Unable to save monitor. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="card monitor-form" onSubmit={handleSubmit} noValidate>
      {serverError ? (
        <div className="monitor-alert" role="alert">
          {serverError}
        </div>
      ) : null}

      <div className="monitor-form-grid">
        <div className="monitor-field">
          <label htmlFor="monitor-name" className="monitor-label">
            Monitor name
          </label>
          <input
            id="monitor-name"
            name="name"
            type="text"
            className={`monitor-input ${fieldErrors.name ? 'monitor-input-error' : ''}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Production API Health"
            disabled={isSubmitting}
            aria-invalid={Boolean(fieldErrors.name)}
            aria-describedby={fieldErrors.name ? 'monitor-name-error' : undefined}
            required
          />
          {fieldErrors.name ? (
            <p id="monitor-name-error" className="monitor-field-error" role="alert">
              {fieldErrors.name}
            </p>
          ) : null}
        </div>

        <div className="monitor-field">
          <label htmlFor="monitor-url" className="monitor-label">
            Target URL
          </label>
          <input
            id="monitor-url"
            name="url"
            type="url"
            className={`monitor-input mono-text ${fieldErrors.url ? 'monitor-input-error' : ''}`}
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://api.example.com/health"
            disabled={isSubmitting}
            aria-invalid={Boolean(fieldErrors.url)}
            aria-describedby={fieldErrors.url ? 'monitor-url-error' : undefined}
            required
          />
          {fieldErrors.url ? (
            <p id="monitor-url-error" className="monitor-field-error" role="alert">
              {fieldErrors.url}
            </p>
          ) : null}
        </div>

        <div className="monitor-field">
          <label htmlFor="monitor-method" className="monitor-label">
            HTTP method
          </label>
          <select
            id="monitor-method"
            name="method"
            className="monitor-input"
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            disabled={isSubmitting}
          >
            {ALLOWED_METHODS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div className="monitor-field">
          <label htmlFor="monitor-status-codes" className="monitor-label">
            Expected status codes
          </label>
          <input
            id="monitor-status-codes"
            name="expectedStatusCodes"
            type="text"
            className={`monitor-input mono-text ${fieldErrors.expectedStatusCodes ? 'monitor-input-error' : ''}`}
            value={expectedStatusCodesInput}
            onChange={(event) => setExpectedStatusCodesInput(event.target.value)}
            placeholder="200, 204"
            disabled={isSubmitting}
            aria-invalid={Boolean(fieldErrors.expectedStatusCodes)}
            aria-describedby={
              fieldErrors.expectedStatusCodes ? 'monitor-status-codes-error' : undefined
            }
          />
          {fieldErrors.expectedStatusCodes ? (
            <p id="monitor-status-codes-error" className="monitor-field-error" role="alert">
              {fieldErrors.expectedStatusCodes}
            </p>
          ) : null}
        </div>

        <div className="monitor-field">
          <label htmlFor="monitor-interval" className="monitor-label">
            Interval (minutes)
          </label>
          <input
            id="monitor-interval"
            name="intervalMinutes"
            type="number"
            min={1}
            max={1440}
            className={`monitor-input ${fieldErrors.intervalMinutes ? 'monitor-input-error' : ''}`}
            value={intervalMinutes}
            onChange={(event) => setIntervalMinutes(event.target.value)}
            disabled={isSubmitting}
            aria-invalid={Boolean(fieldErrors.intervalMinutes)}
            aria-describedby={fieldErrors.intervalMinutes ? 'monitor-interval-error' : undefined}
          />
          {fieldErrors.intervalMinutes ? (
            <p id="monitor-interval-error" className="monitor-field-error" role="alert">
              {fieldErrors.intervalMinutes}
            </p>
          ) : null}
        </div>

        <div className="monitor-field">
          <label htmlFor="monitor-timeout" className="monitor-label">
            Timeout (ms)
          </label>
          <input
            id="monitor-timeout"
            name="timeoutMs"
            type="number"
            min={1000}
            max={60000}
            step={500}
            className={`monitor-input ${fieldErrors.timeoutMs ? 'monitor-input-error' : ''}`}
            value={timeoutMs}
            onChange={(event) => setTimeoutMs(event.target.value)}
            disabled={isSubmitting}
            aria-invalid={Boolean(fieldErrors.timeoutMs)}
            aria-describedby={fieldErrors.timeoutMs ? 'monitor-timeout-error' : undefined}
          />
          {fieldErrors.timeoutMs ? (
            <p id="monitor-timeout-error" className="monitor-field-error" role="alert">
              {fieldErrors.timeoutMs}
            </p>
          ) : null}
        </div>
      </div>

      <div className="monitor-field">
        <div className="monitor-headers-top">
          <span className="monitor-label">Custom headers (optional)</span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={addHeaderRow}
            disabled={isSubmitting}
          >
            Add Header
          </button>
        </div>
        <p className="monitor-helper-text">
          Security notice: Do not add <code className="mono-text">Authorization</code>,{' '}
          <code className="mono-text">Cookie</code>, or secret credentials in monitor headers;
          sensitive headers are blocked.
        </p>

        {headers.map((row, index) => (
          <div key={index} className="monitor-header-row">
            <input
              type="text"
              className="monitor-input mono-text"
              placeholder="Header name"
              aria-label={`Header name ${index + 1}`}
              value={row.key}
              onChange={(event) => updateHeaderRow(index, 'key', event.target.value)}
              disabled={isSubmitting}
            />
            <input
              type="text"
              className="monitor-input mono-text"
              placeholder="Header value"
              aria-label={`Header value ${index + 1}`}
              value={row.value}
              onChange={(event) => updateHeaderRow(index, 'value', event.target.value)}
              disabled={isSubmitting}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => removeHeaderRow(index)}
              disabled={isSubmitting}
            >
              Remove
            </button>
          </div>
        ))}

        {fieldErrors.headers ? (
          <p className="monitor-field-error" role="alert">
            {fieldErrors.headers}
          </p>
        ) : null}
      </div>

      {method === 'POST' ? (
        <div className="monitor-field">
          <label htmlFor="monitor-body" className="monitor-label">
            Request body (optional)
          </label>
          <textarea
            id="monitor-body"
            name="body"
            rows={3}
            className={`monitor-input mono-text ${fieldErrors.body ? 'monitor-input-error' : ''}`}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder='{"ping":true}'
            disabled={isSubmitting}
          />
          {fieldErrors.body ? (
            <p className="monitor-field-error" role="alert">
              {fieldErrors.body}
            </p>
          ) : null}
        </div>
      ) : null}

      <label className="monitor-checkbox-row">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
          disabled={isSubmitting}
        />
        <span>Monitor is active (include in scheduled 5-minute/custom interval checks)</span>
      </label>

      <div className="monitor-form-actions">
        <Link to={cancelTo} className="btn btn-secondary">
          Cancel
        </Link>
        <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
          {isSubmitting
            ? mode === 'edit'
              ? 'Saving changes...'
              : 'Creating monitor...'
            : mode === 'edit'
              ? 'Save Changes'
              : 'Create Monitor'}
        </button>
      </div>
    </form>
  );
}
