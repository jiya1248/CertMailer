# Mailer Automation Feature (Isolated Module)

## Overview
This module adds a complete **Automated Bulk Mailer** with **dynamic personalization** and **unrestricted file attachments**, isolated inside `mailerautomation/` without altering or affecting any existing CertMailer certificate generation code.

---

## Key Features Built

1. **Spreadsheet Ingestion & Auto-Column Mapping**
   - Upload CSV or Excel (`.xlsx`, `.xls`) files.
   - Intelligent column detection with interactive dropdowns to map:
     - **Email Column** (`email`, `mail`, `e-mail`, etc.)
     - **Name Column** (`name`, `full name`, `recipient`, etc.)
   - Real-time tabular preview of the first 5 parsed contacts.

2. **Attachment Support ("Attach Any File")**
   - Supports uploading any file type: **PDF, DOCX, XLSX, Images (PNG, JPG), ZIP archives, TXT, etc.**
   - Multi-file drag & drop with file format badges, byte size calculations, and removal options.
   - Attachments are securely attached to every dispatched email.

3. **Dynamic Name Personalization & Template Engine**
   - Dynamic tag injection:
     - `{{name}}` (Full Name)
     - `{{first_name}}` (First Name only)
     - `{{dear_name}}` (Formatted greeting, e.g. `Dear John,`, `Hi Alice,`)
     - `{{email}}` (Recipient email)
     - Any custom columns present in your spreadsheet (e.g., `{{company}}`, `{{role}}`)
   - Configurable greeting prefixes: `Dear`, `Hi`, `Hello`, `Respected`, `Warm Greetings`.
   - **Interactive Live Preview Carousel**: Switch through recipients to see their actual rendered email in real-time.

4. **Pre-flight Verification & Test Send**
   - Send an immediate single test email to your own inbox to preview the exact formatting, greetings, and file attachments before sending to everyone.
   - Anti-spam dispatch delay controls (Safe 1.5s, Standard 800ms, Fast 300ms).

5. **Campaign Execution & Real-time Live Monitor**
   - Background queue with rate limiting.
   - Real-time counters: Total, Successfully Sent, Failed, Remaining.
   - Live delivery log feed with per-recipient status timestamps and error diagnostics.
   - Pause, Resume, and Stop controls.
   - **CSV Delivery Report Export**: Download complete log report with a single click.

---

## Directory Structure
```
mailerautomation/
├── README.md
├── server/
│   ├── attachmentManager.ts   # Handles file uploads of any type and cleanup
│   ├── campaignQueue.ts       # Rate-limited background queue with live status
│   ├── fileParser.ts          # CSV / Excel parser with auto-column detection
│   ├── routes.ts              # Express API endpoints (/api/mailer/...)
│   └── templateEngine.ts      # Dynamic placeholder & name substitution engine
├── web/
│   ├── MailerDashboard.tsx    # Master UI for Mailer section
│   ├── types.ts               # Shared TypeScript data models
│   └── components/
│       ├── AttachmentUploader.tsx  # Multi-file attachment manager
│       ├── CampaignMonitor.tsx     # Real-time progress, log stream & export
│       ├── ColumnMapper.tsx        # Column selection (email & name)
│       └── EmailPersonalizer.tsx   # Template composer & live recipient preview
├── integration/
│   ├── MailerSection.tsx      # Drop-in wrapper component for CertMailer UI
│   └── mergePlan.md           # Step-by-step merge instructions upon approval
└── test/
    └── test-mailer.ts         # Unit tests (Template engine, CSV parser, Column detection)
```

---

## Ready for Approval & Merge
Once approved, merging into the main CertMailer app takes only two clean, non-disruptive steps:
1. Mount the router in [server/index.ts](file:///d:/github/CertMailer/server/index.ts):
   ```ts
   import mailerRoutes from '../mailerautomation/server/routes';
   app.use('/api/mailer', mailerRoutes);
   ```
2. Add the "Mailer" tab in [web/src/App.tsx](file:///d:/github/CertMailer/web/src/App.tsx):
   ```tsx
   import { MailerSection } from '../../mailerautomation/integration/MailerSection';
   // Add <MailerSection showToast={showToast} /> when activeTab === 'mailer'
   ```
