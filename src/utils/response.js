/**
 * Utility helpers to keep API responses consistent across all routes.
 */

const success = (res, data = null, message = "Success", statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

const created = (res, data = null, message = "Resource created successfully") => {
  return success(res, data, message, 201);
};

const error = (res, message = "Something went wrong", statusCode = 500, errors = null) => {
  const body = { success: false, message };
  if (errors) body.errors = errors;
  return res.status(statusCode).json(body);
};

const badRequest   = (res, message = "Bad request",       errors = null) => error(res, message, 400, errors);
const unauthorized = (res, message = "Unauthorized")                       => error(res, message, 401);
const forbidden    = (res, message = "Access denied")                      => error(res, message, 403);
const notFound     = (res, message = "Resource not found")                 => error(res, message, 404);

module.exports = { success, created, error, badRequest, unauthorized, forbidden, notFound };
