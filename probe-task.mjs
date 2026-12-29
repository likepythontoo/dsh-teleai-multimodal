// 查询已完成任务的原始返回结构，定位非序列化字段
import { readFileSync } from 'node:fs'

const cred = readFileSync('C:\\Users\\HP\\.dsh\\.credentials.yaml', 'utf8')
const apiKey = cred.match(/XINGCHEN_MAAS_API_KEY:\s*(\S+)/)[1]

const res = await fetch('https://api-maas.teleai.com.cn/v1/tasks/9da3f5b95f024f96be23080ee56e4285', {
  headers: { Authorization: `Bearer ${apiKey}` }
})
const data = await res.json()
console.log('status:', data.status)
const out = data.result?.output ?? data.output ?? {}
console.log('output keys:', Object.keys(out))
for (const [k, v] of Object.entries(out)) {
  console.log(`  ${k}: ${typeof v} =`, JSON.stringify(v)?.slice(0, 120))
}
// 模拟插件的返回值，做无损性检查
const returned = {
  path: 'x', url: 'y', taskId: 'z',
  duration: out.duration ?? 5,
  width: out.width, height: out.height
}
try {
  const rt = JSON.parse(JSON.stringify(returned))
  const orig = JSON.stringify(returned)
  const back = JSON.stringify(rt)
  console.log('round-trip lossless:', orig === back)
  console.log('returned JSON:', orig.slice(0, 300))
} catch (e) {
  console.log('round-trip FAILED:', e.message)
}
