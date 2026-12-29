/**
 * teleai-image: 天翼AI开放平台多模态生成工具（Xing-Image2.0 图像 + Xing-Video2.0 视频）。
 *
 * 共享同一把 API Key（星辰MaaS 平台）与异步任务式调用模式：
 *   图像：POST /aipaas/mllm/v1/aiGeneratedImage/multimodal → 回查 /aipaas/lm/v1/asyncResult/query
 *   视频：POST /v1/services/aigc/video-generation/video-synthesis → 查询 /v1/tasks/{task_id}
 *   下载：拼接 https://api-maas.teleai.com.cn/aipaas-file/lm（不带鉴权头）
 *
 * 依赖仅 Node 内置模块；工具定义以普通对象注册（ctx.tools 由 host 提供）。
 */
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'

const DEFAULT_BASE = 'https://api-maas.teleai.com.cn'
const IMAGE_SUBMIT_PATH = '/aipaas/mllm/v1/aiGeneratedImage/multimodal'
const IMAGE_QUERY_PATH = '/aipaas/lm/v1/asyncResult/query'
const VIDEO_SUBMIT_PATH = '/v1/services/aigc/video-generation/video-synthesis'
const VIDEO_QUERY_PATH = '/v1/tasks'
const VIDEO_REF_SUBMIT_PATH = '/aipaas/mllm/v1/videoGenReferenceBl/video-synthesis'
const KIE_PATH = '/aipaas/ocr/v1/kie/ocr'
const ASR40_PATH = '/aipaas/voice/v1/xingAsrNostreaming/llm-filetrans'
const ASR40_STREAM_URL = 'wss://api-maas.teleai.com.cn/aipaas/voice/v1/xingAsrStreaming/llm-asr'
const AUDIO4_WS_URL = 'wss://api-maas.teleai.com.cn/aipaas/voice/v1/xingTtsStreaming/llm-tts'
const CLONE_WS_URL = 'wss://api-maas.teleai.com.cn/aipaas/voice/v1/audio/synthesis'
const SPEECH_WS_URL = 'wss://api-maas.teleai.com.cn/aipaas/voice/v1/tts/stream'
const SPEECH_OFFLINE_PATH = '/aipaas/voice/v1/tts/offLineSynthesis'
const ASR_PATH = '/aipaas/voice/v1/asr/short'
const OCR_SUBMIT_PATH = '/aipaas/ocr/v1/xingchenOcr/multimodal'
const FILE_PREFIX = 'https://api-maas.teleai.com.cn/aipaas-file/lm'

const IMAGE_TASK_ID = 10001
const VIDEO_MODEL = 'Xing-Video2.1'
const VIDEO_REF_MODEL = 'Xing-Video2.0-Reference'

const SPEECH_FORMATS = ['pcm', 'mp3']
const SPEECH_ALL_FORMATS = [...SPEECH_FORMATS, 'wav']
const SPEECH_SAMPLE_RATES = [8000, 16000]
const SPEECH_MAX_CHARS = 500
const SPEECH_OFFLINE_MAX_CHARS = 5000

const IMAGE_RATIOS = [[1, 1], [9, 16], [16, 9], [4, 3], [3, 4], [2, 3], [3, 2]]
const IMAGE_QUALITIES = ['highres', 'midres', 'lowres', 'normal']
const IMAGE_TASKS = ['t2i', 's2v']
const VIDEO_RESOLUTIONS = ['720P', '480P']
const VIDEO_RATIOS = ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9']

const num = (v, d) => {
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) ? n : d
}
const bool = (v, d) => (typeof v === 'boolean' ? v : d)
const str = (v, d) => (typeof v === 'string' && v.length > 0 ? v : d)

const sleep = (ms, signal) => new Promise((resolve, reject) => {
  const t = setTimeout(resolve, ms)
  signal?.addEventListener('abort', () => { clearTimeout(t); reject(new Error('aborted')) }, { once: true })
})

/** 解析当前可用的 apiKey：字面配置 → 环境变量 → DSH 凭据库。 */
async function resolveApiKey(ctx, cfg) {
  let apiKey = cfg.apiKey || process.env.TELEAI_API_KEY || ''
  if (!apiKey && ctx.credentials) {
    const hit = await ctx.credentials.resolve(cfg.apiKeyRef)
    apiKey = hit?.value ?? ''
  }
  if (!apiKey) throw new Error('teleai 未配置 apiKey：请在 DSH 凭据库设置 ' + cfg.apiKeyRef + '，或在插件配置中填写 apiKey，或设置 TELEAI_API_KEY 环境变量')
  return apiKey
}

/** 下载签名链接（不能带 Authorization 头），返回字节。 */
async function downloadSigned(url, signal, apiKey) {
  const attempts = [
    { headers: {} },
    { headers: { Authorization: 'Bearer ' + (apiKey ?? '') } }
  ]
  let lastError
  for (const attempt of attempts) {
    try {
      const resp = await fetch(url, { headers: attempt.headers, signal })
      if (!resp.ok) throw new Error('HTTP ' + resp.status)
      const buf = Buffer.from(await resp.arrayBuffer())
      if (buf.length === 0) throw new Error('空响应体')
      return buf
    } catch (err) {
      lastError = err
      if (signal?.aborted) throw err
    }
  }
  throw new Error('下载失败：' + (lastError?.message ?? lastError))
}

function extensionFromPath(p, fallback) {
  const m = /\.([a-zA-Z0-9]+)(?:[?#]|$)/.exec(p)
  const ext = m?.[1]?.toLowerCase()
  if (['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'mp4', 'mov', 'webm', 'mkv'].includes(ext ?? '')) {
    return ext === 'jpeg' ? 'jpg' : ext
  }
  return fallback
}

/**
 * 归一化参考素材值为 API 可接受的 media.url：
 * - http(s) URL → 原样（公网可达地址）
 * - data URI（data:image/...;base64,XXX）→ 剥掉前缀，返回纯 base64
 * - 本地文件路径 → 读文件转 base64（参考生视频接口实测只收纯 base64 或公网 URL）
 * - 其他字符串 → 原样透传（当作纯 base64）
 */
async function toMediaPayload(v) {
  const s = str(v, '')
  if (!s) return ''
  if (s.startsWith('http://') || s.startsWith('https://')) return s
  const m = /^data:[^,]*,(.+)$/s.exec(s)
  if (m) return m[1]
  try {
    const buf = await readFile(s)
    if (buf.length > 0) return buf.toString('base64')
  } catch { /* 不是本地文件，当作 base64 透传 */ }
  return s
}

/** 去掉值为 undefined 的键——DSH 要求工具返回值无损 JSON 化（undefined 键不合规）。 */
const pickDefined = (obj) => {
  const out = {}
  for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v
  return out
}

/** 图像：提交异步文生图任务并轮询回查，直至成功或失败。 */
async function callTeleaiImage(cfg, body, signal, apiKey) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
  if (cfg.appId) headers['X-APP-ID'] = cfg.appId

  const submit = await fetch(`${cfg.baseUrl}${IMAGE_SUBMIT_PATH}`, { method: 'POST', headers, body: JSON.stringify(body), signal })
  const submitText = await submit.text()
  if (!submit.ok) throw new Error(`teleai 图像提交失败（HTTP ${submit.status}）：${submitText.slice(0, 300)}`)
  let submitted
  try { submitted = JSON.parse(submitText) } catch {
    throw new Error(`teleai 图像提交返回非 JSON（HTTP ${submit.status}）：${submitText.slice(0, 300)}`)
  }
  if (submitted.code !== '10000' || submitted.flag === 0) {
    throw new Error(`teleai 图像提交任务失败：code=${submitted.code} message=${submitted.message ?? submitText.slice(0, 300)}`)
  }
  const seqId = String(submitted.seq_id ?? submitted.requestId ?? body.seq_id)
  const queryUrl = str(submitted.resultUrl, `${cfg.baseUrl}${IMAGE_QUERY_PATH}`)

  const deadline = Date.now() + cfg.maxPollMs
  for (;;) {
    if (signal?.aborted) throw new Error('teleai 图像生成轮询被取消')
    if (Date.now() > deadline) throw new Error(`teleai 图像生成超时（超过 ${Math.round(cfg.maxPollMs / 1000)} 秒），seq_id=${seqId}`)
    await sleep(cfg.pollIntervalMs, signal)
    const sep = queryUrl.includes('?') ? '&' : '?'
    const resp = await fetch(`${queryUrl}${sep}requestId=${encodeURIComponent(seqId)}`, { headers, signal })
    const text = await resp.text()
    let result
    try { result = JSON.parse(text) } catch {
      throw new Error(`teleai 回查接口返回非 JSON（HTTP ${resp.status}）：${text.slice(0, 300)}`)
    }
    if (result.code === '990003') continue // 任务处理中，非错误
    if (result.code === '10000' && result.data && result.data.status === 2 && result.data.task_result) return { seqId, result }
    if (result.data && result.data.status === 3) {
      throw new Error(`teleai 图像生成失败：message=${result.message ?? '未知错误'} seq_id=${seqId}`)
    }
    throw new Error(`teleai 回查失败：code=${result.code} message=${result.message ?? text.slice(0, 300)} seq_id=${seqId}`)
  }
}

/** 视频：提交异步视频生成任务并轮询，直至成功或失败。submitPath 区分基础版与参考版。 */
async function callTeleaiVideo(cfg, body, signal, apiKey, submitPath = VIDEO_SUBMIT_PATH) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
  if (cfg.appId) headers['X-APP-ID'] = cfg.appId

  const submit = await fetch(`${cfg.baseUrl}${submitPath}`, { method: 'POST', headers, body: JSON.stringify(body), signal })
  const submitText = await submit.text()
  if (!submit.ok) throw new Error(`teleai 视频提交失败（HTTP ${submit.status}）：${submitText.slice(0, 300)}`)
  let submitted
  try { submitted = JSON.parse(submitText) } catch {
    throw new Error(`teleai 视频提交返回非 JSON（HTTP ${submit.status}）：${submitText.slice(0, 300)}`)
  }
  const taskId = submitted?.output?.task_id
  if (!taskId) throw new Error(`teleai 视频提交未返回 task_id：${submitText.slice(0, 300)}`)

  const deadline = Date.now() + cfg.maxPollMs
  for (;;) {
    if (signal?.aborted) throw new Error('teleai 视频生成轮询被取消')
    if (Date.now() > deadline) throw new Error(`teleai 视频生成超时（超过 ${Math.round(cfg.maxPollMs / 1000)} 秒），task_id=${taskId}`)
    await sleep(cfg.pollIntervalMs, signal)
    const resp = await fetch(`${cfg.baseUrl}${VIDEO_QUERY_PATH}/${encodeURIComponent(taskId)}`, { headers, signal })
    const text = await resp.text()
    let result
    try { result = JSON.parse(text) } catch {
      throw new Error(`teleai 任务查询返回非 JSON（HTTP ${resp.status}）：${text.slice(0, 300)}`)
    }
    const status = result?.output?.task_status
    if (status === 'SUCCEEDED') return { taskId, result }
    if (status === 'FAILED') {
      throw new Error(`teleai 视频生成失败：${result?.output?.message ?? result?.message ?? '未知错误'} task_id=${taskId}`)
    }
    // PENDING / RUNNING / UNKNOWN（UNKNOWN 超过一轮则报错，避免死等）
    if (status === 'UNKNOWN') throw new Error(`teleai 任务查询返回 UNKNOWN（task_id 不存在或已过期）：${taskId}`)
  }
}

/** KIE（TeleOCR-KIE 算法编码 8000400029）：同步结构化抽取，返回原始 JSON。 */
async function callTeleaiKie(cfg, body, signal, apiKey) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
  if (cfg.appId) headers['X-APP-ID'] = cfg.appId
  const resp = await fetch(`${cfg.baseUrl}${KIE_PATH}`, { method: 'POST', headers, body: JSON.stringify(body), signal })
  const text = await resp.text()
  let data
  try { data = JSON.parse(text) } catch {
    throw new Error(`teleai KIE 返回非 JSON（HTTP ${resp.status}）：${text.slice(0, 300)}`)
  }
  if (String(data.code) !== '10000') {
    throw new Error(`teleai KIE 抽取失败：code=${data.code} message=${data.message ?? text.slice(0, 200)}`)
  }
  return data
}

/** Xing-Audio4.0 TTS（算法编码 8005200078）：WebSocket request-oneshot，收集二进制音频帧。 */
function callTeleaiAudio4(cfg, body, signal, apiKey) {
  return new Promise((resolve, reject) => {
    if (typeof WebSocket === 'undefined') {
      reject(new Error('宿主 Node 运行时缺少 WebSocket 支持，无法调用 Audio4.0 语音合成'))
      return
    }
    const chunks = []
    let totalMs = 0
    let totalChars = 0
    let finished = false
    let ws
    const finish = (err, value) => {
      if (finished) return
      finished = true
      try { ws?.close() } catch {}
      if (err) reject(err)
      else resolve(value)
    }
    try {
      ws = new WebSocket(AUDIO4_WS_URL, {
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...(cfg.appId ? { 'X-APP-ID': cfg.appId } : {}) }
      })
    } catch (err) { finish(err); return }
    const timer = setTimeout(() => finish(new Error('teleai Audio4.0 语音合成超时')), cfg.maxPollMs)
    ws.addEventListener('open', () => {
      try { ws.send(JSON.stringify({ event: 'request-oneshot', ...body })) } catch (err) { finish(err) }
    })
    ws.addEventListener('message', (event) => {
      const payload = Buffer.isBuffer(event.data) ? event.data : Buffer.from(event.data)
      let control = null
      try { control = JSON.parse(payload.toString('utf8')) } catch { control = null }
      if (control && typeof control === 'object' && control.code !== undefined) {
        if (String(control.code) !== '10000') {
          finish(new Error(`teleai Audio4.0 语音合成失败：code=${control.code} message=${control.message ?? ''}`))
          return
        }
        if (control.meta_data?.total_audio_len) totalMs = control.meta_data.total_audio_len
        if (control.meta_data?.total_chars) totalChars = control.meta_data.total_chars
        if (control.result?.reason === 'Complete') {
          clearTimeout(timer)
          finish(null, { audio: Buffer.concat(chunks), durationMs: totalMs, chars: totalChars })
        }
        return
      }
      chunks.push(payload)
    })
    ws.addEventListener('error', () => finish(new Error('teleai Audio4.0 WebSocket 连接失败（鉴权或网络问题）')))
    ws.addEventListener('close', (event) => {
      if (!finished) {
        clearTimeout(timer)
        finish(new Error(`teleai Audio4.0 连接提前关闭（code=${event.code}）`))
      }
    })
    signal?.addEventListener('abort', () => finish(new Error('teleai Audio4.0 语音合成被取消')), { once: true })
  })
}

/** Xing-Audio4.0-ASR（算法编码 8005200075）：HTTP 异步文件转写，轮询回查。audio.file_link 仅公网 URL。 */
async function callTeleaiAsr40(cfg, body, signal, apiKey) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
  if (cfg.appId) headers['X-APP-ID'] = cfg.appId
  const submit = await fetch(`${cfg.baseUrl}${ASR40_PATH}`, { method: 'POST', headers, body: JSON.stringify(body), signal })
  const submitText = await submit.text()
  if (!submit.ok) throw new Error(`teleai Audio4.0-ASR 提交失败（HTTP ${submit.status}）：${submitText.slice(0, 300)}`)
  let submitted
  try { submitted = JSON.parse(submitText) } catch {
    throw new Error(`teleai Audio4.0-ASR 提交返回非 JSON（HTTP ${submit.status}）：${submitText.slice(0, 300)}`)
  }
  if (String(submitted.code) !== '10000') {
    throw new Error(`teleai Audio4.0-ASR 提交失败：code=${submitted.code} message=${submitted.message ?? submitText.slice(0, 200)}`)
  }
  const requestId = str(submitted.requestId ?? submitted.request_id ?? body.req_id)
  if (!requestId) throw new Error(`teleai Audio4.0-ASR 提交未返回 requestId：${submitText.slice(0, 300)}`)

  const deadline = Date.now() + cfg.maxPollMs
  for (;;) {
    if (signal?.aborted) throw new Error('teleai Audio4.0-ASR 轮询被取消')
    if (Date.now() > deadline) throw new Error(`teleai Audio4.0-ASR 超时（超过 ${Math.round(cfg.maxPollMs / 1000)} 秒），requestId=${requestId}`)
    await sleep(cfg.pollIntervalMs, signal)
    const sep = `${cfg.baseUrl}${IMAGE_QUERY_PATH}`.includes('?') ? '&' : '?'
    const resp = await fetch(`${cfg.baseUrl}${IMAGE_QUERY_PATH}${sep}requestId=${encodeURIComponent(requestId)}`, { headers, signal })
    const text = await resp.text()
    let result
    try { result = JSON.parse(text) } catch {
      throw new Error(`teleai Audio4.0-ASR 回查返回非 JSON（HTTP ${resp.status}）：${text.slice(0, 300)}`)
    }
    if (result.code === '990003') continue // 任务处理中
    if (result.code === '10000' && result.data) return { requestId, result }
    throw new Error(`teleai Audio4.0-ASR 回查失败：code=${result.code} message=${result.message ?? text.slice(0, 300)}`)
  }
}

/** 从 Audio4.0-ASR 响应中拼接识别文本（兼容多种字段形状）。 */
function extractAsrText(data) {
  const result = data?.data?.result ?? data?.result ?? data?.data
  const out = []
  const visit = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) { node.forEach(visit); return }
    for (const [k, v] of Object.entries(node)) {
      if (typeof v === 'string' && /text|transcript|content/i.test(k) && v) out.push(v)
      else if (typeof v === 'object') visit(v)
    }
  }
  visit(result)
  return out.join('')
}

/** Xing-Audio4.0-ASR-Streaming（算法编码 8005200076）：WebSocket 二进制帧协议，本地 PCM 流式识别。 */
function callTeleaiAsr40Stream(cfg, config, pcmChunks, signal, apiKey) {
  return new Promise((resolve, reject) => {
    if (typeof WebSocket === 'undefined') {
      reject(new Error('宿主 Node 运行时缺少 WebSocket 支持，无法调用流式 ASR'))
      return
    }
    const collected = []
    let finished = false
    let ws
    const finish = (err, value) => {
      if (finished) return
      finished = true
      try { ws?.close() } catch {}
      if (err) reject(err)
      else resolve(value)
    }
    const sendFrame = (msgType, seq, payload, serialize = 1) => {
      const head = Buffer.alloc(12)
      head[0] = 0x11 // version 1 | header length 1 (4 bytes)
      head[1] = (msgType << 4) | (serialize ? 0x01 : 0x00) // message type | serialization (config=JSON, stream=raw)
      head.writeUInt32BE(seq, 4)
      head.writeUInt32BE(payload.length, 8)
      ws?.send(Buffer.concat([head, payload]))
    }
    try {
      ws = new WebSocket(ASR40_STREAM_URL, {
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...(cfg.appId ? { 'X-APP-ID': cfg.appId } : {}) }
      })
    } catch (err) { finish(err); return }
    const timer = setTimeout(() => finish(new Error('teleai 流式 ASR 超时')), cfg.maxPollMs)
    ws.addEventListener('open', () => {
      try {
        sendFrame(0x01, 1, Buffer.from(JSON.stringify(config)), 1) // config message (JSON)
        pcmChunks.forEach((chunk, i) => sendFrame(0x02, 2 + i, chunk, 0)) // stream messages (raw PCM)
        sendFrame(0x08, 2 + pcmChunks.length, Buffer.alloc(0), 0) // eos message
      } catch (err) { finish(err) }
    })
    ws.addEventListener('message', (event) => {
      const raw = typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8')
      let data
      try { data = JSON.parse(raw) } catch { return }
      if (data?.res_status === 'eos') {
        clearTimeout(timer)
        finish(null, {
          text: collected.map((c) => c.raw ?? c.smart ?? '').join(''),
          refinedText: collected.map((c) => c.refined ?? '').join(''),
          smartText: collected.map((c) => c.smart ?? '').join('')
        })
        return
      }
      // 文本在 result.segments[]：speech_end 取最终片段，paragraph 取智能润色段落
      const segs = data?.result?.segments
      if (Array.isArray(segs) && segs.length > 0) {
        const seg = segs[segs.length - 1]
        if (data?.res_status === 'speech_end') {
          const raw = typeof seg.raw_text === 'string' ? seg.raw_text : ''
          const refined = typeof seg.refined_text === 'string' ? seg.refined_text : ''
          if (raw) collected.push({ raw, refined })
        } else if (data?.res_status === 'paragraph') {
          const smart = typeof seg.smart_text === 'string' ? seg.smart_text : ''
          // 段落帧可能与 speech_end 内容相同（仅标点差异），去标点后比较去重
          const norm = (s) => (s ?? '').replace(/[。！？.!?]$/, '')
          const lastRaw = collected.length > 0 ? norm(collected[collected.length - 1].raw) : ''
          if (smart && norm(smart) !== lastRaw) collected.push({ smart })
        }
      }
    })
    ws.addEventListener('error', () => finish(new Error('teleai 流式 ASR WebSocket 连接失败（鉴权或网络问题）')))
    ws.addEventListener('close', (event) => {
      if (!finished) {
        clearTimeout(timer)
        finish(new Error(`teleai 流式 ASR 连接提前关闭（code=${event.code}）`))
      }
    })
    signal?.addEventListener('abort', () => finish(new Error('teleai 流式 ASR 被取消')), { once: true })
  })
}

/** 从 KIE 响应中提取字段：data.words_result 为扁平 key→value 对象。 */
function parseKieFields(data) {
  const words = data?.data?.words_result
  if (words && typeof words === 'object' && !Array.isArray(words)) return words
  return {}
}

function extractImages(result) {
  const taskResult = result.data.task_result ?? {}
  const images = []
  for (const item of taskResult.out_image ?? []) {
    if (typeof item === 'string' && item.length > 0) images.push({ path: item })
  }
  const extra = {}
  for (const kv of taskResult.out_extra_message ?? []) {
    if (kv && typeof kv.key === 'string') extra[kv.key] = kv.value
  }
  return { images, width: extra.width, height: extra.height }
}

/** 把长文本切成 ≤500 字符的片段（优先按句末标点切）。 */
const SENTENCE_SPLIT = /(?<=[。！？；!?;…\n])/

function chunkText(text, maxChars) {
  if (text.length <= maxChars) return [text]
  const chunks = []
  let current = ''
  for (const sentence of text.split(SENTENCE_SPLIT)) {
    if (current.length > 0 && current.length + sentence.length > maxChars) {
      chunks.push(current)
      current = ''
    }
    if (sentence.length > maxChars) {
      // 超长句没有标点可断：硬切
      for (let i = 0; i < sentence.length; i += maxChars) chunks.push(sentence.slice(i, i + maxChars))
    } else {
      current += sentence
    }
  }
  if (current) chunks.push(current)
  return chunks
}

/** 语音合成：WebSocket 实时合成（算法编码 2202094），收集 base64 音频直至 is_end。url 区分实时 TTS 与声音复刻。 */
function callTeleaiSpeech(cfg, body, signal, apiKey, url = SPEECH_WS_URL) {
  return new Promise((resolve, reject) => {
    if (typeof WebSocket === 'undefined') {
      reject(new Error('宿主 Node 运行时缺少 WebSocket 支持，无法调用实时语音合成'))
      return
    }
    const chunks = []
    let finished = false
    const finish = (err, value) => {
      if (finished) return
      finished = true
      try { ws.close() } catch {}
      if (err) reject(err)
      else resolve(value)
    }
    let ws
    try {
    ws = new WebSocket(url, {
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }
      })
    } catch (err) {
      finish(err)
      return
    }
    const timer = setTimeout(() => finish(new Error('teleai 语音合成超时')), cfg.maxPollMs)
    ws.addEventListener('open', () => {
      try {
        ws.send(JSON.stringify(body))
      } catch (err) { finish(err) }
    })
    ws.addEventListener('message', (event) => {
      let data
      try { data = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data)) } catch { return }
      if (data.code !== 10000) {
        finish(new Error(`teleai 语音合成失败：code=${data.code} message=${data.message ?? data.status_msg ?? ''}${data.status_msg ? `（${data.status_msg}）` : ''}；若提示缺参，请在插件配置中设置 appId（控制台应用 ID，作为 X-APP-ID 头发送）`))
        return
      }
      const audio = data.result?.audio
      if (typeof audio === 'string' && audio.length > 0) chunks.push(audio)
      if (data.result?.is_end) {
        clearTimeout(timer)
        finish(null, { audio: chunks.join(''), sid: data.sid ?? '', durationMs: data.result?.audio_len ?? 0 })
      }
    })
    ws.addEventListener('error', () => finish(new Error('teleai 语音合成 WebSocket 连接失败（鉴权或网络问题）')))
    ws.addEventListener('close', (event) => {
      if (!finished) {
        clearTimeout(timer)
        finish(new Error(`teleai 语音合成连接提前关闭（code=${event.code}）`))
      }
    })
    signal?.addEventListener('abort', () => finish(new Error('teleai 语音合成被取消')), { once: true })
  })
}

/** 语音合成（非实时，离线合成 算法编码 2202069）：HTTP 提交整段文本，返回完整 base64 音频。 */
async function callTeleaiSpeechOffline(cfg, body, signal, apiKey) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
  if (cfg.appId) headers['X-APP-ID'] = cfg.appId
  const resp = await fetch(`${cfg.baseUrl}${SPEECH_OFFLINE_PATH}`, { method: 'POST', headers, body: JSON.stringify(body), signal })
  const text = await resp.text()
  let data
  try { data = JSON.parse(text) } catch {
    throw new Error(`teleai 非实时语音合成返回非 JSON（HTTP ${resp.status}）：${text.slice(0, 300)}`)
  }
  if (data.status !== 10000) {
    throw new Error(`teleai 非实时语音合成失败：status=${data.status} status_msg=${data.status_msg ?? text.slice(0, 200)}`)
  }
  const audio = data.result?.audio
  if (typeof audio !== 'string' || audio.length === 0) throw new Error('teleai 非实时语音合成返回空音频')
  return { audio, durationMs: num(data.result?.audio_len, 0) }
}

/** OCR：提交文档解析任务并轮询（复用图像回查端点），返回原始结果。 */
async function callTeleaiOcr(cfg, body, signal, apiKey) {
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
  if (cfg.appId) headers['X-APP-ID'] = cfg.appId

  const submit = await fetch(`${cfg.baseUrl}${OCR_SUBMIT_PATH}`, { method: 'POST', headers, body: JSON.stringify(body), signal })
  const submitText = await submit.text()
  if (!submit.ok) throw new Error(`teleai OCR 提交失败（HTTP ${submit.status}）：${submitText.slice(0, 300)}`)
  let submitted
  try { submitted = JSON.parse(submitText) } catch {
    throw new Error(`teleai OCR 提交返回非 JSON（HTTP ${submit.status}）：${submitText.slice(0, 300)}`)
  }
  const requestId = str(submitted.requestId ?? submitted.request_id ?? body.seqid)
  if (!requestId) throw new Error(`teleai OCR 提交未返回 requestId：${submitText.slice(0, 300)}`)

  const deadline = Date.now() + cfg.maxPollMs
  for (;;) {
    if (signal?.aborted) throw new Error('teleai OCR 轮询被取消')
    if (Date.now() > deadline) throw new Error(`teleai OCR 超时（超过 ${Math.round(cfg.maxPollMs / 1000)} 秒），requestId=${requestId}`)
    await sleep(cfg.pollIntervalMs, signal)
    const sep = `${cfg.baseUrl}${IMAGE_QUERY_PATH}`.includes('?') ? '&' : '?'
    const resp = await fetch(`${cfg.baseUrl}${IMAGE_QUERY_PATH}${sep}requestId=${encodeURIComponent(requestId)}`, { headers, signal })
    const text = await resp.text()
    let result
    try { result = JSON.parse(text) } catch {
      throw new Error(`teleai OCR 查询返回非 JSON（HTTP ${resp.status}）：${text.slice(0, 300)}`)
    }
    if (result.code === '990003') continue // 任务处理中
    if (result.code === '10000' && result.data) return { requestId, result }
    throw new Error(`teleai OCR 查询失败：code=${result.code} message=${result.message ?? text.slice(0, 300)}`)
  }
}

/** 错误分类：在原始错误信息前加类别前缀，帮用户快速判断该怎么处理。 */
function classifyError(rawMsg) {
  const msg = String(rawMsg)
  if (/appId|apiKey|未配置|凭据|MISSING_CREDENTIAL/i.test(msg)) return `[配置缺失] ${msg}：请在插件配置或环境变量中设置 appId / apiKey`
  if (/403|无访问权限|额度|quota|insufficient|余额/i.test(msg)) return `[额度不足] ${msg}：请在控制台开通对应算法或购买资源包`
  if (/超时|timeout|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|ECONNRESET/i.test(msg)) return `[网络超时] ${msg}：请检查网络连接，或增大 maxPollMs`
  if (/1002|10001|协议|protocol|Unexpected|非 JSON|返回空/i.test(msg)) return `[协议异常] ${msg}：算法可能未开通或产品与算法编码未对齐，请查看排错指南`
  return msg
}

/** dry-run：校验参数后返回 mock 结果，不调用真实 API、不消耗额度。 */
function dryRunValidate(toolName, args, requiredFields) {
  const missing = requiredFields.filter((f) => {
    const v = args[f]
    return v === undefined || v === null || (typeof v === 'string' && v.trim() === '')
  })
  if (missing.length > 0) {
    throw new Error(`[dry-run] ${toolName} 参数缺失：${missing.join(', ')}`)
  }
  // Mock results matching each tool's output schema required fields
  const mockResults = {
    teleai_generate_image: { images: [], seqId: 'dry-run' },
    teleai_generate_video: { path: '', url: '', taskId: 'dry-run' },
    teleai_generate_video_reference: { path: '', url: '', taskId: 'dry-run' },
    teleai_speech_synthesize: { path: '', chars: 0, mode: 'dry-run' },
    teleai_speech_synthesize_stream: { path: '', chars: 0, voice: args.voice ?? 'dry-run' },
    teleai_speech_recognize: { text: '', sentences: [] },
    teleai_speech_recognize_stream: { text: '', refinedText: '', smartText: '' },
    teleai_speech_recognize_audio40: { text: '', requestId: 'dry-run' },
    teleai_ocr_document: { markdown: '', pages: 0 },
    teleai_ocr_kie: { fields: {} },
    teleai_voice_clone: { path: '', chars: 0, speakerId: args.speakerId ?? '' },
  }
  const result = mockResults[toolName] ?? { dryRun: true }
  result.dryRun = true
  result.message = `dry-run：参数校验通过，不调用真实 API`
  return result
}

export function apply(ctx, config) {
  const cfg = {
    baseUrl: str(config.baseUrl, DEFAULT_BASE).replace(/\/+$/, ''),
    apiKey: str(config.apiKey, ''),
    appId: str(config.appId, process.env.TELEAI_APP_ID ?? ''),
    apiKeyRef: str(config.apiKeyRef, 'XINGCHEN_MAAS_API_KEY'),
    quality: str(config.quality, 'normal'),
    batchSize: num(config.batchSize, 1),
    resolutionRatio: Array.isArray(config.resolutionRatio) ? config.resolutionRatio : [1, 1],
    addLogo: bool(config.addLogo, false),
    outputDir: str(config.outputDir, ''),
    videoOutputDir: str(config.videoOutputDir, ''),
    videoResolution: str(config.videoResolution, '720P'),
    videoRatio: str(config.videoRatio, '16:9'),
    videoDuration: num(config.videoDuration, 5),
    videoWatermark: bool(config.videoWatermark, false),
    videoAudio: bool(config.videoAudio, true),
    speechVoice: str(config.speechVoice, 'yixiaoling'),
    speechFormat: str(config.speechFormat, 'mp3'),
    speechSampleRate: num(config.speechSampleRate, 16000),
    speechVolume: num(config.speechVolume, 50),
    speechRate: num(config.speechRate, 1),
    speechPitch: num(config.speechPitch, 1),
    speechOutputDir: str(config.speechOutputDir, ''),
    speechOfflineEnabled: bool(config.speechOfflineEnabled, true),
    dryRun: bool(config.dryRun, false),
    pollIntervalMs: Math.max(1000, num(config.pollIntervalMs, 3000)),
    maxPollMs: Math.max(10000, num(config.maxPollMs, 300000))
  }

  const imageTool = {
    name: 'teleai_generate_image',
    host: 'independent',
    description: [
      'Generate images with China Telecom Xing-Image2.0 (星辰图像生成大模型) through the Tianyi AI open platform.',
      'Submit a text-to-image task, poll the async result, download the generated image(s), and save them under the working directory (default subfolder teleai-images).',
      'Use it when the user asks for image generation, illustration, posters, product visuals, or concept art.',
      'The model returns 1~4 images per call; quality choices trade speed for fidelity (midres is fastest, lowres slowest).'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['prompt'],
      properties: {
        prompt: {
          type: 'string',
          description: 'Image description in Chinese or English. Include subject, style, lighting, composition, and any text to render; be specific and detailed.'
        },
        quality: {
          type: 'string',
          enum: IMAGE_QUALITIES,
          description: 'Generation quality: highres (slowest, finest), midres (fastest), lowres (slowest, not recommended), normal (default).'
        },
        batchSize: {
          type: 'integer',
          description: 'Number of images to generate per call, 1~4; defaults to 1.'
        },
        resolutionRatio: {
          type: 'array',
          items: { type: 'integer' },
          description: 'Output aspect ratio as [width, height]: [1,1] square (default), [9,16] portrait, [16,9] landscape, [4,3], [3,4], [2,3], or [3,2].'
        },
        task: {
          type: 'string',
          enum: IMAGE_TASKS,
          description: 'Task type: t2i generates a picture (default); s2v generates a digital-human first-frame image.'
        },
        addLogo: {
          type: 'boolean',
          description: 'Add an explicit AI-generation watermark to the output; defaults to false.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['images', 'seqId'],
        properties: {
          images: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                path: { type: 'string', description: 'Absolute path of the saved image file.' },
                url: { type: 'string', description: 'Full signed download URL (temporary; download promptly and re-host).' }
              }
            }
          },
          width: { type: 'integer' },
          height: { type: 'integer' },
          seqId: { type: 'string' }
        }
      },
      render: (_args, value) => {
        const dims = value.width && value.height ? ` ${value.width}x${value.height}` : ''
        const lines = value.images.map((img) => `- ${img.path} (${img.url})`)
        return [{
          type: 'text',
          text: [
            `Generated ${value.images.length} image(s) with Xing-Image2.0 (seq_id ${value.seqId})${dims}:`,
            ...lines,
            '', 'Image files are saved locally; present them to the user with their paths.'
          ].join('\n')
        }]
      }
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Generate image with Xing-Image2.0',
      kind: 'other',
      rawInput: { prompt: args.prompt, quality: args.quality ?? 'normal', resolutionRatio: args.resolutionRatio ?? [1, 1] }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_generate_image', args, ["prompt"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const prompt = str(args.prompt, '')
      if (!prompt) throw new Error('prompt must be a non-empty string')
      const quality = str(args.quality, cfg.quality)
      if (!IMAGE_QUALITIES.includes(quality)) throw new Error(`quality 仅支持 ${IMAGE_QUALITIES.join(' / ')}`)
      const ratio = Array.isArray(args.resolutionRatio) && args.resolutionRatio.length === 2
        ? args.resolutionRatio
        : cfg.resolutionRatio
      if (!IMAGE_RATIOS.some(([a, b]) => a === ratio[0] && b === ratio[1])) {
        throw new Error(`resolution_ratio 仅支持 ${JSON.stringify(IMAGE_RATIOS)}`)
      }
      const batchSize = Math.max(1, Math.min(4, num(args.batchSize, cfg.batchSize)))
      const task = str(args.task, 't2i')
      if (!IMAGE_TASKS.includes(task)) throw new Error(`task 仅支持 ${IMAGE_TASKS.join(' / ')}`)
      const addLogo = bool(args.addLogo, cfg.addLogo)

      const body = {
        seq_id: `dsh-${Date.now()}-${randomUUID().slice(0, 8)}`,
        task_id: IMAGE_TASK_ID,
        prompt,
        batch_size: batchSize,
        resolution_ratio: ratio,
        return_mode: 1,
        extra_message: [
          { key: 'quality', value: quality },
          { key: 'task', value: task }
        ]
      }
      if (addLogo) body.add_logo = true

      const { seqId, result } = await callTeleaiImage(cfg, body, exec.signal, apiKey)
      const { images, width, height } = extractImages(result)
      if (images.length === 0) throw new Error('teleai 返回成功但没有图片（task_result.out_image 为空）')

      const dir = cfg.outputDir || join(process.cwd(), 'teleai-images')
      await mkdir(dir, { recursive: true })
      const saved = []
      for (let i = 0; i < images.length; i++) {
        const url = images[i].path.startsWith('http') ? images[i].path : `${FILE_PREFIX}/${images[i].path}`
        const buf = await downloadSigned(url, exec.signal, apiKey)
        const file = join(dir, `${seqId}_${i}.${extensionFromPath(images[i].path, 'png')}`)
        await writeFile(file, buf)
        saved.push({ path: file, url })
        if (i < images.length - 1 && exec.signal?.aborted) throw new Error('teleai 图片下载被取消')
      }
      return pickDefined({ images: saved, width, height, seqId })
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const videoTool = {
    name: 'teleai_generate_video',
    host: 'independent',
    description: [
      'Generate videos with China Telecom Xing-Video2.0 (星辰视频生成大模型) through the Tianyi AI open platform.',
      'Supports text-to-video, first-frame-to-video, and first-last-frame-to-video. Submits an async task, polls the result, downloads the video, and saves it under the working directory (default subfolder teleai-videos).',
      'Use it when the user asks for video generation, motion clips, or animated content.',
      'Input images (first/last frame) must be publicly accessible URLs. Video generation takes longer than images; allow a few minutes.'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['prompt'],
      properties: {
        prompt: {
          type: 'string',
          description: 'Video description in Chinese or English; include subject, motion, camera work, lighting, and style. Max ~2500 Chinese characters.'
        },
        firstFrameUrl: {
          type: 'string',
          description: 'Optional first-frame image URL (publicly reachable, jpg/png). Enables image-to-video; omit for text-to-video.'
        },
        lastFrameUrl: {
          type: 'string',
          description: 'Optional last-frame image URL (publicly reachable, jpg/png). With firstFrameUrl enables first-last-frame-to-video.'
        },
        resolution: {
          type: 'string',
          enum: VIDEO_RESOLUTIONS,
          description: 'Output resolution: 720P (default) or 480P.'
        },
        ratio: {
          type: 'string',
          enum: VIDEO_RATIOS,
          description: 'Aspect ratio for text-to-video only (16:9 default); image-to-video adapts to the input image.'
        },
        duration: {
          type: 'number',
          description: 'Video duration in seconds, 5~15; defaults to 5.'
        },
        watermark: {
          type: 'boolean',
          description: 'Add an explicit AI watermark to the video; defaults to false.'
        },
        audio: {
          type: 'boolean',
          description: 'Include audio in the output video; defaults to true. Set false for silent video.'
        },
        seed: {
          type: 'integer',
          description: 'Random seed for reproducibility; -1 or omitted for a random seed.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['path', 'url', 'taskId'],
        properties: {
          path: { type: 'string', description: 'Absolute path of the saved video file.' },
          url: { type: 'string', description: 'Full signed download URL (temporary; download promptly and re-host).' },
          taskId: { type: 'string' },
          duration: { type: 'number' },
          width: { type: 'integer' },
          height: { type: 'integer' },
          fps: { type: 'number' }
        }
      },
      render: (_args, value) => {
        const dims = value.width && value.height ? ` ${value.width}x${value.height}` : ''
        return [{
          type: 'text',
          text: [
            `Generated video with Xing-Video2.0 (task_id ${value.taskId})${value.duration ? `, ${value.duration}s` : ''}${dims}:`,
            `- ${value.path} (${value.url})`,
            '', 'Video file is saved locally; present it to the user with its path.'
          ].join('\n')
        }]
      }
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Generate video with Xing-Video2.0',
      kind: 'other',
      rawInput: {
        prompt: args.prompt,
        mode: args.firstFrameUrl ? 'image-to-video' : 'text-to-video',
        resolution: args.resolution ?? '720P',
        duration: args.duration ?? 5
      }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_generate_video', args, ["prompt"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const prompt = str(args.prompt, '')
      if (!prompt) throw new Error('prompt must be a non-empty string')
      const resolution = str(args.resolution, cfg.videoResolution)
      if (!VIDEO_RESOLUTIONS.includes(resolution)) throw new Error(`resolution 仅支持 ${VIDEO_RESOLUTIONS.join(' / ')}`)
      const ratio = str(args.ratio, cfg.videoRatio)
      if (!VIDEO_RATIOS.includes(ratio)) throw new Error(`ratio 仅支持 ${VIDEO_RATIOS.join(' / ')}`)
      const duration = num(args.duration, cfg.videoDuration)
      if (duration < 5 || duration > 15) throw new Error('duration 仅支持 5~15 秒')
      const watermark = bool(args.watermark, cfg.videoWatermark)
      const audio = bool(args.audio, cfg.videoAudio)

      const input = { prompt }
      const media = []
      if (str(args.firstFrameUrl, '')) media.push({ type: 'first_frame', url: await toMediaPayload(args.firstFrameUrl) })
      if (str(args.lastFrameUrl, '')) media.push({ type: 'last_frame', url: await toMediaPayload(args.lastFrameUrl) })
      if (media.length > 0) input.media = media

      const parameters = {
        resolution,
        duration,
        watermark,
        audio
      }
      // seed：API 要求 ≥0，未传时省略（不要发 -1，会被拒）
      if (args.seed !== undefined) parameters.seed = Math.trunc(num(args.seed, -1))
      if (!args.firstFrameUrl && !args.lastFrameUrl) parameters.ratio = ratio

      const body = { model: VIDEO_MODEL, input, parameters }

      const { taskId, result } = await callTeleaiVideo(cfg, body, exec.signal, apiKey)
      const output = result?.output ?? {}
      const videoPath = output.video_url
      if (!videoPath) throw new Error('teleai 返回成功但没有 video_url')
      const url = videoPath.startsWith('http') ? videoPath : `${FILE_PREFIX}/${videoPath}`

      const dir = cfg.videoOutputDir || join(process.cwd(), 'teleai-videos')
      await mkdir(dir, { recursive: true })
      const buf = await downloadSigned(url, exec.signal)
      const file = join(dir, `${taskId}.${extensionFromPath(videoPath, 'mp4')}`)
      await writeFile(file, buf)

      const usage = result?.usage ?? {}
      return pickDefined({
        path: file,
        url,
        taskId,
        duration: usage.output_video_duration ?? usage.duration,
        width: usage.output_width,
        height: usage.output_height,
        fps: usage.fps
      })
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const speechTool = {
    name: 'teleai_speech_synthesize',
    host: 'independent',
    description: [
      'Synthesize speech with China Telecom TTS through the Tianyi AI open platform, dual-mode:',
      'Short text (≤500 chars) uses real-time WebSocket synthesis (实时语音合成 2202094) for low latency;',
      'Longer text automatically switches to offline batch synthesis (非实时语音合成 2202069), which accepts up to 5000 characters per request with text preprocessing, ideal for audiobooks and long articles; both share the same 70k-character free quota.',
      'Audio is saved under the working directory (default subfolder teleai-audio). PCM output is raw 16-bit mono; MP3/WAV are directly playable.'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['text'],
      properties: {
        text: {
          type: 'string',
          description: 'Text to synthesize (UTF-8). Longer text is handled by offline batch synthesis (≤5000 chars per request).'
        },
        mode: {
          type: 'string',
          enum: ['auto', 'realtime', 'offline'],
          description: 'Force a synthesis mode: auto (default, picks by text length), realtime (WebSocket, ≤500 chars/segment), or offline (HTTP batch, ≤5000 chars/segment).'
        },
        voice: {
          type: 'string',
          description: 'Speaker voice, e.g. yixiaoling (default), yixiaotian, yixiaoxuan, malili, tianxu, or English-only voices sarah/morgan/molly/clara/elena/helen. Defaults to plugin config.'
        },
        format: {
          type: 'string',
          enum: SPEECH_ALL_FORMATS,
          description: 'Audio encoding: pcm (raw 16-bit mono), mp3 (directly playable, default), or wav (offline mode only).'
        },
        sampleRate: {
          type: 'integer',
          enum: SPEECH_SAMPLE_RATES,
          description: 'Sample rate: 16000 (default) or 8000 Hz.'
        },
        volume: {
          type: 'integer',
          description: 'Volume 0~100; defaults to plugin config (50).'
        },
        speechRate: {
          type: 'number',
          description: 'Speech rate 0.5~2.0; defaults to plugin config (1.0).'
        },
        pitch: {
          type: 'number',
          description: 'Pitch 0.5~2.0; defaults to plugin config (1.0).'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['path', 'chars', 'mode'],
        properties: {
          path: { type: 'string', description: 'Absolute path of the saved audio file.' },
          chars: { type: 'integer', description: 'Number of characters synthesized.' },
          durationMs: { type: 'integer', description: 'Approximate audio duration in milliseconds (sum of segment durations).' },
          format: { type: 'string' },
          mode: { type: 'string', description: 'Synthesis mode used: realtime or offline.' }
        }
      },
      render: (_args, value) => [{
        type: 'text',
        text: [
          `Synthesized ${value.chars} characters via ${value.mode} synthesis to ${value.path} (${value.format}, ~${Math.round(value.durationMs / 1000)}s):`,
          '', 'Audio file is saved locally; present it to the user with its path.'
        ].join('\n')
      }]
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Synthesize speech with TeleAI TTS',
      kind: 'other',
      rawInput: { text: args.text, voice: args.voice ?? 'default', format: args.format ?? 'mp3' }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_speech_synthesize', args, ["text"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const text = str(args.text, '')
      if (!text) throw new Error('text must be a non-empty string')
      const voice = str(args.voice, cfg.speechVoice)
      const format = str(args.format, cfg.speechFormat)
      if (!SPEECH_FORMATS.includes(format)) throw new Error(`format 仅支持 ${SPEECH_FORMATS.join(' / ')}`)
      const sampleRate = num(args.sampleRate, cfg.speechSampleRate)
      if (!SPEECH_SAMPLE_RATES.includes(sampleRate)) throw new Error(`sampleRate 仅支持 ${SPEECH_SAMPLE_RATES.join(' / ')}`)
      const volume = Math.max(0, Math.min(100, num(args.volume, cfg.speechVolume)))
      const speechRate = Math.max(0.5, Math.min(2, num(args.speechRate, cfg.speechRate)))
      const pitch = Math.max(0.5, Math.min(2, num(args.pitch, cfg.speechPitch)))

      // 模式选择：auto 按文本长度分流（长文本走非实时批量合成），realtime/offline 强制指定
      const requested = str(args.mode, 'auto')
      let mode
      if (requested === 'realtime' || requested === 'offline') mode = requested
      else if (requested === 'auto') {
        mode = (text.length > SPEECH_MAX_CHARS && cfg.speechOfflineEnabled) ? 'offline' : 'realtime'
      } else throw new Error('mode 仅支持 auto / realtime / offline')
      if (mode === 'realtime' && format === 'wav') throw new Error('wav 仅支持 offline 模式（实时合成只支持 pcm/mp3）')

      const buffers = []
      let totalMs = 0
      if (mode === 'realtime') {
        const segments = chunkText(text, SPEECH_MAX_CHARS)
        for (let i = 0; i < segments.length; i++) {
          const body = {
            req_id: `dsh-${Date.now()}-${randomUUID().slice(0, 8)}-${i}`,
            text: segments[i],
            format: format.toUpperCase(),
            sample_rate: sampleRate,
            voice,
            volume,
            speed: speechRate,
            intonation: pitch
          }
          const { audio, sid, durationMs } = await callTeleaiSpeech(cfg, body, exec.signal, apiKey)
          if (!audio) throw new Error('teleai 语音合成返回空音频')
          buffers.push(Buffer.from(audio, 'base64'))
          totalMs += durationMs ?? 0
          if (i < segments.length - 1 && exec.signal?.aborted) throw new Error('teleai 语音合成被取消')
        }
      } else {
        const segments = chunkText(text, SPEECH_OFFLINE_MAX_CHARS)
        for (let i = 0; i < segments.length; i++) {
          const body = {
            req_id: `dsh-${Date.now()}-${randomUUID().slice(0, 8)}-${i}`,
            text: segments[i],
            ret_mode: 1,
            format: format.toUpperCase(),
            sample_rate: sampleRate,
            voice,
            volume,
            speech_rate: speechRate,
            pitch
          }
          const { audio, durationMs } = await callTeleaiSpeechOffline(cfg, body, exec.signal, apiKey)
          buffers.push(Buffer.from(audio, 'base64'))
          totalMs += durationMs ?? 0
          if (i < segments.length - 1 && exec.signal?.aborted) throw new Error('teleai 非实时语音合成被取消')
        }
      }

      const dir = cfg.speechOutputDir || join(process.cwd(), 'teleai-audio')
      await mkdir(dir, { recursive: true })
      const id = `dsh-${Date.now()}-${randomUUID().slice(0, 8)}`
      const file = join(dir, `${id}.${format}`)
      const out = Buffer.concat(buffers)
      await writeFile(file, out)
      return { path: file, chars: text.length, durationMs: totalMs, format, mode }
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const asrTool = {
    name: 'teleai_speech_recognize',
    host: 'independent',
    description: [
      'Recognize speech with China Telecom short-audio ASR (短语音识别) through the Tianyi AI open platform.',
      'Sends a local audio file (base64) to the HTTP endpoint and returns the transcribed text with timestamps.',
      'Use it when the user asks to transcribe audio, extract text from voice recordings, or convert speech to text.',
      'Supports audio up to 1 minute and 4MB after base64 encoding; output is simplified Chinese text with optional punctuation.'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['audioPath'],
      properties: {
        audioPath: {
          type: 'string',
          description: 'Local audio file path (wav/mp3/pcm etc., ≤1 minute, ≤4MB after base64).'
        },
        sampleRate: {
          type: 'integer',
          description: 'Sample rate: 16000 (default) or 8000 Hz.'
        },
        enablePunc: {
          type: 'boolean',
          description: 'Enable punctuation restoration; defaults to true.'
        },
        enableItn: {
          type: 'boolean',
          description: 'Enable inverse text normalization (numbers, dates); defaults to false.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['text'],
        properties: {
          text: { type: 'string', description: 'Full transcribed text.' },
          sentences: {
            type: 'array',
          description: 'Per-sentence results with timestamps.',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              beginMs: { type: 'integer' },
              endMs: { type: 'integer' },
              text: { type: 'string' }
            }
          }
        }
      }
    },
      render: (_args, value) => [{
        type: 'text',
        text: `Transcribed ${value.sentences.length} sentence(s):\n${value.text}`
      }]
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Recognize speech with TeleAI ASR',
      kind: 'read',
      rawInput: { audioPath: args.audioPath, enablePunc: args.enablePunc !== false }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_speech_recognize', args, ["audioPath"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const audioPath = str(args.audioPath, '')
      if (!audioPath) throw new Error('audioPath must be a non-empty string')
      let buf
      try { buf = await readFile(audioPath) } catch (err) {
        throw new Error(`无法读取音频文件：${audioPath}（${err.message}）`)
      }
      if (buf.length === 0) throw new Error('音频文件为空')
      if (buf.length * 1.37 > 4 * 1024 * 1024) throw new Error('音频 base64 后超过 4MB 上限（短语音识别限 1 分钟以内）')

      const body = {
        req_id: `dsh-${Date.now()}-${randomUUID().slice(0, 8)}`,
        audio_data: buf.toString('base64'),
        sample_rate: num(args.sampleRate, 16000),
        enable_punc: args.enablePunc !== false,
        enable_itn: args.enableItn === true
      }
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` }
      if (cfg.appId) headers['X-APP-ID'] = cfg.appId
      const resp = await fetch(`${cfg.baseUrl}${ASR_PATH}`, { method: 'POST', headers, body: JSON.stringify(body), signal: exec.signal })
      const text = await resp.text()
      if (!resp.ok) throw new Error(`teleai 语音识别失败（HTTP ${resp.status}）：${text.slice(0, 300)}`)
      let data
      try { data = JSON.parse(text) } catch {
        throw new Error(`teleai 语音识别返回非 JSON：${text.slice(0, 300)}`)
      }
      const sentences = (data.result?.sentences ?? []).map((s) => ({
        beginMs: s.begin_time ?? 0,
        endMs: s.end_time ?? 0,
        text: s.texts ?? ''
      }))
      const full = sentences.map((s) => s.text).join('')
      if (!full) throw new Error(`teleai 语音识别未返回文本：code=${data.code} message=${data.message ?? ''}`)
      return { text: full, sentences }
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const ocrTool = {
    name: 'teleai_ocr_document',
    host: 'independent',
    description: [
      'Parse documents with China Telecom TeleOCR-Parse (星辰文档解析) through the Tianyi AI open platform.',
      'Submits an async OCR task for a PDF or image (URL or local file), polls the result, and returns the document text as Markdown.',
      'Use it when the user asks to extract text from a document, read a PDF, or parse a scanned page.',
      'Supports JPG/PNG/BMP/WebP/PDF up to 10MB; results include per-page content with positions.'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        fileUrl: {
          type: 'string',
          description: 'Public URL of the document/image (jpg/png/bmp/webp/pdf).'
        },
        filePath: {
          type: 'string',
          description: 'Local file path; converted to base64 (≤10MB).'
        },
        neededPages: {
          type: 'integer',
          description: 'Optional page numbers to parse (0-based); omitted parses all pages.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['markdown', 'pages'],
        properties: {
          markdown: { type: 'string', description: 'Full document text as Markdown.' },
          pages: { type: 'integer', description: 'Number of pages parsed.' },
          requestId: { type: 'string' }
        }
      },
      render: (_args, value) => [{
        type: 'text',
        text: `Parsed ${value.pages} page(s) via TeleOCR-Parse (requestId ${value.requestId}). Markdown length: ${value.markdown.length} chars.`
      }]
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Parse document with TeleOCR',
      kind: 'read',
      rawInput: { source: args.fileUrl ? 'url' : 'local', neededPages: args.neededPages }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_ocr_document', args, [])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const fileUrl = str(args.fileUrl, '')
      const filePath = str(args.filePath, '')
      if (!fileUrl && !filePath) throw new Error('需要提供 fileUrl（公网地址）或 filePath（本地文件）')

      const body = {
        seqid: `dsh-${Date.now()}-${randomUUID().slice(0, 8)}`,
        image_type: fileUrl ? 0 : 1,
        return_mode: 1
      }
      if (fileUrl) {
        body.image = fileUrl
      } else {
        let buf
        try { buf = await readFile(filePath) } catch (err) {
          throw new Error(`无法读取文件：${filePath}（${err.message}）`)
        }
        if (buf.length === 0) throw new Error('文件为空')
        if (buf.length > 10 * 1024 * 1024) throw new Error('文件超过 10MB 上限')
        body.image = buf.toString('base64')
      }
      if (args.neededPages !== undefined) body.needed_pages = Math.trunc(num(args.neededPages, 0))

      const { requestId, result } = await callTeleaiOcr(cfg, body, exec.signal, apiKey)
      const words = result.data?.words_result ?? []
      const markdown = words.map((w) => w.markdown ?? '').join('\n\n')
      if (!markdown) throw new Error('teleai OCR 返回成功但没有解析内容（words_result 为空）')
      return { markdown, pages: words.length, requestId }
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const videoRefTool = {
    name: 'teleai_generate_video_reference',
    host: 'independent',
    description: [
      'Generate videos with Xing-Video2.0-Reference (参考生视频, 算法编码 8005400063) through the Tianyi AI open platform.',
      'Reference-based generation: give reference images (up to 6), videos (up to 2), or audio (up to 2) plus a prompt describing the motion/scene; the model keeps characters and objects consistent across dimensions.',
      'Submit an async task, poll the result, download the video, and save it under teleai-videos. Reference assets: publicly reachable http(s) URLs, data URIs, raw base64 strings, or local file paths (auto base64).'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['prompt'],
      properties: {
        prompt: {
          type: 'string',
          description: 'Video description in Chinese or English; describe the motion and scene for the reference subjects. Max ~10000 characters.'
        },
        referenceImageUrls: {
          type: 'array',
          items: { type: 'string' },
          description: 'Reference images, up to 6: http(s) URL, data URI, raw base64, or a local file path (auto converted to base64).'
        },
        referenceVideoUrls: {
          type: 'array',
          items: { type: 'string' },
          description: 'Reference videos, up to 2: http(s) URL or local file path (auto base64).'
        },
        referenceAudioUrls: {
          type: 'array',
          items: { type: 'string' },
          description: 'Reference audio, up to 2: http(s) URL or local file path (auto base64).'
        },
        resolution: {
          type: 'string',
          enum: VIDEO_RESOLUTIONS,
          description: 'Output resolution: 720P (default) or 480P.'
        },
        ratio: {
          type: 'string',
          enum: VIDEO_RATIOS,
          description: 'Aspect ratio hint (16:9 default); the model adapts to the reference media and returns actual dimensions.'
        },
        duration: {
          type: 'number',
          description: 'Video duration in seconds, 5~15; defaults to 5.'
        },
        watermark: {
          type: 'boolean',
          description: 'Add an explicit AI watermark; defaults to false.'
        },
        audio: {
          type: 'boolean',
          description: 'Include audio in the output video; defaults to true.'
        },
        promptExtend: {
          type: 'boolean',
          description: 'Enable LLM prompt rewriting for short prompts (default true); false keeps the prompt verbatim.'
        },
        seed: {
          type: 'integer',
          description: 'Random seed for reproducibility; -1 or omitted for a random seed.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['path', 'url', 'taskId'],
        properties: {
          path: { type: 'string', description: 'Absolute path of the saved video file.' },
          url: { type: 'string', description: 'Full signed download URL (temporary).' },
          taskId: { type: 'string' },
          duration: { type: 'number' },
          width: { type: 'integer' },
          height: { type: 'integer' }
        }
      },
      render: (_args, value) => {
        const dims = value.width && value.height ? ` ${value.width}x${value.height}` : ''
        return [{
          type: 'text',
          text: [
            `Generated video with Xing-Video2.0-Reference (task_id ${value.taskId})${value.duration ? `, ${value.duration}s` : ''}${dims}:`,
            `- ${value.path} (${value.url})`,
            '', 'Video file is saved locally; present it to the user with its path.'
          ].join('\n')
        }]
      }
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Generate reference video with Xing-Video2.0-Reference',
      kind: 'other',
      rawInput: {
        prompt: args.prompt,
        references: (args.referenceImageUrls?.length ?? 0) + (args.referenceVideoUrls?.length ?? 0) + (args.referenceAudioUrls?.length ?? 0),
        resolution: args.resolution ?? '720P',
        duration: args.duration ?? 5
      }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_generate_video_reference', args, ["prompt"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const prompt = str(args.prompt, '')
      if (!prompt) throw new Error('prompt must be a non-empty string')
      const images = (Array.isArray(args.referenceImageUrls) ? args.referenceImageUrls : []).filter((u) => str(u, '')).slice(0, 6)
      const videos = (Array.isArray(args.referenceVideoUrls) ? args.referenceVideoUrls : []).filter((u) => str(u, '')).slice(0, 2)
      const audios = (Array.isArray(args.referenceAudioUrls) ? args.referenceAudioUrls : []).filter((u) => str(u, '')).slice(0, 2)
      if (images.length + videos.length + audios.length === 0) throw new Error('至少提供一个参考素材（referenceImageUrls / referenceVideoUrls / referenceAudioUrls）')
      if (images.length + videos.length + audios.length > 8) throw new Error('参考素材总数最多 8 个（图像 ≤6、视频 ≤2、音频 ≤2）')
      const media = [
        ...(await Promise.all(images.map((u) => toMediaPayload(u)))).map((url) => ({ type: 'reference_image', url })),
        ...(await Promise.all(videos.map((u) => toMediaPayload(u)))).map((url) => ({ type: 'reference_video', url })),
        ...(await Promise.all(audios.map((u) => toMediaPayload(u)))).map((url) => ({ type: 'reference_audio', url }))
      ]
      const resolution = str(args.resolution, cfg.videoResolution)
      if (!VIDEO_RESOLUTIONS.includes(resolution)) throw new Error(`resolution 仅支持 ${VIDEO_RESOLUTIONS.join(' / ')}`)
      const duration = num(args.duration, cfg.videoDuration)
      if (duration < 5 || duration > 15) throw new Error('duration 仅支持 5~15 秒')
      const parameters = {
        resolution,
        duration,
        watermark: bool(args.watermark, cfg.videoWatermark),
        audio: bool(args.audio, cfg.videoAudio),
        prompt_extend: args.promptExtend === undefined ? true : bool(args.promptExtend, true)
      }
      // seed：API 要求 ≥0，未传时省略（不要发 -1，会被拒）
      if (args.seed !== undefined) parameters.seed = Math.trunc(num(args.seed, -1))
      if (args.ratio) parameters.ratio = str(args.ratio, cfg.videoRatio)

      const body = { model: VIDEO_REF_MODEL, input: { prompt, media }, parameters, return_mode: 1 }
      const { taskId, result } = await callTeleaiVideo(cfg, body, exec.signal, apiKey, VIDEO_REF_SUBMIT_PATH)
      const output = result?.output ?? {}
      const videoPath = output.video_url
      if (!videoPath) throw new Error('teleai 返回成功但没有 video_url')
      const url = videoPath.startsWith('http') ? videoPath : `${FILE_PREFIX}/${videoPath}`
      const dir = cfg.videoOutputDir || join(process.cwd(), 'teleai-videos')
      await mkdir(dir, { recursive: true })
      const file = join(dir, `dsh-ref-${taskId}.${extensionFromPath(videoPath, 'mp4')}`)
      const buf = await downloadSigned(url, exec.signal, apiKey)
      await writeFile(file, buf)
      return pickDefined({ path: file, url, taskId, duration: output.duration ?? parameters.duration, width: output.width, height: output.height })
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const ocrKieTool = {
    name: 'teleai_ocr_kie',
    host: 'independent',
    description: [
      'Extract structured fields from documents with TeleOCR-KIE (关键信息抽取, 算法编码 8000400029) through the Tianyi AI open platform.',
      'Give a JSON Schema describing the fields to extract (V1.0 supports string fields only), plus a document (public URL or local file); the API returns only those fields instead of full Markdown. Ideal for invoices, certificates, tickets, and forms.',
      'Supports PDF and images; local files are base64-encoded automatically (≤10MB).'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['schema', 'fileUrl'],
      properties: {
        schema: {
          type: 'object',
          description: 'JSON Schema of fields to extract, e.g. {"type":"object","properties":{"姓名":{"type":"string"},"编号":{"type":"string"}}}. Only string fields are supported in V1.0.'
        },
        fileUrl: {
          type: 'string',
          description: 'Public document/image URL (jpg/png/bmp/webp/pdf).'
        },
        filePath: {
          type: 'string',
          description: 'Local file path instead of fileUrl (auto base64, ≤10MB).'
        },
        htmlEscape: {
          type: 'boolean',
          description: 'HTML-escape recognized values; defaults to true.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['fields'],
        properties: {
          fields: {
            type: 'object',
            description: 'Extracted field values keyed by schema field name.'
          },
          raw: { type: 'string', description: 'Raw API response for debugging.' }
        }
      },
      render: (_args, value) => [{
        type: 'text',
        text: [`Extracted fields:`, JSON.stringify(value.fields, null, 2), '', 'Raw API response is in value.raw.'].join('\n')
      }]
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Extract structured fields with TeleOCR-KIE',
      kind: 'other',
      rawInput: { source: args.fileUrl ? 'url' : 'local', fields: Object.keys(args.schema?.properties ?? {}) }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_ocr_kie', args, ["schema"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const schema = args.schema && typeof args.schema === 'object' ? args.schema : null
      if (!schema || schema.type !== 'object' || !schema.properties || Object.keys(schema.properties).length === 0) {
        throw new Error('schema 必须是 {"type":"object","properties":{...}} 且至少定义一个字段')
      }
      const fileUrl = str(args.fileUrl, '')
      const filePath = str(args.filePath, '')
      if (!fileUrl && !filePath) throw new Error('需要提供 fileUrl（公网地址）或 filePath（本地文件）')
      const body = {
        seqid: `dsh-${Date.now()}-${randomUUID().slice(0, 8)}`,
        image_type: fileUrl ? 0 : 1,
        html_escape: args.htmlEscape === undefined ? true : bool(args.htmlEscape, true),
        schema
      }
      if (fileUrl) body.image = fileUrl
      else {
        let buf
        try { buf = await readFile(filePath) } catch (err) {
          throw new Error(`无法读取文件：${filePath}（${err.message}）`)
        }
        if (buf.length === 0) throw new Error('文件为空')
        if (buf.length > 10 * 1024 * 1024) throw new Error('文件超过 10MB 上限')
        body.image = buf.toString('base64')
      }
      const data = await callTeleaiKie(cfg, body, exec.signal, apiKey)
      const fields = parseKieFields(data)
      return { fields, raw: JSON.stringify(data).slice(0, 4000) }
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const speechStreamTool = {
    name: 'teleai_speech_synthesize_stream',
    host: 'independent',
    description: [
      'Synthesize speech with Xing-Audio4.0 (新一代语音大模型, 算法编码 8005200078) through the Tianyi AI open platform.',
      "WebSocket real-time synthesis with dialect voices (Shenyang, Guangzhou/Cantonese, Shanghai, Zhengzhou, Changsha, Xi'an, HK Cantonese...), emotion control (style.emotion), scene background audio (style.bg_scene), and oral naturalness (style.oral_level).",
      'Short text (≤500 chars) via request-oneshot; longer text streams over one connection. Audio is saved under teleai-audio. PCM is raw 16-bit mono; MP3 is directly playable.'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['text'],
      properties: {
        text: {
          type: 'string',
          description: 'Text to synthesize (UTF-8). Longer text streams over one connection.'
        },
        voice: {
          type: 'string',
          description: 'Voice. Mandarin: yixiaoling etc. Dialect voices: shenyangnv (沈阳), guangzhounv (粤语广州), shanghainv (上海), chengdunv (成都), zhengzhounv (郑州), changshanv (长沙), xiannv (西安), joyce/lucas (香港粤语), or English-only sarah/morgan/molly/clara/elena/helen.'
        },
        emotion: {
          type: 'string',
          description: 'Emotion for the synthesis, e.g. happy, sad, angry, neutral; omit for the voice default.'
        },
        bgScene: {
          type: 'string',
          description: 'Scene background sound name (e.g. rain, cafe, street); omit for no background audio.'
        },
        bgVolume: {
          type: 'number',
          description: 'Background audio volume 0~100; defaults to 50 when bgScene is set.'
        },
        oralLevel: {
          type: 'string',
          description: 'Oral naturalness level, e.g. low / medium / high; omit for default.'
        },
        format: {
          type: 'string',
          enum: ['pcm', 'mp3'],
          description: 'Audio encoding: pcm (raw 16-bit mono) or mp3 (directly playable, default).'
        },
        sampleRate: {
          type: 'integer',
          enum: [8000, 16000, 22050, 24000],
          description: 'Sample rate: 8000 / 16000 / 22050 / 24000 Hz; defaults to 24000.'
        },
        volume: {
          type: 'number',
          description: 'Voice volume 0~100; defaults to 50.'
        },
        speed: {
          type: 'number',
          description: 'Speech rate multiplier 0.5~2.0; defaults to 1.0.'
        },
        pitch: {
          type: 'number',
          description: 'Pitch in semitones -12~12 (positive raises, negative lowers); defaults to 0.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['path', 'chars'],
        properties: {
          path: { type: 'string', description: 'Absolute path of the saved audio file.' },
          chars: { type: 'integer', description: 'Number of characters synthesized.' },
          durationMs: { type: 'integer', description: 'Audio duration in milliseconds.' },
          format: { type: 'string' },
          voice: { type: 'string' }
        }
      },
      render: (_args, value) => [{
        type: 'text',
        text: [
          `Synthesized ${value.chars} characters via Xing-Audio4.0 (${value.voice}) to ${value.path} (${value.format}, ~${Math.round(value.durationMs / 1000)}s):`,
          '', 'Audio file is saved locally; present it to the user with its path.'
        ].join('\n')
      }]
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Synthesize dialect/emotional speech with Xing-Audio4.0',
      kind: 'other',
      rawInput: { text: args.text, voice: args.voice ?? 'default', emotion: args.emotion ?? 'none' }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_speech_synthesize_stream', args, ["text"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const text = str(args.text, '')
      if (!text) throw new Error('text must be a non-empty string')
      const voice = str(args.voice, 'yixiaoling')
      const format = str(args.format, 'mp3')
      const sampleRate = num(args.sampleRate, 24000)
      const volume = Math.max(0, Math.min(100, num(args.volume, 50)))
      const speed = Math.max(0.5, Math.min(2, num(args.speed, 1)))
      const pitch = Math.max(-12, Math.min(12, num(args.pitch, 0)))
      const style = {}
      if (str(args.emotion, '')) style.emotion = str(args.emotion, '')
      if (str(args.bgScene, '')) { style.bg_scene = str(args.bgScene, ''); style.bg_volume = Math.max(0, Math.min(100, num(args.bgVolume, 50))) }
      if (str(args.oralLevel, '')) style.oral_level = str(args.oralLevel, '')

      const segments = chunkText(text, 500)
      const buffers = []
      let totalMs = 0
      let totalChars = 0
      for (let i = 0; i < segments.length; i++) {
        const body = {
          req_id: `dsh-a4-${Date.now()}-${randomUUID().slice(0, 8)}-${i}`,
          text: segments[i],
          voice,
          audio: { format: format.toUpperCase(), sample_rate: sampleRate },
          speech: { speed, volume, pitch },
          ...(Object.keys(style).length > 0 ? { style } : {})
        }
        const { audio, durationMs, chars } = await callTeleaiAudio4(cfg, body, exec.signal, apiKey)
        buffers.push(audio)
        totalMs += durationMs ?? 0
        totalChars += chars ?? segments[i].length
        if (i < segments.length - 1 && exec.signal?.aborted) throw new Error('teleai Audio4.0 语音合成被取消')
      }
      const dir = cfg.speechOutputDir || join(process.cwd(), 'teleai-audio')
      await mkdir(dir, { recursive: true })
      const id = `dsh-a4-${Date.now()}-${randomUUID().slice(0, 8)}`
      const file = join(dir, `${id}.${format === 'pcm' ? 'pcm' : 'mp3'}`)
      await writeFile(file, Buffer.concat(buffers))
      return { path: file, chars: totalChars, durationMs: totalMs, format, voice }
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const voiceCloneTool = {
    name: 'teleai_voice_clone',
    host: 'independent',
    description: [
      'Synthesize speech with a cloned voice (声音复刻-音频合成, 算法编码 8000200007) through the Tianyi AI open platform.',
      'Requires a speaker_id obtained from voice registration in the Tianyi AI console (声音复刻-音色注册); the plugin only performs synthesis with an existing registered voice.',
      'WebSocket synthesis, PCM output, 500 characters per request (auto-split and concatenated). Audio is saved under teleai-audio.'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['text', 'speakerId'],
      properties: {
        text: {
          type: 'string',
          description: 'Text to synthesize (UTF-8). Longer text is split into ≤500-character segments.'
        },
        speakerId: {
          type: 'string',
          description: 'Registered voice ID from the Tianyi AI console voice-clone registration (声音复刻-音色注册).'
        },
        format: {
          type: 'string',
          enum: ['pcm'],
          description: 'Audio encoding: pcm only (raw 16-bit mono).'
        },
        sampleRate: {
          type: 'integer',
          enum: [8000, 16000, 22050],
          description: 'Sample rate: 8000 / 16000 / 22050 Hz; defaults to 22050.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['path', 'chars'],
        properties: {
          path: { type: 'string', description: 'Absolute path of the saved audio file.' },
          chars: { type: 'integer', description: 'Number of characters synthesized.' },
          durationMs: { type: 'integer', description: 'Approximate audio duration in milliseconds.' },
          format: { type: 'string' },
          speakerId: { type: 'string' }
        }
      },
      render: (_args, value) => [{
        type: 'text',
        text: [
          `Synthesized ${value.chars} characters with cloned voice ${value.speakerId} to ${value.path} (${value.format}, ~${Math.round(value.durationMs / 1000)}s):`,
          '', 'Audio file is saved locally; present it to the user with its path.'
        ].join('\n')
      }]
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Synthesize with cloned voice',
      kind: 'other',
      rawInput: { text: args.text, speakerId: args.speakerId }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_voice_clone', args, ["text","speakerId"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const text = str(args.text, '')
      if (!text) throw new Error('text must be a non-empty string')
      const speakerId = str(args.speakerId, '')
      if (!speakerId) throw new Error('speakerId 必须非空（在控制台完成声音复刻-音色注册后获得）')
      const sampleRate = num(args.sampleRate, 22050)
      const segments = chunkText(text, 500)
      const buffers = []
      let totalMs = 0
      for (let i = 0; i < segments.length; i++) {
        const body = {
          req_id: `dsh-clone-${Date.now()}-${randomUUID().slice(0, 8)}-${i}`,
          speaker_id: speakerId,
          text: segments[i],
          format: 'PCM',
          sampling_rate: sampleRate
        }
        const { audio, durationMs } = await callTeleaiSpeech(cfg, body, exec.signal, apiKey, CLONE_WS_URL)
        if (!audio) throw new Error('teleai 声音复刻返回空音频')
        buffers.push(Buffer.from(audio, 'base64'))
        totalMs += durationMs ?? 0
        if (i < segments.length - 1 && exec.signal?.aborted) throw new Error('teleai 声音复刻被取消')
      }
      const dir = cfg.speechOutputDir || join(process.cwd(), 'teleai-audio')
      await mkdir(dir, { recursive: true })
      const id = `dsh-clone-${Date.now()}-${randomUUID().slice(0, 8)}`
      const file = join(dir, `${id}.pcm`)
      await writeFile(file, Buffer.concat(buffers))
      return { path: file, chars: text.length, durationMs: totalMs, format: 'pcm', speakerId }
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const asrStreamTool = {
    name: 'teleai_speech_recognize_stream',
    host: 'independent',
    description: [
      'Recognize speech with Xing-Audio4.0-ASR-Streaming (新一代流式语音识别, 算法编码 8005200076) through the Tianyi AI open platform.',
      'WebSocket streaming recognition of a local PCM/WAV file (16kHz mono 16-bit): config, stream audio chunks, collect partial and final results. Supports smart polishing (smart_level 0~2) and dialect translation (enable_dialect_trans).',
      'Use it for transcribing local audio with the new-generation model; returns full text plus refined/smart-polished variants when enabled. 15 hours free quota.'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['audioPath'],
      properties: {
        audioPath: {
          type: 'string',
          description: 'Local audio file path: pcm (raw 16-bit mono 16kHz) or wav (header auto-stripped).'
        },
        smartLevel: {
          type: 'integer',
          enum: [0, 1, 2],
          description: 'Smart polishing strength: 0 conservative (closest to verbatim), 1 light polish (default), 2 structured rewriting.'
        },
        enableDialectTrans: {
          type: 'boolean',
          description: 'Translate dialect speech to standard Mandarin during polishing (e.g. Cantonese "我今日唔见咗个银包" -> "我今天丢了钱包"); default false.'
        },
        enableSd: {
          type: 'boolean',
          description: 'Enable speaker separation (single-channel audio only); default false.'
        },
        hotwords: {
          type: 'array',
          items: { type: 'string' },
          description: 'Hotword list to boost recognition of specific terms.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['text'],
        properties: {
          text: { type: 'string', description: 'Full recognized text.' },
          refinedText: { type: 'string', description: 'Refined final text of speech segments.' },
          smartText: { type: 'string', description: 'Paragraph-level smart-polished text (smart_level >= 1).' }
        }
      },
      render: (_args, value) => [{
        type: 'text',
        text: [`Recognized ${value.text.length} characters:`, value.text, '', 'Refined/smart variants are in value.refinedText / value.smartText.'].join('\n')
      }]
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Recognize speech with Xing-Audio4.0 streaming ASR',
      kind: 'other',
      rawInput: { source: 'local', smartLevel: args.smartLevel ?? 1 }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_speech_recognize_stream', args, ["audioPath"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const audioPath = str(args.audioPath, '')
      if (!audioPath) throw new Error('audioPath must be a non-empty string')
      let buf
      try { buf = await readFile(audioPath) } catch (err) {
        throw new Error(`无法读取文件：${audioPath}（${err.message}）`)
      }
      if (buf.length === 0) throw new Error('音频文件为空')
      // WAV：跳过 44 字节标准头，取 PCM 数据；其余按裸 PCM 处理
      if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WAVE') {
        const dataTag = buf.indexOf(Buffer.from([0x64, 0x61, 0x74, 0x61]), 12) // 'data'
        if (dataTag > 0 && buf[dataTag + 4] !== undefined) buf = buf.slice(dataTag + 8)
      }
      const CHUNK = 3200 // 100ms @16kHz
      const chunks = []
      for (let i = 0; i < buf.length; i += CHUNK) chunks.push(Buffer.from(buf.slice(i, i + CHUNK)))

      const option = {}
      if (args.smartLevel !== undefined) option.smart_level = Math.trunc(num(args.smartLevel, 1))
      if (args.enableDialectTrans) option.enable_dialect_trans = true
      if (args.enableSd) option.enable_sd = true
      if (Array.isArray(args.hotwords) && args.hotwords.length > 0) option.hotwords = args.hotwords.filter((w) => typeof w === 'string' && w)

      const config = {
        req_id: `dsh-asr40-${Date.now()}-${randomUUID().slice(0, 8)}`,
        audio: { format: 'pcm', sample_rate: 16000, num_channels: 1, bit_depth: 16 },
        ...(Object.keys(option).length > 0 ? { option } : {})
      }
      const { text, refinedText, smartText } = await callTeleaiAsr40Stream(cfg, config, chunks, exec.signal, apiKey)
      if (!text) throw new Error('teleai 流式 ASR 未返回识别文本')
      return { text, refinedText: refinedText ?? '', smartText: smartText ?? '' }
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  const asr40Tool = {
    name: 'teleai_speech_recognize_audio40',
    host: 'independent',
    description: [
      'Recognize long audio with Xing-Audio4.0-ASR (新一代语音识别, 算法编码 8005200075) through the Tianyi AI open platform.',
      'HTTP async file transcription: submit a public audio URL, poll the result. Supports speaker separation (enable_sd), dialect translation (enable_dialect_trans), and smart polishing (smart_level 0~2).',
      'audio must be a publicly reachable URL (the API cannot read local files). 15 hours free quota; 0.8 CNY/hour after.'
    ].join(' '),
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['fileUrl'],
      properties: {
        fileUrl: {
          type: 'string',
          description: 'Public audio URL (http/https; mp3/wav/pcm/ogg etc.).'
        },
        smartLevel: {
          type: 'integer',
          enum: [0, 1, 2],
          description: 'Smart polishing strength: 0 conservative, 1 light polish (default), 2 structured rewriting.'
        },
        enableDialectTrans: {
          type: 'boolean',
          description: 'Translate dialect speech to standard Mandarin during polishing; default false.'
        },
        enableSd: {
          type: 'boolean',
          description: 'Enable speaker separation; default false.'
        },
        hotwords: {
          type: 'array',
          items: { type: 'string' },
          description: 'Hotword list to boost recognition of specific terms.'
        }
      }
    },
    output: {
      schema: {
        type: 'object',
        additionalProperties: true,
        required: ['text', 'requestId'],
        properties: {
          text: { type: 'string', description: 'Full recognized text.' },
          requestId: { type: 'string' },
          raw: { type: 'string', description: 'Raw API response for debugging.' }
        }
      },
      render: (_args, value) => [{
        type: 'text',
        text: [`Recognized ${value.text.length} characters:`, value.text, '', 'Raw API response is in value.raw.'].join('\n')
      }]
    },
    presentCall: (args) => ({
      card: 'generic',
      title: 'Recognize long audio with Xing-Audio4.0-ASR',
      kind: 'other',
      rawInput: { source: 'url', smartLevel: args.smartLevel ?? 1 }
    }),
    execute: async (args, exec) => {
      if (cfg.dryRun) return dryRunValidate('teleai_speech_recognize_audio40', args, ["fileUrl"])
      try {
      const apiKey = await resolveApiKey(ctx, cfg)
      const fileUrl = str(args.fileUrl, '')
      if (!fileUrl) throw new Error('fileUrl 必须为公网可访问的音频地址（该接口不支持本地文件）')
      const option = {}
      if (args.smartLevel !== undefined) option.smart_level = Math.trunc(num(args.smartLevel, 1))
      if (args.enableDialectTrans) option.enable_dialect_trans = true
      if (args.enableSd) option.enable_sd = true
      if (Array.isArray(args.hotwords) && args.hotwords.length > 0) option.hotwords = args.hotwords.filter((w) => typeof w === 'string' && w)
      const body = {
        req_id: `dsh-asr40-${Date.now()}-${randomUUID().slice(0, 8)}`,
        return_mode: 1,
        audio: { file_link: fileUrl },
        ...(Object.keys(option).length > 0 ? { option } : {})
      }
      const { requestId, result } = await callTeleaiAsr40(cfg, body, exec.signal, apiKey)
      const text = extractAsrText(result)
      if (!text) throw new Error('teleai Audio4.0-ASR 返回成功但没有识别文本（响应结构可能变化，见 value.raw）')
      return { text, requestId, raw: JSON.stringify(result).slice(0, 4000) }
      } catch (err) { throw new Error(classifyError(err.message ?? String(err))) }
    }
  }

  ctx.tools.register(imageTool)
  ctx.tools.register(videoTool)
  ctx.tools.register(videoRefTool)
  ctx.tools.register(ocrKieTool)
  ctx.tools.register(speechTool)
  ctx.tools.register(asrTool)
  ctx.tools.register(asrStreamTool)
  ctx.tools.register(asr40Tool)
  ctx.tools.register(ocrTool)
  ctx.tools.register(speechStreamTool)
  ctx.tools.register(voiceCloneTool)
}
