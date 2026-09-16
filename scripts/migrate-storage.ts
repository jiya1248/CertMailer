import fs from 'fs';
import path from 'path';
import { storageDir } from '../server/config/env';
import { storageService } from '../server/services/storage.service';

async function migrateLocalStorageToR2() {
  if (!storageService.isCloudStorage()) {
    console.error('ERROR: Cloudflare R2 storage credentials (R2_BUCKET_NAME, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY) are not set in environment.');
    process.exit(1);
  }

  console.log(`Starting storage migration from local folder (${storageDir}) to Cloudflare R2...`);

  function getAllFiles(dirPath: string, arrayOfFiles: string[] = []): string[] {
    if (!fs.existsSync(dirPath)) return arrayOfFiles;
    const files = fs.readdirSync(dirPath);

    files.forEach((file) => {
      const fullPath = path.join(dirPath, file);
      if (fs.statSync(fullPath).isDirectory()) {
        arrayOfFiles = getAllFiles(fullPath, arrayOfFiles);
      } else {
        arrayOfFiles.push(fullPath);
      }
    });

    return arrayOfFiles;
  }

  const allLocalFiles = getAllFiles(storageDir);
  console.log(`Found ${allLocalFiles.length} files to migrate.`);

  let uploaded = 0;
  for (const filePath of allLocalFiles) {
    const relativeKey = path.relative(storageDir, filePath).replace(/\\/g, '/');
    const buffer = fs.readFileSync(filePath);
    
    let contentType = 'application/octet-stream';
    if (relativeKey.endsWith('.pdf')) contentType = 'application/pdf';
    if (relativeKey.endsWith('.png')) contentType = 'image/png';
    if (relativeKey.endsWith('.jpg') || relativeKey.endsWith('.jpeg')) contentType = 'image/jpeg';

    console.log(`Uploading [${uploaded + 1}/${allLocalFiles.length}] ${relativeKey}...`);
    await storageService.putObject(relativeKey, buffer, contentType);
    uploaded++;
  }

  console.log(`Storage migration to Cloudflare R2 completed successfully! (${uploaded} files uploaded).`);
}

migrateLocalStorageToR2().catch((err) => {
  console.error('Storage migration failed:', err);
  process.exit(1);
});
