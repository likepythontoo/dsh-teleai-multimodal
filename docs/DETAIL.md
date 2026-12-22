# 天翼AI 多模态生成

中文 | English

让智能体通过天翼AI开放平台调用中国电信星辰大模型的多模态生成能力，并把结果保存到磁盘：

![预览](preview.svg)

- **`teleai_generate_image`** — Xing-Image2.0 图像生成（算法编码 8005400015）
- **`teleai_generate_video`** — Xing-Video2.0 视频生成（算法编码 8005400045）
- **`teleai_generate_video_reference`** — Xing-Video2.0-Reference 参考生视频（算法编码 8005400063）：给参考图/视频/音频 + 提示词，人物/物体各维度一致性高
- **`teleai_speech_synthesize`** — 语音合成，双模式：短文本走实时合成（2202094），长文本自动切非实时批量合成（2202069，单次 ≤5000 字符）
- **`teleai_speech_synthesize_stream`** — Xing-Audio4.0 新一代语音合成（算法编码 8005200078）：方言音色（沈阳/广州/上海/香港粤语…）、情感控制、场景背景音、口语化
- **`teleai_speech_recognize`** — 短语音识别（语音转文字）
- **`teleai_ocr_document`** — TeleOCR-Parse 文档解析（PDF/图片 → Markdown）
- **`teleai_ocr_kie`** — TeleOCR-KIE 关键信息抽取（算法编码 8000400029）：按 JSON Schema 从发票/证件抽结构化字段
- **`teleai_voice_clone`** — 声音复刻-音频合成（算法编码 8000200007）：用控制台注册的复刻音色合成（PCM）
- **`teleai_speech_recognize_stream`** — Xing-Audio4.0-ASR-Streaming 流式语音识别（算法编码 8005200076）：本地 PCM/WAV 流式识别，支持智能润色（0~2 档）与方言翻译，15 小时免费额度
- **`teleai_speech_recognize_audio40`** — Xing-Audio4.0-ASR 长音频识别（算法编码 8005200075）：公网 URL 异步转写，支持话者分离/方言翻译/智能润色，15 小时免费额度

## 工作原理

图像与视频是异步任务式调用；语音合成双模式（共用同一把 API Key）：

1. 图像：向 `POST /aipaas/mllm/v1/aiGeneratedImage/multimodal` 提交（`return_mode=1`），轮询 `GET /aipaas/lm/v1/asyncResult/query?requestId=<seq_id>`
2. 视频：向 `POST /v1/services/aigc/video-generation/video-synthesis` 提交，轮询 `GET /v1/tasks/{task_id}`
3. 语音合成：短文本（≤500 字符）走实时 `wss://api-maas.teleai.com.cn/aipaas/voice/v1/tts/stream`，收集流式 base64 音频直至结束标志；长文本自动切非实时 `POST /aipaas/voice/v1/tts/offLineSynthesis`（单次 ≤5000 字符，返回完整 base64 音频）。注意线上 TTS 协议字段（实测确认）：实时接口 `format` 必须大写（`PCM`/`MP3`，小写报 10301）、语速字段为 `speed`、语调字段为 `intonation`；非实时接口语速字段为 `speech_rate`、语调字段为 `pitch`（与实时不同）。语音识别为 HTTP 同步接口（base64 音频 → 文字）
4. 文档解析：向 `POST /aipaas/ocr/v1/xingchenOcr/multimodal` 提交，轮询 `/aipaas/lm/v1/asyncResult/query` 取 Markdown
5. 图像/视频从签名链接（`https://api-maas.teleai.com.cn/aipaas-file/lm/...`）下载结果，写入工作目录（图像默认 `teleai-images/`，视频默认 `teleai-videos/`，语音默认 `teleai-audio/`）

## 配置

在插件行的 config 中设置，或通过环境变量：

| 字段 | 环境变量回退 | 默认值 | 含义 |
| --- | --- | --- | --- |
| `apiKeyRef` | — | `XINGCHEN_MAAS_API_KEY` | 凭据库引用，每次调用时解析（与星辰MaaS 聊天模型共用同一把密钥） |
| `apiKey` | `TELEAI_API_KEY` | — | 字面密钥覆盖；仅在凭据库无值时生效 |
| `appId` | `TELEAI_APP_ID` | — | `X-APP-ID` 请求头；**实时语音合成必需**（缺省时服务端返回 10301 Required parameter miss），图像/视频/ASR/OCR 不需要 |
| `baseUrl` | — | `https://api-maas.teleai.com.cn` | 网关地址 |
| `quality` | — | `normal` | 图像默认生成质量（`highres`/`midres`/`lowres`/`normal`） |
| `batchSize` | — | `1` | 图像默认每次生成张数，1~4 |
| `resolutionRatio` | — | `[1,1]` | 图像默认宽高比 |
| `addLogo` | — | `false` | 图像默认是否添加 AI 标识水印 |
| `videoResolution` | — | `720P` | 视频默认分辨率（`720P`/`480P`） |
| `videoRatio` | — | `16:9` | 文生视频默认长宽比（`16:9`/`4:3`/`1:1`/`3:4`/`9:16`/`21:9`） |
| `videoDuration` | — | `5` | 视频默认时长（秒），5~15 |
| `videoWatermark` | — | `false` | 视频默认是否添加显式水印 |
| `videoAudio` | — | `true` | 视频默认是否包含音频 |
| `speechVoice` | — | `yixiaoling` | 语音默认音色（40+ 音色可选，含方言与纯英文音色） |
| `speechFormat` | — | `mp3` | 语音默认音频格式（`pcm` 裸流 / `mp3` 可直接播放） |
| `speechSampleRate` | — | `16000` | 语音默认采样率（`16000`/`8000` Hz） |
| `speechVolume` | — | `50` | 语音默认音量（0~100） |
| `speechRate` | — | `1.0` | 语音默认语速（0.5~2.0） |
| `speechPitch` | — | `1.0` | 语音默认语调（0.5~2.0） |
| `speechOutputDir` | — | `<工作目录>/teleai-audio` | 语音保存目录 |
| `speechOfflineEnabled` | — | `true` | 长文本是否自动切非实时合成；false 则长文本也走实时分段 |
| `outputDir` | — | `<工作目录>/teleai-images` | 图像保存目录 |
| `videoOutputDir` | — | `<工作目录>/teleai-videos` | 视频保存目录 |
| `pollIntervalMs` | — | `3000` | 轮询间隔（毫秒） |
| `maxPollMs` | — | `300000` | 轮询上限（毫秒），超时则本次调用失败 |

## 图像工具参数（teleai_generate_image）

- `prompt`（必填）— 图像描述；包含主体、风格、光线、构图，以及要出现在画面里的文字
- `quality` — 单次调用的质量覆盖
- `batchSize` — 1~4 张
- `resolutionRatio` — `[1,1]` 方形、`[9,16]` 竖屏、`[16,9]` 横屏、`[4,3]`、`[3,4]`、`[2,3]`、`[3,2]`
- `task` — `t2i`（普通图片，默认）或 `s2v`（数字人首帧图）
- `addLogo` — 是否添加 AI 生成标识水印

## 视频工具参数（teleai_generate_video）

- `prompt`（必填）— 视频描述；包含主体、动作、运镜、光线与风格
- `firstFrameUrl` — 首帧图 URL（公网可访问，jpg/png）；传了即为图生视频，不传为文生视频
- `lastFrameUrl` — 尾帧图 URL；与首帧同时传入为首尾帧生视频
- `resolution` — `720P`（默认）或 `480P`
- `ratio` — 仅文生视频生效：`16:9`、`4:3`、`1:1`、`3:4`、`9:16`、`21:9`；图生视频自动适配
- `duration` — 时长秒数，5~15，默认 5
- `watermark` — 是否添加显式「AI生成」水印（隐式水印始终嵌入）
- `audio` — 是否包含音频，默认 true；false 输出无声视频
- `seed` — 随机种子，-1 或省略为随机

## 语音工具参数（teleai_speech_synthesize）

- `text`（必填）— 待合成文本；≤500 字符走实时合成，>500 字符自动切非实时批量合成（单次 ≤5000 字符）
- `mode` — `auto`（默认，按文本长度自动选择）、`realtime`（强制实时，≤500 字符/段）、`offline`（强制非实时批量，≤5000 字符/段）
- `voice` — 音色，如 `yixiaoling`（默认）、`yixiaotian`、`yixiaoxuan`、`malili`、`tianxu`，或纯英文音色 `sarah`/`morgan`/`molly`/`clara`/`elena`/`helen`
- `format` — `pcm`（裸流 16bit 单声道）、`mp3`（可直接播放，默认）或 `wav`（仅 offline 模式）
- `sampleRate` — `16000`（默认）或 `8000` Hz
- `volume` — 音量 0~100，默认 50
- `speechRate` — 语速 0.5~2.0，默认 1.0
- `pitch` — 语调 0.5~2.0，默认 1.0

## 语音识别工具参数（teleai_speech_recognize）

- `audioPath`（必填）— 本地音频文件路径（wav/mp3/pcm 等，≤1 分钟，base64 后 ≤4MB）
- `sampleRate` — `16000`（默认）或 `8000` Hz
- `enablePunc` — 是否加标点，默认 true
- `enableItn` — 是否数字/日期规范化，默认 false
- 返回：全文 `text` + 逐句时间戳 `sentences[]`

## 文档解析工具参数（teleai_ocr_document）

- `fileUrl` — 公网文档/图片地址（jpg/png/bmp/webp/pdf），或
- `filePath` — 本地文件路径（自动转 base64，≤10MB）
- `neededPages` — 可选，指定解析页码（0 起）；省略则解析全部页
- 返回：Markdown 全文 `markdown` + 页数 `pages`

## 限制

- 结果链接是临时签名地址，请及时下载（本工具已自动下载）；需要长期保存请自行转存
- 生成均为异步任务，可能耗时数十秒到数分钟；`maxPollMs` 限制等待上限。图像 `lowres` 质量最慢，不建议使用
- 图像单次最多 4 张；视频单次 1 个
- 语音单次合成不超过 500 字符，长文本自动分段合成并拼接
- 视频输入图必须是公网可访问的 URL，本地路径无效；语音输入为纯文本
- API Key 按次计费，生成费用由你的天翼AI 账户承担
