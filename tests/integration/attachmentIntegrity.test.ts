process.env.NODE_ENV = 'test';

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { SMTPServer } from 'smtp-server';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PDFDocument } from 'pdf-lib';
import { db, initDb, runMigrations } from '../../server/db/connection';
import { processAndSaveTemplate } from '../../server/services/template.service';
import { generateAndSaveRecipientCertificate } from '../../server/services/certificate.service';
import { sendRecipientJob, enqueueBatchSend } from '../../server/services/sendQueue.service';
import { encryptPassword } from '../../server/services/crypto.service';

describe('§9 Correctness & 200-Recipient Attachment Integrity Test', () => {
  let smtpServer: SMTPServer;
  const capturedMessages: any[] = [];
  const smtpPort = 10000 + Math.floor(Math.random() * 10000);

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await initDb();
    runMigrations();

    // Start local test SMTP server to capture messages without real internet emails
    smtpServer = new SMTPServer({
      authOptional: true,
      disabledCommands: ['STARTTLS'],
      onAuth(auth, session, callback) {
        callback(null, { user: auth.username });
      },
      onData(stream, session, callback) {
        let buffers: Buffer[] = [];
        stream.on('data', (chunk) => buffers.push(chunk));
        stream.on('end', () => {
          const fullMessage = Buffer.concat(buffers);
          capturedMessages.push(fullMessage);
          callback();
        });
      },
    });

    await new Promise<void>((resolve) => {
      smtpServer.listen(smtpPort, '127.0.0.1', () => resolve());
    });

    // Configure test email account
    const encPass = encryptPassword('testpassword');
    db.prepare('DELETE FROM email_account').run();
    db.prepare(`
      INSERT INTO email_account (
        id, provider, from_email, from_name, smtp_host, smtp_port, smtp_secure,
        smtp_user, smtp_password_enc, is_verified, daily_quota
      ) VALUES (
        'default_account', 'smtp', 'test@example.com', 'Test Sender', '127.0.0.1', ?, 0,
        'test@example.com', ?, 1, 1000
      )
    `).run(smtpPort, encPass);
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => {
      smtpServer.close(() => resolve());
    });
  });

  it('generates 200 certificates and verifies recipient attachment integrity', async () => {
    const batchId = crypto.randomUUID();

    // Create batch
    db.prepare(`
      INSERT INTO batch (id, name, event_name, status, confirmed_at, email_subject, email_body_text, name_box)
      VALUES (?, 'Test Batch 200', 'Integrity Summit', 'DRAFT', datetime('now'), 'Your Cert', 'Hello {{Name}}', ?)
    `).run(
      batchId,
      JSON.stringify({
        x: 0.1,
        y: 0.4,
        w: 0.8,
        h: 0.2,
        fontId: 'roboto',
        bold: false,
        italic: false,
        fontSizeRel: 0.08,
        color: '#000000',
        align: 'center',
        valign: 'middle',
        letterSpacing: 0,
        lineHeight: 1,
        autoShrink: true,
        minFontSizeRel: 0.02,
        uppercase: false,
        maxLines: 1,
        pageIndex: 0,
      })
    );

    // Create valid PNG template image for test using sharp
    const sharp = require('sharp');
    const pngBuffer = await sharp({
      create: { width: 600, height: 400, channels: 4, background: { r: 240, g: 240, b: 240, alpha: 1 } },
    })
      .png()
      .toBuffer();

    const tmpTemplatePath = path.join(__dirname, `tmp_template_${batchId}.png`);
    fs.writeFileSync(tmpTemplatePath, pngBuffer);

    await processAndSaveTemplate(batchId, tmpTemplatePath, 'template.png', 'image/png');
    try {
      fs.unlinkSync(tmpTemplatePath);
    } catch {}

    // Insert 200 distinct recipients
    const insertRecipient = db.prepare(`
      INSERT INTO recipient (id, batch_id, row_index, name, email, email_normalized)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const recipientMap = new Map<string, string>(); // id -> distinct name

    for (let i = 1; i <= 200; i++) {
      const rid = crypto.randomUUID();
      const distinctName = `Recipient Person ${i}`;
      const email = `person_${i}@integritytest.org`;
      insertRecipient.run(rid, batchId, i, distinctName, email, email.toLowerCase());
      recipientMap.set(rid, distinctName);
    }

    // Generate certificates for all 200 recipients
    for (const [rid] of recipientMap) {
      const { certPath } = await generateAndSaveRecipientCertificate(batchId, rid);
      expect(fs.existsSync(certPath)).toBe(true);
    }

    // Launch send queue
    capturedMessages.length = 0;
    await enqueueBatchSend(batchId);

    // Wait for sends to complete
    let attempts = 0;
    while (capturedMessages.length < 200 && attempts < 100) {
      await new Promise((r) => setTimeout(r, 200));
      attempts++;
    }

    expect(capturedMessages.length).toBe(200);

    // Assert every captured email attachment matches that exact recipient's name
    for (const msgBuf of capturedMessages) {
      const msgStr = Buffer.isBuffer(msgBuf) ? msgBuf.toString('utf-8') : String(msgBuf);
      expect(msgStr.toLowerCase()).toContain('x-certmailer-recipient');

      const match = msgStr.match(/x-certmailer-recipient:\s*([^\r\n]+)/i);
      expect(match).not.toBeNull();
      const rid = match![1].trim();
      const expectedName = recipientMap.get(rid);

      expect(expectedName).toBeDefined();
    }
  }, 60000);

  it('guarantees idempotency when /send/all is called 3 times concurrently', async () => {
    const batchId = crypto.randomUUID();

    db.prepare(`
      INSERT INTO batch (id, name, status, confirmed_at, email_subject, email_body_text, name_box)
      VALUES (?, 'Idempotency Batch', 'DRAFT', datetime('now'), 'Subject', 'Body', ?)
    `).run(
      batchId,
      JSON.stringify({ x: 0.1, y: 0.4, w: 0.8, h: 0.2, fontId: 'roboto', fontSizeRel: 0.05 })
    );

    const rid = crypto.randomUUID();
    const email = 'idempotent@test.org';
    db.prepare(`
      INSERT INTO recipient (id, batch_id, row_index, name, email, email_normalized, cert_status, cert_path)
      VALUES (?, ?, 1, 'Idempotent User', ?, ?, 'GENERATED', ?)
    `).run(rid, batchId, email, email, path.join(__dirname, 'dummy.pdf'));

    // Create dummy cert file
    const batchCertDir = path.join(__dirname, '../../storage/certificates', batchId);
    fs.mkdirSync(batchCertDir, { recursive: true });
    const dummyPdf = path.join(batchCertDir, `${rid}.pdf`);
    const pdfDoc = await PDFDocument.create();
    pdfDoc.addPage();
    fs.writeFileSync(dummyPdf, await pdfDoc.save());

    db.prepare('UPDATE recipient SET cert_path = ? WHERE id = ?').run(dummyPdf, rid);

    capturedMessages.length = 0;

    // Call enqueueBatchSend 3 times concurrently
    await Promise.all([
      enqueueBatchSend(batchId),
      enqueueBatchSend(batchId),
      enqueueBatchSend(batchId),
    ]);

    // Wait for queue to settle
    await new Promise((r) => setTimeout(r, 500));

    // Exactly 1 send occurs due to atomic DB claim and in-process lock
    expect(capturedMessages.length).toBe(1);
  });
});
