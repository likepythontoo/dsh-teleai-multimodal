/**
 * 真实调用冒烟测试：读取 DSH 凭据库中的 XINGCHEN_MAAS_API_KEY，
 * 通过 MCP server 真实调用一次 teleai_generate_image（normal 质量，1 张）。
 * 用法：node test-smoke.mjs
 */
import { spawn } from 'node:child_process'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))

// 从 DSH 凭据库提取 API Key（不输出到日志）
const cred = readFileSync('C:\\Users\\HP\\.dsh\\.credentials.yaml', 'utf8')
const m = cred.match(/XINGCHEN_MAAS_API_KEY:\s*(\S+)/)
if (!m) { console.error('未找到 XINGCHEN_MAAS_API_KEY'); process.exit(1) }
const apiKey = m[1]

const outDir = join(here, '.smoke-output')
const child = spawn(process.execPath, [join(here, 'server.js')], {
  env: { ...process.env, TELEAI_API_KEY: apiKey, TELEAI_OUTPUT_DIR: outDir },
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
    pending.shift()?.(msg)
  }
})
child.stderr.on('data', (d) => process.stderr.write('[server] ' + d))

function request(msg) {
  return new Promise((resolve, reject) => {
    pending.push(resolve)
    child.stdin.write(JSON.stringify(msg) + '\n')
    setTimeout(() => reject(new Error('timeout: ' + msg.method)), 300000)
  })
}

try {
  await request({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')

  const resp = await request({
    jsonrpc: '2.0', id: 2, method: 'tools/call',
    params: {
      name: 'teleai_generate_image',
      arguments: { prompt: 'A clean flat-style illustration of a red panda drinking tea in a cozy library, warm lighting', quality: 'normal', batchSize: 1 }
    }
  })
  const text = resp.result?.content?.[0]?.text ?? JSON.stringify(resp)
  console.log(text.slice(0, 800))

  const files = existsSync(outDir) ? readdirSync(join(outDir, 'images')) : []
  console.log('\n输出文件:', files.length ? files.join(', ') : '（无）')
  console.log(files.length > 0 ? '\n冒烟测试通过 ✅ 真实调用成功' : '\n冒烟测试失败 ❌')
} catch (err) {
  console.error('冒烟测试失败 ❌', err.message)
} finally {
  child.stdin.end()
  setTimeout(() => process.exit(0), 500)
}
