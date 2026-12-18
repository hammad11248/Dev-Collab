/**
 * Sends a consistent API success envelope: { success, data, message }.
 */
export function sendSuccess(res, { statusCode = 200, data = null, message = 'OK' } = {}) {
  return res.status(statusCode).json({
    success: true,
    data,
    message,
  });
}
