import crypto from 'crypto';
import { google } from 'googleapis';
import { env } from '../config/env';
import { db } from '../db/connection';
import { encryptPassword, decryptPassword } from './crypto.service';
import { AppError } from '../lib/errors';

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
];

export function getOAuth2Client() {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new AppError(
      'GOOGLE_OAUTH_NOT_CONFIGURED',
      'Google Client ID and Client Secret are not configured in environment variables. Please add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to your .env file.',
      400
    );
  }

  return new google.auth.OAuth2(
    env.GOOGLE_CLIENT_ID,
    env.GOOGLE_CLIENT_SECRET,
    env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/api/settings/google/callback'
  );
}

export function generateGoogleAuthUrl(state?: string): string {
  const oauth2Client = getOAuth2Client();
  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent',
    state,
  });
}

export async function handleGoogleOAuthCallback(code: string, userId: string) {
  const oauth2Client = getOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);

  // Fetch user profile to get authorized email address
  const oauth2 = google.oauth2({ version: 'v2', auth: oauth2Client });
  const userInfo = await oauth2.userinfo.get();
  const email = userInfo.data.email;
  const name = userInfo.data.name || env.DEFAULT_FROM_NAME || 'CertMailer Team';

  if (!email) {
    throw new AppError('OAUTH_EMAIL_FETCH_FAILED', 'Failed to retrieve email address from Google Account profile.', 400);
  }

  const accessTokenEnc = tokens.access_token ? encryptPassword(tokens.access_token) : null;
  const refreshTokenEnc = tokens.refresh_token ? encryptPassword(tokens.refresh_token) : null;
  const tokenExpiry = tokens.expiry_date || Date.now() + 3600 * 1000;

  const existing = (await db.prepare('SELECT * FROM email_account WHERE user_id = ? LIMIT 1').get(userId)) as any;

  if (existing) {
    const finalRefreshTokenEnc = refreshTokenEnc || existing.refresh_token_enc;
    await db
      .prepare(
        `
      UPDATE email_account
      SET provider = 'gmail_oauth',
          from_email = ?,
          from_name = ?,
          google_email = ?,
          access_token_enc = ?,
          refresh_token_enc = ?,
          token_expiry = ?,
          is_verified = 1,
          last_verified_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `
      )
      .run(email, name, email, accessTokenEnc, finalRefreshTokenEnc, tokenExpiry, existing.id, userId);
  } else {
    const accountId = crypto.randomUUID();
    await db
      .prepare(
        `
      INSERT INTO email_account (
        id, user_id, provider, from_email, from_name, google_email,
        access_token_enc, refresh_token_enc, token_expiry,
        is_verified, last_verified_at, daily_quota
      ) VALUES (
        ?, ?, 'gmail_oauth', ?, ?, ?, ?, ?, ?, 1, datetime('now'), ?
      )
    `
      )
      .run(accountId, userId, email, name, email, accessTokenEnc, refreshTokenEnc, tokenExpiry, env.DEFAULT_DAILY_QUOTA);
  }

  return {
    email,
    name,
    message: `Google Gmail account (${email}) connected successfully!`,
  };
}

export async function getValidOAuth2Client(account: any) {
  if (!account || account.provider !== 'gmail_oauth') {
    throw new AppError(
      'EMAIL_ACCOUNT_NOT_CONNECTED',
      'Sender email account is not connected. Please connect Google Gmail in Settings.',
      400
    );
  }

  const oauth2Client = getOAuth2Client();
  const accessToken = account.access_token_enc ? decryptPassword(account.access_token_enc) : '';
  const refreshToken = account.refresh_token_enc ? decryptPassword(account.refresh_token_enc) : '';

  if (!refreshToken && !accessToken) {
    throw new AppError(
      'OAUTH_TOKENS_MISSING',
      'Google OAuth tokens are missing or invalid. Please reconnect your Google account in Settings.',
      400
    );
  }

  oauth2Client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
    expiry_date: account.token_expiry,
  });

  if (account.token_expiry && account.token_expiry < Date.now() + 60000 && refreshToken) {
    try {
      const { credentials } = await oauth2Client.refreshAccessToken();
      const newAccessTokenEnc = credentials.access_token
        ? encryptPassword(credentials.access_token)
        : account.access_token_enc;
      const newExpiry = credentials.expiry_date || Date.now() + 3600 * 1000;

      await db
        .prepare(
          `
        UPDATE email_account
        SET access_token_enc = ?, token_expiry = ?
        WHERE id = ?
      `
        )
        .run(newAccessTokenEnc, newExpiry, account.id);

      oauth2Client.setCredentials(credentials);
    } catch (err: any) {
      throw new AppError(
        'OAUTH_REFRESH_FAILED',
        `Failed to refresh Google OAuth token: ${err.message}. Please reconnect your Google account.`,
        401
      );
    }
  }

  return oauth2Client;
}
