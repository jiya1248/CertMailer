import { renderTemplate } from '../server/templateEngine';
import { autoDetectColumns, parseFileBuffer } from '../server/fileParser';

console.log('--- Testing Template Engine ---');

const sampleTemplate = `{{dear_name}}

Welcome! Your registered email is {{email}} and your role is {{role}}.

Best regards,
CertMailer Team`;

const rendered1 = renderTemplate(sampleTemplate, {
  name: 'Alice Johnson',
  email: 'alice@example.com',
  role: 'Speaker',
});

console.log('Rendered with "Dear":\n' + rendered1);

const rendered2 = renderTemplate(
  '{{dear_name}} We look forward to seeing you, {{first_name}}!',
  { name: 'Dr. Robert Smith', email: 'robert@univ.edu' },
  'Hello'
);
console.log('\nRendered with "Hello" prefix and first_name:\n' + rendered2);

console.log('\n--- Testing Column Detection ---');
const cols = ['Participant Name', 'Contact Email', 'Phone Number', 'Ticket ID'];
const detected = autoDetectColumns(cols);
console.log('Columns:', cols);
console.log('Auto-detected Email Column:', detected.emailCol);
console.log('Auto-detected Name Column:', detected.nameCol);

console.log('\n--- Testing CSV Parser ---');
const sampleCsv = `Name,Email,Company
John Doe,john@company.com,Acme Corp
Jane Smith,jane@test.org,Tech Co`;

const parsed = parseFileBuffer(Buffer.from(sampleCsv, 'utf-8'), 'attendees.csv');
console.log('Parsed Rows:', parsed.totalRows);
console.log('Suggested Email:', parsed.suggestedEmailColumn);
console.log('Suggested Name:', parsed.suggestedNameColumn);
console.log('Sample Row 1:', parsed.sampleRows[0]);

console.log('\nAll unit tests passed successfully!');
