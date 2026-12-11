# CertMailer

**CertMailer** is an open-source, self-hosted **Certificate Generator, Bulk Mailer & Automated Email Dispatch Platform** built with Node.js, TypeScript, React 18, Vite, Tailwind CSS, and SQLite.

Designed to be completely event-agnostic, CertMailer can be forked, customized, and reused for workshops, hackathons, courses, conferences, and other events. It combines certificate generation, personalized bulk email campaigns, automated dispatch, and delivery analytics into one platform.

---

## Features

### 1. Certificate Generation Workflow
A guided 10-step workflow for generating and distributing certificates:
1. **Template Upload:** Upload certificate templates in PDF, PNG, or JPG format.
2. **Visual Editor:** Drag-and-drop name positioning and font styling with live PDF verification.
3. **Recipient Import:** Upload Excel (`.xlsx`, `.xls`) or CSV files with automatic column mapping and email typo cleanup.
4. **Live Preview:** Preview generated certificates for individual recipients.
5. **Batch Generation:** Generate certificate PDFs in bulk with bundled Google TTF fonts.
6. **Email Composer:** Customize email subjects and bodies using dynamic variables such as `{{name}}`, `{{first_name}}`, `{{email}}`, and custom columns.
7. **Test Sending:** Send test emails and complete a safety checklist before launching.
8. **Pre-flight Audit:** Review campaign settings before starting the dispatch process.
9. **Real-time Monitoring:** Track batch email progress through Server-Sent Events (SSE).
10. **Delivery Reports:** Access delivery history, download ZIP archives, and export CSV reports.

### 2. Automated Bulk Mailer
The `MailerAutomation` module allows users to:
- Send personalized bulk email campaigns.
- Attach files in PDF, DOCX, image, ZIP, and other supported formats.
- Configure sender accounts.
- Automate email dispatch.

### 3. Combined Analytics Dashboard
Track certificate batches and email campaigns together through a unified dashboard.

### 4. Reliability & Security
- **Atomic Database Claiming:** Uses `UPDATE ... WHERE email_status IN ('PENDING', 'FAILED')` to prevent duplicate email processing.
- **Crash Recovery:** Automatically resets stalled `SENDING` jobs when the server restarts.
- **AES-256-GCM Encryption:** Encrypts SMTP App Passwords and Google OAuth tokens at rest.
- **JWT Authentication:** Uses HTTP-only cookies for authentication.

---

## Tech Stack

| Category | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, `pdfjs-dist`, React Dropzone |
| **Backend** | Node.js (v20+), Express, TypeScript, Zod, Pino, Multer |
| **Real-time Communication** | Server-Sent Events (SSE) |
| **PDF & File Processing** | `pdf-lib`, `@pdf-lib/fontkit`, Sharp, SheetJS (`xlsx`), PapaParse, Archiver |
| **Email Services** | Google Gmail API (OAuth 2.0), Nodemailer (SMTP) |
| **Database** | SQLite (`better-sqlite3` / `sql.js`) |
| **Storage** | Local disk or Cloudflare R2 (`@aws-sdk/client-s3`) |
| **Testing** | Vitest, Supertest, Playwright |
| **DevOps** | Docker |

---

## Prerequisites

Before installing CertMailer, download and install:
- **[Node.js v20 or higher](https://nodejs.org/)** – Includes `npm`.
- **[Git](https://git-scm.com/)** – Required to clone or fork the repository.

---

## Quick Start

Follow these steps to run CertMailer locally.

### Step 1: Clone the Repository
```bash
git clone https://github.com/jiya1248/CertMailer.git
cd CertMailer
```

### Step 2: Configure Environment Variables
Create a `.env` file by copying the provided `.env.example`.

**macOS / Linux:**
```bash
cp .env.example .env
```

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

Open the `.env` file and configure the following values before starting the application:
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD`
- `JWT_SECRET`
- `ENCRYPTION_KEY`

See the **Account & Login Credentials** section for details.

> **Important:** The default values are provided for local setup examples. Change the default credentials and generate secure secrets before using the application in any exposed or production environment.

### Step 3: Install Dependencies
```bash
npm install
```

**Optional: Download Fonts**  
Default fonts are already included in `server/assets/fonts/`. If any fonts are missing, you can fetch them using:
```bash
node scripts/fetch_fonts.js
```

### Step 4: Start the Application
```bash
npm run dev
```

Open your browser and visit:  
**[http://localhost:4000](http://localhost:4000)**

---

## Account & Login Credentials

CertMailer follows a **single-admin account model**. There is **no public Sign Up page**.

### How the Admin Account Is Created
During the first application startup, the server checks the SQLite `users` table (`data/certmailer.db`). If no user exists, CertMailer automatically creates an administrator account using the values configured in your `.env` file:

| Setting | Default (`.env.example`) |
|---|---|
| `ADMIN_EMAIL` | `admin@example.com` |
| `ADMIN_PASSWORD` | `AdminPassword123!` |
| `ADMIN_NAME` | `Administrator` |

### How to Set Your Own Login Credentials

**Before the first run:**
1. Open your `.env` file.
2. Update `ADMIN_EMAIL`.
3. Set your preferred `ADMIN_PASSWORD` (minimum 8 characters).
4. Update `ADMIN_NAME`.
5. Start the application using `npm run dev`.

**If you have already started the application with default credentials:**
1. Stop the server using `Ctrl + C`.
2. Update `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`.
3. Delete `data/certmailer.db` to reset the local database state.
4. Restart the application using `npm run dev`.

> **Warning:** Deleting `data/certmailer.db` resets local database state, including admin information, email configuration, batches, recipients, and delivery history. Back up any data you need before deleting it.

---

## Connecting an Email Account

After logging in, navigate to **Settings** (`http://localhost:4000/?tab=settings`). CertMailer supports two email-sending methods.

### Option A: Gmail App Password (SMTP) — *Fastest Setup*
This method does not require creating a Google Cloud project.
1. Enable **[2-Step Verification](https://myaccount.google.com/signinoptions/two-step-verification)** on your Google account.
2. Generate a 16-character **[Google App Password](https://myaccount.google.com/apppasswords)**.
3. Open CertMailer and navigate to **Settings → Custom SMTP Password**.
4. Enter the following details:
   - **From Sender Email**
   - **From Display Name**
   - **SMTP Username** (your Gmail address)
   - **Gmail 16-Character App Password**
5. Click **Save & Verify Account**.
6. Click **Send Test Email** to verify the configuration.

### Option B: Google Gmail API (OAuth 2.0)
Recommended for passwordless Gmail sending. Supports both personal `@gmail.com` and Google Workspace accounts.

#### Step 1: Create a Google Cloud Project
Visit the **[Google Cloud Console](https://console.cloud.google.com/)** and create a new project, for example, `CertMailer`.

#### Step 2: Enable Gmail API
1. Navigate to **APIs & Services → Library**.
2. Search for **Gmail API**.
3. Open it and click **Enable**.

#### Step 3: Configure OAuth Consent Screen
1. Navigate to **Google Auth Platform → Audience / OAuth consent screen**.
2. Select **Internal** for Google Workspace organizations, or **External** for personal Gmail accounts.
3. If External authentication is in Testing mode, add your sender email under **Test users**.
4. Add the following OAuth scopes:
   - `https://www.googleapis.com/auth/gmail.send`
   - `https://www.googleapis.com/auth/userinfo.email`
   - `https://www.googleapis.com/auth/userinfo.profile`

#### Step 4: Create OAuth Credentials
1. Navigate to **Clients / Credentials**.
2. Create a new **OAuth Client ID**.
3. Select **Web application** as the application type.
4. Add the following **Authorized Redirect URI**:
   ```text
   http://localhost:4000/api/settings/google/callback
   ```

#### Step 5: Configure Environment Variables
Add the generated credentials to your `.env` file:
```env
GOOGLE_CLIENT_ID=your_client_id_here.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_client_secret_here
GOOGLE_REDIRECT_URI=http://localhost:4000/api/settings/google/callback
```

#### Step 6: Connect Your Google Account
1. Restart the application:
   ```bash
   npm run dev
   ```
2. Open CertMailer and navigate to **Settings → Google Gmail API**.
3. Click **Connect Google Account**.
4. Authorize the sender email account.

Your Gmail API integration is now ready.

---

## Environment Variables Reference

The following environment variables are used to configure CertMailer:

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Application environment: `development`, `production`, or `test`. |
| `PORT` | `4000` | HTTP server port. |
| `ADMIN_EMAIL` | `admin@example.com` | Initial admin login email, seeded on first run. |
| `ADMIN_PASSWORD` | `AdminPassword123!` | Initial admin password (minimum 8 characters). |
| `ADMIN_NAME` | `Administrator` | Initial administrator display name. |
| `JWT_SECRET` | `supersecretjwtkey...` | Secret used for signing JWT authentication cookies. Use 32+ random characters in production. |
| `ENCRYPTION_KEY` | `1234567890123456...` | 32-character AES-256-GCM encryption key for stored passwords and tokens. |
| `DATA_DIR` | `./data` | Directory used for the SQLite database. |
| `STORAGE_DIR` | `./storage` | Directory for uploaded templates, generated certificates, previews, and attachments. |
| `MAX_TEMPLATE_MB` | `25` | Maximum certificate template upload size in MB. |
| `MAX_SPREADSHEET_MB` | `10` | Maximum recipient spreadsheet upload size in MB. |
| `GOOGLE_CLIENT_ID` | *(empty)* | Google OAuth 2.0 Client ID (optional when using SMTP). |
| `GOOGLE_CLIENT_SECRET` | *(empty)* | Google OAuth 2.0 Client Secret (optional when using SMTP). |
| `GOOGLE_REDIRECT_URI` | `http://localhost:4000/api/settings/google/callback` | Google OAuth callback URL. |
| `EMAIL_CONCURRENCY` | `2` | Number of concurrent email sends. |
| `DEFAULT_DAILY_QUOTA` | `450` | Daily email sending limit. |
| `DEFAULT_FROM_NAME` | `CertMailer Team` | Default sender display name. |

> **Security Note:** Never commit your actual `.env` file, OAuth client secrets, JWT secrets, encryption keys, or SMTP App Passwords to a public repository.

---

## Running Tests

CertMailer includes unit, integration, and end-to-end tests.

**Run All Tests:**
```bash
npm test
```

**Run Unit Tests Only:**
```bash
npx vitest run tests/unit/
```

**Run Playwright End-to-End Tests:**
```bash
npm run test:e2e
```

---

## Backup, Persistence & Docker Deployment

CertMailer stores application data in two Git-ignored directories:

| Directory | Purpose |
|---|---|
| `data/certmailer.db` | SQLite database containing admin users, email configuration, batches, recipients, and delivery logs. |
| `storage/` | Uploaded templates, generated certificate PDFs, previews, and campaign attachments. |

> **Important:** Back up both directories regularly to avoid losing application data.

### Docker Deployment
CertMailer requires persistent disk storage for `data/` and `storage/`. Suitable deployment environments include:
- Railway with persistent storage
- Render Starter with persistent disk
- Fly.io with volumes
- VPS with persistent disk storage

**Build the Docker Image:**
```bash
docker build -t certmailer .
```

**Run the Container:**
```bash
docker run -d \
  -p 4000:4000 \
  --env-file .env \
  -v $(pwd)/data:/app/data \
  -v $(pwd)/storage:/app/storage \
  --name certmailer \
  certmailer
```

The mounted volumes ensure that database and application files persist outside the container.

### Google OAuth Configuration for Production
When deploying CertMailer to a public HTTPS domain, update the `GOOGLE_REDIRECT_URI` in your `.env` file and Google Cloud Console using the following format:
```text
https://your-domain.com/api/settings/google/callback
```
Make sure the redirect URI configured in Google Cloud Console exactly matches the URI configured in your application.

---

## Project Philosophy

CertMailer is designed to make certificate generation and bulk email distribution easier for event organizers, educational institutions, developers, and communities. Its event-agnostic architecture makes it reusable across different events and organizations without requiring event-specific modifications.

**Build once. Customize anywhere. Certify and communicate at scale.**

*Developed with ❤️ for organizers, educators, and developer communities.*
