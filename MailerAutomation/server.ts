import express from 'express';
import path from 'path';
import fs from 'fs';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mailerRoutes from './server/routes';

const app = express();
const PORT = Number(process.env.MAILER_PORT) || 5001;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(cookieParser());
app.use(cors({ origin: true, credentials: true }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'mailer-automation', timestamp: new Date().toISOString() });
});

// Mailer API
app.use('/api/mailer', mailerRoutes);

// Setup Vite dev middleware to serve the MailerAutomation frontend
import('vite')
  .then(({ createServer: createViteServer }) => {
    return createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
      root: __dirname,
      configFile: path.resolve(__dirname, 'vite.config.ts'),
    });
  })
  .then((vite) => {
    app.use(vite.middlewares);
    app.get('*', async (req, res, next) => {
      if (req.url.startsWith('/api')) return next();
      try {
        const indexHtml = path.resolve(__dirname, 'index.html');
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
  })
  .catch((err) => {
    console.error('Failed to initialize Vite middleware in MailerAutomation:', err);
  });

function startServer(port: number, maxTries = 10) {
  const server = app.listen(port);
  server.on('listening', () => {
    console.log(`\n======================================================`);
    console.log(`🚀 Mailer Automation is running at http://localhost:${port}`);
    console.log(`✉️ Bulk Mailer, Dynamic Personalization & Attachments`);
    console.log(`======================================================\n`);
  });
  server.on('error', (err: any) => {
    if (err.code === 'EADDRINUSE' && maxTries > 0) {
      console.log(`Port ${port} in use, trying ${port + 1}...`);
      startServer(port + 1, maxTries - 1);
    } else {
      console.error('Server error:', err);
    }
  });
}

startServer(PORT);
