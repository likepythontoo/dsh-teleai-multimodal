# dsh-teleai-multimodal

[English](README.en.md) | 中文

**DeepSeek Harness 插件**：通过天翼AI开放平台（teleai.com.cn，中国电信的 AI 开放平台）调用中国电信星辰大模型（Xing models）的多模态生成能力，共 **11 个工具**。所有生成结果自动保存到工作目录的 `teleai-images/`、`teleai-videos/`、`teleai-audio/` 子目录，可直接取用或转存。

## 架构说明：插件 vs 聊天路由

DSH 里"用天翼的 AI"有两条腿，分工如下：

| 通道 | 内容 | 配置位置 |
|---|---|---|
| **本插件**（生成工具） | 图像、视频、语音合成、语音识别、OCR——智能体按需调用 | 本仓库，`cordis.patch.yml` 一行 |
| **聊天路由**（llm-pi-ai） | 对话模型：xing4.1-preview（默认）、xing4.0-29b-a4b、xing4.0-29b-intent、xing-vl2.0（视觉） | profile patch 的 `providers.xingchen-maas` |

模型选择器里选模型 = 聊天路由；让智能体生成图片/视频/语音 = 本插件。两者共用同一把 API Key。

## 工具一览

| 工具 | 能力 | 算法编码 |
|---|---|---|
| `teleai_generate_image` | 图像生成（Xing-Image2.0） | 8005400015 |
| `teleai_generate_video` | 视频生成（Xing-Video2.0） | 8005400045 |
| `teleai_generate_video_reference` | 参考生视频（Xing-Video2.0-Reference）* | 8005400063 |
| `teleai_speech_synthesize` | 语音合成双模式（实时 2202094 + 非实时 2202069） | 2202094 / 2202069 |
| `teleai_speech_synthesize_stream` | Xing-Audio4.0 新一代合成（方言/情感/背景音） | 8005200078 |
| `teleai_speech_recognize` | 短语音识别 | 2202011 |
| `teleai_speech_recognize_stream` | Xing-Audio4.0 流式识别（智能润色/方言翻译） | 8005200076 |
| `teleai_speech_recognize_audio40` | Xing-Audio4.0 长音频识别（话者分离） | 8005200075 |
| `teleai_ocr_document` | TeleOCR-Parse 文档解析 | — |
| `teleai_ocr_kie` | TeleOCR-KIE 关键信息抽取 | 8000400029 |
| `teleai_voice_clone` | 声音复刻合成 | 8000200007 |

\* 需在控制台开通对应算法后使用。

## 工具参数

### teleai_generate_image — 图像生成

| 参数 | 说明 |
|---|---|
| `prompt`（必填） | 图像描述（中文/英文）：主体、风格、光线、构图，以及要出现在画面里的文字 |
| `quality` | `highres`（最精细最慢）/ `midres`（最快）/ `lowres`（慢，不推荐）/ `normal`（默认） |
| `batchSize` | 每次生成张数 1~4，默认 1 |
| `resolutionRatio` | `[1,1]` 方形、`[9,16]` 竖屏、`[16,9]` 横屏、`[4,3]`、`[3,4]`、`[2,3]`、`[3,2]` |
| `task` | `t2i`（普通图片，默认）或 `s2v`（数字人首帧图） |
| `addLogo` | 是否添加 AI 生成标识水印，默认 false |

### teleai_generate_video — 视频生成

| 参数 | 说明 |
|---|---|
| `prompt`（必填） | 视频描述：主体、动作、运镜、光线与风格（≤2500 字） |
| `firstFrameUrl` | 首帧图 URL（公网可访问 jpg/png）；传了即图生视频，不传为文生视频 |
| `lastFrameUrl` | 尾帧图 URL；与首帧同时传入为首尾帧生视频 |
| `resolution` | `720P`（默认）或 `480P` |
| `ratio` | 仅文生视频生效：`16:9`（默认）/`4:3`/`1:1`/`3:4`/`9:16`/`21:9`；图生视频自动适配 |
| `duration` | 时长秒数 5~15，默认 5 |
| `watermark` | 显式「AI生成」水印，默认 false（隐式水印始终嵌入） |
| `audio` | 是否包含音频，默认 true；false 输出无声视频 |
| `seed` | 随机种子，-1 或省略为随机 |

### teleai_generate_video_reference — 参考生视频

给参考素材 + 提示词生成视频，人物/物体各维度一致性高（给角色图，生成 Ta 的动作视频）。

| 参数 | 说明 |
|---|---|
| `prompt`（必填） | 描述参考素材的运动/场景（≤10000 字） |
| `referenceImageUrls` | 参考图 URL 数组，≤6 张（jpg/png） |
| `referenceVideoUrls` | 参考视频 URL 数组，≤2 个（mp4） |
| `referenceAudioUrls` | 参考音频 URL 数组，≤2 个（mp3/wav） |
| `resolution` / `duration` / `watermark` / `audio` / `seed` | 同视频生成 |
| `ratio` | 长宽比提示（默认 16:9），模型按参考素材自适应，返回实际宽高 |
| `promptExtend` | 短提示词智能改写，默认 true；false 保持原文 |

### teleai_speech_synthesize — 语音合成（双模式）

| 参数 | 说明 |
|---|---|
| `text`（必填） | 待合成文本（UTF-8） |
| `mode` | `auto`（默认，按长度分流）/ `realtime`（强制实时，≤500 字/段）/ `offline`（强制非实时批量，≤5000 字/段） |
| `voice` | 音色：`yixiaoling`（默认）、`yixiaotian`、`yixiaoxuan`、`malili`、`tianxu`，或纯英文音色 `sarah`/`morgan`/`molly`/`clara`/`elena`/`helen` |
| `format` | `pcm`（裸流 16bit 单声道）/ `mp3`（可直接播放，默认）/ `wav`（**仅 offline 模式**） |
| `sampleRate` | `16000`（默认）或 `8000` Hz |
| `volume` | 音量 0~100，默认 50 |
| `speechRate` | 语速 0.5~2.0，默认 1.0 |
| `pitch` | 语调 0.5~2.0，默认 1.0 |

### teleai_speech_synthesize_stream — Xing-Audio4.0 新一代合成

方言音色、情感控制、场景背景音、口语化——旧接口没有的能力。

| 参数 | 说明 |
|---|---|
| `text`（必填） | 待合成文本（≤500 字/次，长文本自动分段） |
| `voice` | 普通话音色（`yixiaoling` 等）或**方言音色**：`shenyangnv`（沈阳）、`guangzhounv`（粤语广州）、`shanghainv`（上海）、`chengdunv`（成都）、`zhengzhounv`（郑州）、`changshanv`（长沙）、`xiannv`（西安）、`joyce`/`lucas`（香港粤语），或英文音色 |
| `emotion` | 情感：`happy`/`sad`/`angry`/`neutral` 等，省略用音色默认 |
| `bgScene` | 场景背景音名（如 `rain`/`cafe`/`street`），服务端与人声预混，无需二次混音 |
| `bgVolume` | 背景音音量 0~100，默认 50 |
| `oralLevel` | 口语化程度：`low`/`medium`/`high` |
| `format` / `sampleRate` | `pcm`/`mp3`；采样率 8000/16000/22050/24000 Hz（默认 24000） |
| `volume` / `speed` / `pitch` | 音量 0~100；语速 0.5~2.0；**语调为半音 -12~12**（正值升调，与旧接口的 0.5~2.0 倍率不同） |

### teleai_speech_recognize — 短语音识别

| 参数 | 说明 |
|---|---|
| `audioPath`（必填） | 本地音频文件（wav/mp3/pcm，≤1 分钟，base64 后 ≤4MB） |
| `sampleRate` | `16000`（默认）或 `8000` Hz |
| `enablePunc` | 加标点，默认 true |
| `enableItn` | 数字/日期规范化，默认 false |
| 返回 | 全文 `text` + 逐句时间戳 `sentences[]` |

### teleai_speech_recognize_stream — Xing-Audio4.0 流式识别

本地 PCM/WAV 文件流式识别（16kHz 单声道 16bit），边传音频边出字。

| 参数 | 说明 |
|---|---|
| `audioPath`（必填） | 本地文件：pcm（裸流）或 wav（自动去头） |
| `smartLevel` | 智能润色：`0` 保守（最接近原话）/ `1` 轻度润色（默认，更书面）/ `2` 结构化改写 |
| `enableDialectTrans` | 方言翻译：粤语「我今日唔见咗个银包」→「我今天丢了钱包」，默认 false |
| `enableSd` | 话者分离（仅单声道），默认 false |
| `hotwords` | 热词列表，提升特定词识别率 |
| 返回 | `text`（原文）/ `refinedText`（润色句）/ `smartText`（段落润色，smartLevel≥1） |

### teleai_speech_recognize_audio40 — Xing-Audio4.0 长音频识别

公网 URL 异步转写（接口不支持本地文件），适合会议录音、长播客。

| 参数 | 说明 |
|---|---|
| `fileUrl`（必填） | 公网音频 URL（http/https，mp3/wav/pcm/ogg 等） |
| `smartLevel` / `enableDialectTrans` / `enableSd` / `hotwords` | 同流式识别 |

### teleai_ocr_document — 文档解析

| 参数 | 说明 |
|---|---|
| `fileUrl` | 公网文档/图片地址（jpg/png/bmp/webp/pdf） |
| `filePath` | 本地文件路径（自动转 base64，≤10MB） |
| `neededPages` | 指定解析页码（0 起）；省略解析全部 |
| 返回 | Markdown 全文 + 页数 |

### teleai_ocr_kie — 关键信息抽取

按 JSON Schema 从发票/证件/票据直接抽结构化字段，不用读全文。

| 参数 | 说明 |
|---|---|
| `schema`（必填） | `{"type":"object","properties":{"姓名":{"type":"string"},...}}`；V1.0 仅支持 string 字段 |
| `fileUrl` / `filePath` | 同文档解析 |
| `htmlEscape` | 识别值 HTML 转义，默认 true |
| 返回 | `fields`（字段名→值对象）+ `raw`（原始响应） |

### teleai_voice_clone — 声音复刻合成

用控制台注册的复刻音色合成（PCM）。需先在控制台完成「声音复刻-音色注册」获得 `speaker_id`。

| 参数 | 说明 |
|---|---|
| `text`（必填） | 待合成文本（≤500 字/次，自动分段拼接） |
| `speakerId`（必填） | 控制台音色注册获得的音色代号 |
| `sampleRate` | 8000/16000/22050 Hz，默认 22050 |

## 排错指南（实测沉淀）

| 症状 | 原因 | 解法 |
|---|---|---|
| `10301 Required parameter miss`（语音合成） | `appId` 未配置 | 插件配置或 `TELEAI_APP_ID` 环境变量填入控制台应用 ID |
| `1002 Protocol error`（Audio4.0 TTS） | 算法未开通或产品与算法编码未对齐 | 控制台开通「实时超自然语音合成」；确认开通的是 8005200078 对应产品 |
| `403 该appid无访问权限` | 算法未对本应用开通 | 控制台对应产品页点开算法开关（同意按量计费开通） |
| 流式 ASR 连接超时无响应 | 算法开关未开 | 控制台开通「Xing-Audio4.0-ASR-Streaming」 |
| 非实时 TTS 返回空音频/乱码 | 请求 JSON 中文被转义为 `\uXXXX`，服务端解析失败 | 插件已用原始 UTF-8 规避；自写客户端请直接发 UTF-8 JSON |
| KIE 返回空字段 | schema 字段名与文档内容不匹配 | 核对 schema 字段名（如「购买方名称」） |
| 视频/参考视频提交失败 | 输入图不是公网 URL | 换公网可访问地址；本地路径无效 |
| `Stream ended without finish_reason`（聊天模型） | 网络瞬断（非模型故障） | DSH 自动重试；可在路由配 `retryPolicy.maxRetries: 8` |

## 计费（天翼AI按量计费）

| 能力 | 免费额度 | 超出后 |
|---|---|---|
| 实时/非实时语音合成 | 7 万字 | 1.1~2.8 元/万字 |
| 实时超自然语音合成（方言） | 可领 3 万字 | 1.9~2.8 元/万字 |
| Xing-Audio4.0-ASR / ASR-Streaming | 15 小时 | 0.8 元/小时 |
| 图像/视频/OCR/KIE | 按平台标准 | — |

## 安装

### 方式一：DSH 插件市场（推荐）

打开 DSH 的 **插件页 → Discover**，搜索"天翼AI"或"teleai"，点击安装。市场索引进自本仓库的 `index.json`（git source，锁定 commit）。

### 方式二：手动安装

在 profile 的 `cordis.patch.yml` 中添加：

```yaml
- insert:
    - id: teleai-image
      name: 'dsh-teleai-multimodal'
      inject: [tools, credentials]
      config:
        appId: <你的 AppID，控制台「应用及API Key」页获取>
```

## 配置

| 字段 | 环境变量回退 | 默认值 | 含义 |
|---|---|---|---|
| `apiKeyRef` | — | `XINGCHEN_MAAS_API_KEY` | 凭据库引用，每次调用时解析（与星辰 MaaS 聊天模型共用同一把密钥） |
| `apiKey` | `TELEAI_API_KEY` | — | 字面密钥覆盖；仅在凭据库无值时生效 |
| `appId` | `TELEAI_APP_ID` | — | 控制台应用 ID；**语音合成必需**（缺省时服务端报 10301） |
| `baseUrl` | — | `https://api-maas.teleai.com.cn` | 网关地址 |
| `speechOfflineEnabled` | — | `true` | 长文本是否自动切非实时批量合成 |
| `outputDir` / `videoOutputDir` / `speechOutputDir` | — | `<工作目录>/teleai-*` | 各类结果保存目录 |
| `pollIntervalMs` / `maxPollMs` | — | `3000` / `300000` | 异步任务轮询间隔 / 上限（毫秒） |

## 使用示例

```
用户：画一张赛博朋克风格的城市夜景
→ teleai_generate_image(prompt="赛博朋克城市夜景，霓虹灯，雨后街道，电影感光照", resolutionRatio=[16,9])

用户：让这张角色图动起来，5 秒
→ teleai_generate_video(prompt="角色缓缓转身，镜头平滑推进", firstFrameUrl="https://.../char.png", duration=5)

用户：把这份 80 页报告转成语音
→ teleai_speech_synthesize(text="……")          # >500 字自动走非实时批量

用户：用广州音色合成一句粤语，加雨声背景
→ teleai_speech_synthesize_stream(text="今日天氣唔錯，適合出街行街。",
    voice="guangzhounv", bgScene="rain", emotion="happy")

用户：抽取这张发票里的字段
→ teleai_ocr_kie(filePath="invoice.png",
    schema={"type":"object","properties":{"购买方名称":{"type":"string"},"发票代码":{"type":"string"}}})

用户：转写这段会议录音，区分说话人并轻度润色
→ teleai_speech_recognize_audio40(fileUrl="https://.../meeting.mp3",
    enableSd=true, smartLevel=1)

用户：把这份扫描 PDF 解析成 Markdown
→ teleai_ocr_document(filePath="scan.pdf")
```

## 版本历史

| 版本 | 内容 |
|---|---|
| 1.0.0 | 初始 5 工具：图像、视频、双模式 TTS、短语音识别、OCR |
| 1.1.0 | TTS 双模式：长文本自动切非实时批量合成（5000 字/次） |
| 1.2.0 | 参考生视频、Audio4.0 方言合成、KIE 抽取、声音复刻（+4 工具） |
| 1.3.0 | Xing-Audio4.0 流式/长音频识别（11 工具），实测协议对齐 |

## 发版流程

改完代码后按 semver bump `package.json` 版本，在插件目录运行：

```powershell
.\publish.ps1
```

脚本自动完成：git 提交打 tag → 推送 → 生成市场索引（锁定 commit）→ 推送索引。
**npm 发布**（可选，需先 `npm login`）：同步到 registry.npmjs.org。

## 已知限制

- 参考生视频、Audio4.0 TTS、声音复刻需在控制台开通对应算法（开通后无需改代码）
- 视频/参考视频输入图必须是公网可访问 URL，本地路径无效
- 长音频识别（audio40）只接受公网 URL，不支持本地文件
- 声音复刻需先在控制台完成音色注册获得 speaker_id
- 语音合成单次 ≤500 字（实时）/ ≤5000 字（离线），超长自动分段拼接
- 平台限流：语音合成 5 QPS、流式识别 1 QPS
- 结果链接是临时签名地址，工具已自动下载；长期保存请自行转存

## License

MIT
