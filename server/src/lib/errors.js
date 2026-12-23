// A problem we expected and planned for, such as invalid input. Its message is
// sent to the visitor, so it must never contain internal details.
class AppError extends Error {
  // code is a fixed name that the frontend can check, e.g. 'NOT_FOUND'.
  constructor(statusCode, code, message) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

module.exports = { AppError };
