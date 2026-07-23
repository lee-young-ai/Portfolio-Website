import { execFileSync } from 'node:child_process';

const INDEX_NAME = 'lee-young-rag';

interface VectorizeListResponse {
  vectors: { id: string }[];
}
interface VectorizeVector {
  id: string;
  metadata: { source: string; text: string };
}

function runWrangler(args: string[]): string {
  const wranglerArgs = ['wrangler', 'vectorize', ...args];
  // Windows can't directly spawn npx.cmd via execFileSync; go through
  // cmd.exe explicitly instead of shell:true, so args stay array-escaped
  // rather than being concatenated into a shell string.
  if (process.platform === 'win32') {
    return execFileSync('cmd.exe', ['/c', 'npx', ...wranglerArgs], { encoding: 'utf-8' });
  }
  return execFileSync('npx', wranglerArgs, { encoding: 'utf-8' });
}

function parseJsonFromOutput<T>(raw: string): T {
  const start = raw.search(/[[{]/);
  if (start === -1) throw new Error(`No JSON found in wrangler output:\n${raw}`);
  return JSON.parse(raw.slice(start)) as T;
}

function main() {
  console.log(`Fetching vector list from '${INDEX_NAME}'...\n`);
  const listRaw = runWrangler(['list-vectors', INDEX_NAME, '--json', '--count', '1000']);
  const { vectors } = parseJsonFromOutput<VectorizeListResponse>(listRaw);
  const ids = vectors.map((v) => v.id);

  if (ids.length === 0) {
    console.log('No vectors found in the index.');
    return;
  }

  const getRaw = runWrangler(['get-vectors', INDEX_NAME, '--ids', ...ids]);
  const fullVectors = parseJsonFromOutput<VectorizeVector[]>(getRaw);

  for (const v of fullVectors) {
    console.log(`=== ${v.id} ===`);
    console.log(`source: ${v.metadata.source}`);
    console.log(`text: ${v.metadata.text}`);
    console.log();
  }
  console.log(`Total chunks: ${fullVectors.length}`);
}

main();
