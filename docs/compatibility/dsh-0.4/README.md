# DSH 0.4.x / Cordis 4.3 适配对照证据

2026-12-28 在隔离的 `DSH_HOME` 中，用真实官方 CLI 与打包后的插件 tarball 采集。两边使用同一场景：8 条演示会话、预置 2 条置顶、中文界面、深色主题、1280×800@2x；截图前先依次打开全部会话让官方标题投影落盘，再刷新并恢复 `recent-demo-03`、`recent-demo-06` 两条置顶。

| | 基线 Before | 适配后 After |
| --- | --- | --- |
| DSH | `0.3.0-alpha.1` | `0.4.0-rc.1` |
| dsh-recent | `0.1.9` | `0.2.0` |
| Cordis | `4.2.x` | `4.3.0` |
| 界面全图 | [before-full](before-dsh-0.3.0-alpha.1-full.png) | [after-full](after-dsh-0.4.0-rc.1-full.png) |
| 右键菜单 | [before-menu](before-dsh-0.3.0-alpha.1-menu.png) | [after-menu](after-dsh-0.4.0-rc.1-menu.png) |

两次采集的 Recent 列表均为 8 条，置顶 2 条，ID 顺序一致：

`recent-demo-03`、`recent-demo-06`、`recent-demo-01`、`recent-demo-02`、`recent-demo-04`、`recent-demo-05`、`recent-demo-07`、`recent-demo-08`

两次右键菜单均提供：取消置顶、重命名、标为未读、分叉会话、复制 Session ID、在应用中打开、归档会话。浏览器控制台与页面错误均为空。

Before/After 对应截图字节完全一致：本次适配没有视觉重设计，目标是升级后保持既有列表和菜单外观、交互不变。因此差异证据主要来自上面的运行环境版本、真实 DSH 0.4 下的安装/启动，以及交互测试；截图用于确认界面没有回归。

## 旧版在 DSH 0.4 上的安装失败证据

把 `dsh-recent@0.1.9` 的 tarball 添加到同一隔离配置的 DSH `0.4.0-rc.1` 时，官方 CLI 在安装前拒绝：

```text
dsh: installation rejected: Plugin dsh-recent@0.1.9 is incompatible with dsh 0.4.0-rc.1: requirements {"engines.dsh":"^0.3.0-alpha.1"}.
```

`dsh-recent@0.2.0` 的 tarball 在 DSH `0.4.0-rc.1` 下安装成功、启动成功，并由真实界面采出上述 After 截图；同版本单测、类型检查、构建与官方 DSH E2E 见 PR #3 的验证记录。
