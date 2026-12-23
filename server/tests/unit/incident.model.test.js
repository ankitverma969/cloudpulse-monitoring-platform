import mongoose from 'mongoose';
import { describe, it, expect } from 'vitest';
import { INCIDENT_STATUSES, Incident } from '../../src/models/index.js';

function createIncidentData(overrides = {}) {
  return {
    monitorId: new mongoose.Types.ObjectId(),
    userId: new mongoose.Types.ObjectId(),
    ...overrides
  };
}

async function validateDoc(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
}

describe('Incident Model', () => {
  it('validates an OPEN incident with defaults', async () => {
    const incident = new Incident(createIncidentData());

    expect(await validateDoc(incident)).toBeNull();
    expect(incident.status).toBe(INCIDENT_STATUSES.OPEN);
    expect(incident.failureCount).toBe(2);
    expect(incident.resolvedAt).toBeNull();
    expect(incident.startedAt).toBeInstanceOf(Date);
    expect(Incident.schema.path('createdAt')).toBeDefined();
    expect(Incident.schema.path('updatedAt')).toBeDefined();
  });

  it('validates status enum and resolvedAt lifecycle consistency', async () => {
    const invalidStatusErr = await validateDoc(
      new Incident(createIncidentData({ status: 'ACKNOWLEDGED' }))
    );
    expect(invalidStatusErr.errors.status).toBeDefined();

    const openResolvedErr = await validateDoc(
      new Incident(
        createIncidentData({
          status: INCIDENT_STATUSES.OPEN,
          resolvedAt: new Date()
        })
      )
    );
    expect(openResolvedErr.errors.resolvedAt).toBeDefined();

    const resolvedNullErr = await validateDoc(
      new Incident(
        createIncidentData({
          status: INCIDENT_STATUSES.RESOLVED,
          resolvedAt: null
        })
      )
    );
    expect(resolvedNullErr.errors.resolvedAt).toBeDefined();

    const startedAt = new Date('2026-12-23T10:00:00.000Z');
    const resolvedEarlyErr = await validateDoc(
      new Incident(
        createIncidentData({
          status: INCIDENT_STATUSES.RESOLVED,
          startedAt,
          resolvedAt: new Date('2026-12-23T09:59:00.000Z')
        })
      )
    );
    expect(resolvedEarlyErr.errors.resolvedAt).toBeDefined();

    const validResolvedErr = await validateDoc(
      new Incident(
        createIncidentData({
          status: INCIDENT_STATUSES.RESOLVED,
          startedAt,
          resolvedAt: new Date('2026-12-23T10:05:00.000Z'),
          recoveryStatusCode: 200
        })
      )
    );
    expect(validResolvedErr).toBeNull();
  });

  it('defines a partial unique index guaranteeing one OPEN incident per monitor', () => {
    const indexes = Incident.schema.indexes();

    const openUniqueIndex = indexes.find(
      ([fields, options]) =>
        fields.monitorId === 1 &&
        fields.status === 1 &&
        options?.unique === true &&
        options?.partialFilterExpression?.status === INCIDENT_STATUSES.OPEN
    );

    expect(openUniqueIndex).toBeDefined();
    expect(indexes).toContainEqual([{ userId: 1, status: 1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([{ userId: 1, startedAt: -1 }, expect.any(Object)]);
  });
});
