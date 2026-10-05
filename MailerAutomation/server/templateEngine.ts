/**
 * Template Engine for Mailer Automation
 * Replaces placeholders like {{name}}, {{first_name}}, {{dear_name}}, and any custom column variables {{column}}
 */

export interface TemplateContext {
  name?: string;
  email?: string;
  [key: string]: any;
}

export function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{\{([^}]+)\}\}/g) || [];
  return Array.from(new Set(matches.map(m => m.replace(/^\{\{\s*|\s*\}\}$/g, '').toLowerCase())));
}

export function renderTemplate(template: string, data: TemplateContext, greetingPrefix: string = 'Dear'): string {
  if (!template) return '';

  const rawName = (data.name || '').trim();
  const firstName = rawName ? rawName.split(/\s+/)[0] : '';
  const greeting = rawName ? `${greetingPrefix} ${rawName},` : `${greetingPrefix} Colleague,`;

  let rendered = template;

  // Replace case-insensitively special tags
  rendered = rendered.replace(/\{\{\s*dear\s+name\s*\}\}/gi, greeting);
  rendered = rendered.replace(/\{\{\s*dear_name\s*\}\}/gi, greeting);
  rendered = rendered.replace(/\{\{\s*greeting\s*\}\}/gi, greeting);
  rendered = rendered.replace(/\{\{\s*first_name\s*\}\}/gi, firstName || 'Friend');
  rendered = rendered.replace(/\{\{\s*firstname\s*\}\}/gi, firstName || 'Friend');
  rendered = rendered.replace(/\{\{\s*name\s*\}\}/gi, rawName || 'Recipient');
  rendered = rendered.replace(/\{\{\s*email\s*\}\}/gi, data.email || '');

  // Replace any other custom columns present in data
  for (const [key, value] of Object.entries(data)) {
    const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'gi');
    rendered = rendered.replace(regex, value != null ? String(value) : '');
  }

  return rendered;
}
