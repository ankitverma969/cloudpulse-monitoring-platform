import mongoose from 'mongoose';
import {
  CHECK_ERROR_CATEGORIES,
  CHECK_RESULT_RETENTION_SECONDS,
  MONITOR_STATUSES
} from './constants.js';

const { Schema } = mongoose;

const checkResultSchema = new Schema(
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
        values: [MONITOR_STATUSES.UP, MONITOR_STATUSES.DOWN],
        message: 'status must be UP or DOWN'
      },
      required: [true, 'Check status is required']
    },
    statusCode: {
      type: Number,
      min: [100, 'statusCode must be between 100 and 599'],
      max: [599, 'statusCode must be between 100 and 599'],
      validate: {
        validator: (value) => value === null || Number.isInteger(value),
        message: 'statusCode must be an integer or null'
      },
      default: null
    },
    responseTimeMs: {
      type: Number,
      required: [true, 'responseTimeMs is required'],
      min: [0, 'responseTimeMs cannot be negative']
    },
    errorCategory: {
      type: String,
      enum: {
        values: [...Object.values(CHECK_ERROR_CATEGORIES), null],
        message: 'Invalid errorCategory'
      },
      default: null
    },
    errorMessage: {
      type: String,
      trim: true,
      maxlength: [500, 'errorMessage cannot exceed 500 characters'],
      default: null
    },
    checkedAt: {
      type: Date,
      required: [true, 'checkedAt timestamp is required'],
      default: Date.now
    }
  },
  {
    timestamps: false
  }
);

// Paginated per-monitor check history ordered newest first
checkResultSchema.index({ monitorId: 1, checkedAt: -1 });
// Ownership-scoped dashboard analytics aggregations across time windows
checkResultSchema.index({ userId: 1, checkedAt: -1 });
// 30-day TTL retention per approved V1 plan
checkResultSchema.index({ checkedAt: 1 }, { expireAfterSeconds: CHECK_RESULT_RETENTION_SECONDS });

export const CheckResult =
  mongoose.models.CheckResult || mongoose.model('CheckResult', checkResultSchema);
