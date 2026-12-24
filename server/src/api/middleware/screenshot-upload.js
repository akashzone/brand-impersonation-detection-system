const multer = require('multer');
const { AppError } = require('../../lib/errors');

const MAX_BYTES = 5 * 1024 * 1024;

// The first bytes of a file show what it really is. The name and the type that
// the browser sends can say anything.
function isSupportedImage(buffer) {
  const startsWith = (...bytes) => bytes.every((byte, index) => buffer[index] === byte);
  const isPng = startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
  const isJpeg = startsWith(0xff, 0xd8, 0xff);
  const isWebp =
    buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP';
  return isPng || isJpeg || isWebp;
}

// Kept in memory only. The API never decodes the image; the worker does.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1, fields: 5, fieldSize: 1_000, parts: 6 },
}).single('screenshot');

function screenshotUpload(req, res, next) {
  upload(req, res, (error) => {
    if (error?.code === 'LIMIT_FILE_SIZE') {
      next(new AppError(413, 'FILE_TOO_LARGE', 'The screenshot must be smaller than 5 MB.'));
    } else if (error) {
      next(new AppError(400, 'INVALID_UPLOAD', 'Send one image in the field "screenshot".'));
    } else if (!req.file) {
      next(new AppError(400, 'INVALID_UPLOAD', 'Add a screenshot.'));
    } else if (!isSupportedImage(req.file.buffer)) {
      next(new AppError(415, 'UNSUPPORTED_IMAGE', 'The screenshot must be PNG, JPEG or WebP.'));
    } else {
      next();
    }
  });
}

module.exports = { screenshotUpload };
