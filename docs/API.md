# API 端点与协议速查

给想自写客户端或排查协议问题的人——11 个工具的端点、协议、算法编码、关键坑全在这里。

## 图像生成

| 项 | 值 |
|---|---|
| 端点 | `POST /aipaas/mllm/v1/aiGeneratedImage/multimodal` |
| 协议 | HTTPS 异步（提交 + 轮询回查） |
| 算法编码 | 8005400015 |
| 关键坑 | `return_mode=1`（pull 模式轮询）；回查端点 `GET /aipaas/lm/v1/asyncResult/query?requestId=<seq_id>`；`task_id` 固定 10001；`extra_message` 数组传 quality/task |

## 视频生成

| 项 | 值 |
|---|---|
| 端点 | `POST /v1/services/aigc/video-generation/video-synthesis` |
| 协议 | HTTPS 异步（提交 + 轮询） |
| 算法编码 | 8005400045（模型 `Xing-Video2.1`） |
| 关键坑 | 回查 `GET /v1/tasks/{task_id}`；`input.media[]` 传 first_frame/last_frame；`parameters.ratio` 仅文生视频 |

## 参考生视频

| 项 | 值 |
|---|---|
| 端点 | `POST /aipaas/mllm/v1/videoGenReferenceBl/video-synthesis` |
| 协议 | HTTPS 异步 |
| 算法编码 | 8005400063（模型 `Xing-Video2.0-Reference`） |
| 关键坑 | `input.media[].type` 为 reference_image/reference_video/reference_audio；同组必须全 URL 或全 base64；`return_mode=1` |

## 实时语音合成

| 项 | 值 |
|---|---|
| 端点 | `wss://api-maas.teleai.com.cn/aipaas/voice/v1/tts/stream` |
| 协议 | WebSocket（发送 JSON 请求，收集 base64 音频直至 is_end） |
| 算法编码 | 2202094 |
| 关键坑 | `format` 必须大写（`PCM`/`MP3`，小写报 10301）；语速字段 `speed`（非 `speech_rate`）；语调字段 `intonation`（非 `pitch`）；单次 ≤500 字符 |

## 非实时语音合成

| 项 | 值 |
|---|---|
| 端点 | `POST /aipaas/voice/v1/tts/offLineSynthesis` |
| 协议 | HTTPS 同步 |
| 算法编码 | 2202069 |
| 关键坑 | 单次 ≤5000 字符；语速字段 `speech_rate`、语调 `pitch`（与实时不同）；中文必须原始 UTF-8（`\uXXXX` 转义会被服务端拒） |

## 方言/情感合成（Audio4.0）

| 项 | 值 |
|---|---|
| 端点 | `wss://api-maas.teleai.com.cn/aipaas/voice/v1/xingTtsStreaming/llm-tts` |
| 协议 | WebSocket（request-oneshot 事件，二进制帧返回音频） |
| 算法编码 | 8005200078 |
| 关键坑 | 请求 JSON：`event: "request-oneshot"`、`audio: {format, sample_rate}`、`speech: {speed, volume, pitch}`、`style: {emotion, bg_scene, bg_volume, oral_level}`；语调量纲为半音 [-12, 12]；采样率支持 8000~24000 Hz |

## 短语音识别

| 项 | 值 |
|---|---|
| 端点 | `POST /aipaas/voice/v1/asr/short` |
| 协议 | HTTPS 同步 |
| 算法编码 | 2202011 |
| 关键坑 | `audio_data` base64 后 ≤4MB；`audio_data` 字段名（非 `audio`） |

## 流式语音识别（Audio4.0）

| 项 | 值 |
|---|---|
| 端点 | `wss://api-maas.teleai.com.cn/aipaas/voice/v1/xingAsrStreaming/llm-asr` |
| 协议 | WebSocket 二进制帧（12 字节头：byte0=0x11, byte1=类型\|序列化, 4-7 序号, 8-11 长度, 12+ 负载） |
| 算法编码 | 8005200076 |
| 关键坑 | config 帧序列化=1（JSON），stream 帧序列化=0（裸 PCM）；eos 帧类型 0x08；文本在 `result.segments[].raw_text`；响应为 JSON 文本帧 |

## 长音频识别（Audio4.0-ASR）

| 项 | 值 |
|---|---|
| 端点 | `POST /aipaas/voice/v1/xingAsrNostreaming/llm-filetrans` |
| 协议 | HTTPS 异步（提交 + 轮询回查） |
| 算法编码 | 8005200075 |
| 关键坑 | `audio.file_link` 仅公网 URL；`option.enable_sd` 话者分离；`option.enable_dialect_trans` 方言翻译；`option.smart_level` 0~2 |

## 文档解析

| 项 | 值 |
|---|---|
| 端点 | `POST /aipaas/ocr/v1/xingchenOcr/multimodal` |
| 协议 | HTTPS 异步（提交 + 轮询回查） |
| 算法编码 | — |
| 关键坑 | `image_type: 0`（URL）/ `1`（base64）；回查复用图像回查端点 |

## 关键信息抽取（KIE）

| 项 | 值 |
|---|---|
| 端点 | `POST /aipaas/ocr/v1/kie/ocr` |
| 协议 | HTTPS 同步 |
| 算法编码 | 8000400029 |
| 关键坑 | `code` 为字符串 `"10000"`（非数字）；字段在 `data.words_result`（扁平 key→value）；V1.0 仅 string 字段 |

## 声音复刻

| 项 | 值 |
|---|---|
| 端点 | `wss://api-maas.teleai.com.cn/aipaas/voice/v1/audio/synthesis` |
| 协议 | WebSocket（发送 JSON，收集 base64 音频直至 is_end） |
| 算法编码 | 8000200007 |
| 关键坑 | 需先完成音色注册获得 `speaker_id`；PCM 输出；采样率 8000/16000/22050 Hz |

## 通用

- 网关地址：`https://api-maas.teleai.com.cn`
- 鉴权：`Authorization: Bearer <API_KEY>`；语音合成需加 `X-APP-ID` 请求头
- 结果链接：`https://api-maas.teleai.com.cn/aipaas-file/lm/...`（临时签名，及时下载）
