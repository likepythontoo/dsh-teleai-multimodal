#!/usr/bin/env node
/**
 * teleai-multimodal MCP server（stdio）—— WorkBuddy Connector 壳。
 *
 * 复用插件核心 ../index.js 的 11 个工具定义：工具对象本身就是
 * { name, description, parameters(JSON Schema), execute }，与 MCP tools
 * 的结构一一对应，因此这里只做协议翻译，不重写业务逻辑。
 *
 * 配置全部走环境变量（由 WorkBuddy token 表单注入，或本地调试时直接 export）：
 *   TELEAI_API_KEY     必填，天翼AI开放平台 API Key
 *   TELEAI_APP_ID      可选，控制台应用 ID（X-APP-ID 头）
 *   TELEAI_BASE_URL    可选，默认 https://api-maas.teleai.com.cn
 *   TELEAI_OUTPUT_DIR 可选，输出根目录；默认 server 所在目录下 teleai-output/
 *                      （子目录：images/ videos/ audio/）
 *   TELEAI_DRY_RUN     可选，1/true 时只校验参数不调用真实 API
 *   TELEAI_MAX_POLL_MS 可选，轮询上限毫秒，默认 300000
 */
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { apply } from './index.js'

const PROTOCOL_VERSION = '2025-06-18'
const SERVER_INFO = { name: 'teleai-multimodal', version: '1.4.0' }

const here = dirname(fileURLToPath(import.meta.url))
const outRoot = process.env.TELEAI_OUTPUT_DIR || join(here, 'teleai-output')

const config = {
  apiKey: process.env.TELEAI_API_KEY || '',
  appId: process.env.TELEAI_APP_ID || '',
  baseUrl: (process.env.TELEAI_BASE_URL || '').replace(/\/+$/, ''),
  outputDir: join(outRoot, 'images'),
  videoOutputDir: join(outRoot, 'videos'),
  speechOutputDir: join(outRoot, 'audio'),
  dryRun: ['1', 'true', 'yes'].includes(String(process.env.TELEAI_DRY_RUN ?? '').toLowerCase()),
  maxPollMs: Math.max(10000, Number(process.env.TELEAI_MAX_POLL_MS || 300000) || 300000)
}

// 构造 DSH 风格的 ctx：收集 register 进来的工具对象，不依赖 host。
const tools = []
apply({ tools: { register: (t) => tools.push(t) } }, config)

if (tools.length === 0) {
  process.stderr.write('teleai-multimodal: no tools registered from core\n')
  process.exit(1)
}
if (!config.apiKey) {
  process.stderr.write('teleai-multimodal: TELEAI_API_KEY is not set\n')
  process.exit(1)
}

const byName = new Map(tools.map((t) => [t.name, t]))

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + '\n')
}

const rl = createInterface({ input: process.stdin })

rl.on('line', (line) => {
  let req
  try {
    req = JSON.parse(line)
  } catch {
    return // 非法 JSON 行直接忽略
  }
  if (!req || typeof req !== 'object' || Array.isArray(req)) return

  const id = req.id
  const method = req.method
  const reply = (result) => send({ jsonrpc: '2.0', id, result })
  const replyError = (code, message) => send({ jsonrpc: '2.0', id, error: { code, message } })

  // 通知类消息无需响应
  if (typeof method === 'string' && method.startsWith('notifications/')) return

  if (method === 'initialize') {
    return reply({
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: SERVER_INFO
    })
  }
  if (method === 'ping') return reply({})
  if (method === 'tools/list') {
    return reply({
      tools: tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.parameters }))
    })
  }
  if (method === 'tools/call') {
    const params = req.params ?? {}
    const tool = byName.get(params.name)
    if (!tool) return replyError(-32602, `unknown tool: ${params.name}`)
    const args = params.arguments ?? {}
    Promise.resolve()
      .then(() => tool.execute(args, { signal: undefined }))
      .then((value) => {
        const text = typeof tool.output?.render === 'function'
          ? tool.output.render(args, value).map((c) => c.text).join('\n\n')
          : JSON.stringify(value, null, 2)
        reply({ content: [{ type: 'text', text }] })
      })
      .catch((err) => {
        reply({
          content: [{ type: 'text', text: String(err?.message ?? err) }],
          isError: true
        })
      })
    return
  }
  if (id !== undefined) replyError(-32601, `method not found: ${method}`)
})

rl.on('close', () => process.exit(0))
