# dsh-teleai-multimodal

English | [中文](README.md)

**DeepSeek Harness 插件**：通过天翼AI开放平台（China Telecom Tianyi AI Open Platform）调用中国电信星辰大模型（Xing models）的多模态生成能力，共 **11 个工具**。所有生成结果自动保存到工作目录的 `teleai-images/`、`teleai-videos/`、`teleai-audio/` 子目录，可直接取用或转存。

## Tools

| Tool | Capability | Algorithm ID |
|---|---|---|
| `teleai_generate_image` | Image generation (Xing-Image2.0): 1–4 images per call, 7 aspect ratios, digital-human first-frame mode | 8005400015 |
| `teleai_generate_video` | Video generation (Xing-Video2.0): 5–15s, text-to-video / first-frame / first-last-frame | 8005400045 |
| `teleai_generate_video_reference` | Reference-based video generation: reference images (≤6) / videos (≤2) / audio (≤2) plus a prompt; keeps characters and objects consistent across dimensions * | 8005400063 |
| `teleai_speech_synthesize` | Dual-mode speech synthesis: short text via real-time WebSocket; long text automatically switches to offline batch synthesis (≤5000 chars per request) | 2202094 / 2202069 |
| `teleai_speech_synthesize_stream` | Xing-Audio4.0 next-gen synthesis: dialect voices (Shenyang, Guangzhou/Cantonese, Shanghai, Zhengzhou, Changsha, Xi'an, HK Cantonese…), emotion control, scene background audio, oral naturalness | 8005200078 |
| `teleai_speech_recognize` | Short speech recognition: local audio file → text with timestamps (≤1 min) | 2202011 |
| `teleai_speech_recognize_stream` | Xing-Audio4.0 streaming ASR: smart polishing (levels 0–2), dialect translation (Cantonese → Mandarin), hotwords; 15h free quota | 8005200076 |
| `teleai_speech_recognize_audio40` | Xing-Audio4.0-ASR long audio: async transcription of a public audio URL, speaker separation, dialect translation; 15h free quota | 8005200075 |
| `teleai_ocr_document` | TeleOCR-Parse document parsing: PDF/image → Markdown | — |
| `teleai_ocr_kie` | TeleOCR-KIE key information extraction: pull structured fields (invoices, certificates, tickets) via a JSON Schema | 8000400029 |
| `teleai_voice_clone` | Voice-clone synthesis: synthesize with a registered cloned voice (PCM output) | 8000200007 |

\* Requires enabling the corresponding algorithm in the Tianyi AI console first.

## Installation

### Option 1: DSH plugin market (recommended)

Open **Plugins → Discover** in DSH and search for "天翼AI" / "teleai", then click install.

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
| `apiKey` | `TELEAI_API_KEY` | — | Literal key override |
| `appId` | `TELEAI_APP_ID` | — | Console application ID; **required for speech synthesis** (missing → error 10301) |
| `baseUrl` | — | `https://api-maas.teleai.com.cn` | Gateway address |
| `speechOfflineEnabled` | — | `true` | Auto-switch long text to offline batch synthesis |
| `outputDir` / `videoOutputDir` / `speechOutputDir` | — | `<workdir>/teleai-*` | Result save directories |
| `pollIntervalMs` / `maxPollMs` | — | `3000` / `300000` | Async poll interval / deadline |

## Examples

```
User: Read this invoice out loud
→ teleai_speech_synthesize(text="增值税电子普通发票，购买方……")

User: Extract the fields from this invoice
→ teleai_ocr_kie(filePath="invoice.png",
    schema={"type":"object","properties":{"购买方名称":{"type":"string"},"发票代码":{"type":"string"}}})

User: Synthesize a Cantonese line with a rain background
→ teleai_speech_synthesize_stream(text="今日天氣唔錯，適合出街行街。",
    voice="guangzhounv", bgScene="rain")

User: Transcribe this meeting recording with speaker separation
→ teleai_speech_recognize_audio40(fileUrl="https://example.com/meeting.mp3",
    enableSd=true, smartLevel=1)
```

## Billing (Tianyi AI pay-per-use)

- Real-time / offline speech synthesis: **70k characters free quota**, then 1.1–2.8 CNY per 10k chars
- Xing-Audio4.0-ASR / ASR-Streaming: **15 hours free quota**, then 0.8 CNY/hour
- Image / video / OCR / KIE billed per platform standard rates

## Release process

After changing code, bump `package.json` semver and run in the plugin directory:

```powershell
.\publish.ps1
```

The script commits and tags, pushes, generates the market index (pinned to the commit), and pushes the index. **npm publish** (optional, requires `npm login`) additionally syncs to registry.npmjs.org.

## Known limitations

- Reference video, Audio4.0 TTS, and voice clone need their algorithms enabled in the console (no code change after enabling)
- Video / reference-video input images must be publicly reachable URLs; local paths do not work
- Long-audio recognition (`audio40`) accepts public URLs only
- Voice clone requires a registered speaker_id from console voice registration first
- Result links are temporary signed URLs; the tools download automatically — re-host for long-term storage

## License

MIT
