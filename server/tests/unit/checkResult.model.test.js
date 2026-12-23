import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import { CHECK_RESULT_RETENTION_SECONDS, CheckResult } from '../../src/models/index.js';

async function validateDoc(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
}

describe('CheckResult Model', () => {
  it('validates a well-formed check result and omits redundant timestamps', async () => {
    const check = new CheckResult({
      monitorId: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(),
      status: 'UP',
      statusCode: 200,
      responseTimeMs: 142
    });

    expect(await validateDoc(check)).toBeNull();
    expect(check.checkedAt).toBeInstanceOf(Date);
    expect(check.errorCategory).toBeNull();
    expect(check.errorMessage).toBeNull();
    expect(CheckResult.schema.path('createdAt')).toBeUndefined();
    expect(CheckResult.schema.path('updatedAt')).toBeUndefined();
  });

  it('requires monitorId, userId, status, and responseTimeMs and enforces bounds', async () => {
    const err = await validateDoc(new CheckResult({}));

    expect(err.errors.monitorId).toBeDefined();
    expect(err.errors.userId).toBeDefined();
    expect(err.errors.status).toBeDefined();
    expect(err.errors.responseTimeMs).toBeDefined();

    const invalidErr = await validateDoc(
      new CheckResult({
        monitorId: new mongoose.Types.ObjectId(),
        userId: new mongoose.Types.ObjectId(),
        status: 'DEGRADED',
        statusCode: 999,
        responseTimeMs: -5,
        errorCategory: 'INVALID_CATEGORY'
      })
    );

    expect(invalidErr.errors.status).toBeDefined();
    expect(invalidErr.errors.statusCode).toBeDefined();
    expect(invalidErr.errors.responseTimeMs).toBeDefined();
    expect(invalidErr.errors.errorCategory).toBeDefined();
  });

  it('defines history pagination, user analytics, and 30-day TTL indexes', () => {
    const indexes = CheckResult.schema.indexes();

    expect(indexes).toContainEqual([{ monitorId: 1, checkedAt: -1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ userId: 1, checkedAt: -1 }, expect.any(Object)]);

    const ttlIndex = indexes.find(([fields]) => fields.checkedAt === 1);
    expect(ttlIndex).toBeDefined();
    expect(ttlIndex[1]).toMatchObject({
      expireAfterSeconds: CHECK_RESULT_RETENTION_SECONDS
    });
  });
});
