import mongoose from 'mongoose';

const { Schema } = mongoose;

function sanitizeSessionSerialization(_doc, ret) {
  delete ret.tokenHash;
  delete ret.replacedByTokenHash;
  delete ret.__v;
  return ret;
}

const refreshSessionSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'userId is required']
    },
    tokenHash: {
      type: String,
      required: [true, 'tokenHash is required'],
      trim: true,
      minlength: [32, 'tokenHash must be a valid cryptographic digest'],
      maxlength: [128, 'tokenHash cannot exceed 128 characters']
    },
    expiresAt: {
      type: Date,
      required: [true, 'expiresAt timestamp is required']
    },
    revokedAt: {
      type: Date,
      default: null
    },
    replacedByTokenHash: {
      type: String,
      trim: true,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: { transform: sanitizeSessionSerialization },
    toObject: { transform: sanitizeSessionSerialization }
  }
);

// Fast lookup and uniqueness guarantee by hashed refresh token
refreshSessionSchema.index({ tokenHash: 1 }, { unique: true });
// User session management and revocation queries
refreshSessionSchema.index({ userId: 1, revokedAt: 1 });
// Asynchronous cleanup after expiresAt; application checks must still enforce expiresAt & revokedAt
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshSession =
  mongoose.models.RefreshSession || mongoose.model('RefreshSession', refreshSessionSchema);
