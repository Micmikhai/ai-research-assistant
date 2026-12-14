/* ==========================================================================
   APP ERROR  (lib/server/ — server only)
   A small error type carrying an HTTP status and a machine-readable code,
   so route handlers can turn failures into clean JSON responses.
   Mirrors the pattern used in the Personal-Website-API.
   ========================================================================== */

export class AppError extends Error {
  constructor(status, message, code) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
  }
}
