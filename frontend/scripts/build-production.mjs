import { createRequire } from 'node:module';
import { dirname, resolve, parse } from 'node:path';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// The repository's root .env may contain NODE_ENV=development for local tools.
// Force the correct dead-code elimination and React production transform for deploy builds.
process.env.NODE_ENV = 'production';
if (process.argv[2] !== 'build') process.argv.splice(2, 0, 'build');
const require = createRequire(import.meta.url);
let vitePackageRoot = dirname(require.resolve('vite'));
while (vitePackageRoot !== parse(vitePackageRoot).root) {
  try {
    if (JSON.parse(readFileSync(resolve(vitePackageRoot, 'package.json'), 'utf8')).name === 'vite') break;
  } catch {
    // Continue walking toward node_modules until Vite's package manifest is found.
  }
  vitePackageRoot = dirname(vitePackageRoot);
}
await import(pathToFileURL(resolve(vitePackageRoot, 'bin/vite.js')).href);
