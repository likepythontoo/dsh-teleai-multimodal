# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.4.1] — 2026-12-30

### Fixed
- **参考生视频 seed 修复**：未传 seed 时不再发送 `seed: -1`（API 要求 ≥0，会报
  `parameters.seed: Input should be greater than or equal to 0`）；现在省略该字段
- **参考素材归一化**（`teleai_generate_video_reference` 与 `teleai_generate_video` 的
  首尾帧）：`data:` URI 自动剥前缀、本地文件路径自动读文件转 base64（http(s) URL 原样
  透传）。之前本地路径会被 API 当 base64 解码失败（`参考image base64 解码失败`）
- **返回值无损 JSON 化**：图像/视频/参考视频三个工具的返回值剔除 undefined 键
  （width/height/duration 在 API 未返回时会是 undefined，DSH 的无损检查不认
  `{a:1, b:undefined}` 结构，会报 `value is not lossless JSON`）
- 实测：本地角色设定图 → 参考生视频 5s/720P 完整跑通

## [1.4.0] — 2026-12-23

### Added
- **dry-run 模式**：`dryRun: true` 时不调真实 API、不消耗额度，返回 mock 结果——验证安装和参数校验。
- **错误分类**：`[配置缺失]` / `[额度不足]` / `[网络超时]` / `[协议异常]` 四类前缀，帮用户快速判断该怎么处理。
- **README 能力矩阵**：11 个能力标"已实测通过 / 仅调通接口 / 未验证"。

### Fixed
- `callTeleaiSpeech` 加 `X-APP-ID` 请求头（语音合成必需）。
- `callTeleaiSpeechOffline` 的 `status` 改 String 比较（服务端返回字符串 `"10000"`）。
- 流式 ASR 去重改为全文去重（按去标点内容比较，不只看相邻段）。
- 流式 ASR 断连时返回已收集的部分文本（而非丢弃）。
- `extractAsrText` 收紧正则（去掉过于宽泛的 `content`）。

### Changed
- 4 个轮询循环加指数退避（前 10 次基础间隔，之后翻倍封顶 30 秒）。
- 11 个 output schema 加 `additionalProperties: true`（dry-run 返回额外字段）。

## [1.3.0] — 2026-12-22

### Added
- **`teleai_speech_recognize_stream`** — Xing-Audio4.0-ASR-Streaming 流式语音识别（算法编码 8005200076）：本地 PCM/WAV 流式识别，智能润色（0~2 档）、方言翻译（粤语→普通话）、热词、话者分离。WebSocket 二进制帧协议（12 字节头，config/stream/eos 三类帧），15 小时免费额度。
- **`teleai_speech_recognize_audio40`** — Xing-Audio4.0-ASR 长音频识别（算法编码 8005200075）：公网 URL 异步转写，话者分离、方言翻译、智能润色。15 小时免费额度。

### Fixed
- 流式 ASR 协议对齐：stream 音频帧序列化位必须为 0（裸二进制），config 帧为 JSON；文本在 `result.segments[].raw_text`（非顶层 text）；paragraph 智能润色帧与 speech_end 内容重复（仅标点差异），按去标点去重。
- KIE 响应解析：`code` 为字符串 `"10000"`（非数字），字段在 `data.words_result`（扁平 key→value 对象）。
- Audio4.0 TTS / 流式 ASR WebSocket 连接增加 `X-APP-ID` 请求头。

## [1.2.0] — 2026-12-22

### Added
- **`teleai_generate_video_reference`** — Xing-Video2.0-Reference 参考生视频（算法编码 8005400063）：参考图≤6/视频≤2/音频≤2 + 提示词，人物各维度一致性高。
- **`teleai_speech_synthesize_stream`** — Xing-Audio4.0 新一代语音合成（算法编码 8005200078）：方言音色（沈阳/广州/上海/成都/郑州/长沙/西安/香港粤语…）、情感控制、场景背景音、口语化程度。
- **`teleai_ocr_kie`** — TeleOCR-KIE 关键信息抽取（算法编码 8000400029）：按 JSON Schema 从发票/证件抽结构化字段。
- **`teleai_voice_clone`** — 声音复刻合成（算法编码 8000200007）：用控制台注册的复刻音色合成（PCM）。

### Changed
- 视频工具已使用 Xing-Video2.1（`VIDEO_MODEL` 常量确认）。

## [1.1.0] — 2026-12-22

### Added
- **TTS 双模式**：`teleai_speech_synthesize` 新增 `mode` 参数（`auto`/`realtime`/`offline`），长文本（>500 字）自动切非实时批量合成（2202069，单次 ≤5000 字符，文本预处理提品质）。
- `wav` 格式仅在 offline 模式可用。
- 配置开关 `speechOfflineEnabled`（默认 true）。

### Fixed
- 非实时 TTS 端点 `/aipaas/voice/v1/tts/offLineSynthesis` 实测验证：3000 字长文本一次请求通过（652 秒音频）。

## [1.0.0] — 2026-12-22

### Added
- 初始 5 工具：
  - `teleai_generate_image` — Xing-Image2.0 图像生成（算法编码 8005400015）
  - `teleai_generate_video` — Xing-Video2.0 视频生成（算法编码 8005400045）
  - `teleai_speech_synthesize` — 实时语音合成（算法编码 2202094）
  - `teleai_speech_recognize` — 短语音识别（算法编码 2202011）
  - `teleai_ocr_document` — TeleOCR-Parse 文档解析

### Fixed
- TTS 协议字段修复（实测确认）：`format` 必须大写（`PCM`/`MP3`，小写报 10301）、语速字段为 `speed`、语调字段为 `intonation`（旧名 `speech_rate`/`pitch` 均报 10301）。
- 移除 `globalThis.__TELEAI_KEY` 全局 hack，apiKey 改为参数传递。
- `chunkText` 按句末标点分段，不硬切。
