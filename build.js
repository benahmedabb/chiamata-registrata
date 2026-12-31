import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { getSiteOrigin, renderMetadata } from './lib/metadata.js';

const origin = getSiteOrigin();
const source = new URL('./public/', import.meta.url);
const output = new URL('./dist/', import.meta.url);
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
await cp(source, output, { recursive: true });
const html = await readFile(new URL('index.html', source), 'utf8');
await writeFile(new URL('index.html', output), renderMetadata(html, origin));
console.log(`Build completata. URL anteprima: ${origin}/immagine-logo.webp`);
