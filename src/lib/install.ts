import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import type { ReadableStream as NodeReadableStream } from 'stream/web';
import { spawnSync } from 'child_process';
import * as tar from 'tar';
import { toolchainEnv } from './env';
import { resolveTarget, type TargetInfo } from './platform';

const fsp = fs.promises;

const OFFICIAL_BASE = 'https://cli.moonbitlang.com';
const MIRROR_BASE = 'https://cli.moonbitlang.cn';

export type Log = (message: string) => void;

export interface InstallerOptions {
  log?: Log;
}

export interface Toolchain {
  home: string;
  target: TargetInfo;
  exe: string;
  downloaded: boolean;
}

export interface ToolchainVersions {
  moon?: string;
  moonc?: string;
  moonrun?: string;
}

interface InstallContext {
  home: string;
  target: TargetInfo;
  log: Log;
}

interface DownloadOptions {
  log: Log;
  label: string;
}

export function getHome(): string {
  const home =
    process.env.MOONBIT_HOME || process.env.MOON_HOME || path.join(os.homedir(), '.moon');
  return path.resolve(home);
}

export function getChannel(): string {
  return process.env.MOONBIT_CHANNEL || process.env.MOONBIT_VERSION || 'latest';
}

export function binaryName(command: string, target: TargetInfo): string {
  return command + target.binExt;
}

export function toolBinary(home: string, command: string, target: TargetInfo): string {
  return path.join(home, 'bin', binaryName(command, target));
}

function defaultLog(message: string): void {
  console.error(`[moonbit] ${message}`);
}

async function exists(file: string): Promise<boolean> {
  try {
    await fsp.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function ensureToolchain(options: InstallerOptions = {}): Promise<Toolchain> {
  const target = resolveTarget();
  const home = getHome();
  const log = options.log ?? defaultLog;
  const moonExe = toolBinary(home, 'moon', target);

  if (await isInstalled(home, target)) {
    return { home, target, exe: moonExe, downloaded: false };
  }

  await fsp.mkdir(home, { recursive: true });
  const lock = await acquireLock(home);
  try {
    if (await isInstalled(home, target)) {
      return { home, target, exe: moonExe, downloaded: false };
    }
    await installToolchain({ home, target, log });
    if (!(await isInstalled(home, target))) {
      throw new Error(`Installation finished but the toolchain is incomplete in "${home}".`);
    }
    return { home, target, exe: moonExe, downloaded: true };
  } finally {
    await fsp.rm(lock, { force: true }).catch(() => {});
  }
}

async function isInstalled(home: string, target: TargetInfo): Promise<boolean> {
  const moonExe = toolBinary(home, 'moon', target);
  if (!(await exists(moonExe))) return false;
  if (await exists(path.join(home, '.moonbit-npm.json'))) return true;
  return (await exists(path.join(home, 'lib'))) && (await exists(path.join(home, 'include')));
}

async function installToolchain({ home, target, log }: InstallContext): Promise<void> {
  const channel = getChannel();
  const ext = target.archiveExt;
  const archiveRel = `binaries/${channel}/moonbit-${target.target}.${ext}`;
  const coreRel = `cores/core-${channel}.${ext}`;
  const staging = await fsp.mkdtemp(path.join(os.tmpdir(), 'moonbit-npm-'));

  try {
    log(`Installing MoonBit toolchain (${channel}, ${target.key}) into ${home}`);

    const archive = path.join(staging, `moonbit.${ext}`);
    await downloadWithFallback(archiveRel, archive, { log, label: 'MoonBit toolchain' });

    const archiveSha256 = await sha256File(archive);
    const pinnedSha256 = (process.env.MOONBIT_SHA256 || '').toLowerCase();
    if (pinnedSha256 && archiveSha256 !== pinnedSha256) {
      throw new Error(
        `SHA-256 mismatch for ${archiveRel} (pinned ${pinnedSha256}, got ${archiveSha256}).`,
      );
    }
    if (!process.env.MOONBIT_SKIP_CHECKSUM) {
      await verifyChecksum(archiveRel, archiveSha256, log);
    }

    const extracted = path.join(staging, 'toolchain');
    await extractArchive(archive, extracted, ext);

    let coreExtracted: string | null = null;
    try {
      const coreArchive = path.join(staging, `core.${ext}`);
      await downloadWithFallback(coreRel, coreArchive, { log, label: 'MoonBit core library' });
      coreExtracted = path.join(staging, 'core-extracted');
      await extractArchive(coreArchive, coreExtracted, ext);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      log(`Warning: could not download the core library: ${message}`);
      log('The first `moon build` may download or compile it on demand.');
    }

    await fsp.mkdir(home, { recursive: true });
    const entries = await fsp.readdir(extracted, { withFileTypes: true });
    for (const entry of entries) {
      await fsp.cp(path.join(extracted, entry.name), path.join(home, entry.name), {
        recursive: true,
        force: true,
      });
    }

    if (coreExtracted) {
      const coreDir = await findCoreDir(coreExtracted);
      if (coreDir) {
        await fsp.mkdir(path.join(home, 'lib'), { recursive: true });
        await fsp.cp(coreDir, path.join(home, 'lib', 'core'), { recursive: true, force: true });
      } else {
        log('Warning: core archive did not contain a "core" directory.');
      }
    }

    await ensureAliases(home, target);
    await makeExecutable(home);

    const versions = readToolchainVersions(home, target);
    await fsp.writeFile(
      path.join(home, '.moonbit-npm.json'),
      JSON.stringify(
        {
          channel,
          platform: target.key,
          target: target.target,
          ...versions,
          archiveSha256,
          installedAt: new Date().toISOString(),
        },
        null,
        2,
      ) + '\n',
    );

    log('MoonBit toolchain installed.');
  } finally {
    await fsp.rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}

async function findCoreDir(root: string): Promise<string> {
  const nested = path.join(root, 'core');
  if (await exists(nested)) return nested;
  return root;
}

async function ensureAliases(home: string, target: TargetInfo): Promise<void> {
  const moon = toolBinary(home, 'moon', target);
  const moonx = toolBinary(home, 'moonx', target);
  if (await exists(moonx)) return;

  if (process.platform === 'win32') {
    try {
      await fsp.link(moon, moonx);
    } catch {
      await fsp.copyFile(moon, moonx);
    }
  } else {
    await fsp.symlink('moon', moonx).catch(() => {});
  }
}

async function makeExecutable(home: string): Promise<void> {
  if (process.platform === 'win32') return;
  const binDir = path.join(home, 'bin');
  const entries = await fsp.readdir(binDir, { withFileTypes: true }).catch(() => [] as fs.Dirent[]);
  for (const entry of entries) {
    if (entry.isFile() || entry.isSymbolicLink()) {
      await fsp.chmod(path.join(binDir, entry.name), 0o755).catch(() => {});
    }
  }
  const tcc = path.join(binDir, 'internal', 'tcc');
  if (await exists(tcc)) {
    await fsp.chmod(tcc, 0o755).catch(() => {});
  }
}

function readToolchainVersions(home: string, target: TargetInfo): ToolchainVersions {
  const exe = toolBinary(home, 'moon', target);
  const result = spawnSync(exe, ['--version'], {
    encoding: 'utf8',
    env: toolchainEnv(home),
    windowsHide: true,
  });
  const versions: ToolchainVersions = {};
  if (result.status === 0 && result.stdout) {
    for (const line of result.stdout.split(/\r?\n/)) {
      const match = line.match(/^(moon|moonc|moonrun)\s+(\S+)/);
      if (match) {
        versions[match[1] as keyof ToolchainVersions] = match[2];
      }
    }
  }
  return versions;
}

function baseUrls(): string[] {
  const custom = process.env.MOONBIT_DOWNLOAD_BASE;
  if (custom) return [custom.replace(/\/+$/, '')];
  return [OFFICIAL_BASE, MIRROR_BASE];
}

async function downloadWithFallback(
  relativePath: string,
  dest: string,
  { log, label }: DownloadOptions,
): Promise<string> {
  let lastError: unknown;
  for (const base of baseUrls()) {
    const url = `${base}/${relativePath}`;
    try {
      log(`Downloading ${label}: ${url}`);
      await download(url, dest, log);
      return url;
    } catch (err) {
      lastError = err;
      const message = err instanceof Error ? err.message : String(err);
      log(`Warning: download failed (${message}).`);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Failed to download ${relativePath}.`);
}

async function download(url: string, dest: string, log: Log): Promise<void> {
  const timeoutMs = Number(process.env.MOONBIT_DOWNLOAD_TIMEOUT_MS) || 30 * 60 * 1000;
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }
  if (!response.body) {
    throw new Error('Empty response body');
  }

  const total = Number(response.headers.get('content-length') || 0);
  let received = 0;
  let lastPercent = -10;
  const source = Readable.fromWeb(response.body as unknown as NodeReadableStream);
  source.on('data', (chunk: Buffer) => {
    received += chunk.length;
    if (total > 0) {
      const percent = Math.floor((received / total) * 100);
      if (percent >= lastPercent + 10) {
        lastPercent = percent;
        log(
          `  ${percent}% (${(received / 1048576).toFixed(1)} / ${(total / 1048576).toFixed(1)} MB)`,
        );
      }
    }
  });

  await pipeline(source, fs.createWriteStream(dest));
}

async function verifyChecksum(relativePath: string, actual: string, log: Log): Promise<void> {
  const text = await fetchTextWithFallback(`${relativePath}.sha256`);
  if (!text) {
    log('Warning: no published SHA-256 checksum; skipping verification.');
    return;
  }
  const match = text.match(/\b([0-9a-fA-F]{64})\b/);
  if (!match) {
    log('Warning: could not parse the SHA-256 checksum file; skipping verification.');
    return;
  }
  const expected = match[1]!.toLowerCase();
  if (actual !== expected) {
    throw new Error(`SHA-256 mismatch for ${relativePath} (expected ${expected}, got ${actual}).`);
  }
  log('SHA-256 checksum verified.');
}

async function fetchTextWithFallback(relativePath: string): Promise<string | null> {
  for (const base of baseUrls()) {
    try {
      const response = await fetch(`${base}/${relativePath}`, {
        redirect: 'follow',
        signal: AbortSignal.timeout(30000),
      });
      if (response.ok) return await response.text();
    } catch {
      // Try the next source.
    }
  }
  return null;
}

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM';
  }
}

function sha256File(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file)
      .on('error', reject)
      .on('data', (chunk) => hash.update(chunk))
      .on('end', () => resolve(hash.digest('hex')));
  });
}

async function extractArchive(
  archive: string,
  dest: string,
  ext: TargetInfo['archiveExt'],
): Promise<void> {
  await fsp.mkdir(dest, { recursive: true });
  if (ext === 'zip') {
    if (!extractZipWithBsdtar(archive, dest)) {
      extractZipWithPowerShell(archive, dest);
    }
    return;
  }
  await tar.x({ file: path.resolve(archive), cwd: path.resolve(dest) });
}

// Windows 10 1803+ ships bsdtar, which understands zip archives.
function extractZipWithBsdtar(archive: string, dest: string): boolean {
  const result = spawnSync('tar', ['-xf', path.resolve(archive), '-C', path.resolve(dest)], {
    stdio: 'inherit',
    windowsHide: true,
  });
  return result.status === 0;
}

function extractZipWithPowerShell(archive: string, dest: string): void {
  const quote = (value: string): string => `'${value.replace(/'/g, "''")}'`;
  const script = `Expand-Archive -LiteralPath ${quote(path.resolve(archive))} -DestinationPath ${quote(
    path.resolve(dest),
  )} -Force`;
  const result = spawnSync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', script],
    { stdio: 'inherit', windowsHide: true },
  );
  if (result.status !== 0) {
    throw new Error('Failed to extract the MoonBit zip archive (tried tar and PowerShell).');
  }
}

async function acquireLock(home: string): Promise<string> {
  const lockPath = path.join(home, '.moonbit-install.lock');
  const timeout = Number(process.env.MOONBIT_INSTALL_TIMEOUT_MS || 15 * 60 * 1000);
  const started = Date.now();

  for (;;) {
    try {
      const handle = await fsp.open(lockPath, 'wx');
      await handle.writeFile(`${process.pid}\n`);
      await handle.close();
      return lockPath;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }

    const stat = await fsp.stat(lockPath).catch(() => null);
    if (stat) {
      const owner = Number((await fsp.readFile(lockPath, 'utf8').catch(() => '')).trim());
      const ownerKnown = Number.isInteger(owner) && owner > 0;
      if (Date.now() - stat.mtimeMs > 30 * 60 * 1000 || (ownerKnown && !processAlive(owner))) {
        await fsp.rm(lockPath, { force: true }).catch(() => {});
        continue;
      }
    }
    if (Date.now() - started > timeout) {
      throw new Error('Timed out waiting for another MoonBit installation to finish.');
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 1000));
  }
}
