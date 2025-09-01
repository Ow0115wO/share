import crypto from 'crypto';
import { promisify } from 'util';
import validator from 'validator';

const scryptAsync = promisify(crypto.scrypt);

export class Helpers {
  // Crypto

  static async hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derivedKey = (await scryptAsync(password, salt, 64)).toString('hex');
    return `${salt}:${derivedKey}`;
  }

  static async verifyPassword(password, hash) {
    const [salt, keyHex] = String(hash || '').split(':');
    if (!salt || !keyHex) return false;

    const derivedKeyHex = (await scryptAsync(password, salt, 64)).toString('hex');

    // Constant-time compare
    const a = Buffer.from(keyHex, 'hex');
    const b = Buffer.from(derivedKeyHex, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  // Email

  static normalizeEmail(email) {
    const trimmed = String(email ?? '').trim();
    if (!trimmed) return null;
    const normalized = validator.normalizeEmail(trimmed, { all_lowercase: true });
    return normalized && validator.isEmail(normalized) ? normalized : null;
  }

  static validateEmail(email) {
    return Boolean(this.normalizeEmail(email));
  }

  static validatePassword(
    password,
    { min = 8, max = 16, requireNumber = false, requireSymbol = false } = {}
  ) {
    const pw = String(password ?? '');
    const errors = [];

    if (pw.length < min || pw.length > max) {
      errors.push(`Password must be between ${min} and ${max} characters long`);
    }
    if (!/[a-zA-Z]/.test(pw)) {
      errors.push('Password must contain at least one letter');
    }
    if (requireNumber && !/[0-9]/.test(pw)) {
      errors.push('Password must contain at least one number');
    }
    if (requireSymbol && !/[^A-Za-z0-9]/.test(pw)) {
      errors.push('Password must contain at least one symbol');
    }

    return errors;
  }

  // Text sanitization

  static sanitizeInput(input, maxLen = 1000) {
    if (input == null) return '';
    const s = String(input).trim().slice(0, maxLen);
    const stripped = validator.stripLow(s, true).replace(/\s+/g, ' ');
    return validator.escape(stripped);
  }

  static sanitizeString(input) {
    if (typeof input !== 'string') return '';
    return input.replace(/[\u0000-\u001F\u007F<>]/g, '').trim();
  }

  static clampNumber(value, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return min;
    return Math.min(Math.max(n, min), max);
  }

  static sanitizeArray(arr, { maxItemLen = 40, maxItems = 20 } = {}) {
    if (!Array.isArray(arr)) return [];
    const out = [];
    for (const item of arr.slice(0, maxItems)) {
      const clean = this.sanitizeInput(item, maxItemLen);
      if (clean) out.push(clean);
    }
    return out;
  }

  // Formatting

  static formatDate(date) {
    if (!date) return '';
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }

  static formatTime(time) {
    if (!time) return '';
    return time;
  }

  static calculateMatchPercentage(volunteerTraits, requiredTraits) {
    if (!volunteerTraits || !requiredTraits || requiredTraits.length === 0) {
      return 0;
    }
    let matchScore = 0;
    for (const trait of volunteerTraits) {
      if (requiredTraits.includes(trait)) matchScore++;
    }
    return (matchScore / requiredTraits.length) * 100;
  }

  static getMatchedTraits(volunteerTraits, requiredTraits) {
    if (!volunteerTraits || !requiredTraits) return [];
    return volunteerTraits.filter(trait => requiredTraits.includes(trait));
  }

  static generateRandomString(length = 8) {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let result = '';
    for (let i = 0; i < length; i++) {
      result += chars[crypto.randomInt(0, chars.length)];
    }
    return result;
  }

  static handleError(err, req, res, next) {
    console.error('Error:', err);

    if (err.name === 'ValidationError') {
      return res.status(400).json({
        message: 'Validation error',
        errors: Object.values(err.errors).map(e => e.message)
      });
    }

    if (err.name === 'CastError') {
      return res.status(400).json({ message: 'Invalid ID format' });
    }

    if (err.code === 11000) {
      return res.status(409).json({ message: 'Duplicate entry' });
    }

    res.status(500).json({ message: 'Internal server error' });
  }

  static async retryOperation(operation, maxRetries = 3) {
    for (let i = 0; i < maxRetries; i++) {
      try {
        return await operation();
      } catch (error) {
        if (i === maxRetries - 1) throw error;
        await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
      }
    }
  }
}
