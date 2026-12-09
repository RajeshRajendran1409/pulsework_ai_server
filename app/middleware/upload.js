const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const {
  UPLOADS_DIR,
  MAX_ATTACHMENT_SIZE,
  ALLOWED_MIME_TYPES,
} = require('../config/constants');

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    cb(null, UPLOADS_DIR);
  },
  filename(_req, file, cb) {
    const ext = file.mimetype === 'image/png' ? '.png' : '.jpg';
    const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    cb(null, `${uniqueSuffix}${ext}`);
  },
});

function fileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const validMime = ALLOWED_MIME_TYPES.includes(file.mimetype);
  const validExt = ['.png', '.jpg', '.jpeg'].includes(ext);

  if (!validMime || !validExt) {
    const err = new Error('Unsupported file type. Only PNG and JPG images are allowed.');
    err.statusCode = 400;
    return cb(err, false);
  }
  return cb(null, true);
}

const uploadAttachment = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_ATTACHMENT_SIZE,
    files: 1,
  },
}).single('file');

module.exports = {
  uploadAttachment,
};
