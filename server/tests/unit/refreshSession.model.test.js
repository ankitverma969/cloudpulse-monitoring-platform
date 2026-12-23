import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import { RefreshSession } from '../../src/models/index.js';

const SAMPLE_SHA256_HASH = 'a'.repeat(64);
const REPLACEMENT_SHA256_HASH = 'b'.repeat(64);

async function validateDoc(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
}

describe('RefreshSession Model', () => {
  it('validates a well-formed refresh session with defaults', async () => {
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const session = new RefreshSession({
      userId: new mongoose.Types.ObjectId(),
      tokenHash: SAMPLE_SHA256_HASH,
      expiresAt
    });

    expect(await validateDoc(session)).toBeNull();
    expect(session.revokedAt).toBeNull();
    expect(session.replacedByTokenHash).toBeNull();
    expect(RefreshSession.schema.path('createdAt')).toBeDefined();
    expect(RefreshSession.schema.path('updatedAt')).toBeDefined();
  });

  it('requires userId, tokenHash, and expiresAt and rejects weak tokenHash values', async () => {
    const err = await validateDoc(new RefreshSession({}));

    expect(err.errors.userId).toBeDefined();
    expect(err.errors.tokenHash).toBeDefined();
    expect(err.errors.expiresAt).toBeDefined();

    const shortHashErr = await validateDoc(
      new RefreshSession({
        userId: new mongoose.Types.ObjectId(),
        tokenHash: 'raw-short-token',
        expiresAt: new Date()
      })
    );
    expect(shortHashErr.errors.tokenHash).toBeDefined();
  });

  it('stores revocation and rotation metadata while stripping hashes on serialization', async () => {
    const revokedAt = new Date();
    const session = new RefreshSession({
      userId: new mongoose.Types.ObjectId(),
      tokenHash: SAMPLE_SHA256_HASH,
      expiresAt: new Date(Date.now() + 60000),
      revokedAt,
      replacedByTokenHash: REPLACEMENT_SHA256_HASH
    });

    expect(await validateDoc(session)).toBeNull();
    expect(session.revokedAt).toEqual(revokedAt);
    expect(session.replacedByTokenHash).toBe(REPLACEMENT_SHA256_HASH);

    const json = session.toJSON();
    const plain = session.toObject();
    expect(json.tokenHash).toBeUndefined();
    expect(json.replacedByTokenHash).toBeUndefined();
    expect(plain.tokenHash).toBeUndefined();
    expect(plain.replacedByTokenHash).toBeUndefined();
  });

  it('defines tokenHash unique index, user session index, and TTL index on expiresAt', () => {
    const indexes = RefreshSession.schema.indexes();

    const tokenHashIdx = indexes.find(([fields]) => fields.tokenHash === 1);
    expect(tokenHashIdx).toBeDefined();
    expect(tokenHashIdx[1]).toMatchObject({ unique: true });

    expect(indexes).toContainEqual([{ userId: 1, revokedAt: 1 }, expect.any(Object)]);

    const ttlIdx = indexes.find(([fields]) => fields.expiresAt === 1);
    expect(ttlIdx).toBeDefined();
    expect(ttlIdx[1]).toMatchObject({ expireAfterSeconds: 0 });
  });
});
