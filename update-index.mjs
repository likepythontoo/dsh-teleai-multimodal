// 更新市场索引：追加 1.4.1 版本条目（commit 锁定）
import { readFileSync, writeFileSync } from 'node:fs'

const idx = JSON.parse(readFileSync('index.json', 'utf8'))
const head = '5990925410a0ca3565dc9d6569fb81224e8479a1'
const stamp = Math.floor(Date.now() / 1000)

idx.plugins[0].versions.unshift({
  version: '1.4.1',
  publishTimestamp: stamp,
  engines: { dsh: '^0.3.0-rc.4' },
  source: { type: 'git', url: 'https://github.com/likepythontoo/dsh-teleai-multimodal.git', commit: head },
  commit: head
})

writeFileSync('index.json', JSON.stringify(idx, null, 2) + '\n', 'utf8')
console.log('index.json updated: versions =', idx.plugins[0].versions.map((v) => v.version).join(', '))
