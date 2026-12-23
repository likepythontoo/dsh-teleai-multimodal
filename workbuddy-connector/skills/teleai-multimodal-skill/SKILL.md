---
name: teleai-multimodal-skill
description: 天翼AI多模态连接器 - 中国电信星辰多模态能力：OCR 文档解析、关键信息抽取、语音识别（话者分离）、语音合成（含方言）、图像与视频生成
version: 1.4.0
author: xiaohu
---

# 天翼AI多模态 Skill

通过天翼AI开放平台调用中国电信星辰大模型，11 个工具。生成结果保存到连接器目录下的
`teleai-output/images|videos|audio/`，返回文本中会给出本地路径，把路径呈现给用户即可。

## 可用工具

### teleai_ocr_document - 文档解析

PDF 或图片（本地文件 ≤10MB，或公网 URL）→ Markdown，含每页内容和坐标。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| fileUrl | string | 否 | 公网文档 URL（与 filePath 二选一） |
| filePath | string | 否 | 本地文件路径（与 fileUrl 二选一） |
| neededPages | integer | 否 | 指定解析页（0 基），省略解析全部 |

### teleai_ocr_kie - 关键信息抽取

按 JSON Schema 只抽取指定字段（发票、证书、票据、表单）。适合"把单据转成表格"。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| schema | object | 是 | JSON Schema，仅支持 string 字段，如 `{"type":"object","properties":{"金额":{"type":"string"}}}` |
| fileUrl | string | 否 | 公网文档 URL（与 filePath 二选一） |
| filePath | string | 否 | 本地文件路径（与 fileUrl 二选一） |

### teleai_speech_recognize - 短语音识别

本地音频 ≤1 分钟/4MB，返回带时间戳文本。可开标点（enablePunc）与逆文本正则化（enableItn）。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| audioPath | string | 是 | 本地音频路径（wav/mp3/pcm） |
| sampleRate | integer | 否 | 16000（默认）或 8000 |
| enablePunc | boolean | 否 | 加标点，默认 true |
| enableItn | boolean | 否 | 数字日期规范化，默认 false |

### teleai_speech_recognize_stream - 流式识别（新一代）

智能润色（0~2 级）、方言→普通话翻译、话者分离。15 小时免费额度。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| audioPath | string | 是 | 本地音频（pcm 或 wav，16kHz 单声道 16-bit 最佳） |
| smartLevel | integer | 否 | 0~2，1 为默认轻度润色 |
| enableDialectTrans | boolean | 否 | 方言翻译成普通话 |
| enableSd | boolean | 否 | 话者分离 |
| hotwords | string[] | 否 | 热词，提升专有名词识别 |

### teleai_speech_recognize_audio40 - 长音频识别

HTTP 异步：提交公开音频 URL → 轮询结果。适合长录音、会议纪要。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| fileUrl | string | 是 | 公网音频 URL（API 不支持本地文件） |
| smartLevel | integer | 否 | 0~2 智能润色 |
| enableDialectTrans | boolean | 否 | 方言翻译 |
| enableSd | boolean | 否 | 话者分离 |
| hotwords | string[] | 否 | 热词 |

### teleai_speech_synthesize - 语音合成（双模式）

短文本（≤500 字）实时低延迟；长文本自动切离线批量（≤5000 字/段）。输出 mp3/wav/pcm。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| text | string | 是 | 待合成文本 |
| voice | string | 否 | 音色：yixiaoling 等，或方言音色 |
| format | string | 否 | mp3（默认）/ wav / pcm |
| sampleRate | integer | 否 | 16000（默认）/ 8000 |
| volume | integer | 否 | 0~100，默认 50 |
| speechRate | number | 否 | 语速 0.5~2.0 |
| pitch | number | 否 | 音调 0.5~2.0 |

### teleai_speech_synthesize_stream - 新一代语音合成

Xing-Audio4.0：方言音色（shenyangnv 沈阳、guangzhounv 粤语、shanghainv 上海、
chengdunv 成都、zhengzhounv 郑州、changshanv 长沙、xiannv 西安、joyce/lucas 香港）、
情感、背景场景音、口语自然度。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| text | string | 是 | 待合成文本 |
| voice | string | 否 | 音色（同上） |
| emotion | string | 否 | happy / sad / angry / neutral 等 |
| bgScene | string | 否 | 背景音：rain / cafe / street 等 |
| bgVolume | number | 否 | 背景音音量 0~100 |
| oralLevel | string | 否 | low / medium / high 口语自然度 |
| format | string | 否 | pcm（默认）/ mp3 |
| sampleRate | integer | 否 | 8000 / 16000 / 22050 / 24000，默认 24000 |
| volume | number | 否 | 0~100 |
| speed | number | 否 | 0.5~2.0 |
| pitch | number | 否 | -12~12 半音 |

### teleai_voice_clone - 声音复刻合成

用已注册复刻音色合成（speakerId 在天翼AI控制台「声音复刻-音色注册」获取）。≤500 字自动分段拼接。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| text | string | 是 | 待合成文本 |
| speakerId | string | 是 | 已注册的复刻音色 ID |
| format | string | 否 | pcm（仅支持） |
| sampleRate | integer | 否 | 8000 / 16000 / 22050，默认 22050 |

### teleai_generate_image - 图像生成

文生图，1~4 张/次。支持多种比例。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| prompt | string | 是 | 图像描述（中英文均可，写清主体、风格、光线、构图） |
| quality | string | 否 | highres / midres / lowres / normal（默认） |
| batchSize | integer | 否 | 1~4，默认 1 |
| resolutionRatio | integer[2] | 否 | [1,1] / [9,16] / [16,9] / [4,3] / [3,4] / [2,3] / [3,2] |
| addLogo | boolean | 否 | 加 AI 生成水印，默认 false |

### teleai_generate_video - 视频生成

文生视频 / 首帧生视频 / 首尾帧生视频，5~15 秒。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| prompt | string | 是 | 视频描述（写清主体、动作、镜头、光线） |
| firstFrameUrl | string | 否 | 首帧图 URL（公开可达），有则走图生视频 |
| lastFrameUrl | string | 否 | 尾帧图 URL，与 firstFrameUrl 配合走首尾帧生视频 |
| resolution | string | 否 | 720P（默认）/ 480P |
| ratio | string | 否 | 16:9（默认）/ 4:3 / 1:1 / 3:4 / 9:16 / 21:9 |
| duration | number | 否 | 5~15 秒，默认 5 |
| watermark | boolean | 否 | 加水印，默认 false |
| audio | boolean | 否 | 带音频，默认 true |

### teleai_generate_video_reference - 参考生视频

参考图 ≤6、参考视频 ≤2、参考音频 ≤2，prompt 描述动作场景，保持角色/物体一致。

| 参数 | 类型 | 必填 | 说明 |
| --- | --- | --- | --- |
| prompt | string | 是 | 动作/场景描述（最长约 1 万字） |
| referenceImageUrls | string[] | 否 | 参考图 URL（公开可达 jpg/png） |
| referenceVideoUrls | string[] | 否 | 参考视频 URL（mp4） |
| referenceAudioUrls | string[] | 否 | 参考音频 URL（mp3/wav） |
| resolution | string | 否 | 720P（默认）/ 480P |
| ratio | string | 否 | 16:9（默认）等 |
| duration | number | 否 | 5~15 秒，默认 5 |
| watermark | boolean | 否 | 加水印，默认 false |
| audio | boolean | 否 | 带音频，默认 true |

## 使用说明

- 视频/图像生成为异步任务，单次调用可能需要 1~5 分钟，请耐心等待，不要中途重试
- 长音频识别只接受公网 URL；本地文件请改用 teleai_speech_recognize_stream
- 会议纪要推荐组合：teleai_speech_recognize_audio40（enable_sd=true）→ 按说话人整理纪要
- 单据转表格推荐组合：teleai_ocr_kie（自定义 schema）→ 输出 JSON 表格
- 凭证（API Key）由连接器表单注入，AI 无需也不应向用户索要
