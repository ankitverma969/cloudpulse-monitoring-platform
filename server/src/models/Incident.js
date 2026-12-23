import mongoose from 'mongoose';
import { INCIDENT_STATUSES } from './constants.js';

const { Schema } = mongoose;

const incidentSchema = new Schema(
  {
    monitorId: {
      type: Schema.Types.ObjectId,
      ref: 'Monitor',
      required: [true, 'monitorId is required']
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required']
    },
    status: {
      type: String,
      enum: {
        values: [INCIDENT_STATUSES.OPEN, INCIDENT_STATUSES.RESOLVED],
        message: 'Incident status must be OPEN or RESOLVED'
      },
      required: [true, 'Incident status is required'],
      default: INCIDENT_STATUSES.OPEN
    },
    startedAt: {
      type: Date,
      required: [true, 'startedAt timestamp is required'],
      default: Date.now
    },
    resolvedAt: {
      type: Date,
      default: null,
      validate: {
        validator(value) {
          if (typeof this?.getUpdate === 'function') {
            return (
              value === null ||
              value === undefined ||
              (value instanceof Date && !Number.isNaN(value.getTime()))
            );
          }
          if (this.status === INCIDENT_STATUSES.OPEN) {
            return value === null || value === undefined;
          }
          if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
            return false;
          }
          return !this.startedAt || value.getTime() >= this.startedAt.getTime();
        },
        message:
          'resolvedAt must be null while OPEN, and a valid timestamp >= startedAt when RESOLVED'
      }
    },
    failureCount: {
      type: Number,
      required: [true, 'failureCount is required'],
      default: 2,
      min: [1, 'failureCount must be at least 1'],
      validate: {
        validator: Number.isInteger,
        message: 'failureCount must be an integer'
      }
    },
    failureReason: {
      type: String,
      trim: true,
      maxlength: [500, 'failureReason cannot exceed 500 characters'],
      default: null
    },
    lastFailureStatusCode: {
      type: Number,
      min: [100, 'lastFailureStatusCode must be between 100 and 599'],
      max: [599, 'lastFailureStatusCode must be between 100 and 599'],
      validate: {
        validator: (value) => value === null || Number.isInteger(value),
        message: 'lastFailureStatusCode must be an integer or null'
      },
      default: null
    },
    recoveryStatusCode: {
      type: Number,
      min: [100, 'recoveryStatusCode must be between 100 and 599'],
      max: [599, 'recoveryStatusCode must be between 100 and 599'],
      validate: {
        validator: (value) => value === null || Number.isInteger(value),
        message: 'recoveryStatusCode must be an integer or null'
      },
      default: null
    },
    resolutionNote: {
      type: String,
      trim: true,
      maxlength: [500, 'resolutionNote cannot exceed 500 characters'],
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Guarantees at most one OPEN incident per monitor while permitting multiple historical RESOLVED incidents
incidentSchema.index(
  { monitorId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: INCIDENT_STATUSES.OPEN }
  }
);
// Ownership-scoped incident filtering by status
incidentSchema.index({ userId: 1, status: 1 });
// Ownership-scoped incident history sorted newest first
incidentSchema.index({ userId: 1, startedAt: -1 });

export const Incident = mongoose.models.Incident || mongoose.model('Incident', incidentSchema);
