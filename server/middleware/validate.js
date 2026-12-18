import { AppError } from './errorHandler.js';

/**
 * Validates req[source] against a Zod schema and attaches parsed data.
 */
export function validate(schema, source = 'body') {
  return function validateMiddleware(req, _res, next) {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.') || source,
        message: issue.message,
      }));
      return next(new AppError(errors[0]?.message || 'Validation failed', 400, errors));
    }

    req[source] = result.data;
    return next();
  };
}
