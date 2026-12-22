# dsh-teleai-multimodal

[中文](README.md) | English

**DeepSeek Harness plugin**: calls China Telecom Xing models through the Tianyi AI open platform (teleai.com.cn — China Telecom's AI platform) for multimodal generation, with **11 tools**. All generated results are saved under the working directory in `teleai-images/`, `teleai-videos/`, `teleai-audio/` — ready to use or re-host.

## Architecture: plugin vs chat routes

Using Tianyi AI in DSH has two legs:

| Channel | Contents | Configured in |
|---|---|---|
| **This plugin** (generation tools) | Image, video, speech synthesis, speech recognition, OCR — invoked on demand by the agent | This repo, one line in `cordis.patch.yml` |
| **Chat route** (llm-pi-ai) | Chat models: xing4.1-preview (default), xing4.0-29b-a4b, xing4.0-29b-intent, xing-vl2.0 (vision) | `providers.xingchen-maas` in the profile patch |

Picking a model in the selector = chat route; asking the agent to generate an image/video/voice = this plugin. Both share one API key.

## Tools

| Tool | Capability | Algorithm ID |
|---|---|---|
| `teleai_generate_image` | Image generation (Xing-Image2.0) | 8005400015 |
| `teleai_generate_video` | Video generation (Xing-Video2.0) | 8005400045 |
| `teleai_generate_video_reference` | Reference-based video generation * | 8005400063 |
| `teleai_speech_synthesize` | Dual-mode speech synthesis (realtime 2202094 + offline 2202069) | 2202094 / 2202069 |
| `teleai_speech_synthesize_stream` | Xing-Audio4.0 next-gen synthesis (dialect/emotion/background) | 8005200078 |
| `teleai_speech_recognize` | Short speech recognition | 2202011 |
| `teleai_speech_recognize_stream` | Xing-Audio4.0 streaming ASR (smart polish / dialect translation) | 8005200076 |
| `teleai_speech_recognize_audio40` | Xing-Audio4.0 long audio ASR (speaker separation) | 8005200075 |
| `teleai_ocr_document` | TeleOCR-Parse document parsing | — |
| `teleai_ocr_kie` | TeleOCR-KIE key information extraction | 8000400029 |
| `teleai_voice_clone` | Voice-clone synthesis | 8000200007 |

\* Requires enabling the algorithm in the console first.

## Tool parameters

### teleai_generate_image

| Param | Description |
|---|---|
| `prompt` (required) | Image description (Chinese/English): subject, style, lighting, composition, and any text to render |
| `quality` | `highres` (finest, slowest) / `midres` (fastest) / `lowres` (slow, not recommended) / `normal` (default) |
| `batchSize` | Images per call, 1–4, default 1 |
| `resolutionRatio` | `[1,1]` square, `[9,16]` portrait, `[16,9]` landscape, `[4,3]`, `[3,4]`, `[2,3]`, `[3,2]` |
| `task` | `t2i` (image, default) or `s2v` (digital-human first frame) |
| `addLogo` | AI watermark, default false |

### teleai_generate_video

| Param | Description |
|---|---|
| `prompt` (required) | Video description: subject, motion, camera work, lighting, style (≤2500 chars) |
| `firstFrameUrl` | First-frame image URL (public jpg/png); enables image-to-video; omit for text-to-video |
| `lastFrameUrl` | Last-frame URL; with firstFrame enables first-last-frame generation |
| `resolution` | `720P` (default) or `480P` |
| `ratio` | Text-to-video only: `16:9` (default) / `4:3` / `1:1` / `3:4` / `9:16` / `21:9`; image-to-video adapts |
| `duration` | Seconds, 5–15, default 5 |
| `watermark` | Explicit "AI generated" watermark, default false (implicit always embedded) |
| `audio` | Include audio, default true; false for silent video |
| `seed` | Random seed; -1 or omitted for random |

### teleai_generate_video_reference

Reference assets + prompt; keeps characters/objects consistent across dimensions (give a character sheet, get that character's motion video).

| Param | Description |
|---|---|
| `prompt` (required) | Describe motion/scene for the references (≤10000 chars) |
| `referenceImageUrls` | Reference image URLs, ≤6 (jpg/png) |
| `referenceVideoUrls` | Reference video URLs, ≤2 (mp4) |
| `referenceAudioUrls` | Reference audio URLs, ≤2 (mp3/wav) |
| `resolution` / `duration` / `watermark` / `audio` / `seed` | As video generation |
| `ratio` | Aspect-ratio hint (default 16:9); the model adapts to the references and returns actual dimensions |
| `promptExtend` | LLM prompt rewriting for short prompts, default true; false keeps verbatim |

### teleai_speech_synthesize (dual-mode)

| Param | Description |
|---|---|
| `text` (required) | Text to synthesize (UTF-8) |
| `mode` | `auto` (default, picks by length) / `realtime` (force realtime, ≤500 chars/segment) / `offline` (force offline batch, ≤5000 chars/segment) |
| `voice` | `yixiaoling` (default), `yixiaotian`, `yixiaoxuan`, `malili`, `tianxu`, or English-only `sarah`/`morgan`/`molly`/`clara`/`elena`/`helen` |
| `format` | `pcm` (raw 16-bit mono) / `mp3` (playable, default) / `wav` (**offline mode only**) |
| `sampleRate` | `16000` (default) or `8000` Hz |
| `volume` | 0–100, default 50 |
| `speechRate` | 0.5–2.0, default 1.0 |
| `pitch` | 0.5–2.0, default 1.0 |

### teleai_speech_synthesize_stream (Xing-Audio4.0)

Dialect voices, emotion control, scene background audio, oral naturalness — capabilities the old API lacks.

| Param | Description |
|---|---|
| `text` (required) | Text (≤500 chars/request; longer auto-segments) |
| `voice` | Mandarin voices (`yixiaoling` etc.) or **dialect voices**: `shenyangnv` (Shenyang), `guangzhounv` (Cantonese/Guangzhou), `shanghainv` (Shanghai), `chengdunv` (Chengdu), `zhengzhounv` (Zhengzhou), `changshanv` (Changsha), `xiannv` (Xi'an), `joyce`/`lucas` (HK Cantonese), or English voices |
| `emotion` | `happy`/`sad`/`angry`/`neutral` etc.; omit for the voice default |
| `bgScene` | Scene background sound name (e.g. `rain`/`cafe`/`street`); pre-mixed server-side with the voice — no second mixing pass needed |
| `bgVolume` | Background volume 0–100, default 50 |
| `oralLevel` | Oral naturalness: `low`/`medium`/`high` |
| `format` / `sampleRate` | `pcm`/`mp3`; 8000/16000/22050/24000 Hz (default 24000) |
| `volume` / `speed` / `pitch` | Volume 0–100; rate 0.5–2.0; **pitch is semitones −12~12** (positive raises — different from the old API's 0.5–2.0 multiplier) |

### teleai_speech_recognize

| Param | Description |
|---|---|
| `audioPath` (required) | Local audio (wav/mp3/pcm, ≤1 min, ≤4MB after base64) |
| `sampleRate` | `16000` (default) or `8000` Hz |
| `enablePunc` | Add punctuation, default true |
| `enableItn` | Number/date normalization, default false |
| Returns | Full `text` + per-sentence timestamps `sentences[]` |

### teleai_speech_recognize_stream (Xing-Audio4.0)

Streaming recognition of a local PCM/WAV file (16kHz mono 16-bit): audio streams in, partial results stream out.

| Param | Description |
|---|---|
| `audioPath` (required) | Local file: pcm (raw) or wav (header auto-stripped) |
| `smartLevel` | `0` conservative (closest to verbatim) / `1` light polish (default, more written) / `2` structured rewriting |
| `enableDialectTrans` | Dialect translation: Cantonese "我今日唔见咗个银包" → "我今天丢了钱包", default false |
| `enableSd` | Speaker separation (single-channel only), default false |
| `hotwords` | Hotword list to boost specific terms |
| Returns | `text` (verbatim) / `refinedText` (polished sentences) / `smartText` (paragraph polish, smartLevel ≥ 1) |

### teleai_speech_recognize_audio40 (Xing-Audio4.0-ASR)

Async transcription of a public audio URL (the API cannot read local files) — meeting recordings, long podcasts.

| Param | Description |
|---|---|
| `fileUrl` (required) | Public audio URL (http/https, mp3/wav/pcm/ogg etc.) |
| `smartLevel` / `enableDialectTrans` / `enableSd` / `hotwords` | As streaming recognition |

### teleai_ocr_document

| Param | Description |
|---|---|
| `fileUrl` | Public document/image URL (jpg/png/bmp/webp/pdf) |
| `filePath` | Local path (auto base64, ≤10MB) |
| `neededPages` | Pages to parse (0-based); omitted = all |
| Returns | Markdown + page count |

### teleai_ocr_kie

Pull structured fields from invoices, certificates, tickets via a JSON Schema — no need to read the whole document.

| Param | Description |
|---|---|
| `schema` (required) | `{"type":"object","properties":{"name":{"type":"string"},...}}`; V1.0 supports string fields only |
| `fileUrl` / `filePath` | As document parsing |
| `htmlEscape` | HTML-escape recognized values, default true |
| Returns | `fields` (name → value) + `raw` (API response) |

### teleai_voice_clone

Synthesize with a registered cloned voice (PCM). First complete console voice registration to obtain `speaker_id`.

| Param | Description |
|---|---|
| `text` (required) | Text (≤500 chars/request; auto-segmented and concatenated) |
| `speakerId` (required) | Voice ID from console voice registration |
| `sampleRate` | 8000/16000/22050 Hz, default 22050 |

## Troubleshooting (field-tested)

| Symptom | Cause | Fix |
|---|---|---|
| `10301 Required parameter miss` (speech synthesis) | `appId` not configured | Set the console application ID in plugin config or `TELEAI_APP_ID` |
| `1002 Protocol error` (Audio4.0 TTS) | Algorithm not enabled, or product/algorithm mapping misaligned | Enable "real-time ultra-natural synthesis (dialect)" in the console; confirm it maps to 8005200078 |
| `403 appid has no access` | Algorithm not enabled for this application | Toggle the algorithm on in its console product page (agree to pay-per-use) |
| Streaming ASR times out with no response | Algorithm switch not on | Enable "Xing-Audio4.0-ASR-Streaming" in the console |
| Offline TTS returns empty/garbled audio | Chinese text escaped as `\uXXXX` in request JSON; the server fails to parse | The plugin sends raw UTF-8; custom clients must send UTF-8 JSON |
| KIE returns empty fields | Schema field names don't match document content | Verify schema names (e.g. "购买方名称") |
| Video submission fails | Input image isn't a public URL | Use a publicly reachable URL; local paths don't work |
| `Stream ended without finish_reason` (chat models) | Transient network drop (not a model fault) | DSH auto-retries; set `retryPolicy.maxRetries: 8` on the route |

## Billing (Tianyi AI pay-per-use)

| Capability | Free quota | After quota |
|---|---|---|
| Real-time / offline speech synthesis | 70k chars | 1.1–2.8 CNY per 10k chars |
| Ultra-natural synthesis (dialect) | Claimable 30k chars | 1.9–2.8 CNY per 10k chars |
| Xing-Audio4.0-ASR / ASR-Streaming | 15 hours | 0.8 CNY/hour |
| Image / video / OCR / KIE | Per platform rates | — |

## Installation

### Option 1: DSH plugin market (recommended)

Open **Plugins → Discover** in DSH, search "天翼AI" or "teleai", click install. The market index comes from this repo's `index.json` (git source, pinned commit).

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

## Configuration

| Field | Env fallback | Default | Meaning |
|---|---|---|---|
| `apiKeyRef` | — | `XINGCHEN_MAAS_API_KEY` | Credential reference resolved per request (shares the key with Xingchen MaaS chat models) |
| `apiKey` | `TELEAI_API_KEY` | — | Literal key override; only when the credential store is empty |
| `appId` | `TELEAI_APP_ID` | — | Console application ID; **required for speech synthesis** (missing → 10301) |
| `baseUrl` | — | `https://api-maas.teleai.com.cn` | Gateway address |
| `speechOfflineEnabled` | — | `true` | Auto-switch long text to offline batch synthesis |
| `outputDir` / `videoOutputDir` / `speechOutputDir` | — | `<workdir>/teleai-*` | Result save directories |
| `pollIntervalMs` / `maxPollMs` | — | `3000` / `300000` | Async poll interval / deadline (ms) |

## Examples

```
User: Draw a cyberpunk city night scene
→ teleai_generate_image(prompt="cyberpunk city at night, neon, wet streets, cinematic lighting", resolutionRatio=[16,9])

User: Animate this character sheet for 5 seconds
→ teleai_generate_video(prompt="the character slowly turns, camera pushes in smoothly", firstFrameUrl="https://.../char.png", duration=5)

User: Turn this 80-page report into speech
→ teleai_speech_synthesize(text="……")          # >500 chars auto-switches to offline batch

User: Synthesize a Cantonese line with a rain background
→ teleai_speech_synthesize_stream(text="今日天氣唔錯，適合出街行街。",
    voice="guangzhounv", bgScene="rain", emotion="happy")

User: Extract the fields from this invoice
→ teleai_ocr_kie(filePath="invoice.png",
    schema={"type":"object","properties":{"购买方名称":{"type":"string"},"发票代码":{"type":"string"}}})

User: Transcribe this meeting recording with speaker separation, lightly polished
→ teleai_speech_recognize_audio40(fileUrl="https://.../meeting.mp3",
    enableSd=true, smartLevel=1)

User: Parse this scanned PDF into Markdown
→ teleai_ocr_document(filePath="scan.pdf")
```

## Version history

| Version | Contents |
|---|---|
| 1.0.0 | Initial 5 tools: image, video, dual-mode TTS, short ASR, OCR |
| 1.1.0 | TTS dual-mode: long text auto-switches to offline batch (5000 chars/request) |
| 1.2.0 | Reference video, Audio4.0 dialect synthesis, KIE extraction, voice clone (+4 tools) |
| 1.3.0 | Xing-Audio4.0 streaming/long audio ASR (11 tools), protocols field-verified |

## Release process

After changing code, bump `package.json` semver and run in the plugin directory:

```powershell
.\publish.ps1
```

The script commits and tags, pushes, generates the market index (pinned to the commit), and pushes the index. **npm publish** (optional, requires `npm login`) additionally syncs to registry.npmjs.org.

## Known limitations

- Reference video, Audio4.0 TTS, and voice clone need their algorithms enabled in the console (no code change after enabling)
- Video / reference-video input images must be public URLs; local paths don't work
- Long-audio recognition (`audio40`) accepts public URLs only
- Voice clone requires a registered speaker_id from console voice registration
- Speech synthesis caps at ≤500 chars (realtime) / ≤5000 chars (offline) per request; longer auto-segments
- Platform rate limits: speech synthesis 5 QPS, streaming recognition 1 QPS
- Result links are temporary signed URLs; tools download automatically — re-host for long-term storage

## License

MIT
