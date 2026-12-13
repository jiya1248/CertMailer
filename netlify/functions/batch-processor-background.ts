import { connectLambda } from '@netlify/blobs';
import { initDb, runMigrations } from '../../server/db/connection';
import { processBatchChunk, processCertificateGenerationChunk } from '../../server/services/sendQueue.service';

export const handler = async (event: any) => {
  try {
    if (event && event.blobs) {
      connectLambda(event);
    }
    await initDb();
    await runMigrations();

    const body = event.body ? JSON.parse(event.body) : {};
    const batchId = body.batchId || event.queryStringParameters?.batchId;
    const mode = body.mode || 'send';

    if (!batchId) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Missing batchId parameter' }),
      };
    }

    const siteUrl = process.env.URL || process.env.DEPLOY_PRIME_URL;

    if (mode === 'generate') {
      const result = await processCertificateGenerationChunk(batchId, 25);

      if (!result.done && siteUrl) {
        try {
          await fetch(`${siteUrl}/.netlify/functions/batch-processor-background`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ batchId, mode: 'generate' }),
          });
        } catch (err) {
          console.error('Failed to trigger next certificate generation chunk:', err);
        }
      }

      return {
        statusCode: 200,
        body: JSON.stringify({ success: true, mode, ...result }),
      };
    }

    // Default: process email send chunk of 25 recipients
    const result = await processBatchChunk(batchId, 25);

    if (!result.done && result.status === 'SENDING' && siteUrl) {
      try {
        await fetch(`${siteUrl}/.netlify/functions/batch-processor-background`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batchId, mode: 'send' }),
        });
      } catch (err) {
        console.error('Failed to trigger next chunk background invocation:', err);
      }
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ success: true, mode, ...result }),
    };
  } catch (err: any) {
    console.error('Background batch chunk error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
