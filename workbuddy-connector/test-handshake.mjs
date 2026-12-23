/**
 * 本地握手测试：spawn server.js，模拟 MCP 客户端完成
 * initialize → tools/list → tools/call（dry-run 模式，不调用真实 API）。
 * 用法：node test-handshake.mjs
 */
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const child = spawn(process.execPath, [join(here, 'server.js')], {
  env: {
    ...process.env,
    TELEAI_API_KEY: 'dry-run-test-key',
    TELEAI_DRY_RUN: '1',
    TELEAI_OUTPUT_DIR: join(here, '.test-output')
  },
  stdio: ['pipe', 'pipe', 'pipe']
})

let buf = ''
const pending = []
child.stdout.on('data', (d) => {
  buf += d.toString('utf8')
  let idx
  while ((idx = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, idx)
    buf = buf.slice(idx + 1)
    if (!line.trim()) continue
    const msg = JSON.parse(line)
    const waiter = pending.shift()
    if (waiter) waiter(msg)
    else console.log('[unsolicited]', JSON.stringify(msg).slice(0, 200))
  }
})
child.stderr.on('data', (d) => process.stderr.write('[server] ' + d))

function request(msg) {
  return new Promise((resolve, reject) => {
    pending.push(resolve)
    child.stdin.write(JSON.stringify(msg) + '\n')
    setTimeout(() => reject(new Error('response timeout: ' + msg.method)), 15000)
  })
}

const results = []
let failed = 0
function check(name, cond, detail) {
  results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`)
  if (!cond) failed++
}

try {
  const init = await request({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  check('initialize', init.result?.protocolVersion === '2025-06-18' && !!init.result?.serverInfo?.name, `protocol=${init.result?.protocolVersion}`)

  // 通知类消息 server 不回复，直接写入即可
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')

  const list = await request({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
  const names = list.result?.tools?.map((t) => t.name) ?? []
  check('tools/list count', names.length === 11, `11 个工具，实际 ${names.length} 个`)
  check('tools/list schema', list.result?.tools?.every((t) => t.inputSchema && t.description), '每个工具带 inputSchema + description')

  const img = await request({
    jsonrpc: '2.0', id: 3, method: 'tools/call',
    params: { name: 'teleai_generate_image', arguments: { prompt: 'a cat', quality: 'normal', batchSize: 1 } }
  })
  check('tools/call dry-run image', img.result?.content?.[0]?.text?.includes('dry-run') === true, img.result?.content?.[0]?.text?.slice(0, 60))

  const missing = await request({
    jsonrpc: '2.0', id: 4, method: 'tools/call',
    params: { name: 'teleai_generate_image', arguments: { quality: 'normal' } }
  })
  check('tools/call 参数校验', missing.result?.content?.[0]?.text?.includes('参数缺失') === true, missing.result?.content?.[0]?.text?.slice(0, 60))

  const unknown = await request({
    jsonrpc: '2.0', id: 5, method: 'tools/call',
    params: { name: 'no_such_tool', arguments: {} }
  })
  check('unknown tool error', !!unknown.error, `code=${unknown.error?.code}`)
} catch (err) {
  check('handshake run', false, err.message)
}

child.stdin.end()
child.on('exit', () => {
  console.log(results.join('\n'))
  console.log(failed === 0 ? '\n全部通过 ✅' : `\n${failed} 项失败 ❌`)
  process.exit(failed === 0 ? 0 : 1)
})
