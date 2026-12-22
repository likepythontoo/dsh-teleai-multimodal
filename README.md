# dsh-teleai-multimodal

[English](README.en.md) | 中文

**DeepSeek Harness 插件**：通过天翼AI开放平台调用中国电信星辰大模型的多模态生成能力，共 **11 个工具**。所有生成结果自动保存到工作目录的 `teleai-images/`、`teleai-videos/`、`teleai-audio/` 子目录，可直接取用或转存。

## 工具一览

| 工具 | 能力 | 算法编码 |
|---|---|---|
| `teleai_generate_image` | 图像生成（Xing-Image2.0）：1~4 张/次，7 种比例，支持数字人首帧图（s2v） | 8005400015 |
| `teleai_generate_video` | 视频生成（Xing-Video2.0）：5~15 秒，文生视频 / 图生视频 / 首尾帧生视频 | 8005400045 |
| `teleai_generate_video_reference` | 参考生视频：参考图≤6 / 视频≤2 / 音频≤2 + 提示词，人物/物体各维度一致性高 * | 8005400063 |
| `teleai_speech_synthesize` | 语音合成双模式：短文本走实时 WebSocket 合成（低延迟），长文本自动切非实时批量合成（单次 ≤5000 字符，文本预处理提品质） | 2202094 / 2202069 |
| `teleai_speech_synthesize_stream` | Xing-Audio4.0 新一代合成：方言音色（沈阳/广州粤语/上海/成都/郑州/长沙/西安/香港粤语…）、情感控制、场景背景音、口语化程度 | 8005200078 |
| `teleai_speech_recognize` | 短语音识别：本地音频文件 → 文字（≤1 分钟），带逐句时间戳 | 2202011 |
| `teleai_speech_recognize_stream` | Xing-Audio4.0 流式识别：智能润色（0~2 档）、方言翻译（粤语→普通话）、热词；15 小时免费额度 | 8005200076 |
| `teleai_speech_recognize_audio40` | Xing-Audio4.0 长音频识别：公网 URL 异步转写，话者分离、方言翻译；15 小时免费额度 | 8005200075 |
| `teleai_ocr_document` | TeleOCR-Parse 文档解析：PDF/图片 → Markdown 全文 | — |
| `teleai_ocr_kie` | TeleOCR-KIE 关键信息抽取：按 JSON Schema 从发票/证件/票据抽结构化字段，不用读全文 | 8000400029 |
| `teleai_voice_clone` | 声音复刻合成：用控制台注册的复刻音色合成（PCM 输出） | 8000200007 |

\* 参考生视频需在控制台开通对应算法后使用。

## 安装

### 方式一：DSH 插件市场（推荐）

打开 DSH 的 **插件页 → Discover**，搜索"天翼AI"或"teleai"，点击安装即可。市场索引进自本仓库的 `index.json`。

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
用户：把这张发票念出来
→ teleai_speech_synthesize(text="增值税电子普通发票，购买方……")

用户：抽取这张发票里的字段
→ teleai_ocr_kie(filePath="invoice.png",
    schema={"type":"object","properties":{"购买方名称":{"type":"string"},"发票代码":{"type":"string"}}})

用户：用广州音色合成一句粤语，加雨声背景
→ teleai_speech_synthesize_stream(text="今日天氣唔錯，適合出街行街。",
    voice="guangzhounv", bgScene="rain")

用户：转写这段会议录音，要区分说话人
→ teleai_speech_recognize_audio40(fileUrl="https://example.com/meeting.mp3",
    enableSd=true, smartLevel=1)
```

## 计费（天翼AI平台按量计费）

- 实时/非实时语音合成：**7 万字免费额度**，超出 1.1~2.8 元/万字
- Xing-Audio4.0-ASR / ASR-Streaming：**15 小时免费额度**，超出 0.8 元/小时
- 图像/视频/OCR/KIE 按平台标准计费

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
- 结果链接是临时签名地址，工具已自动下载；长期保存请自行转存

## License

MIT
