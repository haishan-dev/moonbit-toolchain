# @haishan-dev/moonbit-toolchain

[English](https://github.com/haishan-dev/moonbit-toolchain/blob/main/README.md) | **简体中文**

通过 npm 安装 [MoonBit](https://www.moonbitlang.com/) 工具链，无需单独安装 MoonBit，即可运行
`moon`、`moonc`、`moonrun` 等完整工具链命令。

这是一个围绕官方 MoonBit 工具链二进制的社区 npm 封装。

## 环境要求

- Node.js 18 或更高版本
- 首次使用时需要网络
- 下载约 90-115 MB，安装后约 300 MB（工具链 + core）

## 安装

项目内安装：

```bash
npm install --save-dev @haishan-dev/moonbit-toolchain
npx moon --version
```

全局安装：

```bash
npm install --global @haishan-dev/moonbit-toolchain
moon --version
```

如果 npm 或 pnpm 阻止安装脚本执行，工具链会在第一次运行 `moon` 命令时自动下载。

## 快速开始

```bash
npx --yes --package=@haishan-dev/moonbit-toolchain moon new hello
cd hello
npm install --save-dev @haishan-dev/moonbit-toolchain
npx moon build
npx moon run cmd/main
```

完整示例见
[`examples/hello`](https://github.com/haishan-dev/moonbit-toolchain/tree/main/examples/hello)。
该示例通过 `file:../..` 安装仓库根目录中的本包，因此在发布前也能直接运行。

## 命令

| 分类 | 命令 |
|---|---|
| 构建与编译 | `moon`、`moonx`、`moonc`、`moonc-prove`、`moonrun`、`moonfmt`、`moondoc`、`mooninfo` |
| 测试与覆盖率 | `moon-cram`、`moon_cove_report` |
| IDE 与语言服务 | `moon-ide`、`moon-lsp` |
| WebAssembly | `moon-wasm-opt` |

`mooncake` 和 `main` 属于工具链内部二进制，不暴露为命令。

只把官方归档中自带的命令暴露为 npm 命令。`moon-tool` 是仅用于运行后续工具的包装器辅助命令。

### 后续安装的工具

通过 `moon install` 或编辑器插件安装的工具不会自动加入 npm 的 `bin` 列表；用 `moon-tool`
分发运行：

```bash
npx moon-tool --list
npx moon-tool warren --help
```

`moon-tool` 在运行时读取 `MOONBIT_HOME`（其次 `MOON_HOME`、`~/.moon`），因此后续安装的新工具无需重装
npm 包即可被发现。直接执行 `npx warren` 不可靠，因为 npm 的 `bin` 列表在安装时就已固定。
也可以把 `<home>/bin` 加入 `PATH` 后直接运行这些工具。

## 支持的平台

| 平台 | Target | 归档格式 |
|---|---|---|
| Windows x64 | `windows-x86_64` | `.zip` |
| Linux x64 | `linux-x86_64` | `.tar.gz` |
| Linux arm64 | `linux-aarch64` | `.tar.gz` |
| macOS arm64 | `darwin-aarch64` | `.tar.gz` |

官方 MoonBit CDN 目前没有发布 `darwin-x86_64` 和 `windows-arm64` 归档，因此这两个平台会直接报错。
在 Windows on ARM 上请使用 x64 版 Node.js，通过模拟运行 x64 工具链。

## 工作原理

1. 解析工具链目录：优先 `MOONBIT_HOME`，其次 `MOON_HOME`，最后 `~/.moon`。
2. 如果 `<home>/bin/moon[.exe]` 已存在，则直接复用现有工具链。
3. 否则从 `cli.moonbitlang.com` 下载官方归档（失败时回退到 `cli.moonbitlang.cn`），校验 SHA-256 后解压。
4. 下载 MoonBit core 库到 `<home>/lib/core`。
5. 创建 `moonx` 别名，在 POSIX 系统上设置可执行权限，并把解析出的版本记录到
   `<home>/.moonbit-npm.json`。

每个命令 shim 都会以 `MOON_HOME` 指向工具链目录的方式启动真实二进制，因此 `moon` 能找到
`moonc`、`moonrun` 及随包附带的运行时文件。

## 开发

npm 封装使用 TypeScript 7.1 RC 编写，通过 `tsc` 编译到 `dist/`；格式化和 lint 分别使用 Oxfmt 和 Oxlint。

```bash
npm install
npm run check   # tsc 类型检查 + oxlint + oxfmt --check
npm run build
```

## 配置

| 环境变量 | 默认值 | 用途 |
|---|---|---|
| `MOONBIT_HOME` | `~/.moon` | 工具链安装目录 |
| `MOON_HOME` | `~/.moon` | 官方 MoonBit home；未设置 `MOONBIT_HOME` 时使用 |
| `MOONBIT_CHANNEL` | `latest` | 工具链通道：`latest` 或 `nightly` |
| `MOONBIT_VERSION` | - | `MOONBIT_CHANNEL` 的别名 |
| `MOONBIT_DOWNLOAD_BASE` | 官方 CDN | 自定义下载镜像，例如内网镜像 |
| `MOONBIT_SHA256` | - | 要求下载归档匹配此 SHA-256 |
| `MOONBIT_SKIP_CHECKSUM` | - | 设为 `1` 跳过官方校验和验证 |
| `MOONBIT_INSTALL_STRICT` | - | 设为 `1` 时，工具链准备失败会让安装失败 |
| `MOONBIT_INSTALL_TIMEOUT_MS` | 900000 | 等待其他安装进程完成的超时时间 |
| `MOONBIT_DOWNLOAD_TIMEOUT_MS` | 1800000 | 单个归档的下载超时时间 |

## 版本策略

npm 包版本与 MoonBit 工具链版本相互独立。MoonBit 使用日期版本（例如 `0.1.20261126`），
且 CDN 只提供 `latest` 和 `nightly` 通道。

每个 npm 版本都会在 `package.json` 中记录验证过的工具链版本：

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

机器上实际安装的版本及归档 SHA-256 会写入 `<home>/.moonbit-npm.json`。如需可复现安装，可用
`MOONBIT_SHA256` 锁定该校验和。

## 说明

- 本包不重新分发 MoonBit 二进制，而是从官方 CDN 下载。
- CDN 没有发布 core 库的校验和，因此仅对工具链归档做校验和验证。
- 卸载 npm 包不会删除工具链目录；如需回收空间，请手动删除 `<home>`。
- 如果 `~/.moon` 已由官方 MoonBit 安装器初始化，本包会直接复用，不会重复下载。

## 许可证

Apache-2.0
