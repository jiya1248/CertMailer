import multer from 'multer';
import os from 'os';
import path from 'path';
import { env } from '../config/env';
import { AppError } from '../lib/errors';

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, os.tmpdir());
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  },
});

export const uploadTemplate = multer({
  storage,
  limits: { fileSize: env.MAX_TEMPLATE_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
    if (allowed.includes(file.mimetype) || /\.(pdf|png|jpg|jpeg)$/i.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new AppError('TEMPLATE_INVALID', 'Only PDF, PNG, and JPG template files are allowed', 400));
    }
  },
});

export const uploadSpreadsheet = multer({
  storage,
  limits: { fileSize: env.MAX_SPREADSHEET_MB * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedExts = /\.(xlsx|xls|csv)$/i;
    if (allowedExts.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new AppError('SPREADSHEET_PARSE_FAILED', 'Only .xlsx, .xls, and .csv files are allowed', 400));
    }
  },
});
