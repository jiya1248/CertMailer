import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { PDFDocument } from 'pdf-lib';

function getSharp(): typeof import('sharp') {
  const mod = require('sharp');
  return mod.default || mod;
}
import { db } from '../db/connection';
import { storageService } from './storage.service';
import { AppError } from '../lib/errors';

export interface TemplateRecord {
  id: string;
  batch_id: string;
  original_name: string;
  mime_type: string;
  storage_path: string;
  kind: 'PDF' | 'IMAGE';
  page_index: number;
  page_count: number;
  page_width_pt: number;
  page_height_pt: number;
  preview_path: string;
  preview_width_px: number;
  preview_height_px: number;
  checksum: string;
  created_at?: string;
}

export async function processAndSaveTemplate(
  batchId: string,
  filePathOrKey: string,
  originalName: string,
  mimeType: string,
  requestedPageIndex?: number
): Promise<TemplateRecord> {
  const fileBytes = path.isAbsolute(filePathOrKey) && fs.existsSync(filePathOrKey)
    ? fs.readFileSync(filePathOrKey)
    : await storageService.getObjectBuffer(filePathOrKey);

  const checksum = crypto.createHash('sha256').update(fileBytes).digest('hex');
  const ext = path.extname(originalName) || (mimeType.includes('pdf') ? '.pdf' : '.png');
  const templateId = crypto.randomUUID();
  const templateStorageKey = `templates/${batchId}_${templateId}${ext}`;
  const previewStorageKey = `previews/${batchId}_preview.png`;

  const storedTemplatePath = await storageService.putObject(templateStorageKey, fileBytes, mimeType);

  const isPdf = mimeType.includes('pdf') || ext.toLowerCase() === '.pdf';
  const kind: 'PDF' | 'IMAGE' = isPdf ? 'PDF' : 'IMAGE';
  let pageCount = 1;
  let pageWidthPt = 612; // default Letter
  let pageHeightPt = 792;
  let previewWidthPx = 1200;
  let previewHeightPx = 900;
  let pageIndex = requestedPageIndex || 0;
  let previewBuffer: Buffer;

  if (isPdf) {
    try {
      const pdfDoc = await PDFDocument.load(fileBytes);
      pageCount = pdfDoc.getPageCount();
      pageIndex = Math.max(0, Math.min(pageIndex, pageCount - 1));
      const selectedPage = pdfDoc.getPage(pageIndex);
      const { width, height } = selectedPage.getSize();
      const rotation = selectedPage.getRotation().angle;

      if (rotation === 90 || rotation === 270) {
        pageWidthPt = height;
        pageHeightPt = width;
      } else {
        pageWidthPt = width;
        pageHeightPt = height;
      }

      previewHeightPx = Math.round((previewWidthPx * pageHeightPt) / pageWidthPt);
      previewBuffer = await renderPdfPageToPngBuffer(fileBytes, pageIndex, previewWidthPx, previewHeightPx);
    } catch (err: any) {
      throw new AppError('TEMPLATE_INVALID', `Failed to parse PDF template: ${err.message}`, 400);
    }
  } else {
    try {
      const sharp = getSharp();
      const imageInfo = await sharp(fileBytes).metadata();
      const width = imageInfo.width || 1200;
      const height = imageInfo.height || 900;

      // Convert image px to PDF points (at 72 dpi standard)
      pageWidthPt = width * 0.75;
      pageHeightPt = height * 0.75;

      previewWidthPx = 1200;
      previewHeightPx = Math.round((1200 * height) / width);

      previewBuffer = await sharp(fileBytes)
        .resize(previewWidthPx, previewHeightPx, {
          fit: 'contain',
          background: { r: 255, g: 255, b: 255, alpha: 1 },
        })
        .png()
        .toBuffer();
    } catch (err: any) {
      throw new AppError('TEMPLATE_INVALID', `Failed to process image template: ${err.message}`, 400);
    }
  }

  const storedPreviewPath = await storageService.putObject(previewStorageKey, previewBuffer, 'image/png');

  // Remove existing template record for batch if any
  await db.prepare('DELETE FROM template WHERE batch_id = ?').run(batchId);

  const record: TemplateRecord = {
    id: templateId,
    batch_id: batchId,
    original_name: originalName,
    mime_type: mimeType,
    storage_path: storedTemplatePath,
    kind,
    page_index: pageIndex,
    page_count: pageCount,
    page_width_pt: pageWidthPt,
    page_height_pt: pageHeightPt,
    preview_path: storedPreviewPath,
    preview_width_px: previewWidthPx,
    preview_height_px: previewHeightPx,
    checksum,
  };

  await db
    .prepare(
      `
    INSERT INTO template (
      id, batch_id, original_name, mime_type, storage_path, kind,
      page_index, page_count, page_width_pt, page_height_pt,
      preview_path, preview_width_px, preview_height_px, checksum
    ) VALUES (
      @id, @batch_id, @original_name, @mime_type, @storage_path, @kind,
      @page_index, @page_count, @page_width_pt, @page_height_pt,
      @preview_path, @preview_width_px, @preview_height_px, @checksum
    )
  `
    )
    .run(record);

  await db.prepare("UPDATE batch SET template_id = ?, updated_at = datetime('now') WHERE id = ?").run(templateId, batchId);

  return record;
}

async function renderPdfPageToPngBuffer(
  pdfBuffer: Buffer,
  pageIndex: number,
  targetWidth: number,
  targetHeight: number
): Promise<Buffer> {
  try {
    const pdfjsLib = require('pdfjs-dist/legacy/build/pdf');
    const data = new Uint8Array(pdfBuffer);
    const loadingTask = pdfjsLib.getDocument({ data, disableFontFace: true });
    const pdfDocument = await loadingTask.promise;
    const page = await pdfDocument.getPage(pageIndex + 1);

    const viewport = page.getViewport({ scale: 2.0 });
    const canvasFactory = page.canvasFactory || new pdfjsLib.DOMCanvasFactory();
    const canvasAndContext = canvasFactory.create(viewport.width, viewport.height);

    const renderContext = {
      canvasContext: canvasAndContext.context,
      viewport: viewport,
      canvasFactory: canvasFactory,
    };

    await page.render(renderContext).promise;
    const imageBuffer = canvasAndContext.canvas.toBuffer('image/png');

    const sharp = getSharp();
    return await sharp(imageBuffer).resize(targetWidth, targetHeight).png().toBuffer();
  } catch (e) {
    const sharp = getSharp();
    const svg = `<svg width="${targetWidth}" height="${targetHeight}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#f8fafc"/>
      <rect x="20" y="20" width="${targetWidth - 40}" height="${targetHeight - 40}" fill="none" stroke="#cbd5e1" stroke-width="4" stroke-dasharray="8 8"/>
      <text x="50%" y="45%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="28" fill="#475569">PDF Certificate Template</text>
      <text x="50%" y="55%" dominant-baseline="middle" text-anchor="middle" font-family="sans-serif" font-size="18" fill="#94a3b8">Page ${pageIndex + 1} (${Math.round(targetWidth)}x${Math.round(targetHeight)} px)</text>
    </svg>`;
    return await sharp(Buffer.from(svg)).png().toBuffer();
  }
}
