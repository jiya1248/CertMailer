# CertMailer

**CertMailer** is a production-grade, reusable **Certificate Generator & Automated Personalized Email Sender** built as a single Node.js + TypeScript process with React 18 + Vite and SQLite.

It is event-agnostic and designed to work repeatedly for any event, any certificate template, and any recipient spreadsheet.

---

## Key Features & Correctness Guarantees (§9)

1. **Single Node.js Process Architecture**: Express backend serves REST API routes `/api/*`, Server-Sent Events (SSE) progress streams, and static assets of the Vite frontend in production.
2. **Visual Name-Position Editor**: Draw, resize (8 handles), move, and style recipient name position manually on any PDF, PNG, or JPG certificate template with live font preview and server PDF render verification.
3. **Spreadsheet Ingestion & Validation**: Upload Excel (`.xlsx`, `.xls`) or CSV files with header auto-suggestions, row-level validation reports (`MISSING_NAME`, `INVALID_EMAIL`, `DUPLICATE_EMAIL`, `SUSPICIOUS_NAME`), and duplicate handling.
4. **Strict DB-Bound Attachment Protection**: PDF files are read directly from disk based on SQLite database records inside the sending worker—never passed via client request payloads or in-memory arrays.
5. **Atomic DB Claiming & Zero-Duplicate Guarantee**: Sends execute atomic `UPDATE recipient SET email_status = 'SENDING' WHERE email_status IN ('PENDING','FAILED')`. If row count is 0, the job skips silently. In-process queue deduplication via `Set<recipientId>` prevents duplicate enqueuing.
6. **Server Crash Recovery**: On boot, any recipient stuck in `SENDING` state for > 5 minutes is automatically reset to `PENDING`.
7. **Gmail App Password SMTP**: Secure sending via nodemailer using Gmail App Passwords with AES-256-GCM encryption at rest. Includes real probe email verification before enabling batch launch.
8. **10-Step Guided Stepper Workflow**:
   1. Template Upload
   2. Name Position Canvas Editor
   3. Recipients Ingestion
   4. Live PDF Preview
   5. Batch Certificate PDF Generation
   6. Email Subject & Body Composition with Variable Palette
   7. Operator Test Send & Safety Checklist
   8. Pre-flight Audit & Launch Review
   9. Real-Time SSE Batch Send Execution Monitor
   10. Delivery History Log & CSV Export Report

---

## Google Cloud Console & Gmail API Setup Guide

To use official **Google Gmail API OAuth 2.0** for sending emails from your ACSES Google account without storing passwords:

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a new project named **"CertMailer"**.
2. Navigate to **APIs & Services &rarr; Library**, search for **Gmail API**, and click **Enable**.
3. Go to **APIs & Services &rarr; OAuth consent screen**:
   - Choose **External** (or Internal for Workspace) and click **Create**.
   - Fill in App Name ("CertMailer"), User support email, and Developer contact information.
   - Under **Scopes**, click **Add or Remove Scopes** and add:
     - `https://www.googleapis.com/auth/gmail.send`
     - `https://www.googleapis.com/auth/userinfo.email`
     - `https://www.googleapis.com/auth/userinfo.profile`
   - Save and complete the consent setup. Add your ACSES email as a Test User if in Testing mode.
4. Go to **APIs & Services &rarr; Credentials** &rarr; **Create Credentials** &rarr; **OAuth client ID**:
   - Application type: **Web application**
   - Authorized redirect URIs: `http://localhost:4000/api/settings/google/callback`
   - Click **Create** and copy your **Client ID** and **Client Secret**.
5. Add these credentials to your `.env` file:
   ```env
   GOOGLE_CLIENT_ID=your_client_id_here.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your_client_secret_here
   GOOGLE_REDIRECT_URI=http://localhost:4000/api/settings/google/callback
   ```
6. Start CertMailer (`npm run dev`), log in as Admin, navigate to **Settings**, and click **Connect ACSES Gmail Account**.
7. Log in with your ACSES Google account and approve the Gmail sending permission.
8. CertMailer will confirm connection and display your connected account email address.
9. Click **Send Test Email** to dispatch a probe email with a PDF certificate and verify delivery.

---

## Quick Start (Local Development)

```bash
# 1. Clone repo
git clone <repo-url> && cd certmailer

# 2. Copy environment configuration
cp .env.example .env

# 3. Install dependencies
npm install

# 4. Download bundled Google TTF fonts
node scripts/fetch_fonts.js

# 5. Start single process development server
npm run dev
```

Open [http://localhost:4000](http://localhost:4000) in your browser to sign in:
- **Default Email**: `admin@example.com`
- **Default Password**: `AdminPassword123!` (or value set in `.env`)

---

## Environment Variables Reference

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Environment mode |
| `PORT` | `4000` | HTTP server port |
| `ADMIN_EMAIL` | `admin@example.com` | Initial admin login email |
| `ADMIN_PASSWORD` | `AdminPassword123!` | Initial admin password |
| `ADMIN_NAME` | `Administrator` | Initial admin display name |
| `JWT_SECRET` | long-secret-string | JWT signing secret |
| `ENCRYPTION_KEY` | 32-character-key | AES-256-GCM encryption key for SMTP app password |
| `DATA_DIR` | `./data` | Directory for SQLite database (`certmailer.db`) |
| `STORAGE_DIR` | `./storage` | Directory for templates, certificates, previews |
| `EMAIL_CONCURRENCY`| `2` | Number of concurrent SMTP sends |
| `DEFAULT_DAILY_QUOTA`| `450` | Maximum daily email sending cap |

---

## Running Tests

```bash
# Run Unit & Integration Tests (including 200-recipient attachment integrity test)
npm test

# Run Playwright End-to-End Browser Test
npm run test:e2e
```

---

## Application Backup & Persistence

All application state lives inside two directories:
- `data/certmailer.db` (SQLite database)
- `storage/` (templates, generated certificates, previews)

To back up the complete application state:
```bash
cp -r data storage backup/
```

---

## Optional Deployment (Docker)

```bash
# Build Docker image
docker build -t certmailer .

# Run container mounting persistent data & storage volumes
docker run -d \
  -p 4000:4000 \
  -v $(pwd)/data:/app/data \
  -v $(pwd)/storage:/app/storage \
  --name certmailer \
  certmailer
```
