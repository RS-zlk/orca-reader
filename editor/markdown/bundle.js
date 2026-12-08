// shared/paragraph-buttons.ts
var HEADPHONES = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2M4 14v4a2 2 0 0 0 2 2h2v-7H6a2 2 0 0 0-2 1ZM20 14v4a2 2 0 0 1-2 2h-2v-7h2a2 2 0 0 1 2 1Z"/></svg>`;
function setParagraphButton(button, status, current) {
  const active = current && status !== "idle";
  const label = active && (status === "playing" || status === "loading") ? "\u6682\u505C\u6717\u8BFB" : active && status === "paused" ? "\u7EE7\u7EED\u6717\u8BFB" : "\u4ECE\u672C\u6BB5\u6717\u8BFB";
  button.dataset.status = active ? status : "idle";
  button.setAttribute("aria-pressed", String(active));
  button.setAttribute("aria-label", label);
  button.title = label;
}

// shared/doc-key.ts
function docKeyForText(rawText) {
  const text = rawText.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return `md:${text.length.toString(36)}:${(hash >>> 0).toString(36)}`;
}

// src/tts/types.ts
var DEFAULT_SETTINGS = {
  provider: "fish-audio",
  fishApiKey: "",
  fishModel: "s3-pro",
  fishReferenceId: "",
  fishBaseUrl: "https://api.fish.audio",
  edgeVoice: "zh-CN-XiaoxiaoNeural",
  openaiBaseUrl: "http://127.0.0.1:8880/v1",
  openaiApiKey: "",
  openaiModel: "kokoro",
  openaiVoice: "alloy",
  macosVoice: "Tingting",
  speed: 1,
  autoReadAgent: false,
  skipCodeBlocks: true,
  filterPdfHeaderFooter: true,
  cacheMaxMb: 300
};

// src/text/splitter.ts
var DEFAULT_MAX_CHARS = 260;
var FENCED_CODE_PATTERN = /^```([^\n`]*)\n([\s\S]*?)^```[ \t]*$/gm;
var INLINE_TOKEN = "\0";
var CODE_PLACEHOLDER_PATTERN = /^（此处省略[^（）]*代码）$/;
var ABBREVIATIONS = /* @__PURE__ */ new Set([
  "al.",
  "cf.",
  "dr.",
  "eq.",
  "etc.",
  "fig.",
  "i.e.",
  "jr.",
  "mr.",
  "mrs.",
  "ms.",
  "no.",
  "prof.",
  "sr.",
  "st.",
  "vs."
]);
var CJK_CHAR_CLASS = "\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff\\u3000-\\u303f\\uff01-\\uff65";
var CJK_JOIN_PATTERN = new RegExp(
  `([${CJK_CHAR_CLASS}])[ \\t]*\\n[ \\t]*(?=[${CJK_CHAR_CLASS}])`,
  "g"
);
function isWhitespace(ch) {
  return ch !== "" && /\s/.test(ch);
}
function isPrimaryBoundary(ch) {
  return ch === "\u3002" || ch === "\uFF01" || ch === "\uFF1F" || ch === "\uFF1B" || ch === "!" || ch === "?" || ch === ";";
}
function isSecondaryBoundary(ch) {
  return ch === "\uFF0C" || ch === "\u3001" || ch === "\uFF1A" || ch === "," || ch === ":";
}
function isCloser(ch) {
  return ch !== "" && `\u201D\u2019\u300D\u300F\u300B\uFF09\u300B\u3011\u3015\u3017\u3019\u301B"')]}`.includes(ch);
}
function isAsciiLetter(ch) {
  return ch >= "a" && ch <= "z" || ch >= "A" && ch <= "Z";
}
function isAsciiDigit(ch) {
  return ch >= "0" && ch <= "9";
}
function normalizeSpokenWhitespace(value) {
  return value.replace(/\s+/g, " ").trim();
}
function isPunctuationOnly(value) {
  return /^[\p{P}\p{S}\s]+$/u.test(value);
}
function normalizeMaxChars(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_MAX_CHARS;
  return Math.max(1, Math.floor(value));
}
function stripFrontmatter(text) {
  if (!/^---[ \t]*\n/.test(text)) return text;
  const match = /^---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text);
  return match ? text.slice(match[0].length) : text;
}
function isHorizontalRuleLine(line) {
  return /^ {0,3}(?:(?:-{3,})|(?:\*{3,})|(?:_ {0,2}){3,}|={3,})[ \t]*$/.test(line);
}
function codeBlockPlaceholder(langRaw) {
  const lang = langRaw.trim().split(/\s+/)[0] ?? "";
  return lang === "" ? "\uFF08\u6B64\u5904\u7701\u7565\u4E00\u6BB5\u4EE3\u7801\uFF09" : `\uFF08\u6B64\u5904\u7701\u7565\u4E00\u6BB5 ${lang} \u4EE3\u7801\uFF09`;
}
function cleanMarkdownForSpeech(markdown, options = {}) {
  const skipCodeBlocks = options.skipCodeBlocks !== false;
  const codeBlocks = [];
  let text = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  text = stripFrontmatter(text);
  text = text.replace(
    FENCED_CODE_PATTERN,
    (_match, langRaw, code) => {
      if (!skipCodeBlocks) {
        codeBlocks.push(code.replace(/\n+$/, ""));
        return `${INLINE_TOKEN}B${codeBlocks.length - 1}${INLINE_TOKEN}`;
      }
      return codeBlockPlaceholder(langRaw);
    }
  );
  const lines = text.split("\n");
  const cleanedLines = [];
  for (const line of lines) {
    if (isHorizontalRuleLine(line)) {
      cleanedLines.push("");
      continue;
    }
    let current = line;
    while (/^ {0,3}>[ \t]?/.test(current)) {
      current = current.replace(/^ {0,3}>[ \t]?/, "");
    }
    current = current.replace(/^ {0,3}#{1,6}[ \t]+/, "").replace(/[ \t]+#+[ \t]*$/, "");
    current = current.replace(/^[ \t]*(?:[-*+]|\d{1,3}[.)])[ \t]+/, "");
    cleanedLines.push(current);
  }
  text = cleanedLines.join("\n");
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  text = text.replace(/!\[[^\]]*\]\[[^\]]*\]/g, "");
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1");
  const inlineCode = [];
  text = text.replace(/`([^`\n]+)`/g, (_match, code) => {
    inlineCode.push(code);
    return `${INLINE_TOKEN}C${inlineCode.length - 1}${INLINE_TOKEN}`;
  });
  text = text.replace(/\*\*\*(?=\S)([^*\n]*?\S)\*\*\*/g, "$1");
  text = text.replace(/___(?=\S)([^_\n]*?\S)___/g, "$1");
  text = text.replace(/\*\*(?=\S)([^*\n]*?\S)\*\*/g, "$1");
  text = text.replace(/__(?=\S)([^_\n]*?\S)__/g, "$1");
  text = text.replace(/(?<![A-Za-z0-9_])_(?=\S)([^_\n]*?\S)_(?![A-Za-z0-9_])/g, "$1");
  text = text.replace(/(?<![A-Za-z0-9*])\*(?=\S)([^*\n]*?\S)\*(?![A-Za-z0-9*])/g, "$1");
  text = text.replace(/~~(?=\S)([^\n]*?\S)~~/g, "$1");
  text = text.replace(/[ \t]+\n/g, "\n");
  text = text.replace(/\n{3,}/g, "\n\n");
  text = text.replace(/[ \t]{2,}/g, " ");
  const restore = (value) => value.replace(
    new RegExp(`${INLINE_TOKEN}C(\\d+)${INLINE_TOKEN}`, "g"),
    (_match, index) => inlineCode[Number(index)] ?? ""
  ).replace(
    new RegExp(`${INLINE_TOKEN}B(\\d+)${INLINE_TOKEN}`, "g"),
    (_match, index) => codeBlocks[Number(index)] ?? ""
  );
  return restore(text).trim();
}
function isSentenceDot(text, index) {
  const prev = text.charAt(index - 1);
  const next = text.charAt(index + 1);
  if (isAsciiDigit(prev) && isAsciiDigit(next)) return false;
  if (prev === ".") return false;
  if (next !== "" && !isWhitespace(next) && !isCloser(next)) return false;
  const before = text.slice(Math.max(0, index - 8), index).toLowerCase();
  if (/(?:^|[^a-z])(?:[a-z]\.)+[a-z]$/.test(before)) return false;
  let wordStart = index;
  while (wordStart > 0 && isAsciiLetter(text.charAt(wordStart - 1))) wordStart -= 1;
  const word = text.slice(wordStart, index);
  if (word.length === 0) return true;
  if (ABBREVIATIONS.has(`${word.toLowerCase()}.`)) return false;
  if (word.length === 1 && word === word.toUpperCase()) return false;
  return true;
}
function consumeClosers(text, index) {
  let end = index;
  while (end < text.length && isCloser(text.charAt(end))) end += 1;
  return end;
}
function consumeClosersBounded(text, index, limit) {
  let end = index;
  while (end < limit && isCloser(text.charAt(end))) end += 1;
  return end;
}
function findBoundary(text, start) {
  let index = start;
  while (index < text.length) {
    const ch = text.charAt(index);
    if (ch === "\n") {
      let probe = index + 1;
      while (probe < text.length && (text.charAt(probe) === " " || text.charAt(probe) === "	")) {
        probe += 1;
      }
      const next = text.charAt(probe);
      if (next === "" || next === "\n") return index;
      index += 1;
      continue;
    }
    if (isPrimaryBoundary(ch)) {
      let end = index + 1;
      while (end < text.length && isPrimaryBoundary(text.charAt(end))) end += 1;
      return consumeClosers(text, end);
    }
    if (ch === "." && isSentenceDot(text, index)) {
      return consumeClosers(text, index + 1);
    }
    index += 1;
  }
  return -1;
}
function splitLongRange(text, start, end, maxChars) {
  const pieces = [];
  let cursor = start;
  const minSecondary = Math.floor(maxChars / 2);
  while (end - cursor > maxChars) {
    let limit = cursor + maxChars;
    const tail = text.charCodeAt(limit);
    if (tail >= 56320 && tail <= 57343) limit -= 1;
    let cut = -1;
    for (let probe = limit - 1; probe >= cursor + minSecondary; probe -= 1) {
      if (isSecondaryBoundary(text.charAt(probe))) {
        cut = probe + 1;
        break;
      }
    }
    if (cut > cursor) {
      cut = consumeClosersBounded(text, cut, limit);
    } else {
      let space = -1;
      for (let probe = limit - 1; probe > cursor; probe -= 1) {
        if (isWhitespace(text.charAt(probe))) {
          space = probe;
          break;
        }
      }
      cut = space > cursor ? space + 1 : limit;
    }
    if (cut <= cursor) cut = Math.min(end, cursor + maxChars);
    pieces.push({ start: cursor, end: cut });
    cursor = cut;
    while (cursor < end && isWhitespace(text.charAt(cursor))) cursor += 1;
  }
  if (cursor < end) pieces.push({ start: cursor, end });
  return pieces;
}
function extractHeadingTexts(markdown) {
  const headings = [];
  const lines = stripFrontmatter(markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n")).split(
    "\n"
  );
  let inFence = false;
  for (const line of lines) {
    if (/^ {0,3}```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^ {0,3}#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
    const heading = match?.[1];
    if (heading !== void 0) headings.push(heading.trim());
  }
  return headings;
}
function splitIntoSentences(text, options = {}) {
  const maxChars = normalizeMaxChars(options.maxChars);
  const skipCodeBlocks = options.skipCodeBlocks !== false;
  const working = options.stripMarkdown === true ? cleanMarkdownForSpeech(text, { skipCodeBlocks }) : replaceCodeBlocks(text.replace(/\r\n?/g, "\n"), skipCodeBlocks);
  const pendingHeadings = extractHeadingTexts(text);
  let headingIndex = 0;
  let currentHeading;
  const chunks = [];
  let nextId = 0;
  const length = working.length;
  const emitRange = (rangeStart, rangeEnd) => {
    const raw = working.slice(rangeStart, rangeEnd);
    const content = raw.trim();
    if (content.length === 0) return;
    const display = normalizeSpokenWhitespace(content);
    if (display.length === 0 || isPunctuationOnly(display)) return;
    const leading = raw.length - raw.trimStart().length;
    const chunk = {
      id: nextId,
      text: display,
      rawText: content,
      startOffset: rangeStart + leading,
      endOffset: rangeStart + leading + content.length
    };
    nextId += 1;
    if (currentHeading !== void 0) chunk.heading = currentHeading;
    if (CODE_PLACEHOLDER_PATTERN.test(display)) chunk.isCodePlaceholder = true;
    chunks.push(chunk);
  };
  let index = 0;
  while (index < length) {
    while (index < length && isWhitespace(working.charAt(index))) index += 1;
    if (index >= length) break;
    const start = index;
    const boundary = findBoundary(working, start);
    const end = boundary >= 0 ? boundary : length;
    const content = working.slice(start, end).trim();
    if (content.length > 0) {
      const display = normalizeSpokenWhitespace(content);
      const nextHeading = pendingHeadings[headingIndex];
      const withoutMarkers = display.replace(/^#{1,6}[ \t]+/, "");
      if (nextHeading !== void 0 && (nextHeading === display || nextHeading === withoutMarkers)) {
        currentHeading = nextHeading;
        headingIndex += 1;
      }
      if (display.length <= maxChars) {
        emitRange(start, end);
      } else {
        for (const piece of splitLongRange(working, start, end, maxChars)) {
          emitRange(piece.start, piece.end);
        }
      }
    }
    index = end > start ? end : start + 1;
  }
  return chunks;
}
function replaceCodeBlocks(text, skipCodeBlocks) {
  if (!skipCodeBlocks) return text;
  return text.replace(
    FENCED_CODE_PATTERN,
    (_match, langRaw) => codeBlockPlaceholder(langRaw)
  );
}

// shared/audio-player.ts
var OrcaAudioPlayer = class {
  audio = null;
  cancelMetadata = null;
  sentences = [];
  status = "idle";
  currentIndex = 0;
  speed = 1;
  overrides = {};
  audioOffsetSec = 0;
  duration = 0;
  end = Infinity;
  currentAudio = null;
  cache = /* @__PURE__ */ new Map();
  inFlight = /* @__PURE__ */ new Map();
  active = 0;
  slotWaiters = [];
  cacheGeneration = 0;
  playGeneration = 0;
  frame = null;
  disposed = false;
  audioSeekingReady = false;
  synthesize;
  callbacks;
  constructor(synthesize, callbacks = {}) {
    this.synthesize = synthesize;
    this.callbacks = callbacks;
  }
  emit(error) {
    this.callbacks.onStateChange?.({ status: this.status, currentIndex: this.currentIndex, total: this.sentences.length, ...error ? { error } : {} });
  }
  preservePitch(audio) {
    audio.preservesPitch = true;
    audio.webkitPreservesPitch = true;
  }
  detach() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.cancelMetadata?.();
    this.cancelMetadata = null;
    const audio = this.audio;
    this.audio = null;
    this.audioSeekingReady = false;
    if (audio) {
      audio.onended = null;
      audio.ontimeupdate = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (this.currentAudio && ![...this.cache.values()].some((item) => item.url === this.currentAudio.url)) URL.revokeObjectURL(this.currentAudio.url);
    this.currentAudio = null;
  }
  invalidateCache() {
    this.cacheGeneration++;
    for (const item of this.cache.values()) if (item.url !== this.currentAudio?.url) URL.revokeObjectURL(item.url);
    this.cache.clear();
    this.cancelRequests(() => true);
  }
  async getAudio(index) {
    const cached = this.cache.get(index);
    if (cached) {
      this.cache.delete(index);
      this.cache.set(index, cached);
      return cached;
    }
    const existing = this.inFlight.get(index);
    if (existing) return existing.promise;
    const sentence = this.sentences[index];
    if (!sentence) throw new Error("Sentence is unavailable");
    const generation = this.cacheGeneration;
    const controller = new AbortController();
    const overrides = { ...this.overrides, speed: 1 };
    const promise = (async () => {
      while (this.active >= 3) {
        await new Promise((resolve) => this.slotWaiters.push({ wake: resolve, signal: controller.signal }));
        if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      }
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      this.active++;
      let result;
      try {
        result = await this.synthesize(sentence.text, overrides, controller.signal);
      } finally {
        this.active--;
        this.wakeNextSlot();
        this.prefetch();
      }
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (generation !== this.cacheGeneration || this.disposed) throw new Error("Audio request is stale");
      const binary = atob(result.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      if (generation !== this.cacheGeneration || this.disposed) throw new Error("Audio request is stale");
      const url = URL.createObjectURL(new Blob([bytes], { type: result.mimeType || "audio/mpeg" }));
      const item = { result, url };
      this.cache.set(index, item);
      while (this.cache.size > 20) {
        const oldest = this.cache.keys().next().value;
        const evicted = this.cache.get(oldest);
        this.cache.delete(oldest);
        if (evicted.url !== this.currentAudio?.url) URL.revokeObjectURL(evicted.url);
      }
      return item;
    })();
    this.inFlight.set(index, { promise, controller });
    try {
      return await promise;
    } finally {
      if (this.inFlight.get(index)?.promise === promise) this.inFlight.delete(index);
    }
  }
  wakeNextSlot() {
    while (this.slotWaiters.length > 0) {
      const next = this.slotWaiters.shift();
      next.wake();
      if (!next.signal.aborted) break;
    }
  }
  cancelRequests(predicate) {
    for (const [index, entry] of this.inFlight) {
      if (predicate(index)) {
        this.inFlight.delete(index);
        entry.controller.abort();
      }
    }
    for (const waiter of this.slotWaiters.splice(0)) waiter.wake();
  }
  prefetch() {
    if (this.disposed || this.status !== "loading" && this.status !== "playing") return;
    let future = [...this.inFlight.keys()].filter((index) => index > this.currentIndex && index <= this.currentIndex + 3).length;
    for (let index = this.currentIndex + 1; index <= this.currentIndex + 3 && index < this.sentences.length && future < 2; index++) {
      if (this.cache.has(index) || this.inFlight.has(index)) continue;
      future++;
      void this.getAudio(index).then(() => this.prefetch(), () => {
      });
    }
  }
  advance(generation, audio) {
    if (generation !== this.playGeneration || this.audio !== audio) return;
    this.detach();
    this.audioOffsetSec = 0;
    if (this.currentIndex + 1 < this.sentences.length) void this.start(this.currentIndex + 1, 0);
    else {
      ++this.playGeneration;
      this.status = "idle";
      this.emit();
      this.callbacks.onFinish?.();
    }
  }
  tick(generation) {
    const audio = this.audio;
    const item = this.currentAudio;
    if (generation !== this.playGeneration || this.status !== "playing" || !audio || !item) return;
    const sentence = this.sentences[this.currentIndex];
    if (!sentence) return;
    const time = audio.currentTime;
    if (this.end < Infinity && time >= this.end) {
      this.advance(generation, audio);
      return;
    }
    if (generation === this.playGeneration && this.status === "playing") this.frame = requestAnimationFrame(() => this.tick(generation));
  }
  async start(index, offset) {
    const generation = ++this.playGeneration;
    this.detach();
    this.currentIndex = index;
    this.audioOffsetSec = offset;
    this.currentAudio = null;
    this.status = "loading";
    this.cancelRequests((i) => i < index || i > index + 3);
    this.emit();
    try {
      const cacheGeneration = this.cacheGeneration;
      let item;
      try {
        const pending = this.getAudio(index);
        this.prefetch();
        item = await pending;
      } catch (error) {
        if (cacheGeneration === this.cacheGeneration || generation !== this.playGeneration || this.disposed) throw error;
        item = await this.getAudio(index);
      }
      if (generation !== this.playGeneration || this.disposed) return;
      const audio = new Audio();
      this.audio = audio;
      this.currentAudio = item;
      this.preservePitch(audio);
      audio.defaultPlaybackRate = this.speed;
      audio.playbackRate = this.speed;
      audio.onended = () => this.advance(generation, audio);
      audio.ontimeupdate = () => {
        if (this.status === "playing" && audio.currentTime >= this.end) this.advance(generation, audio);
      };
      const ready = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          cleanup();
          reject(new Error("Audio metadata timed out"));
        }, 1e4);
        const cleanup = () => {
          clearTimeout(timer);
          audio.removeEventListener("loadedmetadata", onMetadata);
          audio.removeEventListener("error", onError);
          if (this.cancelMetadata === cancel) this.cancelMetadata = null;
        };
        const onMetadata = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(new Error("Unable to load audio"));
        };
        const cancel = () => {
          cleanup();
          resolve();
        };
        this.cancelMetadata = cancel;
        audio.addEventListener("loadedmetadata", onMetadata);
        audio.addEventListener("error", onError);
        if (audio.readyState >= 1) onMetadata();
      });
      audio.src = item.url;
      audio.load();
      if (audio.readyState >= 1) this.cancelMetadata?.();
      await ready;
      if (generation !== this.playGeneration || this.disposed || this.audio !== audio) return;
      this.duration = Number.isFinite(audio.duration) ? audio.duration : item.result.durationSec ?? 0;
      const lastEnd = item.result.timings.reduce((max, timing) => Math.max(max, timing.end), 0);
      this.end = item.result.timings.length > 0 && this.duration > 0 ? Math.min(this.duration, lastEnd + 0.18) : this.duration || Infinity;
      this.audioOffsetSec = Math.min(offset, this.end);
      audio.currentTime = this.audioOffsetSec;
      this.audioSeekingReady = true;
      this.preservePitch(audio);
      audio.playbackRate = this.speed;
      await audio.play();
      if (generation !== this.playGeneration || this.disposed || this.audio !== audio) {
        audio.pause();
        return;
      }
      this.status = "playing";
      this.emit();
      if (generation !== this.playGeneration) return;
      this.callbacks.onSentenceStart?.(index, this.sentences[index]);
      this.tick(generation);
      this.prefetch();
    } catch (error) {
      if (generation !== this.playGeneration || this.disposed) return;
      this.detach();
      this.status = "idle";
      this.emit(error instanceof Error ? error.message : String(error));
    }
  }
  load(sentences2, startIndex = 0) {
    ++this.playGeneration;
    this.detach();
    this.invalidateCache();
    this.sentences = sentences2.slice();
    this.currentIndex = Math.max(0, Math.min(this.sentences.length - 1, Math.floor(startIndex) || 0));
    this.audioOffsetSec = 0;
    this.currentAudio = null;
    this.status = "idle";
    this.emit();
  }
  async play(fromIndex) {
    if (!this.sentences.length || this.disposed) return;
    const index = fromIndex === void 0 ? this.currentIndex : Math.max(0, Math.min(this.sentences.length - 1, Math.floor(fromIndex) || 0));
    await this.start(index, fromIndex === void 0 && this.status === "paused" ? this.audioOffsetSec : 0);
  }
  pause() {
    if (this.status !== "playing" && this.status !== "loading") return;
    if (this.audio && this.audioSeekingReady) this.audioOffsetSec = this.audio.currentTime;
    ++this.playGeneration;
    this.detach();
    this.status = "paused";
    this.cancelRequests(() => true);
    this.emit();
  }
  async resume() {
    if (this.status === "paused") await this.play();
  }
  async toggle() {
    if (this.status === "playing" || this.status === "loading") this.pause();
    else if (this.status === "paused") await this.resume();
    else await this.play();
  }
  stop() {
    ++this.playGeneration;
    this.detach();
    this.audioOffsetSec = 0;
    this.currentAudio = null;
    this.status = "idle";
    this.cancelRequests(() => true);
    this.emit();
  }
  async next() {
    await this.jumpTo(this.currentIndex + 1, true);
  }
  async prev() {
    await this.jumpTo(this.currentIndex - 1, true);
  }
  async jumpTo(index, autoPlay = true) {
    if (!this.sentences.length || this.disposed) return;
    index = Math.max(0, Math.min(this.sentences.length - 1, Math.floor(index) || 0));
    if (autoPlay) await this.start(index, 0);
    else {
      this.stop();
      this.currentIndex = index;
      this.emit();
    }
  }
  setSpeed(rate) {
    if (!Number.isFinite(rate)) return;
    this.speed = Math.max(0.75, Math.min(2.5, rate));
    if (this.audio) {
      this.preservePitch(this.audio);
      this.audio.playbackRate = this.speed;
    }
    this.emit();
  }
  setProviderOverrides(overrides) {
    const clean = {};
    if (overrides.provider !== void 0) clean.provider = overrides.provider;
    if (overrides.voice !== void 0) clean.voice = overrides.voice;
    if (overrides.model !== void 0) clean.model = overrides.model;
    if (overrides.baseUrl !== void 0) clean.baseUrl = overrides.baseUrl;
    if (overrides.speed !== void 0) clean.speed = overrides.speed;
    const changed = clean.provider !== this.overrides.provider || clean.voice !== this.overrides.voice || clean.model !== this.overrides.model || clean.baseUrl !== this.overrides.baseUrl;
    this.overrides = clean;
    if (changed) this.invalidateCache();
  }
  getState() {
    return { status: this.status, currentIndex: this.currentIndex, total: this.sentences.length, speed: this.speed };
  }
  getInteractionVersion() {
    return this.playGeneration;
  }
  dispose() {
    if (this.disposed) return;
    this.stop();
    this.disposed = true;
    this.invalidateCache();
  }
};

// editor/markdown/editor.ts
function requireElement(id) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element;
}
var tocToggle = requireElement("or-toc-toggle");
var statusDot = requireElement("or-status-dot");
var docTitle = requireElement("or-doc-title");
var progressText = requireElement("or-progress");
var prevBtn = requireElement("or-prev");
var toggleBtn = requireElement("or-toggle");
var nextBtn = requireElement("or-next");
var stopBtn = requireElement("or-stop");
var speedSelect = requireElement("or-speed");
var providerSelect = requireElement("or-provider");
var skipCodeToggle = requireElement("or-skip-code");
var autoScrollToggle = requireElement("or-auto-scroll");
var tocSidebar = requireElement("or-toc-sidebar");
var tocList = requireElement("or-toc-list");
var readerScroll = requireElement("or-reader-scroll");
var article = requireElement("or-article");
var selectionPopover = requireElement("or-selection-popover");
var speakSelectionBtn = requireElement("or-speak-selection");
var readFromHereBtn = requireElement("or-read-from-here");
function stripFrontmatter2(text) {
  if (!/^---[ \t]*\n/.test(text)) return text;
  const match = /^---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text);
  return match ? text.slice(match[0].length) : text;
}
function plainHeading(text) {
  return text.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/[*_~`]/g, "").trim();
}
function parseMarkdown(input) {
  const normalized = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const lines = stripFrontmatter2(normalized).split("\n");
  const blocks = [];
  let heading = "";
  let paragraph = [];
  let quote = [];
  let listItems = [];
  let listOrdered = false;
  let inFence = false;
  let fenceChar = "";
  let fenceLength = 0;
  let codeLang = "";
  let codeLines = [];
  const flushParagraph = () => {
    if (paragraph.length === 0) return;
    blocks.push({ type: "paragraph", text: paragraph.join("\n"), heading });
    paragraph = [];
  };
  const flushQuote = () => {
    if (quote.length === 0) return;
    blocks.push({ type: "quote", text: quote.join("\n"), heading });
    quote = [];
  };
  const flushList = () => {
    if (listItems.length === 0) return;
    blocks.push({ type: "list", ordered: listOrdered, items: listItems.slice(), heading });
    listItems = [];
  };
  const flushAll = () => {
    flushParagraph();
    flushQuote();
    flushList();
  };
  const pushCode = () => {
    blocks.push({
      type: "code",
      lang: codeLang.trim().split(/\s+/)[0] ?? "",
      code: codeLines.join("\n"),
      heading
    });
    codeLines = [];
    codeLang = "";
  };
  for (const line of lines) {
    const fence = /^ {0,3}(`{3,}|~{3,})[ \t]*([^\n]*)$/.exec(line);
    if (inFence) {
      const fenceRun = fence?.[1];
      if (fenceRun && fenceRun.charAt(0) === fenceChar && fenceRun.length >= fenceLength) {
        pushCode();
        inFence = false;
      } else {
        codeLines.push(line);
      }
      continue;
    }
    if (fence) {
      flushAll();
      inFence = true;
      fenceChar = fence[1]?.charAt(0) ?? "`";
      fenceLength = fence[1]?.length ?? 3;
      codeLang = fence[2] ?? "";
      continue;
    }
    if (!line.trim()) {
      flushAll();
      continue;
    }
    const headingMatch = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
    if (headingMatch) {
      flushAll();
      const level = Math.min(4, headingMatch[1]?.length ?? 1);
      const raw = headingMatch[2] ?? "";
      heading = plainHeading(raw);
      blocks.push({ type: "heading", level, text: raw, heading });
      continue;
    }
    const quoteMatch = /^ {0,3}>[ \t]?(.*)$/.exec(line);
    if (quoteMatch) {
      flushParagraph();
      flushList();
      quote.push(quoteMatch[1] ?? "");
      continue;
    }
    const listMatch = /^[ \t]*(?:([-*+])|(\d{1,3}[.)]))[ \t]+(.*)$/.exec(line);
    if (listMatch) {
      flushParagraph();
      flushQuote();
      const ordered = listMatch[2] !== void 0;
      if (listItems.length > 0 && ordered !== listOrdered) flushList();
      listOrdered = ordered;
      listItems.push(listMatch[3] ?? "");
      continue;
    }
    if (/^ {0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*$/.test(line)) {
      flushAll();
      continue;
    }
    flushQuote();
    flushList();
    paragraph.push(line.trim());
  }
  if (inFence) pushCode();
  flushAll();
  return blocks;
}
var paragraphButtons = [];
var sentences = [];
var sentenceElements = [];
var headingStarts = /* @__PURE__ */ new Map();
var tocEntries = [];
var activeIndex = -1;
var lastText = null;
var lastDocKey = "";
var sourceTitle = "Markdown \u6587\u6863";
var autoScroll = true;
var currentSettings = { ...DEFAULT_SETTINGS };
var selectionMode = false;
var preSelectionIndex = 0;
var selectionRaf = null;
var disposables = [];
function normalizeSpeedOption(speed) {
  const options = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5];
  let closest = options[1];
  let bestDiff = Infinity;
  for (const opt of options) {
    const diff = Math.abs(opt - speed);
    if (diff < bestDiff) {
      bestDiff = diff;
      closest = opt;
    }
  }
  return String(closest);
}
function resolveProviderOverrides(settings, provider = settings.provider) {
  switch (provider) {
    case "fish-audio":
      return {
        provider,
        voice: settings.fishReferenceId,
        model: settings.fishModel,
        baseUrl: settings.fishBaseUrl
      };
    case "edge-tts":
      return {
        provider,
        voice: settings.edgeVoice
      };
    case "openai-compat":
      return {
        provider,
        voice: settings.openaiVoice,
        model: settings.openaiModel,
        baseUrl: settings.openaiBaseUrl
      };
    case "macos-say":
      return {
        provider,
        voice: settings.macosVoice
      };
  }
}
function needsSpace(previous, next) {
  return /[A-Za-z0-9.,;:!?)\]"']$/.test(previous) && /^[A-Za-z0-9("'\[]/.test(next);
}
function registerSentence(span, text, meta) {
  const index = sentences.length;
  span.className = "or-sentence";
  span.dataset.sentenceIndex = String(index);
  span.textContent = text;
  sentences.push({ id: index, text, meta });
  sentenceElements.push(span);
}
function appendSentences(container, text, blockIndex, heading, stripMarkdown = true) {
  const chunks = splitIntoSentences(text, { stripMarkdown, skipCodeBlocks: true });
  let previous = "";
  for (const chunk of chunks) {
    if (previous && needsSpace(previous, chunk.text)) {
      container.appendChild(document.createTextNode(" "));
    }
    const span = document.createElement("span");
    registerSentence(span, chunk.text, { blockIndex, heading });
    container.appendChild(span);
    previous = chunk.text;
  }
}
function appendCodePlaceholder(container, text, blockIndex, heading) {
  const span = document.createElement("span");
  registerSentence(span, text, { blockIndex, heading });
  container.appendChild(span);
}
function setActiveToc(link) {
  for (const entry of tocEntries) entry.link.classList.toggle("is-active", entry.link === link);
}
function addTocEntry(blockIndex, label, targetId) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.className = "or-toc-link";
  link.href = `#${targetId}`;
  link.textContent = label;
  link.title = "\u70B9\u51FB\u8DF3\u8F6C";
  link.addEventListener("click", (event) => {
    event.preventDefault();
    document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveToc(link);
  });
  link.addEventListener("dblclick", (event) => {
    event.preventDefault();
    document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveToc(link);
  });
  item.appendChild(link);
  tocList.appendChild(item);
  tocEntries.push({ blockIndex, link });
}
function renderDocument(rawText) {
  lastText = rawText;
  const blocks = parseMarkdown(rawText);
  const firstHeading = blocks.find((block) => block.type === "heading");
  sourceTitle = firstHeading?.heading || "Markdown \u6587\u6863";
  docTitle.textContent = sourceTitle;
  docTitle.title = sourceTitle;
  const docKey = docKeyForText(rawText);
  lastDocKey = docKey;
  selectionMode = false;
  preSelectionIndex = 0;
  player.stop();
  activeIndex = -1;
  sentences = [];
  sentenceElements = [];
  paragraphButtons = [];
  headingStarts = /* @__PURE__ */ new Map();
  tocEntries = [];
  article.replaceChildren();
  tocList.replaceChildren();
  const addButton = (element, start) => {
    const end = sentences.length - 1;
    if (end < start) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "or-paragraph-button";
    button.innerHTML = HEADPHONES;
    setParagraphButton(button, "idle", false);
    element.classList.add("or-paragraph-block");
    const gutter = document.createElement("span");
    gutter.className = "or-md-gutter";
    gutter.appendChild(button);
    element.appendChild(gutter);
    paragraphButtons.push({ button, start, end });
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const state = player.getState();
      if (!selectionMode && state.currentIndex >= start && state.currentIndex <= end && state.status !== "idle") void player.toggle();
      else {
        exitSelectionMode(start);
        void player.jumpTo(start, true);
      }
    });
  };
  blocks.forEach((block, blockIndex) => {
    if (block.type === "heading") {
      const start2 = sentences.length;
      const headingEl = document.createElement(`h${block.level}`);
      headingEl.id = `or-block-${blockIndex}`;
      appendSentences(headingEl, block.text, blockIndex, block.heading);
      addButton(headingEl, start2);
      headingStarts.set(blockIndex, start2);
      addTocEntry(blockIndex, block.heading || plainHeading(block.text), headingEl.id);
      article.appendChild(headingEl);
      return;
    }
    if (block.type === "code") {
      if (currentSettings.skipCodeBlocks) {
        const pre = document.createElement("pre");
        pre.className = "or-code-skipped";
        const code = document.createElement("code");
        code.textContent = block.code;
        pre.appendChild(code);
        article.appendChild(pre);
        const note = document.createElement("div");
        note.className = "or-meta-text";
        const phrase = block.lang ? `\uFF08\u6B64\u5904\u7701\u7565\u4E00\u6BB5 ${block.lang} \u4EE3\u7801\uFF09` : "\uFF08\u6B64\u5904\u7701\u7565\u4E00\u6BB5\u4EE3\u7801\uFF09";
        const start2 = sentences.length;
        appendCodePlaceholder(note, phrase, blockIndex, block.heading);
        addButton(note, start2);
        article.appendChild(note);
      } else {
        const pre = document.createElement("pre");
        const code = document.createElement("code");
        const start2 = sentences.length;
        appendSentences(code, block.code, blockIndex, block.heading, false);
        pre.appendChild(code);
        const wrapper = document.createElement("div");
        wrapper.appendChild(pre);
        addButton(wrapper, start2);
        article.appendChild(wrapper);
      }
      return;
    }
    if (block.type === "list") {
      const list = document.createElement(block.ordered ? "ol" : "ul");
      for (const item of block.items) {
        const listItem = document.createElement("li");
        const start2 = sentences.length;
        appendSentences(listItem, item, blockIndex, block.heading);
        addButton(listItem, start2);
        list.appendChild(listItem);
      }
      article.appendChild(list);
      return;
    }
    const element = document.createElement(block.type === "quote" ? "blockquote" : "p");
    const start = sentences.length;
    appendSentences(element, block.text, blockIndex, block.heading);
    addButton(element, start);
    article.appendChild(element);
  });
  progressText.textContent = `0 / ${sentences.length}`;
  const currentSentences = sentences.slice();
  player.load(currentSentences, 0);
  if (currentSentences.length === 0) return;
  const interactionVersion = player.getInteractionVersion();
  void orca.plugin.request("progress.get", { docKey }).then(({ progress }) => {
    if (docKey !== lastDocKey || selectionMode || player.getState().status !== "idle" || interactionVersion !== player.getInteractionVersion()) return;
    const restored = progress && progress.sentenceIndex > 0 && progress.sentenceIndex < currentSentences.length ? progress.sentenceIndex : 0;
    if (restored > 0) {
      void player.jumpTo(restored, false);
      activateSentence(restored, true, false);
    }
  }).catch(() => {
  });
}
var synth = async (text, overrides, signal) => {
  const input = { text };
  if (overrides?.provider) input.provider = overrides.provider;
  if (overrides?.voice) input.voice = overrides.voice;
  if (overrides?.model) input.model = overrides.model;
  if (typeof overrides?.speed === "number") input.speed = overrides.speed;
  else if (typeof currentSettings.speed === "number") input.speed = currentSettings.speed;
  return orca.plugin.request("tts.synthesize", input, signal ? { signal } : void 0);
};
function report(status, currentIndex, total) {
  const payload = {
    status,
    sourceTitle,
    currentIndex,
    totalSentences: total,
    surface: "md-reader"
  };
  void orca.plugin.request("playback.report", payload).catch(() => {
  });
}
function clearActive() {
  if (activeIndex >= 0) sentenceElements[activeIndex]?.classList.remove("or-sentence-active");
  activeIndex = -1;
}
function activateSentence(index, instant = false, save = true) {
  if (index < 0 || index >= sentenceElements.length || index === activeIndex) return;
  sentenceElements[activeIndex]?.classList.remove("or-sentence-active");
  activeIndex = index;
  const span = sentenceElements[index];
  span.classList.add("or-sentence-active");
  if (autoScroll) span.scrollIntoView({ behavior: instant ? "auto" : "smooth", block: "center" });
  const meta = sentences[index]?.meta;
  if (meta) {
    for (let i = tocEntries.length - 1; i >= 0; i--) {
      if (tocEntries[i].blockIndex <= meta.blockIndex) {
        setActiveToc(tocEntries[i].link);
        break;
      }
    }
  }
  if (save) {
    void orca.plugin.request("progress.save", { docKey: lastDocKey, sentenceIndex: index }).catch(() => {
    });
  }
}
var ICON_PLAY = `<svg width="15" height="15" viewBox="0 0 15 15" fill="currentColor" aria-hidden="true"><path d="M4 2.9 a .7 .7 0 0 1 1.06 -.6 l 7.1 4.4 a .7 .7 0 0 1 0 1.2 l -7.1 4.4 A .7 .7 0 0 1 4 12.1 V2.9 Z"/></svg>`;
var ICON_PAUSE = `<svg width="15" height="15" viewBox="0 0 15 15" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="3.4" height="10" rx="0.7"/><rect x="8.6" y="2.5" width="3.4" height="10" rx="0.7"/></svg>`;
var ICON_LOADING = `<svg width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="7.5" cy="7.5" r="5.1" stroke-dasharray="24 32"><animateTransform attributeName="transform" type="rotate" from="0 7.5 7.5" to="360 7.5 7.5" dur="0.8s" repeatCount="indefinite"/></circle></svg>`;
function setToggleIcon(button, status) {
  let icon = ICON_PLAY;
  let label = "\u64AD\u653E";
  if (status === "loading") {
    icon = ICON_LOADING;
    label = "\u52A0\u8F7D\u4E2D\u2026";
  } else if (status === "playing") {
    icon = ICON_PAUSE;
    label = "\u6682\u505C";
  } else if (status === "paused") {
    label = "\u7EE7\u7EED";
  }
  if (button.dataset.iconState !== status) {
    button.dataset.iconState = status;
    button.innerHTML = icon;
  }
  button.title = label;
  button.setAttribute("aria-label", label);
}
function updateTransport(state) {
  for (const item of paragraphButtons) setParagraphButton(item.button, state.status, !selectionMode && state.currentIndex >= item.start && state.currentIndex <= item.end);
  statusDot.dataset.status = state.status;
  setToggleIcon(toggleBtn, state.status);
  progressText.textContent = `${state.total > 0 ? state.currentIndex + 1 : 0} / ${state.total}`;
  progressText.title = state.error ?? "";
  report(state.status, state.currentIndex, state.total);
  if (state.status === "idle") clearActive();
}
function exitSelectionMode(resumeIndex = preSelectionIndex) {
  if (!selectionMode) return;
  selectionMode = false;
  const clamped = sentences.length > 0 ? Math.max(0, Math.min(sentences.length - 1, resumeIndex)) : 0;
  player.load(sentences, clamped);
}
function handleTransportAction(action) {
  exitSelectionMode(preSelectionIndex);
  if (action === "stop") player.stop();
  else if (action === "next") void player.next();
  else void player.prev();
}
var player = new OrcaAudioPlayer(synth, {
  onStateChange: updateTransport,
  onSentenceStart: (index) => {
    if (selectionMode) return;
    activateSentence(index);
  },
  onFinish: () => {
    if (selectionMode) {
      exitSelectionMode(preSelectionIndex);
    }
  }
});
function applySettings(settings) {
  const skipChanged = settings.skipCodeBlocks !== currentSettings.skipCodeBlocks;
  currentSettings = settings;
  speedSelect.value = normalizeSpeedOption(settings.speed);
  providerSelect.value = settings.provider;
  skipCodeToggle.checked = settings.skipCodeBlocks;
  player.setSpeed(settings.speed);
  player.setProviderOverrides({ ...resolveProviderOverrides(settings), speed: settings.speed });
  if (skipChanged && lastText !== null) renderDocument(lastText);
}
function applyTheme(colorScheme) {
  document.documentElement.classList.toggle("light", colorScheme === "light");
  document.documentElement.classList.toggle("dark", colorScheme === "dark");
}
var selectedText = "";
var selectionAnchor = null;
function hidePopover() {
  if (selectionRaf !== null) {
    window.cancelAnimationFrame(selectionRaf);
    selectionRaf = null;
  }
  selectionPopover.hidden = true;
}
function scheduleSelectionPopover() {
  if (selectionRaf !== null) return;
  selectionRaf = window.requestAnimationFrame(() => {
    selectionRaf = null;
    showPopoverForSelection();
  });
}
function showPopoverForSelection() {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) {
    hidePopover();
    return;
  }
  const range = selection.getRangeAt(0);
  if (!article.contains(range.commonAncestorContainer)) {
    hidePopover();
    return;
  }
  const text = selection.toString().trim();
  if (!text) {
    hidePopover();
    return;
  }
  selectedText = text;
  selectionAnchor = range.startContainer;
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    hidePopover();
    return;
  }
  selectionPopover.hidden = false;
  const width = selectionPopover.offsetWidth;
  const height = selectionPopover.offsetHeight;
  const desiredLeft = rect.left + rect.width / 2 - width / 2;
  selectionPopover.style.left = `${Math.max(8, Math.min(window.innerWidth - width - 8, desiredLeft))}px`;
  selectionPopover.style.top = `${rect.top - height - 8 > 8 ? rect.top - height - 8 : rect.bottom + 8}px`;
}
function findSentenceIndex(node) {
  if (!node) return -1;
  const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
  const span = element?.closest(".or-sentence");
  if (span) {
    const value = Number(span.dataset.sentenceIndex);
    if (Number.isInteger(value) && value >= 0 && value < sentences.length) return value;
  }
  const rect = element?.getBoundingClientRect();
  if (!rect) return -1;
  for (let i = 0; i < sentenceElements.length; i++) {
    if (sentenceElements[i].getBoundingClientRect().bottom >= rect.top) return i;
  }
  return sentences.length - 1;
}
tocToggle.addEventListener("click", () => {
  const collapsed = tocSidebar.classList.toggle("or-hidden");
  tocToggle.setAttribute("aria-expanded", String(!collapsed));
});
prevBtn.addEventListener("click", () => handleTransportAction("prev"));
toggleBtn.addEventListener("click", () => void player.toggle());
nextBtn.addEventListener("click", () => handleTransportAction("next"));
stopBtn.addEventListener("click", () => handleTransportAction("stop"));
speedSelect.addEventListener("change", () => {
  const speed = Number(speedSelect.value);
  currentSettings = { ...currentSettings, speed };
  player.setSpeed(speed);
  player.setProviderOverrides({
    ...resolveProviderOverrides(currentSettings, providerSelect.value),
    speed
  });
  void orca.plugin.request("settings.update", { patch: { speed } }).catch(() => {
  });
});
providerSelect.addEventListener("change", () => {
  const provider = providerSelect.value;
  currentSettings = { ...currentSettings, provider };
  player.setProviderOverrides({
    ...resolveProviderOverrides(currentSettings, provider),
    speed: Number(speedSelect.value)
  });
  void orca.plugin.request("settings.update", { patch: { provider } }).catch(() => {
  });
});
skipCodeToggle.addEventListener("change", () => {
  const skipCodeBlocks = skipCodeToggle.checked;
  currentSettings = { ...currentSettings, skipCodeBlocks };
  if (lastText !== null) renderDocument(lastText);
  void orca.plugin.request("settings.update", { patch: { skipCodeBlocks } }).catch(() => {
  });
});
autoScrollToggle.addEventListener("change", () => {
  autoScroll = autoScrollToggle.checked;
});
document.addEventListener("keydown", (event) => {
  const el = event.target;
  const tag = el?.tagName;
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || el?.isContentEditable || el?.closest?.("button, a")) return;
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.code === "Space" || event.key === " ") {
    event.preventDefault();
    void player.toggle();
  } else if (event.key === "ArrowLeft") {
    event.preventDefault();
    handleTransportAction("prev");
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    handleTransportAction("next");
  } else if (event.key === "Escape") {
    if (!selectionPopover.hidden) hidePopover();
    else {
      exitSelectionMode();
      player.stop();
    }
  }
});
article.addEventListener("mouseup", showPopoverForSelection);
article.addEventListener("keyup", showPopoverForSelection);
document.addEventListener("selectionchange", scheduleSelectionPopover);
readerScroll.addEventListener("scroll", hidePopover);
document.addEventListener("pointerdown", (event) => {
  if (selectionPopover.hidden) return;
  const target = event.target;
  if (target instanceof Node && selectionPopover.contains(target)) return;
  hidePopover();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") hidePopover();
});
speakSelectionBtn.addEventListener("click", () => {
  const text = selectedText;
  hidePopover();
  window.getSelection()?.removeAllRanges();
  if (!text) return;
  const chunks = splitIntoSentences(text, {
    maxChars: 260,
    skipCodeBlocks: currentSettings.skipCodeBlocks
  });
  if (chunks.length === 0) return;
  const selectionSentences = chunks.map((chunk, id) => ({
    id,
    text: chunk.text
  }));
  if (!selectionMode) {
    preSelectionIndex = activeIndex >= 0 ? activeIndex : player.getState().currentIndex;
  }
  clearActive();
  selectionMode = true;
  player.load(selectionSentences, 0);
  void player.play(0);
});
readFromHereBtn.addEventListener("click", () => {
  const index = findSentenceIndex(selectionAnchor);
  hidePopover();
  window.getSelection()?.removeAllRanges();
  if (index >= 0) {
    exitSelectionMode(index);
    void player.jumpTo(index, true);
  }
});
window.addEventListener("beforeunload", () => {
  if (selectionRaf !== null) {
    window.cancelAnimationFrame(selectionRaf);
    selectionRaf = null;
  }
  for (const disposable of disposables) {
    disposable?.dispose();
  }
  player.dispose();
});
async function init() {
  disposables.push(orca.on("theme", ({ colorScheme }) => applyTheme(colorScheme)));
  disposables.push(
    orca.plugin.on("transport.command", (command) => {
      switch (command.action) {
        case "toggle":
          void player.toggle();
          break;
        case "stop":
          handleTransportAction("stop");
          break;
        case "next":
          handleTransportAction("next");
          break;
        case "prev":
          handleTransportAction("prev");
          break;
      }
    })
  );
  disposables.push(
    orca.plugin.on("settings.changed", ({ settings }) => applySettings(settings))
  );
  try {
    const { settings } = await orca.plugin.request("settings.read", {});
    applySettings(settings);
  } catch {
  }
  const documentDisposable = orca.document?.onDidChange((doc) => {
    if (doc.content.kind !== "text" || doc.content.text === lastText) return;
    renderDocument(doc.content.text);
  });
  if (documentDisposable) disposables.push(documentDisposable);
}
void init();
