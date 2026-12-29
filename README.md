# dsh-teleai-multimodal 🎁

[![License](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![Version](https://img.shields.io/badge/version-1.4.1-brightgreen)](package.json)
[![Tools](https://img.shields.io/badge/tools-11-bold)](#工具一览)
[![AI Generated](https://img.shields.io/badge/100%25-AI%20Generated-yellow)](#起因-)

[English](README.en.md) | 中文

> **一切由 AI 生成，与本人无关。** 这个插件是 DeepSeek Harness（DSH）的 Web Coding 模式写的——你跟 AI 聊天，它就把插件写出来了。没有手写一行代码，作者本人只负责"想白嫖"这件事。

## 起因 💰

很简单：**天翼星辰在送免费 token。**

- 语音合成白送 7 万字，语音识别白送 15 小时，方言合成能领 3 万字……

但想白嫖？平台 API 东一个端口西一个协议——图像走 `/aipaas/mllm`、视频走 `/v1/services`、语音走 WebSocket、识别又是二进制帧协议……**每个能力都得手搓适配**，送的都是 token，耗的都是时间。

于是：让 AI 写个插件，把 11 个能力统一封装。**一切代码 AI 生成，仅为个人利用免费额度而做。**

## 痛点与解法 🔧

写这个插件前，使用天翼星辰的真实体验是这样的：

| 痛点 | 具体表现 | 插件怎么解决 |
|---|---|---|
| 🔌 **端口散落** | 图像、视频、语音、识别四个家族四套协议四个端点 | 11 个工具统一封装，不用记任何端点 |
| 🕳️ **协议坑深** | TTS 字段名大小写敏感（`speed` 和 `speech_rate` 差一个字母就报 10301）；流式识别是 12 字节头二进制帧（序列化位填错服务端逐帧报错）；非实时 TTS 的中文 `\uXXXX` 转义会被服务端拒收 | 全部踩平，实测验证过 |
| 🔓 **开通繁琐** | 每个算法要在控制台单独点开关、同意按量计费，页面和产品映射还可能对不上 | 排错指南直接告诉你：报这个错去开哪个开关 |
| 📚 **长文本麻烦** | 实时 TTS 单次 500 字，7 万字要手动切 140 段拼接 | >500 字自动切非实时批量（5000 字/段） |
| 📥 **结果难拿** | 生成结果是临时签名链接，过期作废 | 自动下载保存到工作目录的 `teleai-images/`、`teleai-videos/`、`teleai-audio/` |

## 能力矩阵 ✅⚙️❌

哪些能用、哪些要开通、哪些还没验证——一目了然：

| 工具 | 状态 | 需开通算法 | 免费额度 | 已知限制 |
|---|---|---|---|---|
| `teleai_generate_image` 🎨 | ✅ 已实测通过 | — | — | 单次 1~4 张 |
| `teleai_generate_video` 🎬 | ✅ 已实测通过 | — | — | 5~15 秒，需公网 URL |
| `teleai_generate_video_reference` 🎭 | ✅ 已实测通过 | 8005400063 | — | 参考素材支持 URL/data URI/本地路径 |
| `teleai_speech_synthesize` 🗣️ | ✅ 已实测通过 | — | 7 万字 | 单次 ≤500（实时）/ ≤5000（非实时） |
| `teleai_speech_synthesize_stream` 🎵 | ❌ 未验证 | 8005200078 | 方言实时合成免费 3 万字（控制台已开通） | 控制台已开通但工具仍 1002——WS 端点与产品映射未对齐，待排查 |
| `teleai_speech_recognize` 🎤 | ✅ 已实测通过 | — | — | ≤1 分钟音频 |
| `teleai_speech_recognize_stream` ⚡ | ✅ 已实测通过 | 8005200076 | 实时识别（方言/普通话）各 15 小时 | 本地 PCM/WAV，16kHz |
| `teleai_speech_recognize_audio40` 📻 | ⚙️ 仅调通接口 | 8005200075 | 音频文件转写 25h + Xing-Audio4.0-ASR 15h | 控制台已开通；公网 URL 异步，未端到端实测 |
| `teleai_ocr_document` 📑 | ✅ 已实测通过 | — | — | ≤10MB |
| `teleai_ocr_kie` 🧾 | ✅ 已实测通过 | 8000400029 | — | V1.0 仅 string 字段 |
| `teleai_voice_clone` 🪞 | ❌ 未验证 | 8000200007 | — | 需先注册音色 |

**状态说明**：✅ = 实测通过（真实 API 调用成功）/ ⚙️ = 接口调通但未端到端验证 / ❌ = 代码就绪但算法未开通或协议未对齐。

**没有视觉模型的 agent 读截图**：`node scripts/read-screenshot.mjs <图片路径>`——用 TeleOCR 解析本地图片输出全文（绕过模型看图限制）。

**需要单独开通的算法**：声音复刻（8000200007）——控制台开通后无需改代码。方言合成（8005200078）控制台已开通，但插件的 WS 端点与产品映射未对齐（1002），排查中。参考生视频（8005400063）已开通并实测通过。

## 模型分类 🗂️

对齐官方文档中心的分类，插件按类组织：

### 🖼️ 多模态生成

| 工具 | 能干什么 | 算法编码 |
|---|---|---|
| `teleai_generate_image` 🎨 | 文生图，1~4 张/次，7 种比例，还能生成数字人首帧图 | 8005400015 |
| `teleai_generate_video` 🎬 | 文生视频 / 图生视频 / 首尾帧生视频，5~15 秒 | 8005400045 |
| `teleai_generate_video_reference` 🎭 | 给参考图/视频/音频 + 提示词，人物各维度一致性高（本地路径自动转 base64） | 8005400063 |

### 🎙️ 语音识别与合成

| 工具 | 能干什么 | 算法编码 |
|---|---|---|
| `teleai_speech_synthesize` 🗣️ | 双模式语音合成：短文本实时（低延迟），长文本自动切非实时批量（5000 字/次） | 2202094 / 2202069 |
| `teleai_speech_synthesize_stream` 🎵 | 方言音色（沈阳/广州粤语/上海/香港粤语…）、情感控制、场景背景音、口语化 | 8005200078 |
| `teleai_speech_recognize` 🎤 | 短语音识别：本地音频 → 文字（≤1 分钟） | 2202011 |
| `teleai_speech_recognize_stream` ⚡ | 流式识别：智能润色（0~2 档）、方言翻译（粤语→普通话）、热词 | 8005200076 |
| `teleai_speech_recognize_audio40` 📻 | 长音频识别：公网 URL 异步转写，话者分离 | 8005200075 |
| `teleai_voice_clone` 🪞 | 声音复刻：用你注册的声音合成（算法已开通时需先在控制台注册音色拿 speakerId） | 8000200007 |

### 📄 多模态理解

| 工具 | 能干什么 | 算法编码 |
|---|---|---|
| `teleai_ocr_document` 📑 | 文档解析：PDF/图片 → Markdown 全文 | — |
| `teleai_ocr_kie` 🧾 | 关键信息抽取：按 JSON Schema 从发票/证件直接抽字段，不用读全文 | 8000400029 |

### 🧠 文字（聊天模型——不在插件里）

xing4.1-preview（默认）、xing4.0-29b-a4b、xing4.0-29b-intent、xing-vl2.0（视觉）——这 4 个走 DSH 的聊天路由（`llm-pi-ai`），在模型选择器里选，跟本插件是两套东西，共用同一把 API Key。

## 工具参数 📋

### 🎨 teleai_generate_image

| 参数 | 说明 |
|---|---|
| `prompt`（必填） | 图像描述：主体、风格、光线、构图，以及要出现在画面里的文字 |
| `quality` | `highres`（最精细最慢）/ `midres`（最快）/ `lowres` / `normal`（默认） |
| `batchSize` | 每次生成 1~4 张，默认 1 |
| `resolutionRatio` | `[1,1]` 方形、`[9,16]` 竖屏、`[16,9]` 横屏、`[4,3]`、`[3,4]`、`[2,3]`、`[3,2]` |
| `task` | `t2i`（默认）或 `s2v`（数字人首帧图） |
| `addLogo` | AI 水印，默认 false |

### 🎬 teleai_generate_video

| 参数 | 说明 |
|---|---|
| `prompt`（必填） | 视频描述：主体、动作、运镜、光线与风格（≤2500 字） |
| `firstFrameUrl` / `lastFrameUrl` | 首帧/尾帧图 URL（公网可访问）；首尾帧同时传入为首尾帧生视频 |
| `resolution` | `720P`（默认）或 `480P` |
| `ratio` | 文生视频：`16:9`（默认）/`4:3`/`1:1`/`3:4`/`9:16`/`21:9`；图生自动适配 |
| `duration` | 5~15 秒，默认 5 |
| `watermark` / `audio` / `seed` | 显式水印 / 是否带音频（默认 true）/ 随机种子 |

### 🎭 teleai_generate_video_reference

| 参数 | 说明 |
|---|---|
| `prompt`（必填） | 描述参考素材的运动/场景（≤10000 字） |
| `referenceImageUrls` | 参考图 URL，≤6 张 |
| `referenceVideoUrls` / `referenceAudioUrls` | 参考视频 ≤2 / 参考音频 ≤2 |
| `resolution` / `duration` / `watermark` / `audio` / `seed` / `ratio` | 同视频生成 |
| `promptExtend` | 短提示词智能改写，默认 true |

### 🗣️ teleai_speech_synthesize（双模式）

| 参数 | 说明 |
|---|---|
| `text`（必填） | 待合成文本 |
| `mode` | `auto`（默认，按长度分流）/ `realtime`（≤500 字/段）/ `offline`（≤5000 字/段） |
| `voice` | `yixiaoling`（默认）、`yixiaotian`、`malili`、`tianxu`、英文音色 `sarah` 等 |
| `format` | `pcm` / `mp3`（默认）/ `wav`（**仅 offline**） |
| `sampleRate` / `volume` / `speechRate` / `pitch` | 16000/8000 Hz；音量 0~100；语速 0.5~2.0；语调 0.5~2.0 |

### 🎵 teleai_speech_synthesize_stream（方言/情感）

| 参数 | 说明 |
|---|---|
| `text`（必填） | ≤500 字/次，长文本自动分段 |
| `voice` | 普通话音色或**方言**：`shenyangnv`（沈阳）、`guangzhounv`（粤语广州）、`shanghainv`（上海）、`chengdunv`、`zhengzhounv`、`changshanv`、`xiannv`、`joyce`/`lucas`（香港粤语） |
| `emotion` | `happy`/`sad`/`angry`/`neutral` 等 |
| `bgScene` / `bgVolume` | 场景背景音（`rain`/`cafe`/`street`…），服务端预混；音量 0~100 |
| `oralLevel` | 口语化：`low`/`medium`/`high` |
| `format` / `sampleRate` | `pcm`/`mp3`；8000~24000 Hz（默认 24000） |
| `volume` / `speed` / `pitch` | 音量 0~100；语速 0.5~2.0；**语调是半音 -12~12**（跟旧接口不一样） |

### 🎤 teleai_speech_recognize

| 参数 | 说明 |
|---|---|
| `audioPath`（必填） | 本地音频（≤1 分钟，base64 后 ≤4MB） |
| `sampleRate` | 16000（默认）/ 8000 |
| `enablePunc` / `enableItn` | 加标点（默认 true）/ 数字规范化（默认 false） |
| 返回 | 全文 + 逐句时间戳 |

### ⚡ teleai_speech_recognize_stream（流式）

| 参数 | 说明 |
|---|---|
| `audioPath`（必填） | 本地 pcm/wav（16kHz 单声道 16bit） |
| `smartLevel` | `0` 保守（最接近原话）/ `1` 轻度润色（默认）/ `2` 结构化改写 |
| `enableDialectTrans` | 方言翻译（粤语「我今日唔见咗个银包」→「我今天丢了钱包」） |
| `enableSd` / `hotwords` | 话者分离 / 热词 |
| 返回 | `text`（原文）/ `refinedText`（润色句）/ `smartText`（段落） |

### 📻 teleai_speech_recognize_audio40（长音频）

| 参数 | 说明 |
|---|---|
| `fileUrl`（必填） | 公网音频 URL（接口不支持本地文件） |
| `smartLevel` / `enableDialectTrans` / `enableSd` / `hotwords` | 同流式 |

### 📑 teleai_ocr_document / 🧾 teleai_ocr_kie

| 参数 | 说明 |
|---|---|
| `fileUrl` / `filePath` | 公网地址 / 本地文件（自动 base64，≤10MB） |
| `neededPages` | 指定页码（仅文档解析） |
| `schema`（KIE 必填） | `{"type":"object","properties":{"姓名":{"type":"string"}}}`；V1.0 仅 string 字段 |
| `htmlEscape` | HTML 转义（KIE），默认 true |

### 🪞 teleai_voice_clone

| 参数 | 说明 |
|---|---|
| `text`（必填） | ≤500 字/次，自动分段拼接 |
| `speakerId`（必填） | 控制台音色注册获得的音色代号 |
| `sampleRate` | 8000/16000/22050 Hz，默认 22050 |

## 排错指南 🕵️

都是实测踩出来的，对号入座：

| 症状 | 原因 | 解法 |
|---|---|---|
| `10301 Required parameter miss`（语音合成） | `appId` 没配 | 插件配置或 `TELEAI_APP_ID` 填上控制台应用 ID |
| `1002 Protocol error`（方言合成） | 算法没开通，或产品和算法编码没对上 | 控制台开通「实时超自然语音合成」；确认开通的是 8005200078 |
| `403 该appid无访问权限` | 算法没给本应用开 | 控制台对应产品页点开开关（同意按量计费） |
| 流式识别连上但没响应 | 算法开关没开 | 控制台开通「Xing-Audio4.0-ASR-Streaming」 |
| 非实时合成返回空/乱码 | JSON 里中文被转成 `\uXXXX`，服务端解析失败 | 插件已规避（直接发 UTF-8）；自写客户端注意 |
| KIE 返回空字段 | schema 字段名跟文档内容对不上 | 核对字段名（比如「购买方名称」） |
| 视频提交失败 | 输入图不是公网 URL | 换公网地址，本地路径无效 |
| `Stream ended without finish_reason`（聊天模型） | 网络瞬断，不是模型坏了 | DSH 自动重试；路由配 `retryPolicy.maxRetries: 8` |

## 计费 💰（能白嫖的部分）

| 能力 | 免费额度（控制台实测） | 超出后 |
|---|---|---|
| 语音合成（实时/非实时） | **7 万字** | 1.1~2.8 元/万字 |
| 方言实时合成 / 双向流式合成 | 各 **3 万字** | 1.9~3 元/万字 |
| 实时语音识别（方言/普通话） | 各 **15 小时** | 1.2~3 元/小时 |
| 音频文件转写 | **25 小时** | 0.6~1.5 元/小时 |
| Xing-Audio4.0-ASR（流式/长音频） | **15 小时** | 0.8 元/小时 |
| 图像/视频/OCR/KIE | 按平台标准 | — |

**额度用完就停，别上头。** 按量计费的部分费用自担。

## 安装 📥

### 方式一：DSH 插件市场（推荐）

打开 DSH 的 **插件页 → Discover**，搜"天翼AI"或"teleai"，点安装。市场索引进自本仓库 `index.json`（git source，锁定 commit）。

### 方式二：手动安装

在 profile 的 `cordis.patch.yml` 加：

```yaml
- insert:
    - id: teleai-image
      name: 'dsh-teleai-multimodal'
      inject: [tools, credentials]
      config:
        appId: <你的 AppID，控制台「应用及API Key」页获取>
```

### 发布渠道

本插件通过四个渠道分发：

| 渠道 | 内容 | 更新方式 |
|---|---|---|
| [DSH 插件市场](https://github.com/likepythontoo/dsh-teleai-multimodal)（官方 Discover） | git source 索引进自本仓库 `index.json` | 发版后市场缓存过期即见新版（10 分钟） |
| dshmarket（第三方可视化市场） | 用户目录指向 `main` 分支的 `index.json` | 同上，刷新页面即见新版 |
| [GitHub Releases](https://github.com/likepythontoo/dsh-teleai-multimodal/releases) | 各版本说明（CHANGELOG）+ 独立 MCP server 包 | 打 tag + 建 Release；zip 资产存于仓库 `releases/`，见下方 raw 链接 |
| [GitHub Packages](https://github.com/users/likepythontoo/packages?repo_name=dsh-teleai-multimodal) | npm 包 `@likepythontoo/dsh-teleai-multimodal` | Release 发布时 Actions 自动发布 |

### 🧩 独立 MCP server（不限 DSH）

核心逻辑同时以**零依赖 MCP stdio server** 形式分发（[`teleai-mcp/`](./teleai-mcp)）——
Claude Code、Cursor、WorkBuddy（企业开发者）等任何 MCP 宿主都能直接用：

```json
{
  "mcpServers": {
    "teleai-multimodal": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/teleai-mcp/server.js"],
      "env": { "TELEAI_API_KEY": "你的天翼AI API Key" }
    }
  }
}
```

下载 [`teleai-mcp-standalone.zip`](https://github.com/likepythontoo/dsh-teleai-multimodal/releases) 解压即用，
仅需 Node ≥18。详见 [`teleai-mcp/README.md`](./teleai-mcp/README.md)。

> 核心 `index.js` 有三份副本（根目录 / `teleai-mcp/` / `workbuddy-connector/`），改核心后同步三处；
> `node scripts/sync-check.mjs` 校验（CI 已自动挂）。

## dry-run 模式 🧪

不调用真实 API、不消耗额度——验证插件安装、参数校验和基本调用链。

在插件 config 里加 `dryRun: true`：

```yaml
- insert:
    - id: teleai-image
      name: 'dsh-teleai-multimodal'
      inject: [tools, credentials]
      config:
        appId: <你的 AppID>
        dryRun: true   # ← 加这一行
```

然后随便调个工具：

```
用户：画一张测试图
→ teleai_generate_image(prompt="测试")
→ 返回 mock 结果，不花一分钱
```

**用途**：装完插件先跑 dry-run 确认能调通，再去掉 `dryRun` 走真实调用。

## 配置 ⚙️

| 字段 | 环境变量回退 | 默认值 | 说明 |
|---|---|---|---|
| `apiKeyRef` | — | `XINGCHEN_MAAS_API_KEY` | 凭据库引用（跟聊天模型共用同一把 key） |
| `apiKey` | `TELEAI_API_KEY` | — | 字面密钥覆盖 |
| `appId` | `TELEAI_APP_ID` | — | 应用 ID；**语音合成必需**（缺了报 10301） |
| `baseUrl` | — | `https://api-maas.teleai.com.cn` | 网关地址 |
| `speechOfflineEnabled` | — | `true` | 长文本自动切非实时批量 |
| `dryRun` | — | `false` | dry-run 模式：不调真实 API、不消耗额度，验证安装和参数 |
| `outputDir` / `videoOutputDir` / `speechOutputDir` | — | `<工作目录>/teleai-*` | 结果保存目录 |
| `pollIntervalMs` / `maxPollMs` | — | `3000` / `300000` | 轮询间隔 / 上限 |

## 使用示例 ✨

```
🎨 画一张赛博朋克城市夜景
→ teleai_generate_image(prompt="赛博朋克城市夜景，霓虹灯，雨后街道，电影感光照", resolutionRatio=[16,9])

🎬 让这张角色图动起来 5 秒
→ teleai_generate_video(prompt="角色缓缓转身，镜头平滑推进", firstFrameUrl="https://.../char.png", duration=5)

🗣️ 把 80 页报告转成语音
→ teleai_speech_synthesize(text="……")          # >500 字自动走非实时批量

🎵 用广州音色合成粤语，加雨声背景
→ teleai_speech_synthesize_stream(text="今日天氣唔錯，適合出街行街。",
    voice="guangzhounv", bgScene="rain", emotion="happy")

🧾 抽取发票字段
→ teleai_ocr_kie(filePath="invoice.png",
    schema={"type":"object","properties":{"购买方名称":{"type":"string"},"发票代码":{"type":"string"}}})

📻 转写会议录音，区分说话人
→ teleai_speech_recognize_audio40(fileUrl="https://.../meeting.mp3", enableSd=true, smartLevel=1)

📑 解析扫描版 PDF
→ teleai_ocr_document(filePath="scan.pdf")
```

## 版本历史 📜

| 版本 | 内容 |
|---|---|
| 1.4.1 | 修复：参考生视频 seed=-1 被 API 拒；参考素材支持本地路径/data URI（自动转 base64）；返回值剔除 undefined 键（DSH 无损 JSON 检查） |
| 1.4.0 | dry-run 模式、错误分类（配置缺失/额度不足/网络超时/协议异常）、README 能力矩阵、指数退避、5 个 bug 修复 |
| 1.3.0 | 流式/长音频识别（11 工具），协议全部实测对齐 |
| 1.2.0 | 参考生视频、方言合成、KIE、声音复刻（+4 工具） |
| 1.1.0 | TTS 双模式：长文本自动切非实时批量 |
| 1.0.0 | 初始 5 工具：图像、视频、双模式 TTS、短识别、OCR |

## ⚠️ 免责与侵权声明

- 本仓库是**个人学习项目**：代码全部由 AI（DeepSeek Harness Web Coding）生成，与作者本人无关，作者不对代码质量做担保
- **仅利用平台公开的免费额度**，不绕过、不破解任何计费机制；超出免费额度的调用费用由使用者自担
- "天翼AI"、"星辰"、"TeleAI"、"Xing" 等名称与商标归原所有者所有；本仓库与官方**无任何关联、无任何授权**
- 使用者需自行遵守天翼AI开放平台的服务协议，自行开通算法、自行管理用量
- 因使用本插件产生的任何费用、纠纷或后果，由使用者自行承担

## 🎉 欢迎白嫖

厂商送 token，我们就写个插件接住它。**主要解决的是端口和协议不协同的问题**——把散落的 API 统一封装，让免费额度真正好使。

额度用完就停，别上头。有问题翻上面的排错指南，再不行就开 issue（AI 会修）。

## 🌊 造轮子宣言

2026 年了，AI 能写代码、能调 API、能造插件。

然后我们干了什么？——**用 AI 造了一个轮子**（插件），就为了**白嫖另一个 AI 厂商的免费 token**。

AI 浪潮滚滚向前，总有人在造轮子。

但造轮子的人说：*"这不是轮子，这是把散落的螺丝钉统一拧紧的扳手。"*

——某个让 AI 写了 2000 行代码就为了不花钱的狠人

## License

MIT
