# Reader for Orca

[![AI Co-authored](https://img.shields.io/badge/AI_Co--authored-Multi--Agent-blueviolet?style=flat-square)](#ai协作)
![Orca Plugin](https://img.shields.io/badge/Orca-Plugin-0ea5e9?style=flat-square)
![License: MIT](https://img.shields.io/badge/License-MIT-22c55e?style=flat-square)

参考 [Zotero OpenReader](https://github.com/xujialiu/Zotero-OpenReader.git) 的 Orca 语音朗读插件，支持四大场景：

1. **单栏中文 PDF 整篇朗读**：离线 `pdf.js`（内置 CJK `cmaps`）渲染、单栏中文断行无缝合并、页眉/页脚/页码过滤、TextLayer 逐句同步高亮、段首耳机起读、划词朗读、自动滚屏、反色护眼与断点续听。
2. **Markdown / TXT 整篇朗读**：章节目录跳转、自动跳过代码块与 Markdown 符号、逐句同步高亮、划词朗读与断点续听。
3. **大模型回复朗读**：监听 `agent.status.changed` 并通过官方 `orca agent read` 读取最新回复，支持一键朗读或回合结束自动播报。
4. **自选文本朗读**：阅读视图内划词即读、侧边栏粘贴（`⌘V`）即读、全局快捷键直接朗读 macOS 剪贴板。

## 支持的 TTS 引擎

- **Fish Audio（默认主力）**：接入 `/v1/tts/stream/with-timestamp`（SSE 音频流 + 词级时间戳，不支持时自动回退 `/v1/tts`），支持 `s3-pro` / `s2-pro` / `s2.1-pro` / `s3-pro-free` 及自定义音色 `reference_id`。
- **Microsoft Edge TTS（免费）**：支持中文晓晓/云希等神经网络音色，自带词级时间戳。
- **OpenAI 兼容 / 本地 TTS**：支持 OpenAI、本地 Kokoro / CosyVoice / Qwen3-TTS。
- **macOS 系统语音（`say`）**：完全离线兜底。
- **本地音频缓存**：按 `SHA-256(引擎+模型+音色+语速+文本)` 缓存在 `~/.cache/orca-reader/audio`，支持 LRU 容量上限，回听不重复计费。

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Mod+Alt+R` | 播放 / 暂停 |
| `Mod+Alt+Shift+R` | 停止朗读 |
| `Mod+Alt+→` / `Mod+Alt+←` | 下一句 / 上一句 |
| `Mod+Alt+V` | 朗读系统剪贴板内容 |
| `Mod+Alt+A` | 朗读最新大模型回复 |

## 开发与本地加载

```bash
npm install
npm run build:ui     # 打包 panel / pdf / markdown 前端资源与本地 pdf.js vendor
npm run typecheck    # TypeScript 严格类型检查
npm test             # 运行全部单元测试
npm run validate     # Orca 插件清单校验
npm run check        # Orca 插件静态与沙箱检查
```

本地加载到 Orca（注意：若要执行 `orca plugin install .` 或 `orca plugin inspect .`，请先清理 `node_modules`，插件运行时零第三方依赖）：

```bash
orca plugin dev load .
# 按终端提示复制审批指纹执行一次：
# orca plugin dev load . --approve <fingerprint>
```

加载后：
- 在右侧边栏打开 **Reader for Orca**，进入「设置」填写你的 **Fish Audio API Key**（及可选的 `reference_id`）；
- 打开任意 `.pdf` / `.md` / `.txt` 文件，点击标签页右上角视图切换中的 **Reader for Orca** 即可开始整篇朗读与逐句高亮。

阅读视图中，点击段首的耳机按钮可从该段开始朗读或暂停；正文点击不会误触发播放。

发布至社区后，可使用以下命令安装：

```bash
orca plugin install RS-zlk/orca-reader
```

## AI协作

![Antigravity](https://img.shields.io/badge/Antigravity-4285F4?style=flat-square)
![Codex](https://img.shields.io/badge/Codex-10A37F?style=flat-square)
![CodeBuddy](https://img.shields.io/badge/CodeBuddy-6366F1?style=flat-square)
