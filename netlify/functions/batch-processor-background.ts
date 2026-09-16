import { initDb, runMigrations } from '../../server/db/connection';
import { processBatchChunk } from '../../server/services/sendQueue.service';

export const handler = async (event: any) => {
  try {
    await initDb();
    await runMigrations();

    const body = event.body ? JSON.parse(event.body) : {};
    const batchId = body.batchId || event.queryStringParameters?.batchId;

    if (!batchId) {
      return {
        statusCode: 400,
        body: JSON.stringify({ error: 'Missing batchId parameter' }),
      };
    }

    // Process chunk of 25 recipients
    const result = await processBatchChunk(batchId, 25);

    // If chunk completed but batch still has remaining recipients, self-invoke next chunk background function
    if (!result.done && result.status === 'SENDING' && process.env.URL) {
      try {
        await fetch(`${process.env.URL}/.netlify/functions/batch-processor-background`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batchId }),
        });
      } catch (err) {
        console.error('Failed to trigger next chunk background invocation:', err);
      }
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ success: true, ...result }),
    };
  } catch (err: any) {
    console.error('Background batch chunk error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
