#!/usr/bin/env node
import * as fs from 'fs';
import * as path from 'path';
import { ensureToolchain } from '../lib/install';
import run from '../lib/run';

const [first, ...rest] = process.argv.slice(2);

if (!first || first === '--list' || first === '-l') {
  list().catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[moonbit] ${message}`);
    process.exit(1);
  });
} else {
  run(first, rest);
}

async function list(): Promise<void> {
  const { home } = await ensureToolchain();
  const binDir = path.join(home, 'bin');
  const entries = fs.readdirSync(binDir, { withFileTypes: true });
  const commands = new Set<string>();

  for (const entry of entries) {
    if (!entry.isFile() && !entry.isSymbolicLink()) continue;
    if (/\.(wasm|dll|lib|pdb|json|md)$/i.test(entry.name)) continue;
    const command = entry.name.replace(/\.(exe|bat|cmd)$/i, '');
    if (command === 'mooncake' || command === 'main') continue;
    commands.add(command);
  }

  console.log(`Toolchain home: ${home}`);
  console.log('Commands:');
  for (const command of [...commands].sort()) {
    console.log(`  ${command}`);
  }
}
