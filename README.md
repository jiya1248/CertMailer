# CertMailer

**CertMailer** is multi-user **Certificate Generator, Bulk Mailer & Automated Email Dispatch Platform** built with Node.js, TypeScript, React 18, Vite, Tailwind CSS, SQLite, and PostgreSQL.

Designed to be event-agnostic and deployable anywhere (local Node.js, Docker, or Vercel Serverless), CertMailer works for workshops, hackathons, courses, conferences, and other events. Each registered user gets an isolated workspace with their own batches, templates, email credentials, campaigns, and analytics.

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

### 4. Multi-Tenant SaaS, Reliability & Security
- **User Isolation (`user_id` scoping):** Separate dashboards, certificate batches, email configurations, and mailer campaigns per user.
- **Full Auth Flow:** Sign Up, Sign In, Password Reset, Email Verification (when system SMTP is configured), and optional **Demo Visitor** mode with signup lock (`ALLOW_SIGNUP`).
- **Atomic Database Claiming:** Uses `UPDATE ... WHERE email_status IN ('PENDING', 'FAILED')` to prevent duplicate email processing.
- **Crash Recovery:** Automatically resets stalled `SENDING` jobs when the server restarts.
- **AES-256-GCM Encryption:** Encrypts SMTP App Passwords and Google OAuth tokens at rest.
- **JWT Authentication:** Uses HTTP-only cookies for session authentication.

---

## Tech Stack

| Category | Technologies |
|---|---|
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, `pdfjs-dist`, React Dropzone |
| **Backend** | Node.js (v20+), Express, TypeScript, Zod, Pino, Multer |
| **Real-time Communication** | Server-Sent Events (SSE) |
| **PDF & File Processing** | `pdf-lib`, `@pdf-lib/fontkit`, Sharp, SheetJS (`xlsx`), PapaParse, Archiver |
| **Email Services** | Google Gmail API (OAuth 2.0), Nodemailer (SMTP) |
| **Database** | PostgreSQL (`pg` / Neon / Vercel Postgres) or SQLite (`better-sqlite3` / `sql.js`) |
| **Storage** | Vercel Blob (`@vercel/blob`), Cloudflare R2 (`@aws-sdk/client-s3`), Netlify Blobs, or local disk |
| **Testing** | Vitest, Supertest, Playwright |
| **DevOps** | Vercel Serverless, Docker |

---

## Prerequisites

Before installing CertMailer, download and install:
- **[Node.js v20 or higher](https://nodejs.org/)** – Includes `npm`.
- **[Git](https://git-scm.com/)** – Required to clone the repository.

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

Open the `.env` file and configure the security secrets before starting the application:
- `JWT_SECRET` (32+ random characters)
- `ENCRYPTION_KEY` (32 random characters)
- *(Optional)* `ALLOW_SIGNUP`, `DEMO_*`, or `SEED_DEFAULT_ADMIN=true`

See the **Account, Signup & Demo Mode** section for details.

> **Important:** Default placeholder values in `.env.example` are only for local development. Always generate unique secrets before deploying to production.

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

## Account, Signup & Demo Mode

CertMailer supports **independent multi-user accounts** as well as a **protected demo/single-owner mode**:

### 1. Multi-User Sign Up (Default Locally)
- Locally (`ALLOW_SIGNUP=true` by default), anyone can click **Create an account** on the Login screen to register their own isolated workspace.
- Each user starts with an empty dashboard (`0` batches, `0` campaigns, `0` recipients) and their own encrypted email settings.
- If `SYSTEM_SMTP_USER` and `SYSTEM_SMTP_PASS` are configured, verification links and password-reset emails are sent via SMTP automatically.

### 2. Protected Demo Mode (Default on Vercel)
- When deployed on Vercel, `ALLOW_SIGNUP` defaults to `false` (unless explicitly set to `true` in environment variables) so public visitors cannot register new accounts and fill up cloud storage.
- Existing accounts in Postgres can still sign in normally with their email and password.
- When `DEMO_LOGIN_ENABLED=true` (the default), a synthetic **Demo Visitor** account (`demo@certmailer.app` / `DemoVisitor123!`, or customized via `DEMO_EMAIL` / `DEMO_PASSWORD`) is prefilled on the Login page so visitors can explore an isolated demo workspace with one tap, without seeing any real user's data.

### 3. Optional Admin Account Seeding
If you want an initial admin account seeded automatically when the `users` table is empty, set `SEED_DEFAULT_ADMIN=true` alongside `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` in `.env`.

> **Note:** Deleting local `data/certmailer.db` resets local SQLite database state (users, email configurations, batches, recipients, and delivery history). Back up any data you need before deleting it.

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

> **For Self-Hosted & Custom Deployments:** Google OAuth credentials (`GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`) are **not** bundled in this repository. Each deployment must configure its own Google Cloud OAuth app (or use **Option A: Gmail App Password SMTP** above, which works immediately without Google Cloud).

#### Step 1: Create a Google Cloud Project
Visit the **[Google Cloud Console](https://console.cloud.google.com/)** and create a new project, for example, `CertMailer`.

#### Step 2: Enable Gmail API
1. Navigate to **APIs & Services → Library**.
2. Search for **Gmail API**.
3. Open it and click **Enable**.

#### Step 3: Configure OAuth Consent Screen
1. Navigate to **Google Auth Platform → Audience / OAuth consent screen**.
2. Select **Internal** for Google Workspace organizations, or **External** for personal `@gmail.com` accounts.
3. Choose access visibility:
   - **Testing mode (recommended for personal/team use):** Add every sender Gmail address under **Test users** (up to 100 users). Only listed Test users can authorize.
   - **In Production (for public SaaS):** Click **Publish App**. Because `gmail.send` is a restricted Google scope, external users will see Google's *"Google hasn't verified this app"* screen (**Advanced → Continue**) until you complete Google's app verification review.
4. Add the following OAuth scopes under **Data Access**:
   - `https://www.googleapis.com/auth/gmail.send`
   - `https://www.googleapis.com/auth/userinfo.email`
   - `https://www.googleapis.com/auth/userinfo.profile`

#### Step 4: Create OAuth Credentials
1. Navigate to **Clients / Credentials**.
2. Create a new **OAuth Client ID**.
3. Select **Web application** as the application type.
4. Under **Authorized redirect URIs** *(not "Authorized JavaScript origins")*, add:
   - Local development:
     ```text
     http://localhost:4000/api/settings/google/callback
     ```
   - Vercel / Production deployment (add if deploying online):
     ```text
     https://your-app.vercel.app/api/settings/google/callback
     ```
   *(If you add Authorized JavaScript origins, only put the origin without any path, e.g. `http://localhost:4000` or `https://your-app.vercel.app`.)*

#### Step 5: Configure Environment Variables
Add your real generated credentials to `.env` (locally) or **Vercel → Settings → Environment Variables** (and redeploy):
```env
GOOGLE_CLIENT_ID=your_real_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_real_client_secret
# Local: http://localhost:4000/api/settings/google/callback
# Production: https://your-app.vercel.app/api/settings/google/callback
GOOGLE_REDIRECT_URI=http://localhost:4000/api/settings/google/callback
```
> **Important:** Replace the `.env.example` placeholder values with real credentials from Google Cloud Console — leaving placeholder strings causes Google to return `Error 401: invalid_client`.

#### Step 6: Connect Your Google Account
1. Start or restart the application (`npm run dev` locally, or **Redeploy** on Vercel after updating env vars).
2. Sign in to your CertMailer account and open **Settings → Google Gmail API**.
3. Click **Connect Google Account** and authorize your sender email.

Your Gmail API integration is now ready!

#### Common Google OAuth Errors
- **`Error 401: invalid_client` ("The OAuth client was not found"):** `GOOGLE_CLIENT_ID` is still a placeholder, missing, has leading/trailing spaces, or belongs to a deleted OAuth client.
- **`Error 403: access_denied`:** Your OAuth consent screen is in **Testing** mode and the email you're signing in with hasn't been added under **Audience → Test users**.
- **`redirect_uri_mismatch`:** The **Authorized redirect URI** in Google Cloud Console does not exactly match `GOOGLE_REDIRECT_URI` (check `http` vs `https` and trailing slashes).

---

## Environment Variables Reference

The following environment variables are used to configure CertMailer:

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Application environment: `development`, `production`, or `test`. |
| `PORT` | `4000` | HTTP server port. |
| `JWT_SECRET` | `certmailer_jwt_secret...` | Secret used for signing JWT authentication cookies. Use 32+ random characters in production. |
| `ENCRYPTION_KEY` | `1234567890123456...` | 32-character AES-256-GCM encryption key for stored passwords and tokens. |
| `ALLOW_SIGNUP` | `true` locally / `false` on Vercel | Controls public account registration (`true` or `false`). |
| `DEMO_LOGIN_ENABLED` | `true` | Enables isolated Demo Visitor credentials prefill on the Login page. |
| `DEMO_EMAIL` | `demo@certmailer.app` | Dummy email for the isolated Demo Visitor account. |
| `DEMO_PASSWORD` | `DemoVisitor123!` | Dummy password for the isolated Demo Visitor account. |
| `DEMO_NAME` | `Demo Visitor` | Display name for the Demo Visitor account. |
| `SEED_DEFAULT_ADMIN` | *(unset)* | Set to `true` to seed an initial admin user on an empty database using `ADMIN_*`. |
| `ADMIN_EMAIL` | `admin@example.com` | Initial admin login email (when `SEED_DEFAULT_ADMIN=true`). |
| `ADMIN_PASSWORD` | `AdminPassword123!` | Initial admin password (minimum 8 characters). |
| `ADMIN_NAME` | `Administrator` | Initial administrator display name. |
| `POSTGRES_URL` / `DATABASE_URL` | *(empty)* | PostgreSQL connection string (used automatically instead of SQLite when set). |
| `BLOB_READ_WRITE_TOKEN` | *(empty)* | Vercel Blob token for cloud template/certificate storage. |
| `DATA_DIR` | `./data` | Directory used for the local SQLite database. |
| `STORAGE_DIR` | `./storage` | Directory for local uploaded templates, generated certificates, previews, and attachments. |
| `MAX_TEMPLATE_MB` | `25` | Maximum certificate template upload size in MB. |
| `MAX_SPREADSHEET_MB` | `10` | Maximum recipient spreadsheet upload size in MB. |
| `APP_URL` | *(empty)* | Public base URL (e.g. `https://your-app.vercel.app`) for verification & password-reset links. |
| `SYSTEM_SMTP_HOST` / `_PORT` / `_USER` / `_PASS` | *(empty)* | Optional SMTP credentials for sending signup verification and password-reset emails. |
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

## Deployment (Vercel & Docker)

### Vercel Deployment (PostgreSQL + Vercel Blob)
CertMailer includes [`vercel.json`](./vercel.json) and a CommonJS serverless entrypoint at [`api/index.js`](./api/index.js):

1. Import the repository into **Vercel** (root directory `./`, build command `npm run build`, output directory `dist/web`).
2. Connect **PostgreSQL** (e.g., Neon Postgres via Vercel Integrations/Storage) so `POSTGRES_URL` / `DATABASE_URL` is injected.
3. Connect **Vercel Blob** so `BLOB_READ_WRITE_TOKEN` is injected for persistent templates and generated PDFs.
4. Add `NODE_ENV=production`, `JWT_SECRET` (32+ chars), `ENCRYPTION_KEY` (32 chars), and `APP_URL=https://your-app.vercel.app` in **Environment Variables**.
   - Set `ALLOW_SIGNUP=true` if you want open multi-user registration, or leave it unset (`false` on Vercel) for protected Demo Visitor mode.
5. Redeploy and verify `https://your-app.vercel.app/api/health` returns `"status": "ok"`, `"dbReady": true`, and `"dbMode": "postgres"`.

### Local Persistence & Docker Deployment
Locally, CertMailer stores application data in two Git-ignored directories:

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
