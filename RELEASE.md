# 发版流程（双渠道同步）

改完插件代码后，**一次命令同步两个平台**：

```powershell
cd D:\DSH\teleai-image-plugin
.\publish.ps1
```

脚本自动完成：

1. 读 `package.json` 版本，生成 npm 渠道索引 `index-npm.json`
2. `npm publish` 发布到 registry.npmjs.org
3. git 提交源码、打 tag `v<版本>`、推送
4. 取 HEAD commit，生成 git 渠道索引 `index.json`（锁定 commit）
5. 推送两份索引

## 发版纪律

- **改功能必须 bump `package.json` 的 version**（两渠道版本号一致，semver 精确版本）
- 两个市场索引由脚本生成，**不要手改**——手改会在下次发版被覆盖
- npm 包公开不可撤回；源码中不得出现密钥、appId、绝对本机路径
- 若 git remote 未配置，先在 `publish.ps1` 顶部配置区填 `$RepoGitUrl` 与 `$IndexHost`

## 日常开发（不发版）

本地目录链接安装（profile patch 里的 `source: link:D:\DSH\teleai-image-plugin`）改代码即时生效，无需发版。只有正式改动才跑 publish.ps1。
