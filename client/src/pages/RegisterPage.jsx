import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { extractApiErrorMessage } from '../services/apiClient.js';
import './AuthPages.css';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function validateForm() {
    const errors = {};
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName) {
      errors.name = 'Full name is required';
    } else if (trimmedName.length < 2) {
      errors.name = 'Name must be at least 2 characters';
    }

    if (!trimmedEmail) {
      errors.email = 'Email address is required';
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address';
    }

    if (!password) {
      errors.password = 'Password is required';
    } else if (password.length < PASSWORD_MIN_LENGTH) {
      errors.password = `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
    }

    return errors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setServerError('');
    const errors = validateForm();
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password
      });
      navigate('/dashboard', { replace: true });
    } catch (error) {
      setServerError(
        extractApiErrorMessage(error, 'Unable to create your account. Please try again.')
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <main className="card auth-card">
        <div className="auth-brand">
          <div className="auth-brand-row">
            <span className="auth-brand-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <path d="M3 12h4.5l2.5-6 4 12 2.5-6H21" />
              </svg>
            </span>
            <span className="auth-brand-name">CloudPulse</span>
          </div>
          <h1 className="auth-title">Create your CloudPulse account</h1>
          <p className="auth-subtitle">
            Start monitoring endpoints with automated incident tracking.
          </p>
        </div>

        {serverError ? (
          <div className="auth-alert" role="alert">
            {serverError}
          </div>
        ) : null}

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <div className="auth-field">
            <label htmlFor="register-name" className="auth-label">
              Full name
            </label>
            <input
              id="register-name"
              name="name"
              type="text"
              autoComplete="name"
              className={`auth-input ${fieldErrors.name ? 'auth-input-error' : ''}`}
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? 'register-name-error' : undefined}
              disabled={isSubmitting}
              required
            />
            {fieldErrors.name ? (
              <p id="register-name-error" className="auth-field-error" role="alert">
                {fieldErrors.name}
              </p>
            ) : null}
          </div>

          <div className="auth-field">
            <label htmlFor="register-email" className="auth-label">
              Email address
            </label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              className={`auth-input ${fieldErrors.email ? 'auth-input-error' : ''}`}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? 'register-email-error' : undefined}
              disabled={isSubmitting}
              required
            />
            {fieldErrors.email ? (
              <p id="register-email-error" className="auth-field-error" role="alert">
                {fieldErrors.email}
              </p>
            ) : null}
          </div>

          <div className="auth-field">
            <label htmlFor="register-password" className="auth-label">
              Password
            </label>
            <div className="auth-password-wrap">
              <input
                id="register-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className={`auth-input auth-input-password ${fieldErrors.password ? 'auth-input-error' : ''}`}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(fieldErrors.password)}
                aria-describedby={
                  fieldErrors.password ? 'register-password-error' : 'register-password-hint'
                }
                disabled={isSubmitting}
                required
              />
              <button
                type="button"
                className="auth-toggle-btn"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                disabled={isSubmitting}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
            <p id="register-password-hint" className="auth-hint">
              Minimum 8 characters.
            </p>
            {fieldErrors.password ? (
              <p id="register-password-error" className="auth-field-error" role="alert">
                {fieldErrors.password}
              </p>
            ) : null}
          </div>

          <button type="submit" className="btn btn-primary auth-submit-btn" disabled={isSubmitting}>
            {isSubmitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="auth-footer-note">
          Already have an account?{' '}
          <Link to="/login" className="auth-inline-link">
            Sign in
          </Link>
        </p>
      </main>
    </div>
  );
}
