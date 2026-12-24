const { STATUS_CODES } = require('node:http');
const { AppError } = require('../../lib/errors');

const UNEXPECTED_ERROR = {
  statusCode: 500,
  code: 'INTERNAL_ERROR',
  message: 'Something went wrong. Please try again later.',
};

// True when Express itself rejected a bad request, e.g. a malformed address.
// We don't trust a status code alone: an error from an external service can
// carry one too, and that status describes our request, not the visitor's.
function isRejectedByExpress(error) {
  const isMalformedAddress = error?.name === 'URIError' && error.status === 400;
  const isClientError = error?.expose === true && error.status >= 400 && error.status < 500;
  return isMalformedAddress || isClientError;
}

// Decides what the visitor may see.
function toPublicError(error) {
  if (error instanceof AppError) {
    return { statusCode: error.statusCode, code: error.code, message: error.message };
  }

  if (isRejectedByExpress(error)) {
    // Use the standard name, e.g. "Bad Request". The original message can
    // repeat parts of what was sent to us.
    const message = STATUS_CODES[error.status] ?? 'Bad Request';
    const code = message.toUpperCase().replace(/\W+/g, '_');
    return { statusCode: error.status, code, message };
  }

  return UNEXPECTED_ERROR;
}

// Express recognises an error handler by its four parameters.
function errorHandler(error, req, res, _next) {
  // Part of the answer was already sent, so we can't change it to JSON. We
  // close the connection ourselves, because Express would also print the full
  // error without hiding anything.
  if (res.headersSent) {
    req.log.error({ err: error }, 'Request failed after part of the answer was sent');
    res.destroy();
    return;
  }

  const { statusCode, code, message } = toPublicError(error);

  // Server-side problems need our attention, but visitors' mistakes don't.
  if (statusCode >= 500) {
    req.log.error({ err: error }, 'Request failed');
  }

  res.status(statusCode).json({ error: { code, message } });
}

module.exports = { errorHandler };
