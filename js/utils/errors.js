export class ValidationError extends Error {
  constructor(message) { 
    super(message); this.name = 'ValidationError'; 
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