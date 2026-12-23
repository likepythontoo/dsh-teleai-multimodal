# teleai-multimodal — WorkBuddy Connector

中国电信星辰多模态能力的 WorkBuddy 连接器（11 个工具：图像/视频生成、TTS、ASR、OCR、KIE）。
核心逻辑复用插件 `index.js`，本目录只做 MCP 协议翻译。

## 本地调试（任意 MCP 客户端）

stdio 配置（Claude Code / Cursor / WorkBuddy 本地测试均可）：

```json
{
  "mcpServers": {
    "teleai-multimodal": {
      "type": "stdio",
      "command": "node",
      "args": ["D:/DSH/teleai-image-plugin/workbuddy-connector/server.js"],
      "env": {
        "TELEAI_API_KEY": "你的天翼AI API Key",
        "TELEAI_APP_ID": ""
      }
    }
  }
}
```

生成文件保存到 `teleai-output/images|videos|audio/`（server 同目录）。

## 提交包结构

```
connector-meta.json    市场元信息（source: teleai-multimodal, auth_mode: token）
mcp.json               stdio 连接配置（runtime 托管 Node ≥18）
token-schema.json      用户自填凭证表单（API Key / 应用 ID / 地址）
icon.svg               市场图标
server.js              MCP stdio server（零依赖）
index.js               插件核心（11 个工具实现）
skills/teleai-multimodal-skill/SKILL.md  工具说明书
```

提交 zip：`D:\DSH\teleai-multimodal-workbuddy-connector.zip`

## 测试

- `node test-handshake.mjs` — 协议握手 + tools/list + dry-run 参数校验（无需 API Key）
- `node test-smoke.mjs` — 真实调用一次图像生成（读取 DSH 凭据库 Key）
