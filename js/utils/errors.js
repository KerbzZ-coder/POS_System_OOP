// Custom error classes shared by the browser and the server.
// The server's central error handler maps each `name` to an HTTP status code.

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

export class InsufficientStockError extends Error {
  constructor(productName, available) {
    super(`Insufficient stock for ${productName}. Only ${available} left.`);
    this.name = 'InsufficientStockError';
  }
}

export class NotFoundError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NotFoundError';
  }
}

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// 401: the user is not logged in (or the session expired).
export class AuthenticationError extends Error {
  constructor(message = 'Please log in to continue.') {
    super(message);
    this.name = 'AuthenticationError';
  }
}

// 403: the user is known but the action is not allowed.
export class ForbiddenError extends Error {
  constructor(message = 'You are not allowed to do that.') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

// 429: too many attempts (brute-force protection).
export class TooManyRequestsError extends Error {
  constructor(retryAfterSeconds) {
    const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    super(`Too many attempts. Please try again in ${minutes} minute(s).`);
    this.name = 'TooManyRequestsError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
