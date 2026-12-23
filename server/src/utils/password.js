import bcrypt from 'bcryptjs';

const DEFAULT_BCRYPT_ROUNDS = 12;

/**
 * Hash a plaintext password using bcrypt.
 * @param {string} plainPassword
 * @param {number} [rounds]
 */
export async function hashPassword(plainPassword, rounds = DEFAULT_BCRYPT_ROUNDS) {
  if (typeof plainPassword !== 'string' || !plainPassword) {
    throw new TypeError('Password must be a non-empty string');
  }
  return bcrypt.hash(plainPassword, rounds);
}

/**
 * Compare a plaintext password against a stored bcrypt hash.
 * @param {string} plainPassword
 * @param {string} passwordHash
 */
export async function verifyPassword(plainPassword, passwordHash) {
  if (typeof plainPassword !== 'string' || typeof passwordHash !== 'string' || !passwordHash) {
    return false;
  }
  return bcrypt.compare(plainPassword, passwordHash);
}
