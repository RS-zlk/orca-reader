<p align="center">
  <img src="assets/icon.webp" alt="Reader for Orca icon" width="84" height="84" />
</p>

<h1 align="center">Reader for Orca</h1>

<p align="center">
  <a href="https://orca.dev/plugins/rs-zlk/orca-reader"><img src="https://img.shields.io/badge/Orca-Plugin_Directory-0ea5e9?style=flat-square" alt="Orca Plugin Directory" /></a>
  <a href="#ai-collaboration"><img src="https://img.shields.io/badge/AI_Co--authored-Multi--Agent-blueviolet?style=flat-square" alt="AI Co-authored" /></a>
  <img src="https://img.shields.io/badge/License-MIT-22c55e?style=flat-square" alt="License: MIT" />
</p>

<p align="center">
  <strong>English</strong> · <a href="README.zh-CN.md">简体中文</a>
</p>

An [OpenReader](https://github.com/xujialiu/Zotero-OpenReader)-inspired read-aloud plugin for **Orca** with offline PDF rendering, Markdown/TXT narration, AI agent reply playback, and sentence-level highlighting.

![Reader for Orca overview](assets/cover.webp)

## Features

1. **Single-Column Chinese/English PDF Reading**: Offline `pdf.js` rendering with bundled CJK CMaps, automatic Chinese line-wrap merging, header/footer/page-number filtering, sentence-level highlight overlays, paragraph-start headphone buttons, selection playback, eye-care invert mode, and per-document zoom/scroll/progress memory across tab switches.
2. **Markdown & TXT Reading**: Collapsible table of contents, automatic code-block skipping, paragraph-start headphone buttons, selection playback, and resume-from-last-position.
3. **LLM / Agent Reply Playback**: Watches `agent.status.changed` and reads the latest assistant replies via `orca agent read`, with optional auto-narration when a turn finishes.
4. **Custom Text & Clipboard Reading**: Highlight any text in the reader to speak it, paste (`⌘V`) directly into the sidebar workbench, or trigger global clipboard read-aloud.
5. **Fast, Seamless Playback**: Direct Fish Audio `/v1/tts` synthesis with retry, bounded parallel prefetch (pre-fetches upcoming sentences as soon as playback starts), automatic cancellation of stale in-flight requests on skip/stop, and local SHA-256 LRU audio caching (`~/.cache/orca-reader/audio`).
6. **Bilingual Interface (English / 简体中文)**: Automatically follows Orca's UI language (`auto`) or switches live between English and Simplified Chinese in Settings.

## Installation

### From the Orca Plugin Directory (Recommended)

Open [Reader for Orca on orca.dev](https://orca.dev/plugins/rs-zlk/orca-reader) and click **Open in Orca**, or install via CLI:

```bash
orca plugin install RS-zlk/orca-reader
```

> Tip: In Orca's **Settings → Plugins**, make sure the **Community** catalog is enabled if you are browsing from the in-app directory.

## Quick Start

### 1. Start Instantly (Zero API Key Needed)

1. Open **Reader for Orca** in the right sidebar, switch to **Settings**, and select **Edge TTS (Free)** or **macOS System Voice (Offline)**—both work out of the box without any API key.
2. Open any `.pdf`, `.md`, or `.txt` file in Orca and switch the editor view (top-right view selector) to **Reader for Orca**.
3. Click the **headphone icon** beside any paragraph to start reading from that paragraph. Clicking body text will not accidentally trigger playback.

![PDF reader dark mode with options popover](assets/screenshot-pdf-dark.webp)

### 2. Optional: High-Quality Voices (Fish Audio / Local TTS)

- **Fish Audio**: In **Settings**, choose **Fish Audio**, paste your Bearer API Key (and optional custom `reference_id`), and pick a model (`s3-pro`, `s2-pro`, `s2.1-pro`, or `s3-pro-free`).
- **OpenAI-Compatible / Local TTS**: Point **Base URL** to OpenAI or a local server such as Kokoro, CosyVoice, or Qwen3-TTS (`http://127.0.0.1:8880/v1`).
- **Audio Cache**: Synthesized clips are cached locally by `SHA-256(provider + model + voice + speed + text)` so replaying sentences never bills twice.

![Markdown reader and bilingual settings sidebar](assets/screenshot-markdown-en.webp)

### Light & Dark Appearance

Reader for Orca automatically adapts to Orca's light and dark themes and preserves your zoom level and reading position when switching tabs.

![PDF reader light mode](assets/screenshot-pdf-light.webp)

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Mod+Alt+R` | Play / Pause |
| `Mod+Alt+Shift+R` | Stop Reading |
| `Mod+Alt+→` / `Mod+Alt+←` | Next / Previous Sentence |
| `Mod+Alt+V` | Read Clipboard |
| `Mod+Alt+A` | Read Latest Agent Reply |

Inside the PDF / Markdown reader view, you can also use `Space` (play/pause), `←`/`→` (prev/next sentence), `Esc` (dismiss popover or stop), and `⌘+` / `⌘-` / `⌘0` (zoom in / out / fit width).

## Development

```bash
npm install
npm run build:ui     # Bundle panel / PDF / Markdown frames and offline pdf.js assets
npm run typecheck    # Strict TypeScript check
npm test             # Run unit & behavior test suite
npm run validate     # Orca plugin manifest validation
npm run check        # Orca plugin static & sandbox check
```

Load locally in Orca:

```bash
orca plugin dev load .
# Approve once using the fingerprint printed in the terminal:
# orca plugin dev load . --approve <fingerprint>
```

## AI Collaboration

![Antigravity](https://img.shields.io/badge/Antigravity-4285F4?style=flat-square)
![Codex](https://img.shields.io/badge/Codex-10A37F?style=flat-square)
![CodeBuddy](https://img.shields.io/badge/CodeBuddy-6366F1?style=flat-square)
