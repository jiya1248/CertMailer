import express from 'express';
import path from 'path';
import fs from 'fs';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import pinoHttp from 'pino-http';
import pino from 'pino';

import { env } from './config/env';
import { initDb, runMigrations } from './db/connection';
import { errorHandler } from './middleware/errorHandler';

import authRoutes from './routes/auth.routes';
import batchRoutes from './routes/batch.routes';
import templateRoutes from './routes/template.routes';
import recipientsRoutes from './routes/recipients.routes';
import certificatesRoutes from './routes/certificates.routes';
import emailRoutes from './routes/email.routes';
import sendRoutes from './routes/send.routes';
import settingsRoutes from './routes/settings.routes';
import dashboardRoutes from './routes/dashboard.routes';
import mailerRoutes from '../MailerAutomation/server/routes';

const logger = pino({
  level: env.LOG_LEVEL,
  redact: ['password', 'smtp_password_enc', 'authorization', 'cookie', 'smtpPassword'],
});

const app = express();

// Async bootstrap
let bootstrapPromise: Promise<void> | null = null;
async function ensureBootstrapped() {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      await initDb();
      await runMigrations();
    })().catch((err) => {
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}
ensureBootstrapped().catch(console.error);

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

app.use(
  pinoHttp({
    logger,
    autoLogging: {
      ignore: (req) => req.url?.includes('/health') || req.url?.includes('/send/progress') || false,
    },
  })
);

// Ensure DB & migrations complete before any API request executes
app.use('/api', async (req, res, next) => {
  try {
    await ensureBootstrapped();
    next();
  } catch (err) {
    next(err);
  }
});

// Health check
app.get('/api/health', (req, res) => {
  return res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/batches', batchRoutes);
app.use('/api', templateRoutes);
app.use('/api', recipientsRoutes);
app.use('/api', certificatesRoutes);
app.use('/api', emailRoutes);
app.use('/api', sendRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/mailer', mailerRoutes);

// Serve Vite frontend (static dist/web in production, or live Vite dev server in development)
const frontendDist = path.resolve(__dirname, '../dist/web');
// When running inside a Netlify Function (AWS Lambda), static assets are served by the CDN
// and the HTTP server is handled by serverless-http, so skip Vite and app.listen().
const isServerless = Boolean(
  process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT || process.env.NETLIFY_DEV
);
if (isServerless) {
  // Nothing to do: the Netlify CDN serves the built frontend from dist/web.
} else if (env.NODE_ENV === 'production' && fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res, next) => {
    if (req.url.startsWith('/api')) {
      return next();
    }
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
} else {
  // Setup Vite dev middleware dynamically in dev mode if dist/web does not exist
  // Use a non-literal specifier so bundlers (e.g. esbuild for Netlify Functions) don't try to
  // bundle Vite and its optional peer dependencies such as lightningcss.
  const viteModule = 'vite';
  (import(viteModule) as Promise<typeof import('vite')>).then(({ createServer: createViteServer }) => {
    createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
      root: path.resolve(__dirname, '../web'),
    }).then((vite) => {
      app.use(vite.middlewares);
      app.get('*', async (req, res, next) => {
        if (req.url.startsWith('/api')) return next();
        try {
          const indexHtml = path.resolve(__dirname, '../web/index.html');
          if (fs.existsSync(indexHtml)) {
            let template = fs.readFileSync(indexHtml, 'utf-8');
            template = await vite.transformIndexHtml(req.url, template);
            return res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
          }
          next();
        } catch (e) {
          vite.ssrFixStacktrace(e as Error);
          next(e);
        }
      });
    });
  }).catch((err) => {
    logger.error('Failed to load Vite dev middleware', err);
  });
}

// Error Handler
app.use(errorHandler);

function startServer(port: number, maxTries = 20): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = app.listen(port);

    server.on('listening', () => {
      const address = server.address();
      const actualPort = typeof address === 'object' && address ? address.port : port;
      console.log(`CertMailer server running at http://localhost:${actualPort}`);
      resolve(actualPort);
    });

    server.on('error', (err: any) => {
      if (err.code === 'EADDRINUSE' && maxTries > 0) {
        console.warn(`Port ${port} is in use, trying port ${port + 1}...`);
        startServer(port + 1, maxTries - 1).then(resolve).catch(reject);
      } else {
        reject(err);
      }
    });
  });
}

if (process.env.NODE_ENV !== 'test' && !isServerless) {
  startServer(env.PORT).catch((err) => {
    logger.error('Failed to start server:', err);
    process.exit(1);
  });
}

export default app;
