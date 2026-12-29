// 直接调 TeleAI OCR 后端拿截图全文（与插件 index.js 完全一致的请求格式）
// 用法：node scripts/read-screenshot.mjs <图片路径>
import { readFileSync } from 'node:fs'

const imgPath = process.argv[2]
if (!imgPath) {
  console.error('用法：node scripts/read-screenshot.mjs <图片路径>')
  process.exit(1)
}
const img = readFileSync(imgPath)

const cred = readFileSync('C:\\Users\\HP\\.dsh\\.credentials.yaml', 'utf8')
const apiKey = cred.match(/XINGCHEN_MAAS_API_KEY:\s*(\S+)/)[1]

const body = {
  seqid: `dsh-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`,
  image_type: 1,
  return_mode: 1,
  image: img.toString('base64')
}

const submit = await fetch('https://api-maas.teleai.com.cn/aipaas/ocr/v1/xingchenOcr/multimodal', {
  method: 'POST',
  headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
  body: JSON.stringify(body)
})
const sub = await submit.json()
console.log('submit:', sub.code ?? sub.status, sub.message ?? '')
if (String(sub.code ?? sub.status) !== '10000') process.exit(1)

const requestId = sub.requestId ?? sub.request_id ?? body.seqid
console.log('requestId:', requestId)
if (!requestId) process.exit(1)
for (let i = 0; i < 20; i++) {
  await new Promise((r) => setTimeout(r, 2000))
  const q = await fetch(`https://api-maas.teleai.com.cn/aipaas/lm/v1/asyncResult/query?requestId=${requestId}`, {
    headers: { Authorization: `Bearer ${apiKey}` }
  })
  const res = await q.json()
  if (res.code === '990003') { console.log(`poll ${i}: processing`); continue }
  if (res.code === '10000' && res.data) {
    const md = (res.data.words_result ?? []).map((w) => w.markdown ?? '').join('\n\n')
    console.log('=== FULL MARKDOWN ===')
    console.log(md.slice(0, 4000))
    break
  }
  console.log(`poll ${i}: code=${res.code} ${res.message ?? ''}`)
}
