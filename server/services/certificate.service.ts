import fs from 'fs';
import path from 'path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';

function getSharp(): typeof import('sharp') {
  const mod = require('sharp');
  return mod.default || mod;
}
import { db } from '../db/connection';
import { storageService } from './storage.service';
import { sanitizeFilename } from '../lib/sanitizeFilename';
import { AppError } from '../lib/errors';

export interface NameBoxConfig {
  x: number;
  y: number;
  w: number;
  h: number;
  fontId: string;
  bold: boolean;
  italic: boolean;
  fontSizeRel: number;
  color: string;
  align: 'left' | 'center' | 'right';
  valign: 'top' | 'middle' | 'bottom';
  letterSpacing: number;
  lineHeight: number;
  autoShrink: boolean;
  minFontSizeRel: number;
  uppercase: boolean;
  maxLines: number;
  pageIndex: number;
}

const fontMap: Record<string, string> = {
  roboto: 'Roboto-Regular.ttf',
  'open-sans': 'OpenSans-Regular.ttf',
  montserrat: 'Montserrat-Regular.ttf',
  'playfair-display': 'PlayfairDisplay-Regular.ttf',
  'great-vibes': 'GreatVibes-Regular.ttf',
  lato: 'Lato-Regular.ttf',
  'eb-garamond': 'EBGaramond-Regular.ttf',
  cinzel: 'Cinzel-Regular.ttf',
};

export function getFontFilePath(fontId: string): string {
  const fontFileName = fontMap[fontId] || fontMap['roboto'] || 'Roboto-Regular.ttf';
  const primary = path.join(__dirname, '../assets/fonts', fontFileName);
  if (fs.existsSync(primary)) return primary;
  // Fallback for bundled serverless paths
  const cwdPath = path.resolve(process.cwd(), 'server/assets/fonts', fontFileName);
  return fs.existsSync(cwdPath) ? cwdPath : primary;
}

function hexToRgb(hex: string) {
  let clean = hex.replace('#', '');
  if (clean.length === 3) {
    clean = clean
      .split('')
      .map((c) => c + c)
      .join('');
  }
  const num = parseInt(clean, 16) || 0;
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

export async function generateSingleCertificatePdf(
  batchId: string,
  recipientName: string,
  nameBox: NameBoxConfig
): Promise<Uint8Array> {
  const templateRow = (await db.prepare('SELECT * FROM template WHERE batch_id = ?').get(batchId)) as any;
  if (!templateRow) {
    throw new AppError('TEMPLATE_INVALID', 'No template found for this batch', 400);
  }

  const templateBytes = await storageService.getObjectBuffer(templateRow.storage_path);
  let pdfDoc: PDFDocument;
  let page: any;

  if (templateRow.kind === 'PDF') {
    pdfDoc = await PDFDocument.load(templateBytes);
    const pIndex = Math.min(nameBox.pageIndex || 0, pdfDoc.getPageCount() - 1);
    page = pdfDoc.getPage(pIndex);
  } else {
    pdfDoc = await PDFDocument.create();
    page = pdfDoc.addPage([templateRow.page_width_pt, templateRow.page_height_pt]);
    const isPng = templateRow.mime_type.includes('png');
    const embeddedImg = isPng ? await pdfDoc.embedPng(templateBytes) : await pdfDoc.embedJpg(templateBytes);
    page.drawImage(embeddedImg, {
      x: 0,
      y: 0,
      width: templateRow.page_width_pt,
      height: templateRow.page_height_pt,
    });
  }

  pdfDoc.registerFontkit(fontkit);

  const fontPath = getFontFilePath(nameBox.fontId);
  let font: any;
  if (fs.existsSync(fontPath)) {
    const fontBytes = fs.readFileSync(fontPath);
    font = await pdfDoc.embedFont(fontBytes, { subset: true });
  } else {
    const fallbackPath = getFontFilePath('roboto');
    font = await pdfDoc.embedFont(fs.readFileSync(fallbackPath));
  }

  const pageWidthPt = page.getWidth();
  const pageHeightPt = page.getHeight();

  const boxLeft = nameBox.x * pageWidthPt;
  const boxTopY = nameBox.y * pageHeightPt;
  const boxW = nameBox.w * pageWidthPt;
  const boxH = nameBox.h * pageHeightPt;
  const boxTopPdf = pageHeightPt - boxTopY;
  const boxBottomPdf = pageHeightPt - (boxTopY + boxH);

  let displayText = recipientName;
  if (nameBox.uppercase) {
    displayText = displayText.toUpperCase();
  }

  let size = nameBox.fontSizeRel * pageHeightPt;
  const minSize = (nameBox.minFontSizeRel || 0.01) * pageHeightPt;

  const measure = (s: number) => font.widthOfTextAtSize(displayText, s);

  if (nameBox.autoShrink) {
    while (measure(size) > boxW && size > minSize) {
      size -= 0.25;
    }
  }

  if (measure(size) > boxW) {
    console.warn(
      `[TEXT_OVERFLOW] Recipient "${displayText}" width (${measure(size).toFixed(1)}pt) exceeds box width (${boxW.toFixed(
        1
      )}pt) at size ${size.toFixed(1)}pt.`
    );
  }

  const textW = measure(size);
  const ascent = font.heightAtSize(size, { descender: false });
  const descent = font.heightAtSize(size) - ascent;

  const x =
    nameBox.align === 'left'
      ? boxLeft
      : nameBox.align === 'right'
        ? boxLeft + boxW - textW
        : boxLeft + (boxW - textW) / 2;

  const y =
    nameBox.valign === 'top'
      ? boxTopPdf - ascent
      : nameBox.valign === 'bottom'
        ? boxBottomPdf + descent
        : boxBottomPdf + (boxH - (ascent + descent)) / 2 + descent;

  page.drawText(displayText, {
    x,
    y,
    size,
    font,
    color: hexToRgb(nameBox.color || '#000000'),
  });

  return await pdfDoc.save();
}

export async function generateAndSaveRecipientCertificate(
  batchId: string,
  recipientId: string
): Promise<{ certPath: string; certFilename: string }> {
  const recipient = (await db
    .prepare('SELECT * FROM recipient WHERE id = ? AND batch_id = ?')
    .get(recipientId, batchId)) as any;
  if (!recipient) {
    throw new AppError('NOT_FOUND', `Recipient ${recipientId} not found`, 404);
  }

  const batch = (await db.prepare('SELECT name_box FROM batch WHERE id = ?').get(batchId)) as any;
  if (!batch || !batch.name_box) {
    throw new AppError('NO_NAME_BOX', 'Name position box has not been configured yet', 400);
  }

  const nameBox: NameBoxConfig = JSON.parse(batch.name_box);

  await db.prepare("UPDATE recipient SET cert_status = 'GENERATING', updated_at = datetime('now') WHERE id = ?").run(recipientId);

  try {
    const pdfBytes = await generateSingleCertificatePdf(batchId, recipient.name, nameBox);
    const certPath = await storageService.putObject(
      `certificates/${batchId}/${recipientId}.pdf`,
      Buffer.from(pdfBytes),
      'application/pdf'
    );

    const safeName = sanitizeFilename(recipient.name, recipient.row_index);
    const certFilename = `${safeName}.pdf`;

    await db
      .prepare(
        `
      UPDATE recipient
      SET cert_status = 'GENERATED',
          cert_path = ?,
          cert_filename = ?,
          cert_generated_at = datetime('now'),
          cert_error = NULL,
          updated_at = datetime('now')
      WHERE id = ?
    `
      )
      .run(certPath, certFilename, recipientId);

    return { certPath, certFilename };
  } catch (err: any) {
    await db
      .prepare(
        `
      UPDATE recipient
      SET cert_status = 'FAILED',
          cert_error = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `
      )
      .run(err.message, recipientId);
    throw new AppError('CERT_RENDER_FAILED', `Failed to generate certificate for ${recipient.name}: ${err.message}`, 500);
  }
}

export async function generateSinglePreviewPng(batchId: string, sampleName: string): Promise<Buffer> {
  const batch = (await db.prepare('SELECT name_box FROM batch WHERE id = ?').get(batchId)) as any;
  if (!batch || !batch.name_box) {
    throw new AppError('NO_NAME_BOX', 'Name box not configured', 400);
  }
  const nameBox: NameBoxConfig = JSON.parse(batch.name_box);

  const pdfBytes = await generateSingleCertificatePdf(batchId, sampleName || 'Jane Doe', nameBox);
  const pdfDoc = await PDFDocument.load(pdfBytes);
  const page = pdfDoc.getPage(0);
  const { width, height } = page.getSize();

  const previewWidth = 1200;
  const previewHeight = Math.round((1200 * height) / width);

  const template = (await db.prepare('SELECT preview_path FROM template WHERE batch_id = ?').get(batchId)) as any;
  if (template && (await storageService.exists(template.preview_path))) {
    const previewBuffer = await storageService.getObjectBuffer(template.preview_path);
    const svgOverlay = `<svg width="${previewWidth}" height="${previewHeight}" xmlns="http://www.w3.org/2000/svg">
      <style>
        .name {
          font-family: sans-serif;
          font-weight: ${nameBox.bold ? 'bold' : 'normal'};
          font-style: ${nameBox.italic ? 'italic' : 'normal'};
          fill: ${nameBox.color || '#000000'};
          text-anchor: ${nameBox.align === 'left' ? 'start' : nameBox.align === 'right' ? 'end' : 'middle'};
        }
      </style>
      <text
        x="${(nameBox.align === 'left' ? nameBox.x : nameBox.align === 'right' ? nameBox.x + nameBox.w : nameBox.x + nameBox.w / 2) * previewWidth}"
        y="${(nameBox.y + nameBox.h / 2) * previewHeight}"
        dominant-baseline="middle"
        font-size="${nameBox.fontSizeRel * previewHeight}"
        class="name"
      >${nameBox.uppercase ? sampleName.toUpperCase() : sampleName}</text>
    </svg>`;

    const sharp = getSharp();
    return await sharp(previewBuffer)
      .resize(previewWidth, previewHeight)
      .composite([{ input: Buffer.from(svgOverlay), top: 0, left: 0 }])
      .png()
      .toBuffer();
  }

  const sharp = getSharp();
  return await sharp({
    create: { width: previewWidth, height: previewHeight, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
  })
    .png()
    .toBuffer();
}
