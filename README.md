# 视频背景插件 / Video Background Plugin

给 Blazor CNCNet Client 加一层可配置的全屏动态视频背景：默认铺满窗口（`cover`）、静音自动播放、循环播放。

A configurable full-screen video background for **Blazor CNCNet Client**: `cover` by default, autoplay, muted, loop.

---

## 特性 / Features

- **ini 配置**：视频文件、铺满方式、透明度、模糊、覆盖色、播放速率等都在 `video-bg.ini` 里改，无需改代码。
  **ini-driven**: video file, fit mode, opacity, blur, overlay and playback rate all live in `video-bg.ini`.
- **默认行为**：`cover` 铺满 + `autoplay` + `muted` + `loop`（Chromium 只允许静音视频自动播放，所以默认静音）。
  **Sensible defaults**: `cover`, autoplay, muted, loop — Chromium only autoplays muted videos, hence muted by default.
- **不挡操作**：视频层 `pointer-events: none`，位于页面内容之下、宿主背景之上。
  **Non-blocking**: the layer uses `pointer-events: none` and sits under the UI, above the host background.
- **不干扰主题**：只铺背景，不改任何设计变量；可与任意主题/皮肤插件共存。
  **Theme-agnostic**: it only paints a background and changes no design tokens, so it works alongside any theme or skin plugin.
- **纯资源插件**：`plugin.ini` + CSS + JS，无需编译。
  **Pure asset plugin**: `plugin.ini` + CSS + JS, no build step.
- **省电**：窗口最小化 / 切到后台时自动暂停（可关）。
  **Power friendly**: pauses while the window is hidden (configurable).

## 安装 / Installation

1. 复制整个目录到插件目录 / Copy the folder into the plugins directory:

```
<游戏根目录>/Plugins/video-bg/
├─ plugin.ini
├─ video-bg.ini      # 配置 / config
├─ video-bg.css
├─ video-bg.js
└─ background.mp4    # 你的视频 / your video
```

2. 在 `Resources\ClientDefinitions.ini` 的 `[Plugins]` 节登记 / Register it in `Resources\ClientDefinitions.ini`:

```ini
[Plugins]
video-bg=Plugins/video-bg
```

3. 把视频放进插件目录，在 `video-bg.ini` 里填 `File=`，重启客户端。
   Put your video in the plugin folder, set `File=` in `video-bg.ini`, restart the client.

> 目录名可自定义，但 `[Plugins]` 的键必须与 `plugin.ini` 的 `Id` 一致。
> The folder name is free, but the `[Plugins]` key must match `Id` in `plugin.ini`.

视频格式建议 H.264/AAC 的 `.mp4`（或 `.webm`）；WebView2 用的是系统 Chromium 解码器，H.265 等格式可能不支持。
Use H.264 `.mp4` (or `.webm`); WebView2 relies on the system Chromium decoder, so exotic codecs may not play.

## 配置项 / Configuration

`video-bg.ini`（节名可省略，键名不区分大小写）：

| 键 / Key | 默认 / Default | 说明 / Notes |
| --- | --- | --- |
| `File` | `background.mp4` | 视频文件，相对插件目录；也支持 `http(s)` 绝对地址 / path relative to the plugin folder, or an absolute URL |
| `Fit` | `cover` | `cover` 铺满裁切、`contain` 完整显示、`fill` 拉伸 / how the video fills the window |
| `Position` | `center` | 同 CSS `object-position`，如 `top`、`center left` |
| `Opacity` | `1` | 视频层透明度 `0~1` |
| `Blur` | `0` | 模糊像素数；大于 0 时自动放大 4% 消除边缘缝 / blur radius in px |
| `PlaybackRate` | `1` | 播放速率 `0.25~4` |
| `Fade` | `600` | 淡入时长（毫秒） |
| `Muted` | `true` | 静音；为 `false` 时多数环境会被浏览器拒绝自动播放 / unmuting usually blocks autoplay |
| `Loop` | `true` | 循环播放 |
| `Autoplay` | `true` | 自动播放 |
| `PauseOnHidden` | `true` | 窗口不可见时暂停 |
| `Overlay` | `#000000` | 覆盖色，配合 `OverlayOpacity` 压暗或染色 |
| `OverlayOpacity` | `0` | 覆盖层不透明度，`0` 表示不启用 |
| `HideHostBackground` | `true` | 隐藏宿主自带背景层（星粒 / 极光 / 网格 / 扫描线 / 暗角） |

示例（压暗 + 轻微模糊，让界面更清楚）：

```ini
[Video]
File=sakura.mp4
Fit=cover
Blur=3
Opacity=1

[Style]
Overlay=#1b1020
OverlayOpacity=0.35
```

## 工作原理 / How It Works

- 宿主注入的 `<script defer>` 执行后，脚本以自身 URL 为基准解析出插件目录，`fetch` 同目录的 `video-bg.ini`（`cache: 'no-store'`；游戏内容服务器不支持查询串，所以不能加 `?v=`）。
  The deferred script resolves its own directory from its URL, then fetches `video-bg.ini` next to it (`cache: 'no-store'`; the game content server rejects query strings, so no `?v=`).
- 读取配置后在 `body` 末尾插入 `<div class="vb-bg"><video class="vb-video">…`，层级 `z-index: 0`：宿主背景层也是 0，页面内容 `.shell` 是 5，所以视频正好夹在中间，且 `pointer-events: none` 不挡点击。
  The layer is appended at `z-index: 0`; host background layers use 0 and `.shell` uses 5, so the video sits exactly between them, with `pointer-events: none`.
- `HideHostBackground=true` 时给 `<html>` 加 `vb-hide-host`，用 CSS 关掉宿主背景层，避免星粒/极光叠在视频上。
  With `HideHostBackground=true`, `vb-hide-host` is added on `<html>` so the host's stars/aurora don't overlay the video.
- 视频就绪（`loadeddata`）后才淡入，加载失败（编码不支持 / 文件不存在）会移除整层并在控制台告警，界面不受影响。
  It fades in on `loadeddata`; on failure the whole layer is removed with a console warning, leaving the UI untouched.
- 与樱花主题等皮肤插件互不冲突：这里只铺视频，不写任何设计变量或组件样式。
  Coexists with skin plugins (e.g. sakura): it paints only the video layer and touches no design tokens.

## 调试 / Debugging

DevTools 控制台：

- `window.videoBg.isActive()` — 视频是否已就绪播放 / whether the video is ready
- `window.videoBg.config()` — 当前生效配置 / effective config
- `window.videoBg.reload()` — 改完 ini 后热重载（不必重启客户端）/ hot reload after editing the ini
- `window.videoBg.pause()` / `play()`

常见问题 / Troubleshooting：

- **没有视频**：确认 `File=` 指向的文件确实在插件目录里；控制台会打印 `[video-bg] 视频加载失败（code …）`。code 4 通常是编码不支持，换成 H.264 的 mp4 即可。
  No video: make sure `File=` exists in the plugin folder; the console logs `[video-bg] 视频加载失败（code …）`. Code 4 usually means an unsupported codec — use H.264 mp4.
- **不自动播放**：只有静音视频才允许自动播放，把 `Muted=true`；或点击窗口任意位置触发一次播放。
  No autoplay: only muted videos autoplay — set `Muted=true`, or click once inside the window.
- **被页面挡住**：宿主的页面容器 `z-index: 5` 在视频之上，页面自身若不透明就会盖住视频；调低 `Opacity` 或选浅色主题不影响该层。
  Covered by the page: the page container sits at `z-index: 5`; opaque page backgrounds will hide the video.

## 目录结构 / Repository Layout

```
blazor-cncnet-client-plugin-video-bg/
├─ README.md
├─ plugin.ini         # 插件自描述 / plugin manifest
├─ video-bg.ini       # 配置 / configuration
├─ video-bg.css       # 视频层与宿主背景层隐藏 / layer styles
└─ video-bg.js        # 读配置、创建视频层、播放控制 / loads config and drives the video
```
