import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await walk(path));
    else if (entry.isFile() && path.endsWith('.ts')) files.push(path);
  }
  return files;
}

let updated = 0;
for (const root of ['api', 'server/api']) {
  for (const path of await walk(root)) {
    const original = await readFile(path, 'utf8');
    const next = original.replace(/\.js(?=['"])/g, '.ts');
    if (next !== original) {
      await writeFile(path, next);
      updated++;
    }
  }
}
console.log(`Prepared ${updated} API TypeScript files for Node runtime imports.`);
