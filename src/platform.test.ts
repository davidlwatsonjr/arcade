import { describe, expect, it } from 'vitest';
import { isAppleMobile } from './platform';

const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';

describe('isAppleMobile', () => {
  it('recognizes iPhones and iPads that report a desktop user agent', () => {
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X)', maxTouchPoints: 5 })).toBe(true);
    expect(isAppleMobile({ userAgent: mac, maxTouchPoints: 5 })).toBe(true);
  });
  it('excludes Macs and Android devices', () => {
    expect(isAppleMobile({ userAgent: mac, maxTouchPoints: 0 })).toBe(false);
    expect(isAppleMobile({ userAgent: 'Mozilla/5.0 (Linux; Android 16) Chrome/140.0', maxTouchPoints: 5 })).toBe(false);
  });
});
