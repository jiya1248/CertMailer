import { describe, it, expect } from 'vitest';
import { interpolateEmailTemplate } from '../../server/services/emailTemplate.service';

describe('emailTemplate.service', () => {
  it('replaces {{Name}}, {{Email}}, {{EventName}} variables correctly', () => {
    const template = 'Dear {{Name}}, welcome to {{EventName}}! Sent to {{Email}}.';
    const result = interpolateEmailTemplate(template, {
      name: 'Alice Johnson',
      email: 'alice@example.com',
      eventName: 'AI Summit 2026',
    });

    expect(result).toBe('Dear Alice Johnson, welcome to AI Summit 2026! Sent to alice@example.com.');
  });

  it('handles case-insensitive variable names and whitespace inside braces', () => {
    const template = 'Hello {{ name }}, your email is {{  EMAIL  }}.';
    const result = interpolateEmailTemplate(template, {
      name: 'Bob Smith',
      email: 'bob@example.com',
    });

    expect(result).toBe('Hello Bob Smith, your email is bob@example.com.');
  });

  it('interpolates spreadsheet extra column fields', () => {
    const template = 'Greetings {{Name}}, your Grade is {{Grade}} and School is {{School}}.';
    const result = interpolateEmailTemplate(template, {
      name: 'Charlie',
      email: 'charlie@example.com',
      extraFields: { Grade: 'A+', School: 'Tech High' },
    });

    expect(result).toBe('Greetings Charlie, your Grade is A+ and School is Tech High.');
  });
});
