import * as path from 'path';

export function toolchainEnv(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, MOON_HOME: home };
  const binDir = path.join(home, 'bin');
  const pathKey = Object.keys(env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH';
  env[pathKey] = binDir + path.delimiter + (env[pathKey] ?? '');
  return env;
}
