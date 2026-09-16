export interface RecipientTemplateData {
  name: string;
  email: string;
  eventName?: string;
  batchName?: string;
  extraFields?: Record<string, any>;
  customVars?: Record<string, string>;
}

export function interpolateEmailTemplate(
  templateText: string,
  data: RecipientTemplateData
): string {
  if (!templateText) return '';

  let result = templateText;

  // Standard variables
  const vars: Record<string, string> = {
    Name: data.name || '',
    Email: data.email || '',
    EventName: data.eventName || '',
    BatchName: data.batchName || '',
    ...data.customVars,
  };

  // Add extra fields from spreadsheet columns
  if (data.extraFields) {
    Object.entries(data.extraFields).forEach(([key, val]) => {
      vars[key] = val !== undefined && val !== null ? String(val) : '';
    });
  }

  // Replace {{VariableName}} case-insensitively
  Object.entries(vars).forEach(([key, val]) => {
    const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'gi');
    result = result.replace(regex, val);
  });

  return result;
}
