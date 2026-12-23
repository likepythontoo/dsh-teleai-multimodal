/**
 * 核心副本一致性检查：核心 index.js（DSH 插件）同时被 teleai-mcp/ 和
 * workbuddy-connector/ 复制使用，发版改核心后必须同步，否则三个渠道漂移。
 * CI 已挂此检查；本地也可手动跑：node scripts/sync-check.mjs
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const sha = (p) => createHash('sha256').update(readFileSync(join(root, p))).digest('hex').slice(0, 12)

let failed = false
function checkGroup(label, copies) {
  const hashes = copies.map((c) => ({ c, h: sha(c) }))
  if (new Set(hashes.map((x) => x.h)).size === 1) {
    console.log(`PASS  ${label}：${hashes[0].h}（${copies.length} 份副本一致）`)
  } else {
    failed = true
    console.log(`FAIL  ${label} 副本漂移：`)
    for (const x of hashes) console.log(`       ${x.h}  ${x.c}`)
    console.log(`       同步：把根目录 ${copies[0]} 复制到其余副本路径`)
  }
}

checkGroup('核心 index.js', ['index.js', 'teleai-mcp/index.js', 'workbuddy-connector/index.js'])
checkGroup('MCP server.js', ['teleai-mcp/server.js', 'workbuddy-connector/server.js'])

process.exit(failed ? 1 : 0)
