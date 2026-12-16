import { rm, writeFile } from 'node:fs/promises';
import { buildBundles, rootEntry } from './dist-config.js';

await rm('dist', { recursive: true, force: true });
await buildBundles(true);
await writeFile('dist/index.js', rootEntry);
