export class SecureStorageError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'SecureStorageError';
    this.code = code;
  }
}
