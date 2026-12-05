export interface TargetInfo {
  key: string;
  target: string;
  archiveExt: 'zip' | 'tar.gz';
  binExt: string;
}

type TargetDefinition = Omit<TargetInfo, 'key'>;

// Platform artifacts published at https://cli.moonbitlang.com/binaries/<channel>/
// Only targets that currently exist on the official CDN are listed here.
export const TARGETS: Record<string, TargetDefinition> = {
  'win32-x64': {
    target: 'windows-x86_64',
    archiveExt: 'zip',
    binExt: '.exe',
  },
  'linux-x64': {
    target: 'linux-x86_64',
    archiveExt: 'tar.gz',
    binExt: '',
  },
  'linux-arm64': {
    target: 'linux-aarch64',
    archiveExt: 'tar.gz',
    binExt: '',
  },
  'darwin-arm64': {
    target: 'darwin-aarch64',
    archiveExt: 'tar.gz',
    binExt: '',
  },
};

export function resolveTarget(
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): TargetInfo {
  const key = `${platform}-${arch}`;
  const info = TARGETS[key];
  if (!info) {
    const supported = Object.keys(TARGETS).join(', ');
    const error = new Error(
      `Unsupported platform "${key}". MoonBit publishes binaries for: ${supported}.`,
    ) as NodeJS.ErrnoException;
    error.code = 'ERR_UNSUPPORTED_PLATFORM';
    throw error;
  }
  return { key, ...info };
}
