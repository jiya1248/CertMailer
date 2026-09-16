# CertMailer

A web-based certificate generation and automated email delivery system designed to simplify the process of generating personalized certificates from a PDF template and sending them directly to recipients.

## Features

- Upload PDF certificate templates
- Select and position the recipient name directly on the certificate
- Import participant/recipient details from Excel
- Automatically generate personalized PDF certificates
- Preview certificate positioning before generation
- Send certificates automatically through SMTP
- Customizable email subject and email body
- Batch certificate generation and sending
- Track email sending status and execution history
- Retry failed email deliveries
- Prevent duplicate certificate sending during concurrent operations
- Secure administrator authentication
- Secure first-time administrator setup
- Encrypted storage of SMTP credentials
- Persistent storage for templates, certificates, previews, and database
- Responsive web-based admin dashboard

---

## Tech Stack

### Frontend
- React
- TypeScript
- Vite

### Backend
- Node.js
- Express
- TypeScript

### Database
- SQLite

### Authentication & Security
- JWT-based authentication
- bcrypt password hashing
- AES-256-GCM encryption for stored SMTP credentials

### Email
- SMTP

### Documents
- PDF certificate templates
- Excel participant/recipient data

---

## Requirements

- Node.js 20 LTS recommended
- npm
- Git

Node.js 18+ is supported.

---

# Local Development Setup

## 1. Clone the repository

```bash
git clone <YOUR_PRIVATE_REPOSITORY_URL>
cd Certificate
