// 更新市场索引：替换版本条目（commit 锁定为当前 HEAD）
import { readFileSync, writeFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

const idx = JSON.parse(readFileSync('index.json', 'utf8'))
const head = execSync('git rev-parse HEAD').toString().trim()
const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const stamp = Math.floor(Date.now() / 1000)

idx.plugins[0].versions = [{
  version,
  publishTimestamp: stamp,
  engines: { dsh: '^0.3.0-rc.4' },
  source: { type: 'git', url: 'https://github.com/likepythontoo/dsh-teleai-multimodal.git', commit: head },
  commit: head
}]

writeFileSync('index.json', JSON.stringify(idx, null, 2) + '\n', 'utf8')
console.log(`index.json updated: version=${version} commit=${head.slice(0, 8)}`)
