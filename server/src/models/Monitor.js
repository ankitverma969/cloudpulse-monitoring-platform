import mongoose from 'mongoose';
import {
  BLOCKED_MONITOR_HEADERS,
  DEFAULT_EXPECTED_STATUS_CODES,
  DEFAULT_MONITOR_INTERVAL_MINUTES,
  DEFAULT_MONITOR_TIMEOUT_MS,
  MAX_MONITOR_INTERVAL_MINUTES,
  MAX_MONITOR_TIMEOUT_MS,
  MIN_MONITOR_INTERVAL_MINUTES,
  MIN_MONITOR_TIMEOUT_MS,
  MONITOR_METHODS,
  MONITOR_STATUSES
} from './constants.js';

const { Schema } = mongoose;

/**
 * Syntactic HTTP/HTTPS check only.
 * Runtime SSRF protection (DNS lookup of all records, private/reserved IP blocking,
 * IP pinning, and redirect hop validation) is enforced in Task 6.
 */
function isValidMonitorUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return false;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function isValidExpectedStatusCodes(codes) {
  if (!Array.isArray(codes) || codes.length === 0 || codes.length > 20) {
    return false;
  }
  return codes.every((code) => Number.isInteger(code) && code >= 100 && code <= 599);
}

function hasAllowedHeaders(headersMap) {
  if (!headersMap) {
    return true;
  }

  const entries = headersMap instanceof Map ? headersMap.entries() : Object.entries(headersMap);
  for (const [key] of entries) {
    const normalized = String(key).trim().toLowerCase();
    if (!normalized || BLOCKED_MONITOR_HEADERS.includes(normalized)) {
      return false;
    }
  }
  return true;
}

const monitorSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ownership is required']
    },
    name: {
      type: String,
      required: [true, 'Monitor name is required'],
      trim: true,
      minlength: [1, 'Monitor name cannot be empty'],
      maxlength: [120, 'Monitor name cannot exceed 120 characters']
    },
    url: {
      type: String,
      required: [true, 'Target URL is required'],
      trim: true,
      maxlength: [2048, 'Target URL cannot exceed 2048 characters'],
      validate: {
        validator: isValidMonitorUrl,
        message: 'URL must be a valid http:// or https:// URL without credentials'
      }
    },
    method: {
      type: String,
      enum: {
        values: MONITOR_METHODS,
        message: 'HTTP method must be GET, POST, or HEAD'
      },
      uppercase: true,
      default: 'GET'
    },
    expectedStatusCodes: {
      type: [Number],
      default: () => [...DEFAULT_EXPECTED_STATUS_CODES],
      validate: {
        validator: isValidExpectedStatusCodes,
        message: 'expectedStatusCodes must contain 1 to 20 integer HTTP status codes (100-599)'
      }
    },
    intervalMinutes: {
      type: Number,
      default: DEFAULT_MONITOR_INTERVAL_MINUTES,
      min: [
        MIN_MONITOR_INTERVAL_MINUTES,
        `Interval must be at least ${MIN_MONITOR_INTERVAL_MINUTES} minute`
      ],
      max: [
        MAX_MONITOR_INTERVAL_MINUTES,
        `Interval cannot exceed ${MAX_MONITOR_INTERVAL_MINUTES} minutes`
      ],
      validate: {
        validator: Number.isInteger,
        message: 'intervalMinutes must be an integer'
      }
    },
    timeoutMs: {
      type: Number,
      default: DEFAULT_MONITOR_TIMEOUT_MS,
      min: [MIN_MONITOR_TIMEOUT_MS, `Timeout must be at least ${MIN_MONITOR_TIMEOUT_MS}ms`],
      max: [MAX_MONITOR_TIMEOUT_MS, `Timeout cannot exceed ${MAX_MONITOR_TIMEOUT_MS}ms`],
      validate: {
        validator: Number.isInteger,
        message: 'timeoutMs must be an integer'
      }
    },
    headers: {
      type: Map,
      of: String,
      default: () => new Map(),
      validate: {
        validator: hasAllowedHeaders,
        message: 'Authorization and Cookie headers are not permitted in monitor headers'
      }
    },
    body: {
      type: String,
      maxlength: [16384, 'Request body cannot exceed 16384 characters'],
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    lastStatus: {
      type: String,
      enum: {
        values: [MONITOR_STATUSES.UP, MONITOR_STATUSES.DOWN, null],
        message: 'lastStatus must be UP, DOWN, or null'
      },
      default: null
    },
    lastCheckAt: {
      type: Date,
      default: null
    },
    lastResponseTimeMs: {
      type: Number,
      min: [0, 'lastResponseTimeMs cannot be negative'],
      default: null
    },
    lastStatusCode: {
      type: Number,
      min: [100, 'lastStatusCode must be between 100 and 599'],
      max: [599, 'lastStatusCode must be between 100 and 599'],
      validate: {
        validator: (value) => value === null || Number.isInteger(value),
        message: 'lastStatusCode must be an integer or null'
      },
      default: null
    },
    consecutiveFailures: {
      type: Number,
      default: 0,
      min: [0, 'consecutiveFailures cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'consecutiveFailures must be an integer'
      }
    }
  },
  {
    timestamps: true
  }
);

// Ownership-scoped monitor list queries (active/paused filtering)
monitorSchema.index({ userId: 1, isActive: 1 });
// Ownership-scoped alphabetical monitor listing
monitorSchema.index({ userId: 1, name: 1 });
// Scheduler startup query for active monitors across all users
monitorSchema.index({ isActive: 1 });

export const Monitor = mongoose.models.Monitor || mongoose.model('Monitor', monitorSchema);
