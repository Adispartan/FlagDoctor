// Builds a publishable `flagdoctor` npm package in dist-npm/flagdoctor.
// The workspace packages (@flagdoctor/*) are bundled in; third-party packages stay normal
// dependencies so native/wasm assets (web-tree-sitter, tree-sitter-wasm) resolve from node_modules.
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const out = path.resolve('dist-npm/flagdoctor');
const cli = JSON.parse(await readFile('packages/cli/package.json', 'utf8'));
const core = JSON.parse(await readFile('packages/core/package.json', 'utf8'));
const shared = JSON.parse(await readFile('packages/shared-types/package.json', 'utf8'));
const version = process.env.FLAGDOCTOR_VERSION ?? '0.1.0';

await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'dist'), { recursive: true });

const dependencies = Object.fromEntries(
  Object.entries({ ...cli.dependencies, ...core.dependencies, ...shared.dependencies }).filter(
    ([name]) => !name.startsWith('@flagdoctor/'),
  ),
);

await build({
  entryPoints: ['packages/cli/dist/index.js'],
  outfile: path.join(out, 'dist/index.js'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  external: Object.keys(dependencies),
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  logLevel: 'info',
});

await writeFile(
  path.join(out, 'package.json'),
  `${JSON.stringify(
    {
      name: process.env.FLAGDOCTOR_PACKAGE ?? 'flagdoctor',
      version,
      description: 'Compare feature-flag usage in your code with a Flagsmith environment',
      type: 'module',
      bin: { flagdoctor: './dist/index.js' },
      files: ['dist'],
      engines: { node: '>=22.12.0' },
      license: 'UNLICENSED',
      dependencies,
    },
    null,
    2,
  )}\n`,
);
await cp('packages/cli/README.md', path.join(out, 'README.md')).catch(() => undefined);
console.log(`Package ready: ${out}`);
