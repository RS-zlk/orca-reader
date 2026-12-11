// shared/pdf-cmaps.ts
var TextCMapReaderFactory = class {
  baseUrl;
  isCompressed;
  constructor({ baseUrl = null, isCompressed = true } = {}) {
    this.baseUrl = baseUrl;
    this.isCompressed = isCompressed;
  }
  async fetch({ name }) {
    if (!this.baseUrl || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(this.baseUrl)) throw new Error("A local relative CMap base URL is required");
    if (!this.isCompressed) throw new Error("Only packed CMaps are supported");
    if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error("Invalid CMap name");
    const url = `${this.baseUrl}${name}.txt`;
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Unable to load CMap at ${url}: HTTP ${response.status}`);
    const text = await response.text();
    const decoded = atob(text);
    return { cMapData: Uint8Array.from(decoded, (char) => char.charCodeAt(0)), isCompressed: true };
  }
};

// shared/static-i18n.ts
var staticMessages = {
  "zh-CN": {
    "static_37f25e094c07": "/ 0 \u9875",
    "static_f5dad9abbbc9": "0 \u53E5",
    "static_66323fdf7f3f": "Edge TTS (\u514D\u8D39 + \u8BCD\u7EA7\u65F6\u95F4\u6233)",
    "static_8e8c7be6d713": "Edge TTS \u81EA\u5B9A\u4E49\u97F3\u8272\u540D",
    "static_feb77bc80df8": "Edge TTS \u97F3\u8272",
    "static_b0088d8251a2": "Fish Audio (\u9AD8\u8D28\u91CF + \u8BCD\u7EA7\u65F6\u95F4\u6233)",
    "static_e05e73cc1309": "Fish \u6A21\u578B",
    "static_f86b135759be": "Fish \u97F3\u8272 ID (reference_id)",
    "static_f354cc449ffd": "Markdown \u6587\u6863",
    "static_5525c565f600": "OpenAI \u517C\u5BB9 / \u672C\u5730 TTS",
    "static_53c06d41fdec": "OpenAI\u517C\u5BB9",
    "static_81879bebf7fb": "PDF \u9605\u8BFB\u5668",
    "static_10539f487987": "TTS \u5F15\u64CE",
    "static_1a2231e6859f": "alloy \u6216 zf_xiaobei",
    "static_18fddba3fcf9": "kokoro \u6216 tts-1",
    "static_108ca3765af8": "macOS \u7CFB\u7EDF\u8BED\u97F3",
    "static_eb9ce6efec73": "macOS \u7CFB\u7EDF\u8BED\u97F3 (\u79BB\u7EBF\u515C\u5E95)",
    "static_d706a8537413": "macOS \u8BED\u97F3",
    "static_3fdb1433f762": "s3-pro-free (\u514D\u8D39)",
    "static_9127a914b6ee": "\u4E0A\u4E00\u53E5",
    "static_40a09ccee8f6": "\u4E0A\u4E00\u53E5 (\u2190)",
    "static_2774dcd2025e": "\u4E0B\u4E00\u53E5",
    "static_5ffd2c6f7ba0": "\u4E0B\u4E00\u53E5 (\u2192)",
    "static_3933b440f5c1": "\u4ECE\u6B64\u5904\u8D77\u8BFB",
    "static_65ef61d4d608": "\u4EE3\u7801\u5757\u4EC5\u6717\u8BFB\u4E00\u53E5\u63D0\u793A\uFF0C\u4E0D\u9010\u884C\u6717\u8BFB",
    "static_bb79ec7c152f": "\u4FDD\u5B58\u8BBE\u7F6E",
    "static_6483c89bc615": "\u4FEE\u6539\u540E\u8BF7\u4FDD\u5B58\u8BBE\u7F6E",
    "static_a17f70a8d3d6": "\u505C\u6B62",
    "static_9ef02cb22079": "\u505C\u6B62 (Esc)",
    "static_c620893e29da": "\u5173\u95ED\u63D0\u793A",
    "static_5ccdbb4d5e38": "\u5207\u6362 TTS \u5F15\u64CE",
    "static_09f1bbedf369": "\u5207\u6362\u6587\u6863",
    "static_06f29eb37f68": "\u5237\u65B0 Agent \u56DE\u590D",
    "static_d18ba7f9a1c0": "\u5237\u65B0 Edge TTS \u97F3\u8272\u5217\u8868",
    "static_a2e3f510feee": "\u5237\u65B0\u5DE5\u4F5C\u533A\u6587\u6863",
    "static_c37ef750f918": "\u53BB\u9875\u7709",
    "static_f7ddef87e2f0": "\u53CD\u8272",
    "static_daa604b50859": "\u53CD\u8272\u62A4\u773C",
    "static_754bd193aa7a": "\u53E5\u5B50\u8FDB\u5EA6",
    "static_20d42974343a": "\u5728\u6B64\u8F93\u5165\u6216\u6309 \u2318V \u7C98\u8D34\u6587\u672C\uFF08\u7C98\u8D34\u540E\u81EA\u52A8\u5206\u53E5\u6717\u8BFB\uFF0C\u2318/Ctrl+Enter \u7ACB\u5373\u6717\u8BFB\uFF09\u2026",
    "static_718aa566ecfc": "\u5982 Tingting\u3001Sinji\u3001Samantha\uFF08\u7559\u7A7A\u7528\u7CFB\u7EDF\u9ED8\u8BA4\uFF09",
    "static_44a00c46b2a5": "\u5DE5\u4F5C\u53F0\u89C6\u56FE",
    "static_25e74dceac64": "\u5F53\u524D",
    "static_ebae21597bb1": "\u5FEB\u901F\u5207\u6362 TTS \u5F15\u64CE",
    "static_466047fe2516": "\u62D6\u62FD .pdf / .md / .txt \u6587\u4EF6\u5230\u6B64\u5904\uFF0C\u6216\u70B9\u51FB\u5DE5\u4F5C\u533A\u6587\u6863\u914D\u5408\u5DE6\u4FA7\u9605\u8BFB\u5668\u4F34\u8BFB",
    "static_21925350deba": "\u64AD\u653E",
    "static_304cf3563191": "\u64AD\u653E (Space)",
    "static_17f83c4b685f": "\u64AD\u653E\u63A7\u5236\u680F",
    "static_e3f1a503e0fa": "\u64AD\u653E\u8BED\u901F",
    "static_d7f48a059cf3": "\u653E\u5927",
    "static_dd8421372fc6": "\u6574\u9875",
    "static_1069127253fa": "\u6587\u6863",
    "static_863a3341e3a2": "\u6587\u6863\u76EE\u5F55",
    "static_71b6771bc789": "\u663E\u793A",
    "static_4263e9cdd6a1": "\u663E\u793A / \u9690\u85CF\u76EE\u5F55",
    "static_8a9e7d431f6f": "\u6682\u65E0\u6717\u8BFB\u5185\u5BB9\u3002\u7C98\u8D34\u6587\u672C\u3001\u8BFB\u53D6\u526A\u8D34\u677F\uFF0C\u6216\u5728 Agent \u56DE\u590D\u4E2D\u70B9\u51FB\u300C\u6717\u8BFB\u300D\u3002",
    "static_a83ab1ba9ae4": "\u6717\u8BFB\u6587\u672C",
    "static_c1ad6d264660": "\u6717\u8BFB\u65F6\u81EA\u52A8\u6EDA\u52A8\u5230\u5F53\u524D\u53E5",
    "static_2fed363e6163": "\u6717\u8BFB\u9009\u4E2D",
    "static_a44598f11874": "\u6717\u8BFB\u961F\u5217\uFF08\u70B9\u51FB\u4EFB\u610F\u53E5\u8DF3\u8F6C\uFF09",
    "static_cc8c3423f29f": "\u672A\u52A0\u8F7D\u5185\u5BB9",
    "static_c73fa3a5f73d": "\u672A\u6253\u5F00\u6587\u6863",
    "static_41d63e0920a3": "\u672C\u5730\u670D\u52A1\u53EF\u7559\u7A7A",
    "static_a9631e77f9bf": "\u672C\u5730\u97F3\u9891\u7F13\u5B58",
    "static_337fd1954883": "\u6B63\u5728\u52A0\u8F7D Agent \u4F1A\u8BDD\u56DE\u590D\u2026",
    "static_67e039e71720": "\u6B63\u5728\u626B\u63CF\u5F53\u524D\u5DE5\u4F5C\u533A\u6587\u6863\u2026",
    "static_84fcd70d4280": "\u6E05\u7A7A",
    "static_011dbeb0eb1a": "\u6E05\u7A7A\u97F3\u9891\u7F13\u5B58",
    "static_6d215f52724e": "\u6EDA\u5C4F",
    "static_20b1ab2b62d9": "\u7559\u7A7A\u4F7F\u7528\u9ED8\u8BA4\u97F3\u8272",
    "static_dae828fe4fb7": "\u7B2C",
    "static_9be6b92c73e1": "\u7F13\u5B58\u7EDF\u8BA1\u52A0\u8F7D\u4E2D\u2026",
    "static_11f8516f82b1": "\u7F29\u5C0F",
    "static_2b5e6814a33e": "\u81EA\u52A8\u64AD\u62A5\u65B0\u56DE\u590D",
    "static_2fb6f72a9630": "\u81EA\u52A8\u6EDA\u5C4F",
    "static_c8b26e164caa": "\u81EA\u5B9A\u4E49 Edge \u97F3\u8272\u540D\uFF0C\u5982 zh-CN-XiaoxiaoNeural",
    "static_02e4b9720eb8": "\u81EA\u5B9A\u4E49\u97F3\u8272 ID\u2026",
    "static_9554b98200c5": "\u81EA\u9009\u6587\u672C",
    "static_918fbe068955": "\u81EA\u9009\u6717\u8BFB\u6587\u672C",
    "static_7debf9cb0372": "\u8BBE\u7F6E",
    "static_747374775d00": "\u8BED\u901F",
    "static_03eea68aa32c": "\u8BED\u97F3\u670D\u52A1",
    "static_c3df92f9098d": "\u8BFB\u526A\u8D34\u677F",
    "static_ef8439ca4d68": "\u8DF3\u8F6C\u9875\u7801",
    "static_749dd4a4b99a": "\u8DF3\u8FC7\u4EE3\u7801",
    "static_a01e17e6a4b4": "\u8DF3\u8FC7\u4EE3\u7801\u5757",
    "static_84cd994920b3": "\u8F93\u5165 Fish Audio Bearer Token",
    "static_9711aaae4a4e": "\u8FC7\u6EE4 PDF \u9875\u7709\u9875\u811A",
    "static_0dd32bb431b3": "\u8FC7\u6EE4\u9875\u7709\u9875\u811A",
    "static_ecef782dfa50": "\u9002\u5BBD",
    "static_366e1c1cf564": "\u9002\u5E94\u5BBD\u5EA6",
    "static_5892ffcb0906": "\u9002\u5E94\u5BBD\u5EA6 (\u23180)",
    "static_9fd1f6379474": "\u9002\u5E94\u6574\u9875",
    "static_c649f4399ab1": "\u9009\u62E9\u672C\u5730 PDF / MD",
    "static_9a22e79125a6": "\u901A\u7528\u4E0E\u5F15\u64CE",
    "static_b5fc5d6b07dd": "\u91CD\u7F6E\u4E3A 100%",
    "static_ff34b8f76fd7": "\u9ED8\u8BA4 TTS \u5F15\u64CE"
  },
  "en": {
    "static_37f25e094c07": "/ 0 pages",
    "static_f5dad9abbbc9": "0 sentences",
    "static_66323fdf7f3f": "Edge TTS (Free + Word Timing)",
    "static_8e8c7be6d713": "Custom Edge TTS voice",
    "static_feb77bc80df8": "Edge TTS Voice",
    "static_b0088d8251a2": "Fish Audio (High Quality + Word Timing)",
    "static_e05e73cc1309": "Fish Model",
    "static_f86b135759be": "Fish Voice ID (reference_id)",
    "static_f354cc449ffd": "Markdown Document",
    "static_5525c565f600": "OpenAI-Compatible / Local TTS",
    "static_53c06d41fdec": "OpenAI-Compatible",
    "static_81879bebf7fb": "PDF Reader",
    "static_10539f487987": "TTS Engine",
    "static_1a2231e6859f": "alloy or zf_xiaobei",
    "static_18fddba3fcf9": "kokoro or tts-1",
    "static_108ca3765af8": "macOS Voice",
    "static_eb9ce6efec73": "macOS Voice (Offline)",
    "static_d706a8537413": "macOS Voice",
    "static_3fdb1433f762": "s3-pro-free (Free)",
    "static_9127a914b6ee": "Previous sentence",
    "static_40a09ccee8f6": "Previous sentence (\u2190)",
    "static_2774dcd2025e": "Next sentence",
    "static_5ffd2c6f7ba0": "Next sentence (\u2192)",
    "static_3933b440f5c1": "Read from here",
    "static_65ef61d4d608": "Read a short notice instead of each line of code",
    "static_bb79ec7c152f": "Save Settings",
    "static_6483c89bc615": "Save changes to apply settings",
    "static_a17f70a8d3d6": "Stop",
    "static_9ef02cb22079": "Stop (Esc)",
    "static_c620893e29da": "Dismiss notification",
    "static_5ccdbb4d5e38": "Change TTS engine",
    "static_09f1bbedf369": "Change document",
    "static_06f29eb37f68": "Refresh agent replies",
    "static_d18ba7f9a1c0": "Refresh Edge TTS voices",
    "static_a2e3f510feee": "Refresh workspace documents",
    "static_c37ef750f918": "Filter headers",
    "static_f7ddef87e2f0": "Invert",
    "static_daa604b50859": "Invert colors",
    "static_754bd193aa7a": "Sentence progress",
    "static_20d42974343a": "Type or paste text (\u2318V); press \u2318/Ctrl+Enter to read aloud\u2026",
    "static_718aa566ecfc": "For example, Tingting, Sinji, or Samantha (blank uses system default)",
    "static_44a00c46b2a5": "Workspace views",
    "static_25e74dceac64": "Active",
    "static_ebae21597bb1": "Quickly change TTS engine",
    "static_466047fe2516": "Drop a .pdf, .md or .txt file here, or select a workspace document to read along.",
    "static_21925350deba": "Play",
    "static_304cf3563191": "Play (Space)",
    "static_17f83c4b685f": "Playback controls",
    "static_e3f1a503e0fa": "Playback speed",
    "static_d7f48a059cf3": "Zoom in",
    "static_dd8421372fc6": "Fit page",
    "static_1069127253fa": "Documents",
    "static_863a3341e3a2": "Table of contents",
    "static_71b6771bc789": "Show",
    "static_4263e9cdd6a1": "Show or hide table of contents",
    "static_8a9e7d431f6f": "Nothing to read yet. Paste text, read the clipboard, or choose Read on an agent reply.",
    "static_a83ab1ba9ae4": "Read text",
    "static_c1ad6d264660": "Automatically scroll to the current sentence",
    "static_2fed363e6163": "Read selection",
    "static_a44598f11874": "Reading queue (select a sentence to jump)",
    "static_cc8c3423f29f": "Nothing loaded",
    "static_c73fa3a5f73d": "No document open",
    "static_41d63e0920a3": "Leave blank for a local service",
    "static_a9631e77f9bf": "Local audio cache",
    "static_337fd1954883": "Loading agent replies\u2026",
    "static_67e039e71720": "Scanning workspace documents\u2026",
    "static_84fcd70d4280": "Clear",
    "static_011dbeb0eb1a": "Clear Audio Cache",
    "static_6d215f52724e": "Auto-scroll",
    "static_20b1ab2b62d9": "Leave blank to use the default voice",
    "static_dae828fe4fb7": "Page",
    "static_9be6b92c73e1": "Loading cache statistics\u2026",
    "static_11f8516f82b1": "Zoom out",
    "static_2b5e6814a33e": "Automatically read new replies",
    "static_2fb6f72a9630": "Auto-scroll",
    "static_c8b26e164caa": "Custom Edge voice, e.g. zh-CN-XiaoxiaoNeural",
    "static_02e4b9720eb8": "Custom voice ID\u2026",
    "static_9554b98200c5": "Text",
    "static_918fbe068955": "Text to read aloud",
    "static_7debf9cb0372": "Settings",
    "static_747374775d00": "Speed",
    "static_03eea68aa32c": "Speech provider",
    "static_c3df92f9098d": "Read clipboard",
    "static_ef8439ca4d68": "Go to page",
    "static_749dd4a4b99a": "Skip code",
    "static_a01e17e6a4b4": "Skip code blocks",
    "static_84cd994920b3": "Enter Fish Audio bearer token",
    "static_9711aaae4a4e": "Filter PDF headers and footers",
    "static_0dd32bb431b3": "Filter headers and footers",
    "static_ecef782dfa50": "Fit width",
    "static_366e1c1cf564": "Fit width",
    "static_5892ffcb0906": "Fit width (\u23180)",
    "static_9fd1f6379474": "Fit page",
    "static_c649f4399ab1": "Choose local PDF / MD",
    "static_9a22e79125a6": "General and engines",
    "static_b5fc5d6b07dd": "Reset to 100%",
    "static_ff34b8f76fd7": "Default TTS engine"
  }
};

// shared/dynamic-i18n.ts
var dynamicMessages = {
  "zh-CN": {
    "dynamic_891d3990d9f8": "\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5",
    "dynamic_9e636642d6d4": "\u521A\u521A",
    "dynamic_cc8c3423f29f": "\u672A\u52A0\u8F7D\u5185\u5BB9",
    "dynamic_55730293c357": "\u6587\u6863\u4F34\u8BFB",
    "dynamic_21925350deba": "\u64AD\u653E",
    "dynamic_304cf3563191": "\u64AD\u653E (Space)",
    "dynamic_300ee3dee4dc": "\u52A0\u8F7D\u4E2D\u2026",
    "dynamic_130448bce675": "\u6682\u505C",
    "dynamic_92260842fc9a": "\u6682\u505C (Space)",
    "dynamic_1fc1afc5c55e": "\u7EE7\u7EED",
    "dynamic_10c984e71573": "\u7EE7\u7EED (Space)",
    "dynamic_a44598f11874": "\u6717\u8BFB\u961F\u5217\uFF08\u70B9\u51FB\u4EFB\u610F\u53E5\u8DF3\u8F6C\uFF09",
    "dynamic_8a9e7d431f6f": "\u6682\u65E0\u6717\u8BFB\u5185\u5BB9\u3002\u7C98\u8D34\u6587\u672C\u3001\u8BFB\u53D6\u526A\u8D34\u677F\uFF0C\u6216\u5728 Agent \u56DE\u590D\u4E2D\u70B9\u51FB\u300C\u6717\u8BFB\u300D\u3002",
    "dynamic_2e9808693d20": "\u8BF7\u8F93\u5165\u6216\u7C98\u8D34\u8981\u6717\u8BFB\u7684\u6587\u672C",
    "dynamic_133ddb234aaf": "\u5F53\u524D\u5185\u5BB9\u6E05\u6D17\u540E\u6CA1\u6709\u53EF\u6717\u8BFB\u7684\u6587\u672C",
    "dynamic_9554b98200c5": "\u81EA\u9009\u6587\u672C",
    "dynamic_09f1bbedf369": "\u5207\u6362\u6587\u6863",
    "dynamic_7630f8d4b78f": "\u6536\u8D77\u5217\u8868",
    "dynamic_f5dad9abbbc9": "0 \u53E5",
    "dynamic_5e588970680c": "\uFF08\u5DF2\u6062\u590D\u4E0A\u6B21\u4F4D\u7F6E\uFF09",
    "dynamic_f7a8830294a6": "\u672A\u80FD\u4ECE\u8BE5 PDF \u63D0\u53D6\u5230\u53EF\u6717\u8BFB\u6587\u672C\uFF08\u53EF\u80FD\u662F\u626B\u63CF\u7248\u56FE\u7247 PDF\uFF09\u3002",
    "dynamic_c5800580a7b7": "\u8BE5\u6587\u6863\u6E05\u6D17\u540E\u6CA1\u6709\u53EF\u6717\u8BFB\u7684\u6587\u672C\u3002",
    "dynamic_3d2a16634a87": "\u672A\u68C0\u6D4B\u5230\u672C\u5730\u5DE5\u4F5C\u533A\uFF0C\u8BF7\u70B9\u51FB\u4E0A\u65B9\u6309\u94AE\u9009\u62E9\u672C\u5730 PDF / MD \u6587\u4EF6\u6216\u76F4\u63A5\u62D6\u62FD\u5230\u6B64\u5904\u3002",
    "dynamic_0e33744ad93c": "\u6B63\u5728\u6253\u5F00 PDF\u2026",
    "dynamic_01fdcad378e2": "\u6B63\u5728\u89E3\u6790\u6587\u6863\u2026",
    "dynamic_18f06e1568cb": "\u672A\u80FD\u4ECE\u8BE5\u6587\u6863\u63D0\u53D6\u5230\u53EF\u6717\u8BFB\u6587\u672C",
    "dynamic_a6a5da9b8d66": "\u4EC5\u652F\u6301 .pdf\u3001.md\u3001.markdown\u3001.mdx\u3001.txt \u6587\u6863",
    "dynamic_e85061cdc904": "\u526A\u8D34\u677F\u4E3A\u7A7A\u6216\u4E0D\u542B\u53EF\u6717\u8BFB\u6587\u672C",
    "dynamic_c7f36d7a79e0": "\u526A\u8D34\u677F\u5185\u5BB9",
    "dynamic_5e6dc9ee7cd2": "\u8BE5\u4F1A\u8BDD\u6682\u65E0\u53EF\u6717\u8BFB\u7684\u56DE\u590D\u5185\u5BB9",
    "dynamic_2694fa2ae145": "\u6682\u672A\u68C0\u6D4B\u5230 Agent \u56DE\u590D\uFF0C\u70B9\u51FB\u4E0A\u65B9\u300C\u5237\u65B0\u56DE\u590D\u300D\u83B7\u53D6\u6700\u65B0\u4F1A\u8BDD\u3002",
    "dynamic_16abc1998773": "\u672A\u547D\u540D\u4F1A\u8BDD",
    "dynamic_8f84b8a07c19": "\u6717\u8BFB",
    "dynamic_02e4b9720eb8": "\u81EA\u5B9A\u4E49\u97F3\u8272 ID\u2026",
    "dynamic_9829af1faa48": "\u5DF2\u4E0E\u5F53\u524D\u914D\u7F6E\u540C\u6B65",
    "dynamic_cb84a961b0ed": "\u8BBE\u7F6E\u5DF2\u4FDD\u5B58",
    "dynamic_1cd7ca30ada8": "\u7F13\u5B58\u7EDF\u8BA1\u6682\u4E0D\u53EF\u7528",
    "dynamic_bb0e7e01aa8d": "\u9690\u85CF",
    "dynamic_71b6771bc789": "\u663E\u793A",
    "dynamic_b035e280075e": "\u6709\u672A\u4FDD\u5B58\u7684\u4FEE\u6539",
    "dynamic_6644f06197a4": "\u4FDD\u5B58\u4E2D\u2026",
    "dynamic_a83ab1ba9ae4": "\u6717\u8BFB\u6587\u672C",
    "dynamic_025d2da94450": "\u6653\u6653 (\u5973\u58F0 \xB7 \u4E2D\u6587\u666E\u901A\u8BDD)",
    "dynamic_305d0b587a9a": "\u4E91\u5E0C (\u7537\u58F0 \xB7 \u4E2D\u6587\u666E\u901A\u8BDD)",
    "dynamic_0e34facb082d": "\u6653\u4F0A (\u5973\u58F0 \xB7 \u4E2D\u6587\u666E\u901A\u8BDD)",
    "dynamic_e6b9ab455190": "\u4E91\u5065 (\u7537\u58F0 \xB7 \u4E2D\u6587\u666E\u901A\u8BDD)",
    "dynamic_7189e1250e6c": "\u66C9\u4F73 (\u5973\u8072 \xB7 \u7CB5\u8A9E)",
    "dynamic_8f61640f8ee7": "\u66C9\u81FB (\u5973\u8072 \xB7 \u570B\u8A9E)",
    "dynamic_c3ff66f19f15": "{n} \u5206\u949F\u524D",
    "dynamic_ed24b63e968e": "{n} \u5C0F\u65F6\u524D",
    "dynamic_f35a0d32a47c": "{count} \u53E5",
    "dynamic_2d95bd2bfb96": "{title}\uFF08\u70B9\u51FB\u4EFB\u610F\u53E5\u8DF3\u8F6C\uFF09",
    "dynamic_bc556b77bb45": "{pos} / {total} \u53E5{suffix}",
    "dynamic_6130384c260e": "{page} (\u65E0\u6587\u672C)",
    "dynamic_ffd611cf7c1b": "/ {pages} \u9875",
    "dynamic_53127ce6e91d": "\u5DE5\u4F5C\u533A\u300C{workspace}\u300D\u6682\u65E0 .pdf / .md / .txt \u6587\u6863\uFF0C\u53EF\u76F4\u63A5\u70B9\u51FB\u4E0A\u65B9\u9009\u62E9\u672C\u5730\u6587\u4EF6\u6216\u62D6\u62FD\u6253\u5F00\u3002",
    "dynamic_203332236353": "\u626B\u63CF\u5DE5\u4F5C\u533A\u6587\u6863\u5931\u8D25\uFF1A{error}",
    "dynamic_5743492a2972": "\u6B63\u5728\u89E3\u6790 PDF \u7B2C {page} / {pages} \u9875\u2026",
    "dynamic_d7e07206dc32": "\u5DF2\u6062\u590D\u4E0A\u6B21\u9605\u8BFB\u4F4D\u7F6E\uFF08\u7B2C {index} \u53E5\uFF09",
    "dynamic_e2834f3deb94": "\u6587\u6863\u89E3\u6790\u5931\u8D25\uFF1A{error}",
    "dynamic_1070297f7018": "\u6B63\u5728\u8BFB\u53D6 {name}\u2026",
    "dynamic_42921f2c6475": "\u6B63\u5728\u8BFB\u53D6 {name} ({percent}%)\u2026",
    "dynamic_f6b7d0df27e1": "\u8BFB\u53D6\u5DE5\u4F5C\u533A\u6587\u6863\u5931\u8D25\uFF1A{error}",
    "dynamic_bae73f44ccaa": "\u8BFB\u53D6\u672C\u5730\u6587\u4EF6\u5931\u8D25\uFF1A{error}",
    "dynamic_277edd25009a": "\u7B2C {page} \u9875\u6CA1\u6709\u53EF\u6717\u8BFB\u7684\u6587\u672C",
    "dynamic_9b549d2255af": "\u8BFB\u53D6\u526A\u8D34\u677F\u5931\u8D25\uFF1A{error}",
    "dynamic_ac502343db38": "{agent} \u56DE\u590D",
    "dynamic_02562e27172d": "\u52A0\u8F7D Agent \u56DE\u590D\u5931\u8D25\uFF1A{error}",
    "dynamic_8144ab74ff51": "\u4FDD\u5B58\u5931\u8D25\uFF1A{error}",
    "dynamic_4ca57ce853f0": "\u4FDD\u5B58\u8BBE\u7F6E\u5931\u8D25\uFF1A{error}",
    "dynamic_b0ce772521c2": "\u5DF2\u7F13\u5B58 {entries} \u6761 \xB7 {used} / {max}",
    "dynamic_c38080c3e9aa": "\u5DF2\u6E05\u7A7A {count} \u6761\u672C\u5730\u7F13\u5B58\u97F3\u9891",
    "dynamic_a078fcaa9d89": "\u6E05\u7A7A\u7F13\u5B58\u5931\u8D25\uFF1A{error}",
    "dynamic_712133a67e5d": "{agent} \u56DE\u590D"
  },
  "en": {
    "dynamic_891d3990d9f8": "The operation failed. Try again.",
    "dynamic_9e636642d6d4": "Just now",
    "dynamic_cc8c3423f29f": "Nothing loaded",
    "dynamic_55730293c357": "Document reader",
    "dynamic_21925350deba": "Play",
    "dynamic_304cf3563191": "Play (Space)",
    "dynamic_300ee3dee4dc": "Loading\u2026",
    "dynamic_130448bce675": "Pause",
    "dynamic_92260842fc9a": "Pause (Space)",
    "dynamic_1fc1afc5c55e": "Resume",
    "dynamic_10c984e71573": "Resume (Space)",
    "dynamic_a44598f11874": "Reading queue (select a sentence to jump)",
    "dynamic_8a9e7d431f6f": "Nothing to read yet. Paste text, read the clipboard, or choose Read on an agent reply.",
    "dynamic_2e9808693d20": "Type or paste text to read aloud",
    "dynamic_133ddb234aaf": "No readable text remains after processing",
    "dynamic_9554b98200c5": "Selected text",
    "dynamic_09f1bbedf369": "Change document",
    "dynamic_7630f8d4b78f": "Hide list",
    "dynamic_f5dad9abbbc9": "0 sentences",
    "dynamic_5e588970680c": " (position restored)",
    "dynamic_f7a8830294a6": "No readable text was found in this PDF (it may be a scanned image).",
    "dynamic_c5800580a7b7": "No readable text remains in this document after processing.",
    "dynamic_3d2a16634a87": "No local workspace found. Choose a local PDF or Markdown file above, or drop one here.",
    "dynamic_0e33744ad93c": "Opening PDF\u2026",
    "dynamic_01fdcad378e2": "Parsing document\u2026",
    "dynamic_18f06e1568cb": "No readable text was found in this document",
    "dynamic_a6a5da9b8d66": "Only .pdf, .md, .markdown, .mdx, and .txt files are supported",
    "dynamic_e85061cdc904": "The clipboard is empty or contains no readable text",
    "dynamic_c7f36d7a79e0": "Clipboard",
    "dynamic_5e6dc9ee7cd2": "This session has no reply to read aloud",
    "dynamic_2694fa2ae145": "No agent replies found. Select Refresh to check for new replies.",
    "dynamic_16abc1998773": "Untitled session",
    "dynamic_8f84b8a07c19": "Read",
    "dynamic_02e4b9720eb8": "Custom voice ID\u2026",
    "dynamic_9829af1faa48": "Synced with current settings",
    "dynamic_cb84a961b0ed": "Settings saved",
    "dynamic_1cd7ca30ada8": "Cache statistics unavailable",
    "dynamic_bb0e7e01aa8d": "Hide",
    "dynamic_71b6771bc789": "Show",
    "dynamic_b035e280075e": "Unsaved changes",
    "dynamic_6644f06197a4": "Saving\u2026",
    "dynamic_a83ab1ba9ae4": "Text to read aloud",
    "dynamic_025d2da94450": "Xiaoxiao (Female \xB7 Mandarin)",
    "dynamic_305d0b587a9a": "Yunxi (Male \xB7 Mandarin)",
    "dynamic_0e34facb082d": "Xiaoyi (Female \xB7 Mandarin)",
    "dynamic_e6b9ab455190": "Yunjian (Male \xB7 Mandarin)",
    "dynamic_7189e1250e6c": "HiuGaai (Female \xB7 Cantonese)",
    "dynamic_8f61640f8ee7": "HsiaoChen (Female \xB7 Mandarin)",
    "dynamic_c3ff66f19f15": "{n} minutes ago",
    "dynamic_ed24b63e968e": "{n} hours ago",
    "dynamic_f35a0d32a47c": "{count} sentences",
    "dynamic_2d95bd2bfb96": "{title} (select a sentence to jump)",
    "dynamic_bc556b77bb45": "{pos} / {total} sentences{suffix}",
    "dynamic_6130384c260e": "{page} (no text)",
    "dynamic_ffd611cf7c1b": "/ {pages} pages",
    "dynamic_53127ce6e91d": "No .pdf, .md, or .txt files in workspace \u201C{workspace}\u201D. Choose or drop a local file.",
    "dynamic_203332236353": "Could not scan workspace documents: {error}",
    "dynamic_5743492a2972": "Parsing PDF page {page} / {pages}\u2026",
    "dynamic_d7e07206dc32": "Restored reading position (sentence {index})",
    "dynamic_e2834f3deb94": "Could not parse document: {error}",
    "dynamic_1070297f7018": "Reading {name}\u2026",
    "dynamic_42921f2c6475": "Reading {name} ({percent}%)\u2026",
    "dynamic_f6b7d0df27e1": "Could not read workspace document: {error}",
    "dynamic_bae73f44ccaa": "Could not read local file: {error}",
    "dynamic_277edd25009a": "Page {page} has no readable text",
    "dynamic_9b549d2255af": "Could not read the clipboard: {error}",
    "dynamic_ac502343db38": "{agent} reply",
    "dynamic_02562e27172d": "Could not load agent replies: {error}",
    "dynamic_8144ab74ff51": "Could not save: {error}",
    "dynamic_4ca57ce853f0": "Could not save settings: {error}",
    "dynamic_b0ce772521c2": "Cached {entries} \xB7 {used} / {max}",
    "dynamic_c38080c3e9aa": "Cleared {count} cached audio entries",
    "dynamic_a078fcaa9d89": "Could not clear cache: {error}",
    "dynamic_712133a67e5d": "{agent} reply"
  }
};

// shared/i18n.ts
var messages = {
  "zh-CN": {
    ...staticMessages["zh-CN"],
    ...dynamicMessages["zh-CN"],
    play: "\u64AD\u653E",
    pause: "\u6682\u505C",
    resume: "\u7EE7\u7EED",
    loading: "\u52A0\u8F7D\u4E2D\u2026",
    stop: "\u505C\u6B62",
    previous: "\u4E0A\u4E00\u53E5",
    next: "\u4E0B\u4E00\u53E5",
    options: "\u9009\u9879",
    speed: "\u8BED\u901F",
    clipboardEmpty: "\u526A\u8D34\u677F\u4E3A\u7A7A\uFF0C\u8BF7\u5148\u590D\u5236\u9700\u8981\u6717\u8BFB\u7684\u6587\u5B57\u3002",
    clipboardFailed: "\u8BFB\u53D6\u526A\u8D34\u677F\u5931\u8D25\uFF1A{error}",
    clipboardTitle: "\u526A\u8D34\u677F\u5185\u5BB9",
    agentEmpty: "\u672A\u627E\u5230\u53EF\u6717\u8BFB\u7684\u5927\u6A21\u578B\u56DE\u590D\u3002",
    agentFailed: "\u8BFB\u53D6\u5927\u6A21\u578B\u56DE\u590D\u5931\u8D25\uFF1A{error}",
    agentTitle: "\u5927\u6A21\u578B\u56DE\u590D",
    statusHint: "\u70B9\u51FB\u64AD\u653E/\u6682\u505C",
    statusLoading: "\u52A0\u8F7D",
    statusPaused: "\u6682\u505C",
    emptySpeech: "\u5F85\u6717\u8BFB\u6587\u672C\u4E0D\u80FD\u4E3A\u7A7A",
    tooLong: "\u5355\u53E5\u957F\u5EA6 {length} \u8D85\u8FC7\u4E0A\u9650 {max} \u5B57\u7B26\uFF0C\u8BF7\u5148\u5206\u53E5",
    fishKeyMissing: "\u8BF7\u5148\u5728\u8BBE\u7F6E\u4E2D\u586B\u5199 Fish Audio API Key\uFF0C\u6216\u9009\u62E9\u65E0\u9700\u5BC6\u94A5\u7684 Edge TTS \u6216 macOS \u8BED\u97F3\u3002",
    paragraphPause: "\u6682\u505C\u6717\u8BFB",
    paragraphResume: "\u7EE7\u7EED\u6717\u8BFB",
    paragraphPlay: "\u4ECE\u672C\u6BB5\u6717\u8BFB",
    pdfCanvasError: "\u65E0\u6CD5\u521B\u5EFA PDF \u753B\u5E03",
    pdfLoading: "\u6B63\u5728\u8BFB\u53D6 PDF\u2026",
    pdfEmpty: "\u6CA1\u6709\u53EF\u6717\u8BFB\u7684\u6587\u672C",
    pdfRestored: "\u5DF2\u6062\u590D\u4E0A\u6B21\u9605\u8BFB\u4F4D\u7F6E",
    pdfFailed: "PDF \u52A0\u8F7D\u5931\u8D25\uFF1A{error}",
    markdownTitle: "Markdown \u6587\u6863",
    jump: "\u70B9\u51FB\u8DF3\u8F6C",
    codeOmitted: "\uFF08\u6B64\u5904\u7701\u7565\u4E00\u6BB5\u4EE3\u7801\uFF09",
    codeOmittedLang: "\uFF08\u6B64\u5904\u7701\u7565\u4E00\u6BB5 {language} \u4EE3\u7801\uFF09",
    readingWidth: "\u9605\u8BFB\u5BBD\u5EA6",
    widthCompact: "\u7D27\u51D1 (72ch)",
    widthMedium: "\u9002\u4E2D (96ch)",
    widthWide: "\u5BBD\u5C4F (120ch)",
    widthFull: "\u6EE1\u5BBD (100%)",
    language: "\u8BED\u8A00",
    languageAuto: "\u8DDF\u968F\u7CFB\u7EDF",
    chinese: "\u7B80\u4F53\u4E2D\u6587",
    english: "English",
    playbackFailed: "\u64AD\u653E\u5931\u8D25\uFF1A{error}",
    synthesisFailed: "TTS \u5408\u6210\u5931\u8D25\uFF1A{error}",
    statusIdle: "\u672A\u64AD\u653E",
    statusPlaying: "\u64AD\u653E\u4E2D",
    statusLoadingLabel: "\u52A0\u8F7D\u4E2D",
    statusPausedLabel: "\u5DF2\u6682\u505C",
    progressLabel: "\u6717\u8BFB\u8FDB\u5EA6",
    progressValue: "{current} / {total} \u53E5\uFF0C{status}",
    freeVoices: "Edge TTS \u548C macOS \u7CFB\u7EDF\u8BED\u97F3\u514D\u8D39\u4F7F\u7528\uFF0C\u65E0\u9700 API Key\u3002",
    fishTimeout: "Fish Audio \u8BF7\u6C42\u8D85\u65F6",
    fishFailed: "Fish Audio \u8BF7\u6C42\u5931\u8D25",
    fishHttp: "Fish Audio \u8BF7\u6C42\u5931\u8D25 (HTTP {status})",
    fishHttpDetails: "Fish Audio \u8BF7\u6C42\u5931\u8D25 (HTTP {status}): {details}",
    invalidFile: "\u4EC5\u5141\u8BB8\u8BFB\u53D6 .pdf / .md / .txt \u6587\u6863",
    outsideWorkspace: "\u6587\u4EF6\u8DEF\u5F84\u4E0D\u5728\u5F53\u524D Orca \u5DE5\u4F5C\u533A\u8303\u56F4\u5185",
    notFile: "\u76EE\u6807\u4E0D\u662F\u666E\u901A\u6587\u4EF6",
    fileTooLarge: "\u6587\u6863\u8D85\u8FC7 64 MB \u5927\u5C0F\u4E0A\u9650",
    openaiHttp: "OpenAI \u517C\u5BB9 TTS \u8BF7\u6C42\u5931\u8D25 (HTTP {status}): {details}",
    edgeNoAudio: "Edge TTS \u672A\u8FD4\u56DE\u97F3\u9891",
    edgeInvalidFrame: "Edge TTS \u97F3\u9891\u6570\u636E\u5E27\u65E0\u6548",
    edgeInvalidHeader: "Edge TTS \u97F3\u9891\u6570\u636E\u5E27\u5934\u65E0\u6548",
    macOnly: "macOS \u7CFB\u7EDF\u8BED\u97F3\u4EC5\u5728 macOS \u4E0A\u53EF\u7528"
  },
  en: {
    ...staticMessages.en,
    ...dynamicMessages.en,
    play: "Play",
    pause: "Pause",
    resume: "Resume",
    loading: "Loading\u2026",
    stop: "Stop",
    previous: "Previous sentence",
    next: "Next sentence",
    options: "Options",
    speed: "Speed",
    clipboardEmpty: "The clipboard is empty. Copy some text to read aloud.",
    clipboardFailed: "Could not read the clipboard: {error}",
    clipboardTitle: "Clipboard",
    agentEmpty: "No agent reply is available to read aloud.",
    agentFailed: "Could not read the agent reply: {error}",
    agentTitle: "Agent reply",
    statusHint: "Click to play or pause",
    statusLoading: "Loading",
    statusPaused: "Paused",
    emptySpeech: "Text to read aloud cannot be empty",
    tooLong: "The sentence has {length} characters; split it into sentences of at most {max} characters.",
    fishKeyMissing: "Add a Fish Audio API key in Settings, or choose Edge TTS or macOS voice without a key.",
    paragraphPause: "Pause reading",
    paragraphResume: "Resume reading",
    paragraphPlay: "Read from this paragraph",
    pdfCanvasError: "Could not create the PDF canvas",
    pdfLoading: "Loading PDF\u2026",
    pdfEmpty: "No text is available to read",
    pdfRestored: "Restored your reading position",
    pdfFailed: "Could not load PDF: {error}",
    markdownTitle: "Markdown Document",
    jump: "Jump to section",
    codeOmitted: "(Code block omitted)",
    codeOmittedLang: "({language} code block omitted)",
    readingWidth: "Reading width",
    widthCompact: "Compact (72ch)",
    widthMedium: "Medium (96ch)",
    widthWide: "Wide (120ch)",
    widthFull: "Full width (100%)",
    language: "Language",
    languageAuto: "System Default",
    chinese: "\u7B80\u4F53\u4E2D\u6587",
    english: "English",
    playbackFailed: "Playback failed: {error}",
    synthesisFailed: "Speech synthesis failed: {error}",
    statusIdle: "Idle",
    statusPlaying: "Playing",
    statusLoadingLabel: "Loading",
    statusPausedLabel: "Paused",
    progressLabel: "Reading progress",
    progressValue: "{current} / {total} sentences, {status}",
    freeVoices: "Edge TTS and macOS voices are free and do not require an API key.",
    fishTimeout: "Fish Audio request timed out",
    fishFailed: "Fish Audio request failed",
    fishHttp: "Fish Audio request failed (HTTP {status})",
    fishHttpDetails: "Fish Audio request failed (HTTP {status}): {details}",
    invalidFile: "Only .pdf, .md, and .txt files can be read",
    outsideWorkspace: "The file is outside the current Orca workspace",
    notFile: "The selected path is not a regular file",
    fileTooLarge: "The document exceeds the 64 MB size limit",
    openaiHttp: "OpenAI-compatible TTS failed (HTTP {status}): {details}",
    edgeNoAudio: "Edge TTS returned no audio",
    edgeInvalidFrame: "Invalid Edge TTS audio frame",
    edgeInvalidHeader: "Invalid Edge TTS audio frame header",
    macOnly: "macOS say TTS is only available on macOS"
  }
};
function resolveLocale(setting, hostLocale, browserLocale) {
  if (setting === "zh-CN" || setting === "en") return setting;
  const locale2 = hostLocale?.trim() || browserLocale?.trim() || (typeof navigator !== "undefined" ? navigator.language : "");
  return /^zh/i.test(locale2) ? "zh-CN" : "en";
}
function t(locale2, key, params = {}) {
  return messages[locale2][key].replace(/\{(\w+)\}/g, (match, name) => Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match);
}
function translateExistingMessage(text, from, to, depth = 0) {
  if (from === to || !text || depth > 1) return text;
  for (const key of Object.keys(messages.en)) {
    const template = messages[from][key];
    const names = [];
    let pattern = "^", position = 0;
    for (const match of template.matchAll(/\{(\w+)\}/g)) {
      pattern += template.slice(position, match.index).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([\\s\\S]*?)";
      names.push(match[1]);
      position = match.index + match[0].length;
    }
    pattern += template.slice(position).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$";
    const matched = new RegExp(pattern).exec(text);
    if (!matched) continue;
    const params = {};
    names.forEach((name, index) => {
      const value = matched[index + 1];
      params[name] = name === "error" ? translateExistingMessage(value, from, to, depth + 1) : value;
    });
    return t(to, key, params);
  }
  return text;
}
function applyI18nToDom(locale2, root = document) {
  if (typeof root.querySelectorAll !== "function") return;
  const isDocumentContent = (node) => typeof node.closest === "function" && Boolean(node.closest(".or-md-article, .or-pdf-pages, #workspace-docs-list, #sentence-list, #doc-sentence-list, #agent-list"));
  root.querySelectorAll("[data-i18n]").forEach((node) => {
    if (isDocumentContent(node)) return;
    const key = node.dataset.i18n;
    if (key && key in messages.en) node.textContent = t(locale2, key);
  });
  for (const attr of ["title", "placeholder", "aria-label"]) {
    root.querySelectorAll(`[data-i18n-${attr}]`).forEach((node) => {
      if (isDocumentContent(node)) return;
      const key = node.getAttribute(`data-i18n-${attr}`);
      if (key && key in messages.en) node.setAttribute(attr, t(locale2, key));
    });
  }
}

// shared/doc-key.ts
function docKeyForPdfBytes(bytes) {
  let hash = 2166136261;
  const feed = (value) => {
    hash = Math.imul(hash ^ value, 16777619);
  };
  for (let i = 0; i < Math.min(1024, bytes.length); i++) feed(bytes[i]);
  for (let i = Math.max(0, Math.floor(bytes.length / 2) - 512); i < Math.min(bytes.length, Math.floor(bytes.length / 2) + 512); i++) feed(bytes[i]);
  for (let i = Math.max(1024, bytes.length - 1024); i < bytes.length; i++) feed(bytes[i]);
  return `pdf-${bytes.length}-${(hash >>> 0).toString(16)}`;
}
function docKeyForText(rawText) {
  const text = rawText.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return `md:${text.length.toString(36)}:${(hash >>> 0).toString(36)}`;
}

// panel/panel.ts
import * as pdfjsLib from "../editor/pdf/vendor/pdf.min.mjs";

// src/text/splitter.ts
var DEFAULT_MAX_CHARS = 260;
var FENCED_CODE_PATTERN = /^```([^\n`]*)\n([\s\S]*?)^```[ \t]*$/gm;
var INLINE_TOKEN = "\0";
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
function codeBlockPlaceholder(langRaw, locale2 = "zh-CN") {
  const lang = langRaw.trim().split(/\s+/)[0] ?? "";
  if (locale2 === "en") return lang === "" ? "(Code block omitted)" : `(${lang} code block omitted)`;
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
      return codeBlockPlaceholder(langRaw, options.locale);
    }
  );
  const inlineCode = [];
  text = text.replace(/`([^`\n]+)`/g, (_match, code) => {
    inlineCode.push(code);
    return `${INLINE_TOKEN}C${inlineCode.length - 1}${INLINE_TOKEN}`;
  });
  text = text.replace(/<!--[\s\S]*?-->/g, "");
  text = text.replace(/^\s*\[[^\]]+\]:\s*\S+[^\n]*$/gm, "");
  text = text.replace(/<\/?[a-zA-Z][a-zA-Z0-9-]*(?:[ \t]+[a-zA-Z_:][\w:.-]*[ \t]*=[ \t]*(?:"[^"<>\n]*"|'[^'<>\n]*'|[^\s<>`=]+))*[ \t]*\/?>/g, "");
  const lines = text.split("\n");
  const cleanedLines = [];
  let inTable = false;
  const isSeparator = (line) => {
    const cells = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|");
    return line.includes("|") && cells.every((cell) => /^\s*:?-+:?\s*$/.test(cell));
  };
  const cellCount = (line) => {
    let value = line.trim().replace(/^\|/, "");
    if (value.endsWith("|") && !value.endsWith("\\|")) value = value.slice(0, -1);
    let count = 1, ticks = 0;
    for (let i = 0; i < value.length; i++) {
      if (value[i] === "\\" && value[i + 1] === "|") {
        i++;
        continue;
      }
      if (value[i] === "`") {
        let end = i + 1;
        while (value[end] === "`") end++;
        const length = end - i;
        if (!ticks) ticks = length;
        else if (ticks === length) ticks = 0;
        i = end - 1;
        continue;
      }
      if (value[i] === "|" && !ticks) count++;
    }
    return count;
  };
  const speechTableLine = (line) => {
    let output = "", code = 0;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === "\\" && line[i + 1] === "|") {
        output += "|";
        i++;
        continue;
      }
      if (char === "`") {
        let end = i + 1;
        while (line[end] === "`") end++;
        const length = end - i;
        if (!code) code = length;
        else if (code === length) code = 0;
        output += line.slice(i, end);
        i = end - 1;
        continue;
      }
      output += char === "|" && !code ? " " : char;
    }
    return output.trim();
  };
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    if (isSeparator(line) && lineIndex > 0 && lines[lineIndex - 1].includes("|") && cellCount(line) === cellCount(lines[lineIndex - 1])) {
      inTable = true;
      cleanedLines.push("");
      continue;
    }
    const next = lines[lineIndex + 1] ?? "";
    const header = line.includes("|") && isSeparator(next) && cellCount(line) === cellCount(next);
    if (inTable && !line.includes("|")) inTable = false;
    if (isHorizontalRuleLine(line)) {
      cleanedLines.push("");
      continue;
    }
    let current = header || inTable ? speechTableLine(line) : line;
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
  let prefix = "ORCAREADERCODETOKEN";
  while (text.includes(prefix)) prefix += "X";
  const languages = [];
  const marked = skipCodeBlocks ? text.replace(FENCED_CODE_PATTERN, (_match, langRaw) => {
    const index2 = languages.push(langRaw.trim().split(/\s+/)[0] ?? "") - 1;
    return `${prefix}${index2}END`;
  }) : text;
  const prepared = options.stripMarkdown === true ? cleanMarkdownForSpeech(marked, { skipCodeBlocks: false, locale: options.locale }) : marked.replace(/\r\n?/g, "\n");
  const generated = [];
  const tokenPattern = new RegExp(`${prefix}(\\d+)END`, "g");
  let working = "", cursor = 0;
  for (const match of prepared.matchAll(tokenPattern)) {
    working += prepared.slice(cursor, match.index);
    const language = languages[Number(match[1])];
    const start = working.length;
    working += codeBlockPlaceholder(language, options.locale);
    generated.push({ start, end: working.length, language });
    cursor = match.index + match[0].length;
  }
  working += prepared.slice(cursor);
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
    const occurrences = generated.filter((item) => item.start >= chunk.startOffset && item.end <= chunk.endOffset);
    if (occurrences.length) {
      let offset = chunk.startOffset;
      chunk.generatedCodeParts = [];
      for (const item of occurrences) {
        chunk.generatedCodeParts.push(working.slice(offset, item.start), { language: item.language });
        offset = item.end;
      }
      chunk.generatedCodeParts.push(working.slice(offset, chunk.endOffset));
      chunk.isCodePlaceholder = occurrences.length === 1 && chunk.startOffset === occurrences[0].start && chunk.endOffset === occurrences[0].end;
    }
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
function generatedSentenceText(parts, locale2) {
  return normalizeSpokenWhitespace(parts.map((part) => typeof part === "string" ? part : codeBlockPlaceholder(part.language, locale2)).join(""));
}

// editor/pdf/pdf-text.ts
var RADICAL_FALLBACK = { "\u2EC5": "\u89C1", "\u2EC6": "\u89D2", "\u2EDA": "\u9875", "\u2FA0": "\u9875", "\u2FB4": "\u9875", "\u2F42": "\u6587", "\u2ED6": "\u8F66", "\u2ECF": "\u957F", "\u2ED8": "\u9752", "\u2EE2": "\u9A6C", "\u2EE6": "\u9C7C", "\u2EE8": "\u9EA6", "\u2EED": "\u9F7F", "\u2EF3": "\u9F9F" };
function normalizePdfChar(ch) {
  const mapped = RADICAL_FALLBACK[ch];
  if (mapped) return mapped;
  const code = ch.charCodeAt(0);
  if (code >= 11904 && code <= 12255) return ch.normalize("NFKC");
  return ch;
}
function normalizePdfStr(str) {
  let out = "";
  for (let i = 0; i < str.length; i++) out += normalizePdfChar(str[i]);
  return out;
}
function extractSingleColumnChinesePage(items, options) {
  const entries = [];
  items.forEach((item, index) => {
    if (typeof item.str !== "string" || !item.str) return;
    entries.push({ item, index, x: item.transform[4] ?? 0, y: item.transform[5] ?? 0, height: Math.abs(item.transform[3] ?? 0) || item.height || 12 });
  });
  const lines = [];
  for (const e of entries.sort((a, b) => b.y - a.y || a.x - b.x)) {
    let line = lines.find((l) => Math.abs(l.y - e.y) <= Math.max(l.height, e.height) * 0.45);
    if (!line) {
      line = { entries: [], y: e.y, height: e.height, x: e.x };
      lines.push(line);
    }
    line.entries.push(e);
    line.height = Math.max(line.height, e.height);
    line.x = Math.min(line.x, e.x);
  }
  lines.sort((a, b) => b.y - a.y);
  for (const line of lines) {
    line.entries.sort((a, b) => a.x - b.x);
    const sizes = line.entries.filter((e) => e.item.str.trim()).map((e) => ({ height: e.height, weight: e.item.str.trim().length })).sort((a, b) => a.height - b.height);
    const halfway = sizes.reduce((sum, size) => sum + size.weight, 0) / 2;
    let weight = 0;
    for (const size of sizes) {
      weight += size.weight;
      if (weight >= halfway) {
        line.height = size.height;
        break;
      }
    }
  }
  let filteredCount = 0;
  const kept = lines.filter((line, lineIdx) => {
    const text = normalizePdfStr(line.entries.map((e) => e.item.str).join("")).trim();
    const headerRatio = options.headerRatio ?? 0.065;
    const footerRatio = options.footerRatio ?? 0.065;
    const relativeY = (line.y - (options.pageBottom ?? 0)) / options.pageHeight;
    const zone = relativeY > 1 - headerRatio || relativeY < footerRatio;
    const outerZone = relativeY > 0.86 || relativeY < 0.14;
    const isEdgeLine = lineIdx === 0 || lineIdx === lines.length - 1;
    const number = /^(?:[-–—·]\s*)?(?:第\s*)?\d+\s*(?:页(?:\s*共\s*\d+\s*页)?|\/\s*\d+)?\s*(?:[-–—·])?$/.test(text);
    const year = /^\d{4}$/.test(text);
    const terminal = /[。！？!?][”’」』》）)]*\s*$/.test(text);
    const remove = options.filterHeaderFooter !== false && (zone && text.length <= 40 && !terminal && (!year || outerZone) || number && (outerZone || !year && isEdgeLine));
    if (remove) filteredCount += line.entries.length;
    return !remove;
  });
  const heights = kept.map((l) => l.height).sort((a, b) => a - b);
  const median = heights.length ? (heights[Math.floor((heights.length - 1) / 2)] + heights[Math.floor(heights.length / 2)]) / 2 : 12;
  const steps = [];
  for (let i = 1; i < kept.length; i++) {
    const dy = kept[i - 1].y - kept[i].y;
    if (dy > median * 0.6 && dy < median * 3) steps.push(dy);
  }
  steps.sort((a, b) => a - b);
  const medianStep = steps.length ? (steps[Math.floor((steps.length - 1) / 2)] + steps[Math.floor(steps.length / 2)]) / 2 : median * 1.5;
  const paraGapThreshold = Math.max(median * 1.7, medianStep * 1.55);
  const paragraphs = [];
  let current = { text: "", map: [], minX: Infinity };
  const append = (s, refs) => {
    current.text += s;
    current.map.push(...refs);
  };
  const flush = () => {
    if (current.text.trim()) paragraphs.push(current);
    current = { text: "", map: [], minX: Infinity };
  };
  let previous;
  const cjkOrPunct = /[\u2e80-\u2fdf\u3000-\u303f\u3400-\u9fff\uf900-\ufaff\uff01-\uff65]/;
  for (const line of kept) {
    const lineText = normalizePdfStr(line.entries.map((e) => e.item.str).join(""));
    const dy = previous ? previous.y - line.y : 0;
    const endsSentence = /[。！？!?；;.]\s*[”’」』》）)]*\s*$/.test(current.text);
    const previousText = previous?.entries.map((e) => e.item.str).join("").trim() ?? "";
    const headingJump = previous && (previous.height > median * 1.2 && previous.height > line.height * 1.2 && previousText.length < 80 || line.height > median * 1.2 && line.height > previous.height * 1.2 && lineText.trim().length < 80);
    const indent = previous && endsSentence && line.x - previous.x > line.height * 1.4;
    const listItem = /^\s*(?:\d{1,3}[.、)）](?!\d)|[（(]\d{1,3}[）)]|[•●▪◦])\s*\S/.test(lineText);
    const sentenceGap = endsSentence && dy > medianStep * 1.3 && dy > median * 1.4;
    if (previous && (dy > paraGapThreshold || headingJump || indent || listItem || sentenceGap)) flush();
    current.first ??= line;
    current.minX = Math.min(current.minX, line.x);
    if (current.text) {
      const last = current.text.at(-1) ?? "";
      const first = lineText.charAt(0);
      if (/[A-Za-z]-$/.test(current.text) && /[A-Za-z]/.test(first)) {
        current.text = current.text.slice(0, -1);
        current.map.pop();
      } else if (!(cjkOrPunct.test(last) && cjkOrPunct.test(first)) && !/\s/.test(last) && !/\s/.test(first)) append(" ", [null]);
    }
    let prevEntry;
    for (const e of line.entries) {
      if (prevEntry) {
        const last = current.text.at(-1) ?? "";
        const first = normalizePdfChar(e.item.str[0] ?? "");
        if (e.x - (prevEntry.x + prevEntry.item.width) > prevEntry.height * 0.22 && !(cjkOrPunct.test(last) && cjkOrPunct.test(first)) && !/\s/.test(last) && !/\s/.test(first)) append(" ", [null]);
      }
      for (let i = 0; i < e.item.str.length; i++) {
        const norm = normalizePdfChar(e.item.str[i]);
        const refs = Array.from({ length: norm.length }, () => ({ itemIndex: e.index, charInItem: i }));
        append(norm, refs);
      }
      prevEntry = e;
    }
    previous = line;
  }
  flush();
  const sentences = [];
  const resultParagraphs = [];
  for (const paragraph of paragraphs) {
    const firstSentenceIndex = sentences.length;
    const paragraphIndex = resultParagraphs.length;
    let text = "";
    const map = [];
    for (let i = 0; i < paragraph.text.length; i++) {
      const ch = paragraph.text[i];
      if (/\s/.test(ch)) {
        if (!text || text.endsWith(" ")) continue;
        text += " ";
        map.push(paragraph.map[i] ?? null);
      } else {
        text += ch;
        map.push(paragraph.map[i] ?? null);
      }
    }
    const chunks = splitIntoSentences(text, { maxChars: options.maxChars ?? 260 });
    if (chunks.length > 1 && /^\d{1,3}\.$/.test(chunks[0].text) && chunks[1].endOffset - chunks[0].startOffset <= (options.maxChars ?? 260)) {
      const first = chunks.shift();
      const next = chunks[0];
      next.startOffset = first.startOffset;
      next.text = text.slice(next.startOffset, next.endOffset).trim();
    }
    for (const chunk of chunks) {
      const spans = [];
      for (let i = chunk.startOffset; i < chunk.endOffset; i++) {
        const ref = map[i];
        if (!ref) continue;
        const offset = i - chunk.startOffset;
        const last = spans.at(-1);
        if (last && last.itemIndex === ref.itemIndex && last.endInItem === ref.charInItem && last.sentenceEnd === offset) {
          last.endInItem++;
          last.sentenceEnd++;
        } else spans.push({ pageNumber: options.pageNumber, itemIndex: ref.itemIndex, startInItem: ref.charInItem, endInItem: ref.charInItem + 1, sentenceStart: offset, sentenceEnd: offset + 1 });
      }
      sentences.push({ pageNumber: options.pageNumber, paragraphIndex, text: chunk.text, spans });
    }
    if (sentences.length > firstSentenceIndex && paragraph.first) resultParagraphs.push({ paragraphIndex, pageNumber: options.pageNumber, firstSentenceIndex, lastSentenceIndex: sentences.length - 1, anchorX: paragraph.first.x, anchorY: paragraph.first.y, anchorHeight: paragraph.first.height, minX: paragraph.minX });
  }
  return { sentences, paragraphs: resultParagraphs, filteredCount };
}

// panel/pdf-pages.ts
async function readRawPdfPage(page, pageNumber) {
  const content = await page.getTextContent();
  const items = content.items.map(
    (item) => "str" in item ? item : { str: "", transform: [1, 0, 0, 1, 0, 0], width: 0, height: 0 }
  );
  const pageBottom = page.view[1] ?? 0;
  return { pageNumber, pageBottom, pageHeight: (page.view[3] ?? 0) - pageBottom, items };
}
function buildPdfSentencesFromPages(rawPages, filterHeaderFooter) {
  const sentences = [];
  const pageStartIndices = /* @__PURE__ */ new Map();
  for (const page of rawPages) {
    const result = extractSingleColumnChinesePage(page.items, {
      pageNumber: page.pageNumber,
      pageHeight: page.pageHeight,
      pageBottom: page.pageBottom,
      filterHeaderFooter
    });
    for (const sentence of result.sentences) {
      if (!pageStartIndices.has(page.pageNumber)) pageStartIndices.set(page.pageNumber, sentences.length);
      sentences.push({ id: sentences.length, text: sentence.text, page: page.pageNumber });
    }
  }
  return { sentences, pageStartIndices };
}

// src/tts/types.ts
var DEFAULT_SETTINGS = {
  language: "auto",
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
  deferredPrefetch = /* @__PURE__ */ new Set();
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
    const requestedText = sentence.text;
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
        result = await this.synthesize(requestedText, overrides, controller.signal);
      } finally {
        this.active--;
        this.wakeNextSlot();
        if (!controller.signal.aborted) this.prefetch();
      }
      if (controller.signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (generation !== this.cacheGeneration || this.disposed) throw new Error("Audio request is stale");
      const binary = atob(result.audioBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      if (generation !== this.cacheGeneration || this.disposed) throw new Error("Audio request is stale");
      const url = URL.createObjectURL(new Blob([bytes], { type: result.mimeType || "audio/mpeg" }));
      const item = { result, url };
      if (sentence.text === requestedText) this.cache.set(index, item);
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
      if (this.cache.has(index) || this.inFlight.has(index) || this.deferredPrefetch.has(index)) continue;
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
    this.deferredPrefetch.delete(index);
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
  load(sentences, startIndex = 0) {
    ++this.playGeneration;
    this.detach();
    this.invalidateCache();
    this.deferredPrefetch.clear();
    this.sentences = sentences.slice();
    this.currentIndex = Math.max(0, Math.min(this.sentences.length - 1, Math.floor(startIndex) || 0));
    this.audioOffsetSec = 0;
    this.currentAudio = null;
    this.status = "idle";
    this.emit();
  }
  /** Change one generated queue item without interrupting current playback. */
  updateSentenceText(index, text) {
    const sentence = this.sentences[index];
    if (!sentence || sentence.text === text) return;
    sentence.text = text;
    const cached = this.cache.get(index);
    if (cached) {
      this.cache.delete(index);
      if (cached.url !== this.currentAudio?.url) URL.revokeObjectURL(cached.url);
    }
    const currentIsActive = index === this.currentIndex && this.status !== "idle";
    if (!currentIsActive) {
      this.cancelRequests((candidate) => candidate === index);
      this.deferredPrefetch.add(index);
    }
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

// panel/panel.ts
pdfjsLib.GlobalWorkerOptions.workerSrc = "../editor/pdf/vendor/pdf.worker.min.mjs";
var locale = resolveLocale("auto", orca.locale);
var ICON_PLAY = '<svg class="or-icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 4 19 12 7 20 7 4" fill="currentColor" /></svg>';
var ICON_PAUSE = '<svg class="or-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor" /><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor" /></svg>';
var ICON_LOADING = '<svg class="or-icon or-spin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" opacity="0.25" /><path d="M21 12a9 9 0 0 0-9-9" /></svg>';
var SUPPORTED_DOC_EXTS = /* @__PURE__ */ new Set([".pdf", ".md", ".markdown", ".mdx", ".txt"]);
var BUILTIN_EDGE_VOICES = [
  { id: "zh-CN-XiaoxiaoNeural", name: t(locale, "dynamic_025d2da94450"), locale: "zh-CN", provider: "edge-tts" },
  { id: "zh-CN-YunxiNeural", name: t(locale, "dynamic_305d0b587a9a"), locale: "zh-CN", provider: "edge-tts" },
  { id: "zh-CN-XiaoyiNeural", name: t(locale, "dynamic_0e34facb082d"), locale: "zh-CN", provider: "edge-tts" },
  { id: "zh-CN-YunjianNeural", name: t(locale, "dynamic_e6b9ab455190"), locale: "zh-CN", provider: "edge-tts" },
  { id: "zh-HK-HiuGaaiNeural", name: t(locale, "dynamic_7189e1250e6c"), locale: "zh-HK", provider: "edge-tts" },
  { id: "zh-TW-HsiaoChenNeural", name: t(locale, "dynamic_8f61640f8ee7"), locale: "zh-TW", provider: "edge-tts" },
  { id: "en-US-AriaNeural", name: "Aria (Female \xB7 en-US)", locale: "en-US", provider: "edge-tts" },
  { id: "en-US-GuyNeural", name: "Guy (Male \xB7 en-US)", locale: "en-US", provider: "edge-tts" }
];
var CUSTOM_VOICE_OPTION = "__custom__";
function byId(id) {
  const el = document.getElementById(id);
  if (!el) {
    throw new Error(`Missing required element #${id}`);
  }
  return el;
}
function formatError(err) {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === "string" && err.trim()) return err;
  return t(locale, "dynamic_891d3990d9f8");
}
function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function formatRelativeTime(ts) {
  if (!Number.isFinite(ts) || ts <= 0) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1e3));
  if (diffSec < 60) return t(locale, "dynamic_9e636642d6d4");
  if (diffSec < 3600) return t(locale, "dynamic_c3ff66f19f15", { n: Math.floor(diffSec / 60) });
  if (diffSec < 86400) return t(locale, "dynamic_ed24b63e968e", { n: Math.floor(diffSec / 3600) });
  const d = new Date(ts);
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hour = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${month}-${day} ${hour}:${min}`;
}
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
function applyTheme(colorScheme) {
  document.documentElement.classList.toggle("dark", colorScheme === "dark");
  document.documentElement.classList.toggle("light", colorScheme === "light");
}
var statusDot = byId("status-dot");
var sourceTitleEl = byId("source-title");
var sentenceProgressEl = byId("sentence-progress");
var playbackStatusEl = byId("playback-status");
var readingProgress = byId("reading-progress");
var btnPrev = byId("btn-prev");
var btnToggle = byId("btn-toggle");
var btnNext = byId("btn-next");
var btnStop = byId("btn-stop");
var speedSelect = byId("speed-select");
var providerSelect = byId("provider-select");
var tabButtons = Array.from(document.querySelectorAll(".or-tab[data-tab]"));
var tabPanels = {
  docs: byId("tabpanel-docs"),
  text: byId("tabpanel-text"),
  agent: byId("tabpanel-agent"),
  settings: byId("tabpanel-settings")
};
var docPickerCard = byId("doc-picker-card");
var btnChooseDoc = byId("btn-choose-doc");
var docFileInput = byId("doc-file-input");
var docsWorkspaceNameEl = byId("docs-workspace-name");
var btnRefreshDocs = byId("btn-refresh-docs");
var workspaceDocsListEl = byId("workspace-docs-list");
var docReaderCard = byId("doc-reader-card");
var docActiveBadgeEl = byId("doc-active-badge");
var docActiveNameEl = byId("doc-active-name");
var btnToggleDocPicker = byId("btn-toggle-doc-picker");
var docPageJumpEl = byId("doc-page-jump");
var docPageSelect = byId("doc-page-select");
var docPageTotalEl = byId("doc-page-total");
var docProgressMetaEl = byId("doc-progress-meta");
var docLoadingStatusEl = byId("doc-loading-status");
var docSentenceListEl = byId("doc-sentence-list");
var textInput = byId("custom-text-input");
var btnReadText = byId("btn-read-text");
var btnReadClipboard = byId("btn-read-clipboard");
var btnClearText = byId("btn-clear-text");
var chkSkipCode = byId("chk-skip-code");
var queueLabelEl = byId("queue-label");
var queueCountEl = byId("queue-count");
var sentenceListEl = byId("sentence-list");
var btnRefreshAgent = byId("btn-refresh-agent");
var chkAutoReadAgent = byId("chk-auto-read-agent");
var agentListEl = byId("agent-list");
var settingsForm = byId("settings-form");
var settingLanguage = byId("setting-language");
var settingProvider = byId("setting-provider");
var settingSkipCode = byId("setting-skip-code");
var settingFilterPdf = byId("setting-filter-pdf");
var settingFishKey = byId("setting-fish-key");
var settingFishModel = byId("setting-fish-model");
var settingFishRef = byId("setting-fish-ref");
var settingFishUrl = byId("setting-fish-url");
var settingEdgeVoiceSelect = byId("setting-edge-voice-select");
var settingEdgeVoice = byId("setting-edge-voice");
var btnRefreshEdgeVoices = byId("btn-refresh-edge-voices");
var settingOpenaiUrl = byId("setting-openai-url");
var settingOpenaiKey = byId("setting-openai-key");
var settingOpenaiModel = byId("setting-openai-model");
var settingOpenaiVoice = byId("setting-openai-voice");
var settingMacosVoice = byId("setting-macos-voice");
var macosVoiceOptions = byId("macos-voice-options");
var cacheStatsEl = byId("cache-stats");
var btnClearCache = byId("btn-clear-cache");
var settingsStatusEl = byId("settings-status");
var toastBanner = byId("toast-banner");
var toastMessage = byId("toast-message");
var toastClose = byId("toast-close");
var state = {
  activeTab: "text",
  activeOwner: "text",
  settings: { ...DEFAULT_SETTINGS },
  textSentences: [],
  textSourceTitle: t(locale, "dynamic_cc8c3423f29f"),
  textSourceKey: "dynamic_cc8c3423f29f",
  textSourceParams: {},
  textCurrentIndex: 0,
  textRawSource: null,
  textCleanMarkdown: false,
  doc: null,
  docPickerCollapsed: false,
  workspaceName: null,
  workspaceDocs: [],
  docsLoadedOnce: false,
  selectedWorkspacePath: null,
  status: "idle",
  agentReplies: [],
  edgeVoices: [...BUILTIN_EDGE_VOICES],
  lastReportKey: "",
  toastTimer: null
};
var docLoadGeneration = 0;
var settingsFormDirty = false;
var activePdfLoadingTask = null;
function cancelPendingPdfLoad() {
  if (!activePdfLoadingTask) return;
  const task = activePdfLoadingTask;
  activePdfLoadingTask = null;
  void task.destroy().catch(() => {
  });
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
var textSentenceRowNodes = /* @__PURE__ */ new Map();
var docSentenceRowNodes = /* @__PURE__ */ new Map();
function getActiveSentences() {
  return state.activeOwner === "docs" ? state.doc?.sentences ?? [] : state.textSentences;
}
function getActiveTitle() {
  return state.activeOwner === "docs" ? state.doc?.name ?? t(locale, "dynamic_55730293c357") : state.textSourceTitle;
}
function getActiveIndex() {
  return state.activeOwner === "docs" ? state.doc?.currentIndex ?? 0 : state.textCurrentIndex;
}
function setActiveIndex(index) {
  if (state.activeOwner === "docs") {
    if (state.doc) state.doc.currentIndex = index;
  } else {
    state.textCurrentIndex = index;
  }
}
function hideToast() {
  if (state.toastTimer !== null) {
    window.clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  toastBanner.hidden = true;
}
function showToast(message, tone = "info", durationMs) {
  if (state.toastTimer !== null) {
    window.clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  toastBanner.dataset.tone = tone;
  toastMessage.textContent = message;
  toastBanner.hidden = false;
  const timeout = durationMs ?? (tone === "error" ? 6500 : 2800);
  if (timeout > 0) {
    state.toastTimer = window.setTimeout(() => {
      hideToast();
    }, timeout);
  }
}
toastClose.addEventListener("click", hideToast);
async function reportPlaybackState(status, currentIndex, totalSentences) {
  const sourceTitle = getActiveTitle();
  const key = `${status}|${sourceTitle}|${currentIndex}|${totalSentences}`;
  if (key === state.lastReportKey) return;
  state.lastReportKey = key;
  try {
    await orca.plugin.request("playback.report", {
      status,
      sourceTitle,
      currentIndex,
      totalSentences,
      surface: "panel"
    });
  } catch {
  }
}
function updateActiveSentenceVisual(activeIndex, scrollIntoView) {
  const textActive = state.activeOwner === "text" && state.textSentences.length > 0;
  for (const [index, row] of textSentenceRowNodes) {
    const isActive = textActive && index === activeIndex;
    row.classList.toggle("or-sentence-active", isActive);
    if (isActive && scrollIntoView && state.activeTab === "text") {
      row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }
  const docActive = state.activeOwner === "docs" && (state.doc?.sentences.length ?? 0) > 0;
  for (const [index, row] of docSentenceRowNodes) {
    const isActive = docActive && index === activeIndex;
    row.classList.toggle("or-sentence-active", isActive);
    if (isActive && scrollIntoView && state.activeTab === "docs") {
      row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }
}
function renderTransport() {
  const total = getActiveSentences().length;
  const current = total > 0 ? Math.min(total - 1, Math.max(0, getActiveIndex())) : 0;
  const sourceTitle = getActiveTitle();
  statusDot.dataset.status = state.status;
  sourceTitleEl.textContent = sourceTitle;
  sourceTitleEl.title = sourceTitle;
  sentenceProgressEl.textContent = total > 0 ? `${current + 1}/${total}` : "0/0";
  const statusKey = state.status === "playing" ? "statusPlaying" : state.status === "loading" ? "statusLoadingLabel" : state.status === "paused" ? "statusPausedLabel" : "statusIdle";
  const statusLabel = t(locale, statusKey);
  playbackStatusEl.textContent = statusLabel;
  readingProgress.max = Math.max(1, total);
  readingProgress.value = total ? current + 1 : 0;
  readingProgress.setAttribute("aria-valuetext", t(locale, "progressValue", { current: total ? current + 1 : 0, total, status: statusLabel }));
  let iconKey = "play";
  let toggleLabel = t(locale, "dynamic_21925350deba");
  let toggleTitle = t(locale, "dynamic_304cf3563191");
  if (state.status === "loading") {
    iconKey = "loading";
    toggleLabel = t(locale, "dynamic_300ee3dee4dc");
    toggleTitle = t(locale, "dynamic_300ee3dee4dc");
  } else if (state.status === "playing") {
    iconKey = "pause";
    toggleLabel = t(locale, "dynamic_130448bce675");
    toggleTitle = t(locale, "dynamic_92260842fc9a");
  } else if (state.status === "paused") {
    iconKey = "play";
    toggleLabel = t(locale, "dynamic_1fc1afc5c55e");
    toggleTitle = t(locale, "dynamic_10c984e71573");
  }
  if (btnToggle.dataset.iconState !== iconKey) {
    btnToggle.dataset.iconState = iconKey;
    btnToggle.innerHTML = iconKey === "loading" ? ICON_LOADING : iconKey === "pause" ? ICON_PAUSE : ICON_PLAY;
  }
  btnToggle.title = toggleTitle;
  btnToggle.setAttribute("aria-label", toggleLabel);
  btnPrev.disabled = total === 0 || current <= 0;
  btnNext.disabled = total === 0 || current >= total - 1;
  btnStop.disabled = total === 0 || state.status === "idle";
  btnToggle.disabled = total === 0 && textInput.value.trim().length === 0;
}
var player = new OrcaAudioPlayer(
  (text, overrides, signal) => orca.plugin.request("tts.synthesize", {
    text,
    provider: overrides?.provider ?? state.settings.provider,
    ...overrides?.voice ? { voice: overrides.voice } : {},
    ...overrides?.model ? { model: overrides.model } : {},
    ...overrides?.speed !== void 0 ? { speed: overrides.speed } : {}
  }, signal ? { signal } : void 0),
  {
    onStateChange(info) {
      state.status = info.status;
      setActiveIndex(info.currentIndex);
      updateActiveSentenceVisual(info.currentIndex, false);
      renderTransport();
      void reportPlaybackState(info.status, info.currentIndex, info.total);
      if (info.error) {
        const isPlaybackError = /NotAllowedError|NotSupportedError|Unable to load audio|autoplay|\bplay\b/i.test(
          info.error
        );
        showToast(t(locale, isPlaybackError ? "playbackFailed" : "synthesisFailed", { error: info.error }), "error", 7e3);
      }
    },
    onSentenceStart(index) {
      setActiveIndex(index);
      updateActiveSentenceVisual(index, true);
      renderTransport();
      if (state.activeOwner === "docs" && state.doc) {
        const sentence = state.doc.sentences[index];
        syncDocPageSelect(sentence?.page);
        updateDocProgressMeta();
        saveDocProgress(state.doc.docKey, sentence?.page, index);
      }
    },
    onFinish() {
      renderTransport();
    }
  }
);
function renderSentenceList() {
  textSentenceRowNodes.clear();
  sentenceListEl.innerHTML = "";
  const count = state.textSentences.length;
  queueCountEl.textContent = t(locale, "dynamic_f35a0d32a47c", { count });
  queueLabelEl.textContent = count > 0 ? t(locale, "dynamic_2d95bd2bfb96", { title: state.textSourceTitle }) : t(locale, "dynamic_a44598f11874");
  if (count === 0) {
    const empty = document.createElement("div");
    empty.className = "or-empty";
    empty.textContent = t(locale, "dynamic_8a9e7d431f6f");
    sentenceListEl.appendChild(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  state.textSentences.forEach((chunk, index) => {
    const row = document.createElement("div");
    row.className = "or-sentence-item or-sentence";
    row.dataset.index = String(index);
    row.setAttribute("role", "button");
    row.tabIndex = 0;
    if (state.activeOwner === "text" && index === state.textCurrentIndex) {
      row.classList.add("or-sentence-active");
    }
    const num = document.createElement("span");
    num.className = "or-sentence-num";
    num.textContent = String(index + 1);
    const textSpan = document.createElement("span");
    textSpan.className = "or-sentence-text";
    textSpan.textContent = chunk.text;
    row.appendChild(num);
    row.appendChild(textSpan);
    const jump = () => {
      if (state.activeOwner !== "text") {
        state.activeOwner = "text";
        state.textCurrentIndex = index;
        player.load(state.textSentences, index);
        updateActiveSentenceVisual(index, false);
        renderTransport();
        void player.play(index);
      } else {
        const st = player.getState();
        if (index === st.currentIndex && st.status !== "idle") {
          void player.toggle();
        } else {
          void player.jumpTo(index, true);
        }
      }
    };
    row.addEventListener("click", jump);
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        jump();
      }
    });
    textSentenceRowNodes.set(index, row);
    fragment.appendChild(row);
  });
  sentenceListEl.appendChild(fragment);
}
function loadTextIntoPlayer(rawText, options) {
  if (options.updateTextarea) {
    textInput.value = rawText;
  }
  const trimmed = rawText.trim();
  if (!trimmed) {
    showToast(t(locale, "dynamic_2e9808693d20"), "info");
    renderTransport();
    return false;
  }
  const skipCodeBlocks = state.settings.skipCodeBlocks;
  const chunks = splitIntoSentences(rawText, {
    maxChars: 260,
    skipCodeBlocks,
    locale,
    stripMarkdown: options.cleanMarkdown
  });
  if (chunks.length === 0) {
    showToast(t(locale, "dynamic_133ddb234aaf"), "info");
    renderTransport();
    return false;
  }
  state.activeOwner = "text";
  state.textSentences = chunks;
  state.textSourceTitle = options.title || t(locale, "dynamic_9554b98200c5");
  state.textSourceKey = options.titleKey ?? null;
  state.textSourceParams = options.titleParams ?? {};
  state.textCurrentIndex = 0;
  state.textRawSource = rawText;
  state.textCleanMarkdown = Boolean(options.cleanMarkdown);
  player.load(chunks, 0);
  renderSentenceList();
  updateActiveSentenceVisual(0, false);
  renderTransport();
  if (options.switchToTextTab) {
    switchTab("text");
  }
  if (options.autoPlay) {
    void player.play(0);
  }
  return true;
}
function parseDocExt(name) {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return null;
  const ext = name.slice(dot).toLowerCase();
  return SUPPORTED_DOC_EXTS.has(ext) ? ext : null;
}
function docKindForExt(ext) {
  if (ext === ".pdf") return "pdf";
  if (ext === ".txt") return "txt";
  return "md";
}
function docBadgeLabel(ext) {
  if (ext === ".pdf") return "PDF";
  if (ext === ".txt") return "TXT";
  return "MD";
}
function saveDocProgress(docKey, page, sentenceIndex) {
  void orca.plugin.request("progress.save", {
    docKey,
    ...page !== void 0 ? { page } : {},
    sentenceIndex
  }).catch(() => {
  });
}
function setDocLoadingStatus(message) {
  if (!message) {
    docLoadingStatusEl.hidden = true;
    docLoadingStatusEl.textContent = "";
    return;
  }
  docLoadingStatusEl.hidden = false;
  docLoadingStatusEl.textContent = message;
}
function syncDocPickerVisibility() {
  const hasDoc = state.doc !== null;
  const collapsed = hasDoc && state.docPickerCollapsed;
  docPickerCard.hidden = collapsed;
  btnToggleDocPicker.textContent = collapsed ? t(locale, "dynamic_09f1bbedf369") : t(locale, "dynamic_7630f8d4b78f");
}
function syncDocPageSelect(page) {
  if (!state.doc || state.doc.kind !== "pdf" || !page) return;
  const value = String(page);
  if (docPageSelect.value !== value) {
    docPageSelect.value = value;
  }
}
function updateDocProgressMeta(restoredHint = false) {
  if (!state.doc) {
    docProgressMetaEl.textContent = t(locale, "dynamic_f5dad9abbbc9");
    return;
  }
  const total = state.doc.sentences.length;
  if (total === 0) {
    docProgressMetaEl.textContent = t(locale, "dynamic_f5dad9abbbc9");
    return;
  }
  const pos = Math.min(total - 1, Math.max(0, state.doc.currentIndex));
  const suffix = restoredHint ? t(locale, "dynamic_5e588970680c") : "";
  docProgressMetaEl.textContent = t(locale, "dynamic_bc556b77bb45", { pos: pos + 1, total, suffix });
}
function buildTextDocSentences(rawText, isMarkdown, skipCodeBlocks) {
  return splitIntoSentences(rawText, {
    maxChars: 260,
    skipCodeBlocks,
    locale,
    stripMarkdown: isMarkdown
  }).map((chunk, id) => ({
    id,
    text: chunk.text,
    isCodePlaceholder: chunk.isCodePlaceholder,
    generatedCodeParts: chunk.generatedCodeParts
  }));
}
function activateDocQueue(index, autoPlay) {
  if (!state.doc || state.doc.sentences.length === 0) return;
  const clamped = Math.max(0, Math.min(state.doc.sentences.length - 1, index));
  state.doc.currentIndex = clamped;
  if (state.activeOwner !== "docs") {
    state.activeOwner = "docs";
    player.load(state.doc.sentences, clamped);
    if (autoPlay) {
      void player.jumpTo(clamped, true);
    }
  } else {
    const st = player.getState();
    if (autoPlay && clamped === st.currentIndex && st.status !== "idle") {
      void player.toggle();
    } else {
      void player.jumpTo(clamped, autoPlay);
    }
  }
  const sentence = state.doc.sentences[clamped];
  syncDocPageSelect(sentence?.page);
  updateDocProgressMeta();
  updateActiveSentenceVisual(clamped, true);
  renderTransport();
  saveDocProgress(state.doc.docKey, sentence?.page, clamped);
}
function renderDocReader(restoredHint = false) {
  docSentenceRowNodes.clear();
  docSentenceListEl.innerHTML = "";
  if (!state.doc) {
    docReaderCard.hidden = true;
    syncDocPickerVisibility();
    return;
  }
  const doc = state.doc;
  docReaderCard.hidden = false;
  docActiveBadgeEl.textContent = docBadgeLabel(doc.ext);
  docActiveNameEl.textContent = doc.name;
  docActiveNameEl.title = doc.name;
  syncDocPickerVisibility();
  if (doc.kind === "pdf" && doc.numPages > 0) {
    docPageJumpEl.hidden = false;
    docPageSelect.innerHTML = "";
    for (let p = 1; p <= doc.numPages; p++) {
      const opt = document.createElement("option");
      opt.value = String(p);
      opt.textContent = doc.pageStartIndices.has(p) ? String(p) : t(locale, "dynamic_6130384c260e", { page: p });
      docPageSelect.appendChild(opt);
    }
    docPageTotalEl.textContent = t(locale, "dynamic_ffd611cf7c1b", { pages: doc.numPages });
    const currentPage = doc.sentences[doc.currentIndex]?.page ?? 1;
    syncDocPageSelect(currentPage);
  } else {
    docPageJumpEl.hidden = true;
  }
  updateDocProgressMeta(restoredHint);
  if (doc.sentences.length === 0) {
    const empty = document.createElement("div");
    empty.className = "or-empty";
    empty.textContent = doc.kind === "pdf" ? t(locale, "dynamic_f7a8830294a6") : t(locale, "dynamic_c5800580a7b7");
    docSentenceListEl.appendChild(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  let lastPage;
  doc.sentences.forEach((sentence, index) => {
    const row = document.createElement("div");
    row.className = "or-sentence-item or-sentence";
    row.dataset.index = String(index);
    row.setAttribute("role", "button");
    row.tabIndex = 0;
    if (state.activeOwner === "docs" && index === doc.currentIndex) {
      row.classList.add("or-sentence-active");
    }
    if (sentence.page !== void 0 && sentence.page !== lastPage) {
      lastPage = sentence.page;
      const pageBadge = document.createElement("span");
      pageBadge.className = "or-page-badge";
      pageBadge.textContent = `P${sentence.page}`;
      row.appendChild(pageBadge);
    } else {
      const num = document.createElement("span");
      num.className = "or-sentence-num";
      num.textContent = String(index + 1);
      row.appendChild(num);
    }
    const textSpan = document.createElement("span");
    textSpan.className = "or-sentence-text";
    textSpan.textContent = sentence.text;
    row.appendChild(textSpan);
    const jump = () => {
      activateDocQueue(index, true);
    };
    row.addEventListener("click", jump);
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        jump();
      }
    });
    docSentenceRowNodes.set(index, row);
    fragment.appendChild(row);
  });
  docSentenceListEl.appendChild(fragment);
}
function renderWorkspaceDocs() {
  workspaceDocsListEl.innerHTML = "";
  if (state.workspaceName) {
    docsWorkspaceNameEl.textContent = state.workspaceName;
    docsWorkspaceNameEl.hidden = false;
  } else {
    docsWorkspaceNameEl.hidden = true;
  }
  if (state.workspaceDocs.length === 0) {
    const empty = document.createElement("div");
    empty.className = "or-empty";
    empty.textContent = state.workspaceName ? t(locale, "dynamic_53127ce6e91d", { workspace: state.workspaceName }) : t(locale, "dynamic_3d2a16634a87");
    workspaceDocsListEl.appendChild(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const item of state.workspaceDocs) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "or-doc-item";
    if (state.selectedWorkspacePath === item.fullPath) {
      btn.classList.add("is-selected");
    }
    btn.title = item.relativePath;
    const top = document.createElement("div");
    top.className = "or-doc-item-top";
    const nameEl = document.createElement("span");
    nameEl.className = "or-doc-item-name";
    nameEl.textContent = item.name;
    const badge = document.createElement("span");
    badge.className = "or-badge or-doc-badge";
    badge.textContent = docBadgeLabel(item.ext);
    top.appendChild(nameEl);
    top.appendChild(badge);
    const meta = document.createElement("div");
    meta.className = "or-doc-item-meta";
    const pathEl = document.createElement("span");
    pathEl.className = "or-doc-item-path";
    pathEl.textContent = item.relativePath;
    const sizeEl = document.createElement("span");
    sizeEl.textContent = formatBytes(item.size);
    meta.appendChild(pathEl);
    meta.appendChild(sizeEl);
    btn.appendChild(top);
    btn.appendChild(meta);
    btn.addEventListener("click", () => {
      void openWorkspaceDoc(item);
    });
    fragment.appendChild(btn);
  }
  workspaceDocsListEl.appendChild(fragment);
}
async function refreshWorkspaceDocs() {
  btnRefreshDocs.disabled = true;
  try {
    const res = await orca.plugin.request("files.listDocs", { limit: 40 });
    state.workspaceName = res.workspaceName;
    state.workspaceDocs = res.files;
    state.docsLoadedOnce = true;
    renderWorkspaceDocs();
  } catch (err) {
    state.docsLoadedOnce = true;
    workspaceDocsListEl.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "or-empty";
    empty.textContent = t(locale, "dynamic_203332236353", { error: formatError(err) });
    workspaceDocsListEl.appendChild(empty);
  } finally {
    btnRefreshDocs.disabled = false;
  }
}
async function readWorkspaceFileBytes(fullPath, onProgress) {
  const chunks = [];
  let offset = 0;
  while (true) {
    const res = await orca.plugin.request("files.readChunk", { fullPath, offset });
    if (res.base64) {
      const binary = atob(res.base64);
      const part = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        part[i] = binary.charCodeAt(i);
      }
      chunks.push(part);
    }
    onProgress(res.nextOffset, res.totalBytes);
    if (res.done || res.nextOffset <= offset) break;
    offset = res.nextOffset;
  }
  const totalLen = chunks.reduce((sum, part) => sum + part.length, 0);
  const combined = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of chunks) {
    combined.set(part, pos);
    pos += part.length;
  }
  return combined;
}
async function loadDocumentFromBytes(name, ext, bytes, workspacePath = null, expectedGen) {
  const rev = expectedGen ?? ++docLoadGeneration;
  if (rev !== docLoadGeneration) return;
  cancelPendingPdfLoad();
  const kind = docKindForExt(ext);
  const decodedText = kind === "pdf" ? void 0 : new TextDecoder("utf-8").decode(bytes);
  const docKey = kind === "pdf" ? docKeyForPdfBytes(bytes) : docKeyForText(decodedText);
  state.selectedWorkspacePath = workspacePath;
  if (state.workspaceDocs.length > 0) {
    renderWorkspaceDocs();
  }
  docReaderCard.hidden = false;
  docActiveBadgeEl.textContent = docBadgeLabel(ext);
  docActiveNameEl.textContent = name;
  docActiveNameEl.title = name;
  docPageJumpEl.hidden = true;
  docSentenceListEl.innerHTML = "";
  setDocLoadingStatus(kind === "pdf" ? t(locale, "dynamic_0e33744ad93c") : t(locale, "dynamic_01fdcad378e2"));
  let numPages = 0;
  let sentences = [];
  let pageStartIndices = /* @__PURE__ */ new Map();
  let rawPdfPages;
  let rawText;
  try {
    if (kind === "pdf") {
      const loadingTask = pdfjsLib.getDocument({
        data: bytes.slice(),
        isEvalSupported: false,
        cMapUrl: "../editor/pdf/vendor/cmaps/",
        cMapPacked: true,
        CMapReaderFactory: TextCMapReaderFactory,
        useWorkerFetch: false
      });
      activePdfLoadingTask = loadingTask;
      try {
        const pdf = await loadingTask.promise;
        if (activePdfLoadingTask === loadingTask) {
          activePdfLoadingTask = null;
        }
        try {
          if (rev !== docLoadGeneration) return;
          numPages = pdf.numPages;
          rawPdfPages = [];
          for (let n = 1; n <= pdf.numPages; n++) {
            if (rev !== docLoadGeneration) return;
            setDocLoadingStatus(t(locale, "dynamic_5743492a2972", { page: n, pages: pdf.numPages }));
            const page = await pdf.getPage(n);
            rawPdfPages.push(await readRawPdfPage(page, n));
          }
          const extracted = buildPdfSentencesFromPages(
            rawPdfPages,
            state.settings.filterPdfHeaderFooter
          );
          sentences = extracted.sentences;
          pageStartIndices = extracted.pageStartIndices;
        } finally {
          void pdf.destroy();
        }
      } finally {
        if (activePdfLoadingTask === loadingTask) {
          activePdfLoadingTask = null;
        }
      }
    } else {
      rawText = decodedText;
      sentences = buildTextDocSentences(
        rawText,
        kind === "md",
        state.settings.skipCodeBlocks
      );
    }
    if (rev !== docLoadGeneration) return;
    if (sentences.length === 0) {
      state.doc = {
        docKey,
        name,
        ext,
        kind,
        numPages,
        sentences: [],
        pageStartIndices,
        currentIndex: 0,
        ...rawPdfPages ? { rawPdfPages } : {},
        ...rawText !== void 0 ? { rawText } : {}
      };
      state.docPickerCollapsed = false;
      setDocLoadingStatus(null);
      if (state.activeOwner === "docs") {
        player.stop();
        player.load([], 0);
      }
      renderDocReader(false);
      renderTransport();
      showToast(t(locale, "dynamic_18f06e1568cb"), "info");
      return;
    }
    const progressRes = await orca.plugin.request("progress.get", { docKey }).catch(() => null);
    if (rev !== docLoadGeneration) return;
    const savedIndex = progressRes?.progress?.sentenceIndex ?? 0;
    const restoredIndex = Math.max(0, Math.min(sentences.length - 1, savedIndex));
    const hasRestored = Boolean(progressRes?.progress && restoredIndex > 0);
    state.doc = {
      docKey,
      name,
      ext,
      kind,
      numPages,
      sentences,
      pageStartIndices,
      currentIndex: restoredIndex,
      ...rawPdfPages ? { rawPdfPages } : {},
      ...rawText !== void 0 ? { rawText } : {}
    };
    state.activeOwner = "docs";
    state.docPickerCollapsed = true;
    setDocLoadingStatus(null);
    player.load(sentences, restoredIndex);
    renderDocReader(hasRestored);
    updateActiveSentenceVisual(restoredIndex, hasRestored);
    renderTransport();
    if (hasRestored) {
      docSentenceRowNodes.get(restoredIndex)?.scrollIntoView({ block: "center" });
      showToast(t(locale, "dynamic_d7e07206dc32", { index: restoredIndex + 1 }), "info");
    }
  } catch (err) {
    if (rev !== docLoadGeneration) return;
    setDocLoadingStatus(null);
    docReaderCard.hidden = state.doc === null;
    showToast(t(locale, "dynamic_e2834f3deb94", { error: formatError(err) }), "error", 7e3);
  }
}
async function openWorkspaceDoc(item) {
  const readRev = ++docLoadGeneration;
  cancelPendingPdfLoad();
  docReaderCard.hidden = false;
  docActiveBadgeEl.textContent = docBadgeLabel(item.ext);
  docActiveNameEl.textContent = item.name;
  docActiveNameEl.title = item.name;
  docPageJumpEl.hidden = true;
  docSentenceListEl.innerHTML = "";
  setDocLoadingStatus(t(locale, "dynamic_1070297f7018", { name: item.name }));
  try {
    const bytes = await readWorkspaceFileBytes(item.fullPath, (loaded, total) => {
      if (readRev !== docLoadGeneration) return;
      if (total > 0) {
        const pct = Math.min(100, Math.round(loaded / total * 100));
        setDocLoadingStatus(t(locale, "dynamic_42921f2c6475", { name: item.name, percent: pct }));
      }
    });
    if (readRev !== docLoadGeneration) return;
    await loadDocumentFromBytes(item.name, item.ext, bytes, item.fullPath, readRev);
  } catch (err) {
    if (readRev !== docLoadGeneration) return;
    setDocLoadingStatus(null);
    docReaderCard.hidden = state.doc === null;
    showToast(t(locale, "dynamic_f6b7d0df27e1", { error: formatError(err) }), "error", 7e3);
  }
}
async function openLocalFile(file) {
  const ext = parseDocExt(file.name);
  if (!ext) {
    showToast(t(locale, "dynamic_a6a5da9b8d66"), "info");
    return;
  }
  const readRev = ++docLoadGeneration;
  cancelPendingPdfLoad();
  try {
    const buffer = await file.arrayBuffer();
    if (readRev !== docLoadGeneration) return;
    await loadDocumentFromBytes(file.name, ext, new Uint8Array(buffer), null, readRev);
  } catch (err) {
    if (readRev !== docLoadGeneration) return;
    setDocLoadingStatus(null);
    docReaderCard.hidden = state.doc === null;
    showToast(t(locale, "dynamic_bae73f44ccaa", { error: formatError(err) }), "error", 7e3);
  }
}
function switchTab(tabId) {
  state.activeTab = tabId;
  for (const btn of tabButtons) {
    const selected = btn.dataset.tab === tabId;
    btn.classList.toggle("is-active", selected);
    btn.setAttribute("aria-selected", selected ? "true" : "false");
    btn.tabIndex = selected ? 0 : -1;
  }
  Object.keys(tabPanels).forEach((key) => {
    tabPanels[key].hidden = key !== tabId;
  });
  if (tabId === "docs" && !state.docsLoadedOnce) {
    void refreshWorkspaceDocs();
  }
  if (tabId === "agent" && state.agentReplies.length === 0) {
    void refreshAgentReplies();
  }
  if (tabId === "settings") {
    void refreshCacheStats();
  }
}
tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    if (tab) switchTab(tab);
  });
  btn.addEventListener("keydown", (event) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = tabButtons.indexOf(btn);
    const next = event.key === "Home" ? 0 : event.key === "End" ? tabButtons.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + tabButtons.length) % tabButtons.length;
    const target = tabButtons[next];
    const tab = target?.dataset.tab;
    if (target && tab) {
      switchTab(tab);
      target.focus();
    }
  });
});
btnChooseDoc.addEventListener("click", () => {
  docFileInput.click();
});
docFileInput.addEventListener("change", () => {
  const file = docFileInput.files?.[0];
  docFileInput.value = "";
  if (file) {
    void openLocalFile(file);
  }
});
btnRefreshDocs.addEventListener("click", () => {
  void refreshWorkspaceDocs();
});
btnToggleDocPicker.addEventListener("click", () => {
  state.docPickerCollapsed = !state.docPickerCollapsed;
  syncDocPickerVisibility();
});
docPageSelect.addEventListener("change", () => {
  if (!state.doc || state.doc.kind !== "pdf") return;
  const page = Number(docPageSelect.value);
  if (!Number.isFinite(page)) return;
  let targetIndex = state.doc.pageStartIndices.get(page);
  if (targetIndex === void 0) {
    targetIndex = state.doc.sentences.findIndex((s) => (s.page ?? 0) >= page);
  }
  if (targetIndex < 0) {
    for (let i = state.doc.sentences.length - 1; i >= 0; i--) {
      if ((state.doc.sentences[i]?.page ?? 0) <= page) {
        targetIndex = i;
        break;
      }
    }
  }
  if (targetIndex === void 0 || targetIndex < 0) {
    showToast(t(locale, "dynamic_277edd25009a", { page }), "info");
    return;
  }
  const shouldAutoPlay = state.activeOwner === "docs" && state.status === "playing";
  activateDocQueue(targetIndex, shouldAutoPlay);
  docSentenceRowNodes.get(targetIndex)?.scrollIntoView({ block: "start", behavior: "smooth" });
});
var docDragDepth = 0;
tabPanels.docs.addEventListener("dragenter", (e) => {
  if (!e.dataTransfer?.types.includes("Files")) return;
  e.preventDefault();
  docDragDepth++;
  tabPanels.docs.classList.add("is-dragover");
});
tabPanels.docs.addEventListener("dragover", (e) => {
  if (!e.dataTransfer?.types.includes("Files")) return;
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
});
tabPanels.docs.addEventListener("dragleave", () => {
  docDragDepth = Math.max(0, docDragDepth - 1);
  if (docDragDepth === 0) {
    tabPanels.docs.classList.remove("is-dragover");
  }
});
tabPanels.docs.addEventListener("drop", (e) => {
  e.preventDefault();
  docDragDepth = 0;
  tabPanels.docs.classList.remove("is-dragover");
  const file = e.dataTransfer?.files?.[0];
  if (file) {
    void openLocalFile(file);
  }
});
function readTextareaText(autoPlay = true) {
  const value = textInput.value;
  loadTextIntoPlayer(value, {
    title: t(locale, "dynamic_9554b98200c5"),
    titleKey: "dynamic_9554b98200c5",
    cleanMarkdown: false,
    autoPlay
  });
}
async function readClipboard() {
  btnReadClipboard.disabled = true;
  try {
    const { text } = await orca.plugin.request("clipboard.read", {});
    if (!text.trim()) {
      showToast(t(locale, "dynamic_e85061cdc904"), "info");
      return;
    }
    loadTextIntoPlayer(text, {
      title: t(locale, "dynamic_c7f36d7a79e0"),
      titleKey: "dynamic_c7f36d7a79e0",
      cleanMarkdown: false,
      autoPlay: true,
      updateTextarea: true,
      switchToTextTab: true
    });
  } catch (err) {
    showToast(t(locale, "dynamic_9b549d2255af", { error: formatError(err) }), "error");
  } finally {
    btnReadClipboard.disabled = false;
  }
}
btnPrev.addEventListener("click", () => {
  void player.prev();
});
btnNext.addEventListener("click", () => {
  void player.next();
});
btnStop.addEventListener("click", () => {
  player.stop();
});
btnToggle.addEventListener("click", () => {
  if (getActiveSentences().length === 0 && textInput.value.trim()) {
    readTextareaText(true);
    return;
  }
  void player.toggle();
});
speedSelect.addEventListener("change", () => {
  const rate = Number(speedSelect.value);
  if (!Number.isFinite(rate)) return;
  player.setSpeed(rate);
  void patchSettings({ speed: rate }, { silent: true });
});
providerSelect.addEventListener("change", () => {
  const provider = providerSelect.value;
  applyProviderOverride(provider);
  void patchSettings({ provider }, { silent: true });
});
textInput.addEventListener("input", () => {
  renderTransport();
});
textInput.addEventListener("paste", () => {
  window.setTimeout(() => {
    if (textInput.value.trim()) {
      readTextareaText(true);
    }
  }, 0);
});
textInput.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
    e.preventDefault();
    readTextareaText(true);
  }
});
btnReadText.addEventListener("click", () => {
  readTextareaText(true);
});
btnReadClipboard.addEventListener("click", () => {
  void readClipboard();
});
btnClearText.addEventListener("click", () => {
  textInput.value = "";
  state.textSentences = [];
  state.textSourceTitle = t(locale, "dynamic_cc8c3423f29f");
  state.textSourceKey = "dynamic_cc8c3423f29f";
  state.textSourceParams = {};
  state.textCurrentIndex = 0;
  state.textRawSource = null;
  state.textCleanMarkdown = false;
  if (state.activeOwner === "text") {
    player.stop();
    player.load([], 0);
  }
  renderSentenceList();
  renderTransport();
});
function resplitForSkipCodeBlocks(skipCodeBlocks) {
  if (state.doc && state.doc.rawText !== void 0 && (state.doc.kind === "md" || state.doc.kind === "txt")) {
    const rebuilt = buildTextDocSentences(
      state.doc.rawText,
      state.doc.kind === "md",
      skipCodeBlocks
    );
    const nextIndex = rebuilt.length > 0 ? Math.max(0, Math.min(rebuilt.length - 1, state.doc.currentIndex)) : 0;
    state.doc = {
      ...state.doc,
      sentences: rebuilt,
      currentIndex: nextIndex
    };
    if (state.activeOwner === "docs") {
      if (rebuilt.length === 0) {
        player.stop();
        player.load([], 0);
      } else {
        player.load(rebuilt, nextIndex);
      }
    }
    renderDocReader(false);
    updateActiveSentenceVisual(nextIndex, false);
    renderTransport();
  }
  if (state.textRawSource !== null) {
    const chunks = splitIntoSentences(state.textRawSource, {
      maxChars: 260,
      skipCodeBlocks,
      locale,
      stripMarkdown: state.textCleanMarkdown
    });
    const nextIndex = chunks.length > 0 ? Math.max(0, Math.min(chunks.length - 1, state.textCurrentIndex)) : 0;
    state.textSentences = chunks;
    state.textCurrentIndex = nextIndex;
    if (state.activeOwner === "text") {
      if (chunks.length === 0) {
        player.stop();
        player.load([], 0);
      } else {
        player.load(chunks, nextIndex);
      }
    }
    renderSentenceList();
    updateActiveSentenceVisual(nextIndex, false);
    renderTransport();
  }
}
chkSkipCode.addEventListener("change", () => {
  const skipCodeBlocks = chkSkipCode.checked;
  const prevSkip = state.settings.skipCodeBlocks;
  state.settings = { ...state.settings, skipCodeBlocks };
  if (!settingsFormDirty) {
    settingSkipCode.checked = skipCodeBlocks;
  }
  if (prevSkip !== skipCodeBlocks) {
    resplitForSkipCodeBlocks(skipCodeBlocks);
  }
  void patchSettings({ skipCodeBlocks }, { silent: true });
});
function upsertAgentReply(reply) {
  const filtered = state.agentReplies.filter((item) => item.sessionId !== reply.sessionId);
  state.agentReplies = [reply, ...filtered].slice(0, 30);
  renderAgentReplies();
}
async function playAgentReply(summary) {
  let fullReply = summary;
  try {
    const res = await orca.plugin.request("agent.readReply", { sessionId: summary.sessionId });
    if (res.reply) fullReply = res.reply;
  } catch {
  }
  const rawText = fullReply.text || fullReply.preview;
  if (!rawText.trim()) {
    showToast(t(locale, "dynamic_5e6dc9ee7cd2"), "info");
    return;
  }
  loadTextIntoPlayer(rawText, {
    title: fullReply.title || t(locale, "dynamic_ac502343db38", { agent: fullReply.agent }),
    titleKey: fullReply.title ? void 0 : "dynamic_ac502343db38",
    titleParams: { agent: fullReply.agent },
    cleanMarkdown: true,
    autoPlay: true,
    switchToTextTab: true
  });
}
function renderAgentReplies() {
  agentListEl.innerHTML = "";
  if (state.agentReplies.length === 0) {
    const empty = document.createElement("div");
    empty.className = "or-empty";
    empty.textContent = t(locale, "dynamic_2694fa2ae145");
    agentListEl.appendChild(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  for (const reply of state.agentReplies) {
    const card = document.createElement("article");
    card.className = "or-agent-item";
    const top = document.createElement("div");
    top.className = "or-agent-top";
    const title = document.createElement("div");
    title.className = "or-agent-title";
    title.textContent = reply.title || t(locale, "dynamic_16abc1998773");
    const readBtn = document.createElement("button");
    readBtn.type = "button";
    readBtn.className = "or-btn or-btn-primary";
    readBtn.style.height = "24px";
    readBtn.style.padding = "0 9px";
    readBtn.textContent = t(locale, "dynamic_8f84b8a07c19");
    readBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      void playAgentReply(reply);
    });
    top.appendChild(title);
    top.appendChild(readBtn);
    const meta = document.createElement("div");
    meta.className = "or-agent-meta";
    if (reply.workspaceName) {
      const wsBadge = document.createElement("span");
      wsBadge.className = "or-badge";
      wsBadge.textContent = reply.workspaceName;
      meta.appendChild(wsBadge);
    }
    if (reply.agent) {
      const agentBadge = document.createElement("span");
      agentBadge.className = "or-badge";
      agentBadge.textContent = reply.agent;
      meta.appendChild(agentBadge);
    }
    const timeText = formatRelativeTime(reply.updatedAt);
    if (timeText || reply.state) {
      const timeLabel = document.createElement("span");
      timeLabel.className = "or-meta-text";
      timeLabel.textContent = [reply.state, timeText].filter(Boolean).join(" \xB7 ");
      meta.appendChild(timeLabel);
    }
    const preview = document.createElement("div");
    preview.className = "or-agent-preview";
    preview.textContent = reply.preview || reply.text;
    card.appendChild(top);
    card.appendChild(meta);
    card.appendChild(preview);
    card.addEventListener("click", () => {
      void playAgentReply(reply);
    });
    fragment.appendChild(card);
  }
  agentListEl.appendChild(fragment);
}
async function refreshAgentReplies() {
  btnRefreshAgent.disabled = true;
  try {
    const { replies } = await orca.plugin.request("agent.listReplies", { limit: 25 });
    state.agentReplies = replies;
    renderAgentReplies();
  } catch (err) {
    agentListEl.innerHTML = "";
    const empty = document.createElement("div");
    empty.className = "or-empty";
    empty.textContent = t(locale, "dynamic_02562e27172d", { error: formatError(err) });
    agentListEl.appendChild(empty);
  } finally {
    btnRefreshAgent.disabled = false;
  }
}
btnRefreshAgent.addEventListener("click", () => {
  void refreshAgentReplies();
});
chkAutoReadAgent.addEventListener("change", () => {
  const autoReadAgent = chkAutoReadAgent.checked;
  state.settings = { ...state.settings, autoReadAgent };
  void patchSettings({ autoReadAgent }, { silent: true });
});
function applyProviderOverride(provider) {
  state.settings = { ...state.settings, provider };
  providerSelect.value = provider;
  if (!settingsFormDirty) {
    settingProvider.value = provider;
  }
  player.setProviderOverrides(resolveProviderOverrides(state.settings, provider));
  updateActiveProviderBadges(provider);
}
var previousDetailsProvider = null;
function updateActiveProviderBadges(activeProvider) {
  const badges = document.querySelectorAll("[data-active-badge]");
  badges.forEach((badge) => {
    badge.hidden = badge.dataset.activeBadge !== activeProvider;
  });
  if (previousDetailsProvider !== activeProvider) {
    document.querySelectorAll("[data-provider-card]").forEach((card) => {
      if (previousDetailsProvider === null) card.open = card.dataset.providerCard === activeProvider;
      else if (card.dataset.providerCard === activeProvider) card.open = true;
    });
    previousDetailsProvider = activeProvider;
  }
}
settingProvider.addEventListener("change", () => {
  const selected = settingProvider.value;
  document.querySelectorAll("[data-provider-card]").forEach((card) => {
    if (card.dataset.providerCard === selected) card.open = true;
  });
});
function syncEdgeVoiceDropdownWithInput(voiceId) {
  const options = Array.from(settingEdgeVoiceSelect.options).map((o) => o.value);
  settingEdgeVoiceSelect.value = options.includes(voiceId) ? voiceId : CUSTOM_VOICE_OPTION;
}
function edgeVoiceName(voice) {
  const keys = {
    "zh-CN-XiaoxiaoNeural": "dynamic_025d2da94450",
    "zh-CN-YunxiNeural": "dynamic_305d0b587a9a",
    "zh-CN-XiaoyiNeural": "dynamic_0e34facb082d",
    "zh-CN-YunjianNeural": "dynamic_e6b9ab455190",
    "zh-HK-HiuGaaiNeural": "dynamic_7189e1250e6c",
    "zh-TW-HsiaoChenNeural": "dynamic_8f61640f8ee7"
  };
  return keys[voice.id] ? t(locale, keys[voice.id]) : voice.name;
}
function renderEdgeVoiceOptions(voices) {
  const merged = /* @__PURE__ */ new Map();
  for (const v of BUILTIN_EDGE_VOICES) merged.set(v.id, v);
  for (const v of voices) merged.set(v.id, v);
  state.edgeVoices = Array.from(merged.values());
  settingEdgeVoiceSelect.innerHTML = "";
  for (const voice of state.edgeVoices) {
    const opt = document.createElement("option");
    opt.value = voice.id;
    const name = edgeVoiceName(voice);
    opt.textContent = name && name !== voice.id ? `${voice.id} \u2014 ${name}` : voice.id;
    settingEdgeVoiceSelect.appendChild(opt);
  }
  const customOpt = document.createElement("option");
  customOpt.value = CUSTOM_VOICE_OPTION;
  customOpt.textContent = t(locale, "dynamic_02e4b9720eb8");
  settingEdgeVoiceSelect.appendChild(customOpt);
  syncEdgeVoiceDropdownWithInput(settingEdgeVoice.value.trim() || state.settings.edgeVoice);
}
function applySettingsToUi(settings, options = {}) {
  const oldLocale = locale;
  locale = resolveLocale(settings.language, orca.locale);
  document.documentElement.lang = locale;
  applyI18nToDom(locale);
  if (oldLocale !== locale) {
    toastMessage.textContent = translateExistingMessage(toastMessage.textContent ?? "", oldLocale, locale);
    docLoadingStatusEl.textContent = translateExistingMessage(docLoadingStatusEl.textContent ?? "", oldLocale, locale);
    settingsStatusEl.textContent = translateExistingMessage(settingsStatusEl.textContent ?? "", oldLocale, locale);
    if (state.textSourceKey) state.textSourceTitle = t(locale, state.textSourceKey, state.textSourceParams);
    renderTransport();
    void reportPlaybackState(state.status, getActiveIndex(), getActiveSentences().length);
    const count = state.textSentences.length;
    state.textSentences.forEach((sentence, index) => {
      if (!sentence.generatedCodeParts) return;
      const text = generatedSentenceText(sentence.generatedCodeParts, locale);
      if (state.activeOwner === "text") player.updateSentenceText(index, text);
      sentence.text = text;
      const label = textSentenceRowNodes.get(index)?.querySelector(".or-sentence-text");
      if (label) label.textContent = text;
    });
    state.doc?.sentences.forEach((sentence, index) => {
      if (!sentence.generatedCodeParts) return;
      const text = generatedSentenceText(sentence.generatedCodeParts, locale);
      if (state.activeOwner === "docs") player.updateSentenceText(index, text);
      sentence.text = text;
      const label = docSentenceRowNodes.get(index)?.querySelector(".or-sentence-text");
      if (label) label.textContent = text;
    });
    queueCountEl.textContent = t(locale, "dynamic_f35a0d32a47c", { count });
    queueLabelEl.textContent = count ? t(locale, "dynamic_2d95bd2bfb96", { title: state.textSourceTitle }) : t(locale, "dynamic_a44598f11874");
    const queueEmpty = sentenceListEl.querySelector(".or-empty");
    if (queueEmpty && !count) queueEmpty.textContent = t(locale, "dynamic_8a9e7d431f6f");
    const docEmpty = docSentenceListEl.querySelector(".or-empty");
    if (docEmpty && state.doc && !state.doc.sentences.length) docEmpty.textContent = t(locale, state.doc.kind === "pdf" ? "dynamic_f7a8830294a6" : "dynamic_c5800580a7b7");
    const workspaceEmpty = workspaceDocsListEl.querySelector(".or-empty");
    if (workspaceEmpty && !state.workspaceDocs.length) workspaceEmpty.textContent = translateExistingMessage(workspaceEmpty.textContent ?? "", oldLocale, locale);
    const agentEmpty = agentListEl.querySelector(".or-empty");
    if (agentEmpty && !state.agentReplies.length) agentEmpty.textContent = translateExistingMessage(agentEmpty.textContent ?? "", oldLocale, locale);
    agentListEl.querySelectorAll(".or-agent-top button").forEach((button) => {
      button.textContent = t(locale, "dynamic_8f84b8a07c19");
    });
    agentListEl.querySelectorAll(".or-agent-item").forEach((card, index) => {
      const reply = state.agentReplies[index];
      if (!reply) return;
      const title = card.querySelector(".or-agent-title");
      if (title && !reply.title) title.textContent = t(locale, "dynamic_16abc1998773");
      const time = card.querySelector(".or-agent-meta .or-meta-text");
      if (time) time.textContent = [reply.state, formatRelativeTime(reply.updatedAt)].filter(Boolean).join(" \xB7 ");
    });
    for (const option of Array.from(settingEdgeVoiceSelect.options)) {
      if (option.value === CUSTOM_VOICE_OPTION) option.textContent = t(locale, "dynamic_02e4b9720eb8");
      else {
        const voice = state.edgeVoices.find((item) => item.id === option.value);
        if (voice) {
          const name = edgeVoiceName(voice);
          option.textContent = name && name !== voice.id ? `${voice.id} \u2014 ${name}` : voice.id;
        }
      }
    }
    if (state.doc?.kind === "pdf") {
      docPageTotalEl.textContent = t(locale, "dynamic_ffd611cf7c1b", { pages: state.doc.numPages });
      for (const option of Array.from(docPageSelect.options)) {
        const page = Number(option.value);
        if (!state.doc.pageStartIndices.has(page)) option.textContent = t(locale, "dynamic_6130384c260e", { page });
      }
    }
    syncDocPickerVisibility();
    updateDocProgressMeta();
    void refreshCacheStats();
  }
  const prevFilterPdf = state.settings.filterPdfHeaderFooter;
  const prevSkipCode = state.settings.skipCodeBlocks;
  const prevSpeed = state.settings.speed;
  state.settings = { ...settings };
  settingLanguage.value = settings.language || "auto";
  if (prevFilterPdf !== settings.filterPdfHeaderFooter && state.doc?.kind === "pdf" && state.doc.rawPdfPages) {
    const rebuilt = buildPdfSentencesFromPages(
      state.doc.rawPdfPages,
      settings.filterPdfHeaderFooter
    );
    const nextIndex = rebuilt.sentences.length > 0 ? Math.max(0, Math.min(rebuilt.sentences.length - 1, state.doc.currentIndex)) : 0;
    state.doc = {
      ...state.doc,
      sentences: rebuilt.sentences,
      pageStartIndices: rebuilt.pageStartIndices,
      currentIndex: nextIndex
    };
    if (state.activeOwner === "docs") {
      if (rebuilt.sentences.length === 0) {
        player.stop();
        player.load([], 0);
      } else {
        player.load(rebuilt.sentences, nextIndex);
      }
    }
    renderDocReader(false);
    renderTransport();
  }
  if (prevSkipCode !== settings.skipCodeBlocks) {
    resplitForSkipCodeBlocks(settings.skipCodeBlocks);
  }
  providerSelect.value = settings.provider;
  speedSelect.value = normalizeSpeedOption(settings.speed);
  if (settings.speed !== prevSpeed) player.setSpeed(settings.speed);
  player.setProviderOverrides(resolveProviderOverrides(settings));
  chkSkipCode.checked = settings.skipCodeBlocks;
  chkAutoReadAgent.checked = settings.autoReadAgent;
  updateActiveProviderBadges(settings.provider);
  if (!settingsFormDirty || options.forceFormSync) {
    settingLanguage.value = settings.language || "auto";
    settingProvider.value = settings.provider;
    settingSkipCode.checked = settings.skipCodeBlocks;
    settingFilterPdf.checked = settings.filterPdfHeaderFooter;
    settingFishKey.value = settings.fishApiKey;
    settingFishModel.value = settings.fishModel;
    settingFishRef.value = settings.fishReferenceId;
    settingFishUrl.value = settings.fishBaseUrl;
    settingEdgeVoice.value = settings.edgeVoice;
    syncEdgeVoiceDropdownWithInput(settings.edgeVoice);
    settingOpenaiUrl.value = settings.openaiBaseUrl;
    settingOpenaiKey.value = settings.openaiApiKey;
    settingOpenaiModel.value = settings.openaiModel;
    settingOpenaiVoice.value = settings.openaiVoice;
    settingMacosVoice.value = settings.macosVoice;
    settingsStatusEl.textContent = t(locale, "dynamic_9829af1faa48");
  }
}
async function patchSettings(patch, options = {}) {
  try {
    const { settings } = await orca.plugin.request("settings.update", { patch });
    if (options.fromForm) {
      settingsFormDirty = false;
    }
    applySettingsToUi(settings, { forceFormSync: options.fromForm });
    if (!options.silent) {
      settingsStatusEl.textContent = t(locale, "dynamic_cb84a961b0ed");
      showToast(t(locale, "dynamic_cb84a961b0ed"), "success");
    }
  } catch (err) {
    const msg = formatError(err);
    settingsStatusEl.textContent = t(locale, "dynamic_8144ab74ff51", { error: msg });
    showToast(t(locale, "dynamic_4ca57ce853f0", { error: msg }), "error");
  }
}
async function loadVoices(provider) {
  try {
    const { voices } = await orca.plugin.request("tts.voices", { provider });
    if (provider === "edge-tts") {
      renderEdgeVoiceOptions(voices);
    } else if (voices.length > 0) {
      macosVoiceOptions.innerHTML = "";
      for (const v of voices) {
        const opt = document.createElement("option");
        opt.value = v.id;
        if (v.name && v.name !== v.id) opt.label = v.name;
        macosVoiceOptions.appendChild(opt);
      }
    }
  } catch {
    if (provider === "edge-tts") {
      renderEdgeVoiceOptions([]);
    }
  }
}
async function refreshCacheStats() {
  try {
    const stats = await orca.plugin.request("cache.stats", {});
    cacheStatsEl.textContent = t(locale, "dynamic_b0ce772521c2", { entries: stats.entries, used: formatBytes(stats.totalBytes), max: formatBytes(stats.maxBytes) });
  } catch {
    cacheStatsEl.textContent = t(locale, "dynamic_1cd7ca30ada8");
  }
}
settingEdgeVoiceSelect.addEventListener("change", () => {
  if (settingEdgeVoiceSelect.value !== CUSTOM_VOICE_OPTION) {
    settingEdgeVoice.value = settingEdgeVoiceSelect.value;
  } else {
    settingEdgeVoice.focus();
  }
});
settingEdgeVoice.addEventListener("input", () => {
  syncEdgeVoiceDropdownWithInput(settingEdgeVoice.value.trim());
});
btnRefreshEdgeVoices.addEventListener("click", () => {
  btnRefreshEdgeVoices.disabled = true;
  void loadVoices("edge-tts").finally(() => {
    btnRefreshEdgeVoices.disabled = false;
  });
});
document.querySelectorAll("[data-toggle-secret]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const targetId = btn.dataset.toggleSecret;
    if (!targetId) return;
    const input = document.getElementById(targetId);
    if (!input) return;
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    btn.textContent = reveal ? t(locale, "dynamic_bb0e7e01aa8d") : t(locale, "dynamic_71b6771bc789");
  });
});
var markSettingsDirty = (event) => {
  if (event.target === settingLanguage) return;
  settingsFormDirty = true;
  settingsStatusEl.textContent = t(locale, "dynamic_b035e280075e");
};
settingsForm.addEventListener("input", markSettingsDirty);
settingsForm.addEventListener("change", markSettingsDirty);
settingLanguage.addEventListener("change", () => {
  void patchSettings({ language: settingLanguage.value }, { silent: true });
});
settingsForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const patch = {
    provider: settingProvider.value,
    skipCodeBlocks: settingSkipCode.checked,
    filterPdfHeaderFooter: settingFilterPdf.checked,
    fishApiKey: settingFishKey.value.trim(),
    fishModel: settingFishModel.value,
    fishReferenceId: settingFishRef.value.trim(),
    fishBaseUrl: settingFishUrl.value.trim() || DEFAULT_SETTINGS.fishBaseUrl,
    edgeVoice: settingEdgeVoice.value.trim() || DEFAULT_SETTINGS.edgeVoice,
    openaiBaseUrl: settingOpenaiUrl.value.trim() || DEFAULT_SETTINGS.openaiBaseUrl,
    openaiApiKey: settingOpenaiKey.value.trim(),
    openaiModel: settingOpenaiModel.value.trim() || DEFAULT_SETTINGS.openaiModel,
    openaiVoice: settingOpenaiVoice.value.trim() || DEFAULT_SETTINGS.openaiVoice,
    macosVoice: settingMacosVoice.value.trim()
  };
  settingsStatusEl.textContent = t(locale, "dynamic_6644f06197a4");
  void patchSettings(patch, { fromForm: true });
});
btnClearCache.addEventListener("click", () => {
  btnClearCache.disabled = true;
  void orca.plugin.request("cache.clear", {}).then(({ cleared }) => {
    showToast(t(locale, "dynamic_c38080c3e9aa", { count: cleared }), "success");
    return refreshCacheStats();
  }).catch((err) => {
    showToast(t(locale, "dynamic_a078fcaa9d89", { error: formatError(err) }), "error");
  }).finally(() => {
    btnClearCache.disabled = false;
  });
});
document.addEventListener("keydown", (e) => {
  const target = e.target;
  const tagName = target?.tagName ?? "";
  const isEditing = tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT" || Boolean(target?.isContentEditable);
  if (e.key === "Escape") {
    if (state.status !== "idle") {
      e.preventDefault();
      player.stop();
    }
    return;
  }
  if (isEditing) return;
  const isTabFocused = Boolean(target?.closest('[role="tab"]'));
  if (e.code === "Space" || e.key === " ") {
    e.preventDefault();
    if (getActiveSentences().length === 0 && textInput.value.trim()) {
      readTextareaText(true);
    } else {
      void player.toggle();
    }
  } else if (e.key === "ArrowLeft" && !isTabFocused) {
    e.preventDefault();
    void player.prev();
  } else if (e.key === "ArrowRight" && !isTabFocused) {
    e.preventDefault();
    void player.next();
  }
});
var disposables = [
  orca.on("theme", ({ colorScheme }) => {
    applyTheme(colorScheme);
  }),
  orca.plugin.on("transport.command", (cmd) => {
    switch (cmd.action) {
      case "toggle":
        if (getActiveSentences().length === 0 && textInput.value.trim()) {
          readTextareaText(true);
        } else {
          void player.toggle();
        }
        break;
      case "stop":
        player.stop();
        break;
      case "next":
        void player.next();
        break;
      case "prev":
        void player.prev();
        break;
    }
  }),
  orca.plugin.on("reader.speakText", (payload) => {
    loadTextIntoPlayer(payload.text, {
      title: payload.title || t(locale, "dynamic_a83ab1ba9ae4"),
      titleKey: payload.source === "clipboard" ? "dynamic_c7f36d7a79e0" : !payload.title ? "dynamic_a83ab1ba9ae4" : void 0,
      cleanMarkdown: payload.source === "agent",
      autoPlay: payload.autoPlay,
      updateTextarea: payload.source !== "agent",
      switchToTextTab: true
    });
  }),
  orca.plugin.on("agent.newReply", ({ reply, autoPlay }) => {
    upsertAgentReply(reply);
    if (autoPlay) {
      const raw = reply.text || reply.preview;
      loadTextIntoPlayer(raw, {
        title: reply.title || t(locale, "dynamic_712133a67e5d", { agent: reply.agent }),
        titleKey: reply.title ? void 0 : "dynamic_712133a67e5d",
        titleParams: { agent: reply.agent },
        cleanMarkdown: true,
        autoPlay: true,
        switchToTextTab: true
      });
    }
  }),
  orca.plugin.on("settings.changed", ({ settings }) => {
    applySettingsToUi(settings);
  })
];
window.addEventListener("beforeunload", () => {
  for (const disposable of disposables) {
    disposable?.dispose();
  }
  if (state.toastTimer !== null) {
    window.clearTimeout(state.toastTimer);
    state.toastTimer = null;
  }
  cancelPendingPdfLoad();
  player.dispose();
});
async function init() {
  void orca.plugin.request("locale.report", { locale: orca.locale || (typeof navigator !== "undefined" ? navigator.language : "") }).catch(() => {
  });
  renderEdgeVoiceOptions([]);
  renderTransport();
  renderSentenceList();
  await Promise.allSettled([
    orca.plugin.request("settings.read", {}).then(({ settings }) => applySettingsToUi(settings)).catch(() => {
      applySettingsToUi(DEFAULT_SETTINGS);
    }),
    refreshWorkspaceDocs(),
    refreshAgentReplies(),
    refreshCacheStats(),
    loadVoices("edge-tts"),
    loadVoices("macos-say")
  ]);
}
void init();
