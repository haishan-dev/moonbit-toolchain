import { ensureToolchain } from '../lib/install';

const strict = /^(1|true|yes)$/i.test(process.env.MOONBIT_INSTALL_STRICT || '');

ensureToolchain()
  .then(({ home, downloaded }) => {
    console.log(`[moonbit] Toolchain ${downloaded ? 'installed' : 'already available'} at ${home}`);
  })
  .catch((err: unknown) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[moonbit] Could not prepare the MoonBit toolchain: ${message}`);
    console.error('[moonbit] It will be downloaded automatically the first time `moon` runs.');
    if (strict) process.exit(1);
  });
