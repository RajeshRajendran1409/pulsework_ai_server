const multer = require('multer');
const { NODE_ENV } = require('../config/env');

function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File exceeds maximum allowed size of 5 MB.' });
    }
    return res.status(400).json({ error: err.message });
  }

  if (err.name === 'ValidationError') {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages[0] || 'Validation failed', details: messages });
  }

  if (err.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid resource identifier format' });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({ error: `An account with this ${field} already exists` });
  }

  const statusCode = err.statusCode || 500;
  const payload = {
    error: statusCode === 500 ? 'Internal server error' : err.message,
  };

  if (NODE_ENV === 'development' && statusCode === 500) {
    payload.detail = err.message;
  }

  return res.status(statusCode).json(payload);
}

module.exports = errorHandler;
