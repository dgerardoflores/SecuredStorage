export class VaultError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'VaultError';
    this.code = code;
  }
}
export function fail(code, message, cause) {
  return new VaultError(code, message, cause === undefined ? undefined : { cause });
}
