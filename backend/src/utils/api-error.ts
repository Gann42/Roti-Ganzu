export class ApiError extends Error {
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(statusCode: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.details = details;
  }

  static badRequest(message: string, details?: unknown) {
    return new ApiError(400, message, details);
  }

  static unauthorized(message = "Autentikasi diperlukan") {
    return new ApiError(401, message);
  }

  static forbidden(message = "Akses ditolak") {
    return new ApiError(403, message);
  }

  static notFound(message = "Data tidak ditemukan") {
    return new ApiError(404, message);
  }

  static conflict(message: string, details?: unknown) {
    return new ApiError(409, message, details);
  }

  static unprocessable(message: string, details?: unknown) {
    return new ApiError(422, message, details);
  }

  static tooManyRequests(
    message = "Terlalu banyak permintaan. Silakan coba beberapa saat lagi.",
  ) {
    return new ApiError(429, message);
  }
}
