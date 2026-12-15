<div align="center"><a name="readme-top"></a>

# dsh-recent

[![npm version][npm-version-src]][npm-version-href]
[![npm downloads][npm-downloads-src]][npm-downloads-href]
[![bundle][bundle-src]][bundle-href]
[![JSDocs][jsdocs-src]][jsdocs-href]
[![License][license-src]][license-href]

在 DeepSeek Harness 侧栏的「工作区」顶部添加 **最近活动（Recent）** 分组，跨工作区快速打开最近使用的会话。

<img src="./docs/screenshots/recent-zh.png" alt="最近活动分组：置顶会话、悬停操作与展开其余会话" width="350">
</div>

## 📦 安装

开发与测试固定使用官方 DSH **`0.3.0-alpha.1`**，插件兼容范围为 `^0.3.0-alpha.1`。

下载 [v0.1.8 安装包](https://github.com/hairyf/dsh-recent/releases/download/v0.1.8/dsh-recent-0.1.8.tgz)，在下载目录运行以下命令安装到 `web` profile：

```sh
dsh plugin --profile web add ./dsh-recent-0.1.8.tgz
```

也可以从源码构建本地插件包后安装：

```sh
pnpm install --frozen-lockfile
pnpm run build
pnpm pack
dsh plugin --profile web add ./dsh-recent-0.1.8.tgz
```

- 安装后由 `cordis.patch.yml` 挂载到 profile，可在 **插件** 页中查看或停用，插件 ID 为 `dsh-recent`。
- 构建使用 Node.js `^24.22.3 || >=26.13.1`（官方 DSH CLI 的 `engines` 要求）与 pnpm `11.15.1`。

## ✨ 特性

- 🕒 **最近会话**：正在运行或等待处理的主会话优先，按本轮开始时间从新到旧排列。执行步骤、工具调用和中间回复不会让并行会话反复换位。运行结束后按最近实际活动时间排序，入选后手动置顶的排在其他空闲会话之前。
- **显示范围**：排除空白、归档与子会话，排序后取前 15 个，默认显示 5 个。顺序变化时使用官方工作区的行过渡动效。刷新后保留展开状态；收起「最近活动」时也会收起其余会话，再次展开时默认显示前 5 个。
- **工作区操作**：左键点击「最近活动」折叠或展开，右键点击标题行或点击「…」打开同一份菜单。选择「隐藏其他工作区」可隐藏下方的工作区列表，再次选择可恢复；「新会话」沿用 DSH 当前或最近的工作区。
- **隐藏默认工作区**：默认开启，同时隐藏 DSH 默认工作区和 Supermesh 的「代理工作区」（`.supermesh/workspace`）。不会按显示名称隐藏同名项目。两个隐藏选项独立保存在当前浏览器中，不影响「最近活动」中的会话或搜索结果。
- **原生搜索**：使用「工作区」标题旁的搜索按钮。输入关键词后由 DSH 显示统一搜索结果，清空后恢复「最近活动」和原先的显示状态。隐藏其他工作区不限制搜索范围。
- **悬停查看工作区**：鼠标停在会话上时，官方悬浮卡片会显示会话标题、工作区名称、更新时间和状态。同名工作区会附上用于区分的路径后缀。
- **会话操作**：悬停显示「…」、归档和图钉。右键菜单、「…」和图钉共用当前浏览器的最近活动置顶状态，仅在最近 15 个会话内生效，不影响原工作区。归档使用 DSH 的会话操作，会影响原会话。
- **独立高亮**：鼠标移到哪一行就只高亮那一行，选中背景只显示在打开会话的列表里。
- 🧭 **官方导航**：点击走官方 `uiWorkspace.openSession`，打开全局面板时取消高亮。
- 🪶 **零冗余数据**：只映射官方会话目录，不复制、不移动会话，也不另存访问历史。
- 🎨 **跟随主题与插槽图标**：复用官方状态圆点、`sidebar.session.row.leading` / `sidebar.session.row.trailing` 会话行图标插槽、相对时间与 `--dsw-*` 变量，行高与间距对齐原生列表；空闲会话显示前导插槽，运行/待处理等状态仍以状态圆点优先，悬停时尾部图标与原生行一致隐藏。
- 🧹 **完整清理**：支持折叠、加载与空列表提示；禁用插件时移除样式、portal、观察器与行监听。

## 🛠️ 开发

```sh
pnpm run dev:dsh            # 构建、监听源码并打开开发实例
pnpm run dev:dsh --once     # 只构建一次，不监听
pnpm run dev:dsh --no-open  # 不自动打开浏览器
pnpm run dev:dsh --no-build # 复用 dist，不构建也不监听
```

默认用项目安装的 DSH CLI 在 `.cache/dsh` 中启动独立 `web` profile，端口 `3092`，以 `link:` 加载本仓库。可设置 `DSH_DEV_HOME`、`DSH_DEV_PROFILE`、`DSH_DEV_PORT`，以及 `DSH_DEV_CLI`（官方 `lib/bin.js` 的路径）和 `DSH_DEV_NODE`。请使用独立的数据目录，不要指向桌面端。

```sh
pnpm run lint --fix
pnpm run typecheck
pnpm run test -- --run
pnpm run build
```

端到端测试沿用 [starter-plugin](https://github.com/dsh-tauri/starter-plugin) 的 Vitest Browser + Playwright 模式：固定官方 DSH `0.3.0-alpha.1`，打包安装插件，在临时 `DSH_HOME` 与随机端口启动实例，结束后清理。

```sh
pnpm exec playwright install chromium
pnpm run test:e2e
```

## 📜️ 许可证

[![License][license-src]][license-href]

基于 [dsh-tauri/starter-plugin](https://github.com/dsh-tauri/starter-plugin)（提交 `0639209665efa85abd76c02b9565caaf46591809`）创建，采用 [MIT](./LICENSE.md)，保留模板作者 dsh-tauri-desk 的版权声明。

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
