import { describe, it, expect } from 'vitest';
import { User } from '../../src/models/index.js';

async function validateDoc(doc) {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
}

describe('User Model', () => {
  it('validates a well-formed user and normalizes email', async () => {
    const user = new User({
      name: '  Alice Example  ',
      email: '  Alice.Example@DOMAIN.COM  ',
      passwordHash: '$2b$12$examplehashedpasswordvalue1234567890'
    });

    const validationError = await validateDoc(user);
    expect(validationError).toBeNull();
    expect(user.name).toBe('Alice Example');
    expect(user.email).toBe('alice.example@domain.com');
    expect(User.schema.path('createdAt')).toBeDefined();
    expect(User.schema.path('updatedAt')).toBeDefined();
  });

  it('requires name, email, and passwordHash and rejects invalid emails', async () => {
    const missingErr = await validateDoc(new User({}));

    expect(missingErr.errors.name).toBeDefined();
    expect(missingErr.errors.email).toBeDefined();
    expect(missingErr.errors.passwordHash).toBeDefined();

    const emailErr = await validateDoc(
      new User({
        name: 'Alice',
        email: 'not-an-email',
        passwordHash: 'hash-value-here'
      })
    );
    expect(emailErr.errors.email).toBeDefined();
  });

  it('hides passwordHash by default and strips it during JSON/object serialization', () => {
    expect(User.schema.path('passwordHash').options.select).toBe(false);

    const user = new User({
      name: 'Bob',
      email: 'bob@example.com',
      passwordHash: '$2b$12$supersecrethashvalue'
    });

    const jsonObj = user.toJSON();
    const plainObj = user.toObject();
    const parsedJson = JSON.parse(JSON.stringify(user));

    expect(jsonObj.passwordHash).toBeUndefined();
    expect(jsonObj.__v).toBeUndefined();
    expect(plainObj.passwordHash).toBeUndefined();
    expect(parsedJson.passwordHash).toBeUndefined();
    expect(parsedJson.email).toBe('bob@example.com');
  });

  it('defines a unique index on email without duplicates', () => {
    const indexes = User.schema.indexes();
    const emailIndexes = indexes.filter(([fields]) => fields.email === 1);

    expect(emailIndexes).toHaveLength(1);
    expect(emailIndexes[0][1]).toMatchObject({ unique: true });
  });
});
