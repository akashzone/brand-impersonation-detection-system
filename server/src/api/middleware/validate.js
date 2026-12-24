const { AppError } = require('../../lib/errors');

// Checks one part of a request and puts the result in req.valid[part].
// Messages name the field but never repeat what was sent.
function validate(part, schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req[part] ?? {});
    if (!result.success) {
      const problems = result.error.issues.map(
        (issue) => `${issue.path.join('.') || part}: ${issue.message}`,
      );
      next(new AppError(400, 'INVALID_INPUT', problems.join('; ')));
      return;
    }
    req.valid = { ...req.valid, [part]: result.data };
    next();
  };
}

module.exports = { validate };
