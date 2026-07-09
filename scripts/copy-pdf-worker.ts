import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const SOURCE = join(process.cwd(), 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs');
const DEST_DIR = join(process.cwd(), 'public');
const DEST = join(DEST_DIR, 'pdf.worker.min.mjs');

mkdirSync(DEST_DIR, { recursive: true });
copyFileSync(SOURCE, DEST);
console.log(`Copied pdf.js worker to ${DEST}`);
