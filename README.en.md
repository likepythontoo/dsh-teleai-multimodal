# dsh-teleai-multimodal 🎁

[中文](README.md) | English

> **100% AI-generated, not by a human.** This plugin was written by DeepSeek Harness (DSH) in Web Coding mode — you chat with the AI, it writes the plugin. Not a single hand-written line of code. The human behind it only contributed the idea: "let's freeload."

## The origin 💰

Simple: **Tianyi Xingchen is giving away free tokens.**

- 70k characters of free speech synthesis, 15 hours of free speech recognition, 30k claimable dialect synthesis…

But to actually freeload? The platform's APIs are scattered everywhere — images on `/aipaas/mllm`, videos on `/v1/services`, speech over WebSocket, recognition in binary frames… **every capability needs hand-rolled adapter code.** They give away tokens; it costs you time.

So: let the AI write a plugin that wraps all 11 capabilities. **All code AI-generated, made purely to exploit the free quota.**

## Pain points & fixes 🔧

The real experience of using Tianyi Xingchen before this plugin:

| Pain point | What it looked like | How the plugin fixes it |
|---|---|---|
| 🔌 **Scattered endpoints** | Image, video, speech, recognition — four families, four protocols, four endpoints | 11 tools, one unified interface — never memorize an endpoint |
| 🕳️ **Deep protocol traps** | TTS field names are case-sensitive (`speed` vs `speech_rate` — one letter off and you get 10301); streaming ASR is a 12-byte-header binary frame (wrong serialization bit and the server rejects every frame); offline TTS rejects `\uXXXX`-escaped Chinese | All flattened, field-verified |
| 🔓 **Enable-everything-by-hand** | Every algorithm needs a separate console toggle + agreeing to pay-per-use, and the product/algorithm mapping can be misaligned | The troubleshooting guide tells you exactly which switch to flip for each error |
| 📚 **Long text is a chore** | Real-time TTS caps at 500 chars; 70k chars means manually splitting into 140 segments | >500 chars auto-switch to offline batch (5000 chars/segment) |
| 📥 **Results are hard to get** | Generated results are temporary signed URLs that expire | Auto-downloaded into `teleai-images/`, `teleai-videos/`, `teleai-audio/` |

## Model categories 🗂️

Organized by the official doc center's taxonomy:

### 🖼️ Multimodal generation

| Tool | What it does | Algorithm ID |
|---|---|---|
| `teleai_generate_image` 🎨 | Text-to-image, 1–4 per call, 7 ratios, digital-human first frame | 8005400015 |
| `teleai_generate_video` 🎬 | Text-to-video / first-frame / first-last-frame, 5–15s | 8005400045 |
| `teleai_generate_video_reference` 🎭 | Reference assets (URL / data URI / local path → auto base64) + prompt; characters stay consistent | 8005400063 |

### 🎙️ Speech recognition & synthesis

| Tool | What it does | Algorithm ID |
|---|---|---|
| `teleai_speech_synthesize` 🗣️ | Dual-mode synthesis: realtime for short text, auto-switch to offline batch (5000 chars/segment) | 2202094 / 2202069 |
| `teleai_speech_synthesize_stream` 🎵 | Dialect voices (Shenyang, Cantonese, Shanghai, HK…), emotion, background audio, oral style | 8005200078 |
| `teleai_speech_recognize` 🎤 | Short recognition: local audio → text (≤1 min) | 2202011 |
| `teleai_speech_recognize_stream` ⚡ | Streaming: smart polish (0–2), dialect translation, hotwords | 8005200076 |
| `teleai_speech_recognize_audio40` 📻 | Long audio: async URL transcription, speaker separation | 8005200075 |
| `teleai_voice_clone` 🪞 | Voice clone: synthesize with your registered voice (*register first) | 8000200007 |

### 📄 Multimodal understanding

| Tool | What it does | Algorithm ID |
|---|---|---|
| `teleai_ocr_document` 📑 | Document parsing: PDF/image → Markdown | — |
| `teleai_ocr_kie` 🧾 | Key info extraction: pull structured fields via JSON Schema | 8000400029 |

### 🧠 Text (chat models — not in this plugin)

xing4.1-preview (default), xing4.0-29b-a4b, xing4.0-29b-intent, xing-vl2.0 (vision) — these four ride DSH's chat route (`llm-pi-ai`) via the model selector. Separate system, same API key.

## Tool parameters 📋

### 🎨 teleai_generate_image

| Param | Description |
|---|---|
| `prompt` (required) | Subject, style, lighting, composition, text to render |
| `quality` | `highres` (finest, slowest) / `midres` (fastest) / `lowres` / `normal` (default) |
| `batchSize` | 1–4 images, default 1 |
| `resolutionRatio` | `[1,1]` square, `[9,16]` portrait, `[16,9]` landscape, `[4,3]`, `[3,4]`, `[2,3]`, `[3,2]` |
| `task` | `t2i` (default) or `s2v` (digital-human first frame) |
| `addLogo` | AI watermark, default false |

### 🎬 teleai_generate_video

| Param | Description |
|---|---|
| `prompt` (required) | Subject, motion, camera work, lighting, style (≤2500 chars) |
| `firstFrameUrl` / `lastFrameUrl` | Public image URLs; both = first-last-frame generation |
| `resolution` | `720P` (default) / `480P` |
| `ratio` | Text-to-video: `16:9` (default) / `4:3` / `1:1` / `3:4` / `9:16` / `21:9`; image-to adapts |
| `duration` | 5–15s, default 5 |
| `watermark` / `audio` / `seed` | Watermark / audio (default true) / random seed |

### 🎭 teleai_generate_video_reference

| Param | Description |
|---|---|
| `prompt` (required) | Describe motion/scene for the references (≤10000 chars) |
| `referenceImageUrls` | ≤6 images |
| `referenceVideoUrls` / `referenceAudioUrls` | ≤2 videos / ≤2 audio |
| `resolution` / `duration` / `watermark` / `audio` / `seed` / `ratio` | As video generation |
| `promptExtend` | Prompt rewriting, default true |

### 🗣️ teleai_speech_synthesize (dual-mode)

| Param | Description |
|---|---|
| `text` (required) | Text to synthesize |
| `mode` | `auto` (default) / `realtime` (≤500 chars) / `offline` (≤5000 chars) |
| `voice` | `yixiaoling` (default), `yixiaotian`, `malili`, `tianxu`, English `sarah` etc. |
| `format` | `pcm` / `mp3` (default) / `wav` (**offline only**) |
| `sampleRate` / `volume` / `speechRate` / `pitch` | 16000/8000 Hz; volume 0–100; rate 0.5–2.0; pitch 0.5–2.0 |

### 🎵 teleai_speech_synthesize_stream (dialect/emotion)

| Param | Description |
|---|---|
| `text` (required) | ≤500 chars/request; longer auto-segments |
| `voice` | Mandarin voices or **dialects**: `shenyangnv`, `guangzhounv` (Cantonese), `shanghainv`, `chengdunv`, `zhengzhounv`, `changshanv`, `xiannv`, `joyce`/`lucas` (HK Cantonese) |
| `emotion` | `happy`/`sad`/`angry`/`neutral` etc. |
| `bgScene` / `bgVolume` | Background audio (`rain`/`cafe`/`street`…), pre-mixed; 0–100 |
| `oralLevel` | `low`/`medium`/`high` |
| `format` / `sampleRate` | `pcm`/`mp3`; 8000–24000 Hz (default 24000) |
| `volume` / `speed` / `pitch` | Volume 0–100; rate 0.5–2.0; **pitch is semitones −12~12** (different from the old API) |

### 🎤 teleai_speech_recognize

| Param | Description |
|---|---|
| `audioPath` (required) | Local audio (≤1 min, ≤4MB base64) |
| `sampleRate` | 16000 (default) / 8000 |
| `enablePunc` / `enableItn` | Punctuation (default true) / ITN (default false) |
| Returns | Full text + per-sentence timestamps |

### ⚡ teleai_speech_recognize_stream (streaming)

| Param | Description |
|---|---|
| `audioPath` (required) | Local pcm/wav (16kHz mono 16-bit) |
| `smartLevel` | `0` conservative / `1` light polish (default) / `2` structured rewriting |
| `enableDialectTrans` | Dialect translation (Cantonese → Mandarin) |
| `enableSd` / `hotwords` | Speaker separation / hotwords |
| Returns | `text` / `refinedText` / `smartText` |

### 📻 teleai_speech_recognize_audio40 (long audio)

| Param | Description |
|---|---|
| `fileUrl` (required) | Public audio URL (no local files) |
| `smartLevel` / `enableDialectTrans` / `enableSd` / `hotwords` | As streaming |

### 📑 teleai_ocr_document / 🧾 teleai_ocr_kie

| Param | Description |
|---|---|
| `fileUrl` / `filePath` | Public URL / local file (auto base64, ≤10MB) |
| `neededPages` | Pages to parse (document parsing only) |
| `schema` (KIE, required) | `{"type":"object","properties":{"name":{"type":"string"}}}`; string fields only in V1.0 |
| `htmlEscape` | HTML escape (KIE), default true |

### 🪞 teleai_voice_clone

| Param | Description |
|---|---|
| `text` (required) | ≤500 chars/request; auto-segmented |
| `speakerId` (required) | Voice ID from console registration |
| `sampleRate` | 8000/16000/22050 Hz, default 22050 |

## Troubleshooting 🕵️

All field-tested — match your symptom:

| Symptom | Cause | Fix |
|---|---|---|
| `10301 Required parameter miss` (synthesis) | `appId` not set | Set the console app ID in plugin config or `TELEAI_APP_ID` |
| `1002 Protocol error` (dialect synthesis) | Algorithm not enabled, or product/algorithm misaligned | Enable "ultra-natural synthesis (dialect)"; confirm it maps to 8005200078 |
| `403 appid has no access` | Algorithm not enabled for this app | Toggle it on in its console product page |
| Streaming ASR connects but silent | Algorithm switch off | Enable "Xing-Audio4.0-ASR-Streaming" |
| Offline synthesis returns empty/garbled | Chinese escaped as `\uXXXX`; server fails to parse | Plugin sends raw UTF-8; custom clients beware |
| KIE returns empty fields | Schema names don't match content | Verify names (e.g. "购买方名称") |
| Video submission fails | Input isn't a public URL | Use a public URL; local paths don't work |
| `Stream ended without finish_reason` (chat) | Transient network drop, not a model fault | DSH retries; set `retryPolicy.maxRetries: 8` |

## Billing 💰 (the freeloadable parts)

| Capability | Free quota | After quota |
|---|---|---|
| Speech synthesis (realtime/offline) | **70k chars** | 1.1–2.8 CNY per 10k chars |
| Dialect synthesis | Claimable **30k chars** | 1.9–2.8 CNY per 10k chars |
| Xing-Audio4.0 recognition (streaming/long) | **15 hours** | 0.8 CNY/hour |
| Image / video / OCR / KIE | Per platform rates | — |

**Stop when the quota runs out. Seriously.** Pay-per-use charges are on you.

## Installation 📥

### Option 1: DSH plugin market (recommended)

Open **Plugins → Discover** in DSH, search "天翼AI" or "teleai", click install. The index comes from this repo's `index.json` (git source, pinned commit). It also appears in [dshmarket](https://github.com/likepythontoo/dsh-teleai-multimodal)'s Discover tab once its catalog is added (market settings → Plugin catalogs → add the index URL).

### Option 2: Manual install

Add to your profile's `cordis.patch.yml`:

```yaml
- insert:
    - id: teleai-image
      name: 'dsh-teleai-multimodal'
      inject: [tools, credentials]
      config:
        appId: <your AppID from console › Applications & API Keys>
```

### Distribution channels

This plugin is distributed through four channels, **all auto-synced on every release**:

| Channel | Contents | How it updates |
|---|---|---|
| [DSH plugin market](https://github.com/likepythontoo/dsh-teleai-multimodal) (official Discover) | git-source index from this repo's `index.json` | Market cache expires after release (~10 min) |
| dshmarket (third-party visual market) | User catalog pointing at `main`'s `index.json` | Same — refresh the page |
| [GitHub Releases](https://github.com/likepythontoo/dsh-teleai-multimodal/releases) | Per-version notes (CHANGELOG) | Tag + release |
| [GitHub Packages](https://github.com/users/likepythontoo/packages?repo_name=dsh-teleai-multimodal) | npm package `@likepythontoo/dsh-teleai-multimodal` | Auto-published by Actions on release |

## dry-run Mode 🧪

No real API calls, no quota consumed — verify installation, parameter validation, and basic call chain.

Add `dryRun: true` to the plugin config:

```yaml
- insert:
    - id: teleai-image
      name: 'dsh-teleai-multimodal'
      inject: [tools, credentials]
      config:
        appId: <your AppID>
        dryRun: true   # ← add this
```

Then call any tool:

```
User: Draw a test image
→ teleai_generate_image(prompt="test")
→ Returns a mock result, costs nothing
```

**Use case**: run dry-run after install to confirm the plugin works, then remove `dryRun` for real calls.

## Configuration ⚙️

| Field | Env fallback | Default | Meaning |
|---|---|---|---|
| `apiKeyRef` | — | `XINGCHEN_MAAS_API_KEY` | Credential reference (shared with chat models) |
| `apiKey` | `TELEAI_API_KEY` | — | Literal key override |
| `appId` | `TELEAI_APP_ID` | — | App ID; **required for synthesis** (missing → 10301) |
| `baseUrl` | — | `https://api-maas.teleai.com.cn` | Gateway |
| `speechOfflineEnabled` | — | `true` | Auto-switch long text to offline batch |
| `dryRun` | — | `false` | Dry-run mode: no real API calls, no quota consumed |
| `outputDir` / `videoOutputDir` / `speechOutputDir` | — | `<workdir>/teleai-*` | Save directories |
| `pollIntervalMs` / `maxPollMs` | — | `3000` / `300000` | Poll interval / deadline |

## Examples ✨

```
🎨 Draw a cyberpunk city night scene
→ teleai_generate_image(prompt="cyberpunk city at night, neon, wet streets, cinematic lighting", resolutionRatio=[16,9])

🎬 Animate this character sheet for 5 seconds
→ teleai_generate_video(prompt="the character slowly turns, camera pushes in", firstFrameUrl="https://.../char.png", duration=5)

🗣️ Turn an 80-page report into speech
→ teleai_speech_synthesize(text="……")          # >500 chars auto-switches to offline batch

🎵 Synthesize a Cantonese line with rain background
→ teleai_speech_synthesize_stream(text="今日天氣唔錯，適合出街行街。",
    voice="guangzhounv", bgScene="rain", emotion="happy")

🧾 Extract invoice fields
→ teleai_ocr_kie(filePath="invoice.png",
    schema={"type":"object","properties":{"购买方名称":{"type":"string"},"发票代码":{"type":"string"}}})

📻 Transcribe a meeting recording with speaker separation
→ teleai_speech_recognize_audio40(fileUrl="https://.../meeting.mp3", enableSd=true, smartLevel=1)

📑 Parse a scanned PDF
→ teleai_ocr_document(filePath="scan.pdf")
```

## Version history 📜

| Version | Contents |
|---|---|
| 1.4.0 | Dry-run mode, error classification (missing config / quota exhausted / network timeout / protocol error), capability matrix, exponential backoff, 5 bug fixes |
| 1.3.0 | Streaming/long audio ASR (11 tools), all protocols field-verified |
| 1.2.0 | Reference video, dialect synthesis, KIE, voice clone (+4 tools) |
| 1.1.0 | TTS dual-mode: long text auto-switches to offline batch |
| 1.0.0 | Initial 5 tools: image, video, dual-mode TTS, short ASR, OCR |

## ⚠️ Disclaimer & IP notice

- This repo is a **personal learning project**: all code was generated by AI (DeepSeek Harness Web Coding), not by the human author, who offers no warranty on code quality
- **Only uses publicly available free quota** — no bypassing or cracking any billing mechanism; pay-per-use charges beyond the quota are the user's own responsibility
- "天翼AI", "星辰", "TeleAI", "Xing" and other names/trademarks belong to their respective owners; this repo has **no affiliation and no license** from the official platform
- Users must comply with the platform's terms of service, enable algorithms themselves, and manage their own usage
- Any fees, disputes, or consequences arising from use of this plugin are the user's responsibility

## 🎉 Feel free to freeload

The vendor gives away tokens; we write a plugin to catch them. **The core problem solved: scattered endpoints and mismatched protocols** — wrapping the fragmented APIs so the free quota is actually usable.

Stop when the quota runs out. Seriously. If something breaks, check the troubleshooting guide; if that fails, open an issue (the AI will fix it).

## 🌊 Wheel-Making Manifesto

It's 2026. AI can write code, call APIs, build plugins.

So what did we do? — **built a wheel** (the plugin) with AI, just to **freeload another AI vendor's free tokens**.

The AI wave rolls on, and someone's always out there making wheels.

But the wheel-maker says: *"This isn't a wheel — it's a wrench that tightens all the scattered bolts at once."*

— someone who had AI write 2000 lines of code just to avoid spending money

## License

MIT
