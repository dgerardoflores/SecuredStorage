const pending = new Map();

export function withLocalLock(name, operation) {
  const previous = pending.get(name) ?? Promise.resolve();
  const result = previous.then(operation);
  const tail = result.then(() => {}, () => {});
  pending.set(name, tail);
  tail.then(() => {
    if (pending.get(name) === tail) pending.delete(name);
  });
  return result;
}
