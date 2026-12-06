import { describe, expect, it } from 'vitest';
import { normalizePhoneNumber } from '../phoneNumber';

describe('normalizePhoneNumber', () => {
  it('normalizes Nigerian local-format numbers to E.164', () => {
    expect(normalizePhoneNumber('09073597660')).toBe('+2349073597660');
  });

  it('normalizes local numbers using the selected country', () => {
    expect(normalizePhoneNumber('(415) 555-2671', 'US')).toBe('+14155552671');
  });

  it('rejects invalid numbers', () => {
    expect(normalizePhoneNumber('not-a-phone')).toBeNull();
  });
});
