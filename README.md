<div align="center"><a name="readme-top"></a>

# dsh-recent

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![License][license-src]][license-href]

在 DeepSeek Harness 侧栏「工作区」顶部添加 **最近活动（Recent）** 分组，跨工作区快速打开最近会话。

<img src="./docs/screenshots/recent-zh.png" alt="最近活动分组：置顶会话、悬停操作与展开其余会话" width="350">
</div>

## 📦 安装

兼容 DSH `^0.4.0-rc.1` 与 Cordis `^4.3.0`（开发测试使用 DSH `0.4.0-rc.1`）。v0.2.0 为破坏性升级，不再支持 DSH 0.3.x 与 Cordis 4.2。下载 [v0.2.0 安装包](https://github.com/hairyf/dsh-recent/releases/download/v0.2.0/dsh-recent-0.2.0.tgz) 后安装：

```sh
dsh plugin --profile web add ./dsh-recent-0.2.0.tgz
```

或从源码打包安装：

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
dsh plugin --profile web add ./dsh-recent-0.2.0.tgz
```

- 安装后可在 **插件** 页管理（ID：`dsh-recent`），通过 `cordis.patch.yml` 挂载。
- 构建要求 Node.js `^24.22.3 || >=26.13.1` 与 pnpm `11.15.1`。

## ✨ 特性

- 🕒 **最近会话**：默认显示 5 个，最多展开 15 个，置顶会话始终固定在最前，其余运行/待处理会话优先排序
- 📌 **本地置顶与操作**：支持独立置顶并立即排到最前，快捷归档与右键菜单不影响原工作区
- 👁️ **显示控制**：支持折叠记忆、隐藏默认/代理或其他工作区，兼容原生搜索
- 🎨 **原生体验融合**：复用官方主题、悬浮卡片、状态点与行插槽图标，独立高亮
- 🪶 **轻量零冗余**：直接映射官方会话目录，不复制数据，停用时自动完整清理

## 🛠️ 开发

```sh
pnpm run dev:dsh            # 构建、监听源码并打开开发实例
pnpm run dev:dsh --once     # 只构建一次，不监听
pnpm run dev:dsh --no-open  # 不自动打开浏览器
pnpm run dev:dsh --no-build # 复用 dist，不构建也不监听
```

默认在 `.cache/dsh` 启动独立 `web` profile（端口 `3092`），支持 `DSH_DEV_HOME`、`DSH_DEV_PROFILE`、`DSH_DEV_PORT`、`DSH_DEV_CLI`、`DSH_DEV_NODE` 环境变量（请勿指向桌面端目录）。

```sh
pnpm run lint --fix
pnpm run typecheck
pnpm run test -- --run
pnpm run build
```

端到端测试基于 Vitest Browser + Playwright，在隔离的临时 DSH `0.4.0-rc.1` 实例中运行并在结束后自动清理：

```sh
pnpm exec playwright install chromium
pnpm run test:e2e
```

## 📜️ 许可证

[![License][license-src]][license-href]

基于 [dsh-tauri/starter-plugin](https://github.com/dsh-tauri/starter-plugin) 创建，采用 [MIT](./LICENSE.md) 协议，保留 dsh-tauri-desk 版权声明。

<!-- Badges -->

[npm-version-src]: https://img.shields.io/npm/v/dsh-recent?style=flat&colorA=080f12&colorB=1fa669
[npm-version-href]: https://npmjs.com/package/dsh-recent
[npm-downloads-src]: https://img.shields.io/npm/dm/dsh-recent?style=flat&colorA=080f12&colorB=1fa669
[npm-downloads-href]: https://npmjs.com/package/dsh-recent
[bundle-src]: https://img.shields.io/bundlephobia/minzip/dsh-recent?style=flat&colorA=080f12&colorB=1fa669&label=minzip
[bundle-href]: https://bundlephobia.com/result?p=dsh-recent
[jsdocs-src]: https://img.shields.io/badge/jsdocs-reference-080f12?style=flat&colorA=080f12&colorB=1fa669
[jsdocs-href]: https://www.jsdocs.io/package/dsh-recent
[license-src]: https://img.shields.io/github/license/hairyf/dsh-recent.svg?style=flat&colorA=080f12&colorB=1fa669
[license-href]: https://github.com/hairyf/dsh-recent/blob/main/LICENSE.md
