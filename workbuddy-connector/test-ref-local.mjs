/**
 * 复测：参考生视频 + 本地文件路径（昨天实际失败的场景）。
 * 用法：node test-ref-local.mjs
 */
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const cred = readFileSync('C:\\Users\\HP\\.dsh\\.credentials.yaml', 'utf8')
const apiKey = cred.match(/XINGCHEN_MAAS_API_KEY:\s*(\S+)/)[1]

const img = 'F:\\视频工作区\\小宝系列\\小学篇\\角色设定图_女孩_高马尾鲶鱼刘海.png'
const child = spawn(process.execPath, [join(here, 'server.js')], {
  env: { ...process.env, TELEAI_API_KEY: apiKey, TELEAI_OUTPUT_DIR: join(here, '.ref-test-output'), TELEAI_MAX_POLL_MS: '420000' },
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
    pending.shift()?.(JSON.parse(line))
  }
})
child.stderr.on('data', (d) => process.stderr.write('[server] ' + d))

function request(msg) {
  return new Promise((resolve, reject) => {
    pending.push(resolve)
    child.stdin.write(JSON.stringify(msg) + '\n')
    setTimeout(() => reject(new Error('timeout: ' + msg.method)), 450000)
  })
}

try {
  await request({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')

  const resp = await request({
    jsonrpc: '2.0', id: 2, method: 'tools/call',
    params: {
      name: 'teleai_generate_video_reference',
      arguments: {
        prompt: '女孩在长椅上吃零食，微微皱眉吐舌头，然后向上吹气，刘海被气流轻轻掀起又落下，日系二次元动漫风格，保持角色外观与参考图完全一致',
        referenceImageUrls: [img],
        resolution: '720P',
        duration: 5
      }
    }
  })
  const text = resp.result?.content?.[0]?.text ?? JSON.stringify(resp)
  console.log(text.slice(0, 600))
  console.log(resp.result?.isError ? '\n复测失败 ❌' : '\n复测通过 ✅ 本地路径参考生视频成功')
} catch (err) {
  console.error('复测失败 ❌', err.message)
} finally {
  child.stdin.end()
  setTimeout(() => process.exit(0), 500)
}
