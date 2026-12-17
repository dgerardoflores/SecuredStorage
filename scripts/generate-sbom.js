import { execSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';

const destination = process.argv[2] ?? 'sbom.cdx.json';
const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
// Generate the complete locked build inventory, including development dependencies.
const output = execSync('npm sbom --package-lock-only --sbom-format=cyclonedx --sbom-type=library', {
  cwd: new URL('../', import.meta.url), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
});
const bom = JSON.parse(output);
const root = bom.metadata?.component;
if (bom.bomFormat !== 'CycloneDX' || root?.version !== pkg.version ||
    root.purl !== 'pkg:npm/' + pkg.name + '@' + pkg.version || !Array.isArray(bom.components)) {
  throw new Error('El SBOM no corresponde al paquete.');
}
// npm may use the checkout directory as the root component name.
root.name = pkg.name;
bom.metadata.properties = [...(bom.metadata.properties ?? []), {
  name: 'secured-storage:inventory:scope',
  value: 'package-lock build inventory including development and optional dependencies; not a runtime-only inventory'
}];
await writeFile(destination, JSON.stringify(bom, null, 2) + '\n');
