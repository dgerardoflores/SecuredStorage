import { fail } from './errors.js';

// Accept the Standard Schema v1 interface without a runtime dependency.
export async function validateValue(value, schema) {
  if (schema === undefined) return value;
  const standard = schema?.['~standard'];
  if (standard?.version !== 1 || typeof standard.validate !== 'function') {
    throw fail('INVALID_OPTIONS', 'Se requiere un esquema Standard Schema v1.');
  }
  let result;
  try { result = await standard.validate(value); }
  catch (cause) { throw fail('SCHEMA_VALIDATION_FAILED', 'El esquema no pudo validar el valor.', cause); }
  if (!result || result.issues !== undefined || !Object.prototype.hasOwnProperty.call(result, 'value')) {
    throw fail('SCHEMA_VALIDATION_FAILED', 'El valor no cumple el esquema.', result?.issues);
  }
  return result.value;
}
