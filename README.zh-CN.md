<p align="center">
  <img src="assets/icon.webp" alt="Reader for Orca 图标" width="84" height="84" />
</p>

<h1 align="center">Reader for Orca</h1>

<p align="center">
  <a href="https://orca.dev/plugins/rs-zlk/orca-reader"><img src="https://img.shields.io/badge/Orca-插件市场-0ea5e9?style=flat-square" alt="Orca 插件市场" /></a>
  <a href="#ai协作"><img src="https://img.shields.io/badge/AI_Co--authored-Multi--Agent-blueviolet?style=flat-square" alt="AI 协作" /></a>
  <img src="https://img.shields.io/badge/License-MIT-22c55e?style=flat-square" alt="License: MIT" />
</p>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

参考 [Zotero OpenReader](https://github.com/xujialiu/Zotero-OpenReader) 的 Orca 语音朗读插件，内置离线 PDF 渲染、Markdown/TXT 整篇朗读、大模型回复播报与逐句同步高亮。

![Reader for Orca 总览](assets/cover.webp)

## 核心特性

1. **单栏中文 / 英文 PDF 整篇朗读**：离线 `pdf.js`（内置 CJK `cmaps`）渲染、单栏中文断行无缝合并、页眉/页脚/页码过滤、逐句同步高亮、段首耳机起读、划词朗读、自动滚屏、反色护眼，并在切换标签页时自动记忆缩放比例、浏览页码与滚动位置。
2. **Markdown / TXT 整篇朗读**：可折叠章节目录、自动跳过代码块与 Markdown 符号、段首耳机起读、划词朗读与断点续听。
3. **大模型回复朗读**：监听 `agent.status.changed` 并通过 `orca agent read` 读取最新回复，支持一键朗读或回合结束后自动播报。
4. **自选文本与剪贴板朗读**：阅读视图内划词即读、侧边栏粘贴（`⌘V`）即读、全局快捷键直接朗读系统剪贴板。
5. **低延迟并发预取与本地缓存**：Fish Audio 直连 `/v1/tts` 并支持瞬断自动重试；点击播放即受控并发预取后续句子，切句/暂停时自动取消过期请求；所有语音按 `SHA-256` 缓存在 `~/.cache/orca-reader/audio`，回听不重复计费。
6. **中英文双语界面**：默认随 Orca 语言自动切换，也可在侧边栏「设置」中一键实时切换简体中文 / English。

## 安装方式

前往 [Orca 插件市场详情页](https://orca.dev/plugins/rs-zlk/orca-reader) 点击 **Open in Orca** 一键安装，或直接运行命令行：

```bash
orca plugin install RS-zlk/orca-reader
```

> 提示：如果在 Orca 客户端内的 **Settings → Plugins** 中直接搜索安装，请确保已开启 **Community（社区目录）** 源并刷新目录。

## 快速上手

### 1. 零配置开箱即用（免 API Key）

1. 在 Orca 右侧边栏打开 **Reader for Orca**，进入 **「设置」**，选择 **Edge TTS（免费）** 或 **macOS 系统语音（离线）**，无需任何密钥即可直接朗读。
2. 打开任意 `.pdf` / `.md` / `.txt` 文件，点击标签页右上角视图切换中的 **Reader for Orca**。
3. 点击任意段落左侧的 **耳机按钮** 即可从该段起读或暂停；直接点击正文不会误触发播放。
4. 点击右上角 `⋯` 按钮可展开视图与朗读选项（适宽、整页、反色护眼、自动滚屏、过滤页眉页脚、快速切换 TTS 引擎）。

![深色模式 PDF 朗读与选项浮层](assets/screenshot-pdf-dark.webp)

### 2. 进阶：接入高质量语音引擎

- **Fish Audio**：在「设置」中切换到 **Fish Audio**，填入你的 Bearer API Key（以及可选的自定义音色 `reference_id`），支持 `s3-pro` / `s2-pro` / `s2.1-pro` / `s3-pro-free`。
- **OpenAI 兼容 / 本地 TTS**：填写 OpenAI 或本地部署的 Kokoro / CosyVoice / Qwen3-TTS 地址（如 `http://127.0.0.1:8880/v1`）。
- **本地音频缓存**：默认 300 MB LRU 磁盘缓存，可在设置页查看缓存占用或一键清空。

![Markdown 阅读器与双语设置面板](assets/screenshot-markdown-en.webp)

### 明暗双主题自适应

界面自动跟随 Orca 的浅色与深色主题，无需手动切换，切标签页返回后自动保留你上次的放大倍率与阅读位置。

![浅色模式 PDF 朗读](assets/screenshot-pdf-light.webp)

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Mod+Alt+R` | 播放 / 暂停 |
| `Mod+Alt+Shift+R` | 停止朗读 |
| `Mod+Alt+→` / `Mod+Alt+←` | 下一句 / 上一句 |
| `Mod+Alt+V` | 朗读系统剪贴板内容 |
| `Mod+Alt+A` | 朗读最新大模型回复 |

在 PDF / Markdown 阅读视图内，还支持 `Space`（播放/暂停）、`←`/`→`（切句）、`Esc`（关闭浮层或停止）、`⌘+` / `⌘-` / `⌘0`（放大 / 缩小 / 适宽）。

## 开发与本地加载

```bash
npm install
npm run build:ui     # 打包 panel / pdf / markdown 前端资源与本地 pdf.js vendor
npm run typecheck    # TypeScript 严格类型检查
npm test             # 运行全部单元测试
npm run validate     # Orca 插件清单校验
npm run check        # Orca 插件静态与沙箱检查
```

本地开发加载（注意：执行 `orca plugin install .` 或 `orca plugin inspect .` 前请先清理 `node_modules`，插件运行时零第三方依赖）：

```bash
orca plugin dev load .
# 按终端提示复制审批指纹执行一次：
# orca plugin dev load . --approve <fingerprint>
```

## AI协作

![Antigravity](https://img.shields.io/badge/Antigravity-4285F4?style=flat-square)
![Codex](https://img.shields.io/badge/Codex-10A37F?style=flat-square)
![CodeBuddy](https://img.shields.io/badge/CodeBuddy-6366F1?style=flat-square)
