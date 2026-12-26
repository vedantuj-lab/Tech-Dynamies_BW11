import crypto from 'node:crypto';

export interface PasswordValidationResult {
  valid: boolean;
  errors: string[];
}

const WEAK_SUBSTRINGS = ['password', '123456', 'qwerty', 'admin123', 'niyamsetu', 'letmein', 'welcome'];

export function validatePasswordStrength(password: string, email?: string): PasswordValidationResult {
  const errors: string[] = [];

  if (typeof password !== 'string') {
    return { valid: false, errors: ['Password must be a string.'] };
  }
  if (password !== password.trim()) {
    errors.push('Password must not start or end with whitespace.');
  }
  if (password.length < 12) {
    errors.push('Password must be at least 12 characters long.');
  }
  if (password.length > 128) {
    errors.push('Password must not exceed 128 characters.');
  }
  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter.');
  }
  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter.');
  }
  if (!/[0-9]/.test(password)) {
    errors.push('Password must contain at least one digit.');
  }
  if (!/[^A-Za-z0-9\s]/.test(password)) {
    errors.push('Password must contain at least one special character.');
  }

  const lower = password.toLowerCase();
  for (const weak of WEAK_SUBSTRINGS) {
    if (lower.includes(weak)) {
      errors.push(`Password must not contain common weak pattern "${weak}".`);
      break;
    }
  }

  if (email) {
    const localPart = email.split('@')[0]?.toLowerCase() ?? '';
    if (localPart.length >= 4 && lower.includes(localPart)) {
      errors.push('Password must not contain your email username.');
    }
  }

  return { valid: errors.length === 0, errors };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$16384$8$1$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  try {
    const parts = storedHash.split('$');
    if (parts.length !== 6 || parts[0] !== 'scrypt') {
      return false;
    }
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = Buffer.from(parts[4], 'base64url');
    const expected = Buffer.from(parts[5], 'base64url');
    const actual = crypto.scryptSync(password, salt, expected.length, { N, r, p });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}
