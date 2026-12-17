import { describe, it, expect } from 'vitest';
import { parseMobileViewQuery } from '../../web/src/hooks/useMobileView';

describe('parseMobileViewQuery', () => {
  it('parses explicit mobile and tablet view query tags', () => {
    expect(parseMobileViewQuery('?tab=dashboard&view=mobile-sm')).toBe('mobile-sm');
    expect(parseMobileViewQuery('?tab=dashboard&view=mobile')).toBe('mobile');
    expect(parseMobileViewQuery('?tab=mailer&view=phablet')).toBe('phablet');
    expect(parseMobileViewQuery('?tab=combined&view=tablet')).toBe('tablet');
    expect(parseMobileViewQuery('?tab=settings&view=desktop')).toBe('desktop');
  });

  it('supports shorthand aliases and falls back to auto for unknown values', () => {
    expect(parseMobileViewQuery('?mobileView=sm')).toBe('mobile-sm');
    expect(parseMobileViewQuery('?view=compact')).toBe('mobile-sm');
    expect(parseMobileViewQuery('?view=md')).toBe('tablet');
    expect(parseMobileViewQuery('?view=unknown')).toBe('auto');
    expect(parseMobileViewQuery('')).toBe('auto');
  });
});
