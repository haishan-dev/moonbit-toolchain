import { spawn } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { toolchainEnv } from './env';
import { ensureToolchain } from './install';

interface SpawnCommand {
  file: string;
  args: string[];
}

export default function run(command: string, argv: string[] = process.argv.slice(2)): void {
  start(command, argv).catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[moonbit] ${message}`);
    process.exit(1);
  });
}

function findExecutable(home: string, command: string): string | null {
  const binDir = path.join(home, 'bin');
  const candidates =
    process.platform === 'win32'
      ? [`${command}.exe`, `${command}.cmd`, `${command}.bat`, command]
      : [command, `${command}.exe`];

  for (const candidate of candidates) {
    const file = path.join(binDir, candidate);
    if (fs.existsSync(file)) {
      return file;
    }
  }

  return null;
}

function isNodeScript(file: string): boolean {
  if (path.extname(file).toLowerCase() === '.exe') {
    return false;
  }

  let fd: number | undefined;
  try {
    fd = fs.openSync(file, 'r');
    const buffer = Buffer.alloc(128);
    const read = fs.readSync(fd, buffer, 0, buffer.length, 0);
    const firstLine = buffer.subarray(0, read).toString('utf8').split('\n')[0] ?? '';
    return firstLine.startsWith('#!') && /\bnode\b/.test(firstLine);
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      fs.closeSync(fd);
    }
  }
}

function resolveCommand(home: string, command: string, args: string[]): SpawnCommand {
  const file = findExecutable(home, command);
  if (!file) {
    const error = new Error(
      `Command "${command}" was not found in ${path.join(home, 'bin')}. ` +
        'The installed MoonBit toolchain may not include it.',
    ) as NodeJS.ErrnoException;
    error.code = 'ERR_TOOL_NOT_FOUND';
    throw error;
  }

  if (process.platform === 'win32' && /\.(bat|cmd)$/i.test(file)) {
    return {
      file: process.env.ComSpec || 'cmd.exe',
      args: ['/d', '/s', '/c', 'call', file, ...args],
    };
  }

  if (isNodeScript(file)) {
    return { file: process.execPath, args: [file, ...args] };
  }

  return { file, args };
}

async function start(command: string, argv: string[]): Promise<void> {
  const { home } = await ensureToolchain();
  const { file, args } = resolveCommand(home, command, argv);
  const env = toolchainEnv(home);

  const child = spawn(file, args, { stdio: 'inherit', env });

  const forward = (signal: NodeJS.Signals): void => {
    try {
      child.kill(signal);
    } catch {
      // The child may have already exited.
    }
  };
  process.on('SIGINT', () => forward('SIGINT'));
  process.on('SIGTERM', () => forward('SIGTERM'));

  child.on('error', (err) => {
    console.error(`[moonbit] Failed to run ${file}: ${err.message}`);
    process.exit(1);
  });
  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 1);
  });
}
