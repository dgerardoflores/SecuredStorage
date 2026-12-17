# secured-storage quickstart

`secured-storage` encrypts JSON values in the browser with Web Crypto. It provides a per-record API and a separate vault API. Use it in a secure context such as HTTPS or localhost. It is not a server-side database.

## Install

~~~sh
pnpm add secured-storage
~~~

## Vault with a session

Use `secured-storage/vault` for locking, password rotation, encrypted key names, TTL and IndexedDB. Create the vault on the client. Supply a passphrase obtained from the user.

~~~js
import { createSecureVault } from 'secured-storage/vault';

const vault = await createSecureVault({ namespace: 'my-app', driver: 'indexedDB' });
// Only for a new vault:
await vault.initialize(passphrase);
await vault.set('preferences', { theme: 'dark' });
const preferences = await vault.get('preferences');
vault.lock();
// To reopen an existing vault, use unlock instead of initialize.
await vault.unlock(passphrase);
vault.dispose();
~~~

`get()` returns `null` for a missing key or a stored `null`. Use `has()` to distinguish them. Web Locks are required by default for cross-tab coordination. See the [vault guide](./vault.md) for options and limitations.

## Per-record storage

For a simpler API, use `secured-storage/modern`. This API leaves key names visible and uses localStorage or sessionStorage.

~~~js
import { createSecureStorage } from 'secured-storage/modern';

const storage = await createSecureStorage({
  namespace: 'my-app', passphrase, driver: 'localStorage'
});
await storage.set('theme', 'dark');
const theme = await storage.get('theme');
~~~

## Frameworks and plain JavaScript

| Environment | Import | API |
| --- | --- | --- |
| JavaScript / TypeScript | `secured-storage/observe` | `observeVault` |
| React 18+ | `secured-storage/react` | `useVaultValue` |
| Vue 3.3+ | `secured-storage/vue` | `useVaultValue` |
| Angular 17+ | `secured-storage/angular` | `injectVaultSignal`, `createVaultSignal` |

~~~js
import { observeVault } from 'secured-storage/observe';

const observer = observeVault(vault, 'theme', ({ value, loading, error }) => {
  if (!loading && !error) console.log(value);
});
// When the view is destroyed:
observer.dispose();
~~~

See [framework integration](./frameworks.md) for component examples and cleanup. Create vaults only in the browser during SSR and avoid sharing instances between requests.

## Security limits

Do not hardcode passphrases or store them in web storage. An unlocked vault is accessible to malicious scripts running in the same origin. Local encryption cannot prevent deletion or rollback of stored data by itself. Read [vault security](./vault-security.md) and [SECURITY.md](../SECURITY.md) before storing sensitive data.

For runnable JavaScript, React, Vue and Angular demos, clone the [repository](https://github.com/dgerardoflores/SecuredStorage), run `pnpm install --frozen-lockfile && pnpm run build && pnpm run examples`, and open the local address shown. See [recovery guidance](./resilience.md) for storage errors.
