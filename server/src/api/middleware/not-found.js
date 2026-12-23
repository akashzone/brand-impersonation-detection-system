const { AppError } = require('../../lib/errors');

// Runs only when no route has answered the request.
function notFound(_req, _res, next) {
  next(new AppError(404, 'NOT_FOUND', 'This address does not exist.'));
}

module.exports = { notFound };
