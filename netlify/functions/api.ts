import serverless from 'serverless-http';
import app from '../../server/index';
import { initDb, runMigrations } from '../../server/db/connection';

let dbInitialized = false;

const handler = serverless(app);

export const handlerWrapper = async (event: any, context: any) => {
  if (!dbInitialized) {
    await initDb();
    await runMigrations();
    dbInitialized = true;
  }
  return handler(event, context);
};

export { handlerWrapper as handler };
