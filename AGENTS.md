# Repository guide

This repository builds `secured-storage`, an encrypted browser storage library. For consumer usage, read `docs/quickstart-en.md` and `docs/frameworks.md`. The package exports and declarations in `package.json` and the root `*.d.ts` files define the public API.

## Development

- Install with `pnpm install --frozen-lockfile --ignore-scripts`.
- Edit source in `src/` and the entry files such as `vue.js`, `react.js` and `angular.js`.
- Run `pnpm run build` after source changes and include updated generated files.
- Run `pnpm test`, `pnpm run test:types` and `pnpm run check:size`.
- Browser tests use `pnpm exec playwright install chromium firefox webkit` followed by `pnpm run test:browser`.

## Security and compatibility

- Preserve existing public exports and types unless a breaking release is intended.
- Never persist passphrases or raw encryption keys. Review `SECURITY.md` and `docs/vault-security.md` before changing cryptography.
- Keep framework imports optional and verify SSR does not access browser storage during module import.
- Update documentation and tests when changing public APIs. Publishing is controlled by the release workflow.
