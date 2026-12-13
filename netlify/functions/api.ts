import serverless from 'serverless-http';
import { connectLambda } from '@netlify/blobs';
import app from '../../server/index';
import { initDb, runMigrations } from '../../server/db/connection';

const handler = serverless(app);

export const handlerWrapper = async (event: any, context: any) => {
  if (event && event.blobs) {
    connectLambda(event);
  }
  await initDb();
  await runMigrations();
  return handler(event, context);
};

export { handlerWrapper as handler };
