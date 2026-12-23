# teleai-mcp — 星辰多模态 MCP Server

中国电信星辰多模态能力的独立 MCP server（零依赖，Node ≥18）：11 个工具——
图像生成、视频生成、参考生视频、语音合成（含方言/情感）、声音复刻、短语音识别、
流式识别（智能润色/方言翻译/话者分离）、长音频识别（话者分离）、TeleOCR 文档解析、
TeleOCR-KIE 关键信息抽取。

核心实现复用 DSH 插件 `dsh-teleai-multimodal`，本目录只是 MCP 协议壳。

## 安装（任选其一）

**Claude Code / Cursor 等 stdio MCP 宿主**——在 MCP 配置里加：

```json
{
  "mcpServers": {
    "teleai-multimodal": {
      "type": "stdio",
      "command": "node",
      "args": ["/path/to/teleai-mcp/server.js"],
      "env": {
        "TELEAI_API_KEY": "你的天翼AI API Key"
      }
    }
  }
}
```

**npx（发布到 npm 后）**：`npx @likepythontoo/teleai-mcp`

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| TELEAI_API_KEY | 是 | 天翼AI开放平台 API Key |
| TELEAI_APP_ID | 否 | 控制台应用 ID（语音合成缺参时需要） |
| TELEAI_BASE_URL | 否 | 默认 https://api-maas.teleai.com.cn |
| TELEAI_OUTPUT_DIR | 否 | 输出根目录，默认 server 同目录下 `teleai-output/`（子目录 images/ videos/ audio/） |
| TELEAI_DRY_RUN | 否 | 1/true 时只校验参数，不调用真实 API |
| TELEAI_MAX_POLL_MS | 否 | 轮询上限，默认 300000 |

## 备注

- 视频/图像生成为异步任务，单次调用可能 1~5 分钟
- 长音频识别只接受公网 URL；本地文件用流式识别工具
- 天翼AI开放平台：<https://www.teleai.com.cn>
- DSH 插件版见 <https://github.com/likepythontoo/dsh-teleai-multimodal>
