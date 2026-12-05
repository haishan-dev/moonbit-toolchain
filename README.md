# @haishan-dev/moonbit-toolchain

**English** | [简体中文](https://github.com/haishan-dev/moonbit-toolchain/blob/main/README.zh-CN.md)

Install the [MoonBit](https://www.moonbitlang.com/) toolchain through npm and run
`moon`, `moonc`, `moonrun` and the rest of the toolchain without a separate
MoonBit installation.

This is a community npm wrapper around the official MoonBit toolchain binaries.

## Requirements

- Node.js 18 or newer
- Network access on first use
- About 90-115 MB to download, and roughly 300 MB installed (toolchain + core)

## Install

Per project:

```bash
npm install --save-dev @haishan-dev/moonbit-toolchain
npx moon --version
```

Globally:

```bash
npm install --global @haishan-dev/moonbit-toolchain
moon --version
```

If npm or pnpm blocks install scripts, the toolchain is downloaded automatically
the first time a `moon` command runs.

## Quick start

```bash
npx --yes --package=@haishan-dev/moonbit-toolchain moon new hello
cd hello
npm install --save-dev @haishan-dev/moonbit-toolchain
npx moon build
npx moon run cmd/main
```

A complete example lives in
[`examples/hello`](https://github.com/haishan-dev/moonbit-toolchain/tree/main/examples/hello).
That example installs this package from the repository root via `file:../..`, so it
works before the package is published.

## Commands

| Group | Commands |
|---|---|
| Build and compile | `moon`, `moonx`, `moonc`, `moonc-prove`, `moonrun`, `moonfmt`, `moondoc`, `mooninfo` |
| Testing and coverage | `moon-cram`, `moon_cove_report` |
| IDE and language server | `moon-ide`, `moon-lsp` |
| WebAssembly | `moon-wasm-opt` |

`mooncake` and `main` are internal toolchain binaries and are not exposed as
commands.

Only commands shipped in the official archive are exposed as npm commands.
`moon-tool` is a wrapper-only helper for tools installed later.

### Tools installed later

Tools installed with `moon install` or editor extensions are not added to the
npm `bin` list automatically. Run them through the `moon-tool` dispatcher:

```bash
npx moon-tool --list
npx moon-tool warren --help
```

`moon-tool` reads `MOONBIT_HOME` (or `MOON_HOME`, then `~/.moon`) at runtime, so
new tools are picked up without reinstalling this package. Direct `npx warren`
cannot work reliably because npm's `bin` list is fixed at install time. You can
also add `<home>/bin` to `PATH` and run the tools directly.

## Supported platforms

| Platform | Target | Archive |
|---|---|---|
| Windows x64 | `windows-x86_64` | `.zip` |
| Linux x64 | `linux-x86_64` | `.tar.gz` |
| Linux arm64 | `linux-aarch64` | `.tar.gz` |
| macOS arm64 | `darwin-aarch64` | `.tar.gz` |

The official MoonBit CDN currently does not publish `darwin-x86_64` or
`windows-arm64` archives, so those platforms are rejected with a clear error.
On Windows on ARM, run an x64 Node.js installation to use the x64 toolchain under
emulation.

## How it works

1. Resolves the toolchain directory: `MOONBIT_HOME`, then `MOON_HOME`, then
   `~/.moon`.
2. Reuses an existing toolchain if `<home>/bin/moon[.exe]` already exists.
3. Otherwise downloads the official archive from `cli.moonbitlang.com` (falling
   back to `cli.moonbitlang.cn`), verifies its SHA-256 checksum and extracts it.
4. Downloads the MoonBit core library into `<home>/lib/core`.
5. Creates the `moonx` alias, sets executable permissions on POSIX systems and
   records the resolved versions in `<home>/.moonbit-npm.json`.

Every command shim runs the real binary with `MOON_HOME` pointing at the
toolchain directory, so `moon` can locate `moonc`, `moonrun` and the bundled
runtime files.

## Development

The npm wrapper is written in TypeScript 7.1 RC and compiled to `dist/` with `tsc`;
formatting and linting use Oxfmt and Oxlint.

```bash
npm install
npm run check   # tsc typecheck + oxlint + oxfmt --check
npm run build
```

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `MOONBIT_HOME` | `~/.moon` | Toolchain install directory |
| `MOON_HOME` | `~/.moon` | Official MoonBit home; used when `MOONBIT_HOME` is unset |
| `MOONBIT_CHANNEL` | `latest` | Toolchain channel: `latest` or `nightly` |
| `MOONBIT_VERSION` | - | Alias for `MOONBIT_CHANNEL` |
| `MOONBIT_DOWNLOAD_BASE` | official CDN | Custom download mirror, e.g. an internal mirror |
| `MOONBIT_SHA256` | - | Require the downloaded archive to match this SHA-256 |
| `MOONBIT_SKIP_CHECKSUM` | - | Set to `1` to skip published checksum verification |
| `MOONBIT_INSTALL_STRICT` | - | Set to `1` to fail installation when the toolchain cannot be prepared |
| `MOONBIT_INSTALL_TIMEOUT_MS` | 900000 | Wait time for a concurrent installation |
| `MOONBIT_DOWNLOAD_TIMEOUT_MS` | 1800000 | Download timeout per archive |

## Versioning

The npm package version is independent from the MoonBit toolchain version.
MoonBit publishes date-based versions (for example `0.1.20261126`) and the CDN
only exposes the `latest` and `nightly` channels.

Each npm release records the toolchain it was tested with in `package.json`:

```json
"moonbit": {
  "defaultChannel": "latest",
  "testedToolchain": {
    "moon": "0.1.20261126",
    "moonc": "v1.0.0-rc1+3c0520448",
    "moonrun": "0.1.20261126"
  }
}
```

The exact versions installed on a machine are written to
`<home>/.moonbit-npm.json`, together with the archive SHA-256. For reproducible
installs, pin that checksum with `MOONBIT_SHA256`.

## Notes

- The package does not redistribute MoonBit binaries; it downloads them from the
  official CDN.
- The core library has no published checksum on the CDN, so only the toolchain
  archive is checksum-verified.
- Uninstalling the npm package does not delete the toolchain directory. Remove
  `<home>` manually if you want to reclaim the space.
- If `~/.moon` is already populated by the official MoonBit installer, this
  package reuses it instead of downloading another copy.

## License

Apache-2.0
