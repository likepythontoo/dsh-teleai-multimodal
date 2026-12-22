# 贡献指南

欢迎提交 issue 和 PR。**一切代码由 AI 生成**——你可以让 AI 帮你修，也可以手写。

## 报 Bug

打开 [GitHub Issues](https://github.com/likepythontoo/dsh-teleai-multimodal/issues/new/choose)，选 bug 模板，填三样：

1. **工具名**（如 `teleai_speech_synthesize_stream`）
2. **报错原文**（服务端返回的 code + message，或 DSH 的错误文本）
3. **控制台开通状态**（对应算法是否已开通？产品名是什么？）

先翻翻 [README 的排错指南](README.md#排错指南-️)——大部分错误都有现成解法。

## 发版流程

```powershell
cd D:\DSH\teleai-image-plugin
# 1. 改代码 + bump package.json 版本（semver）
# 2. 跑发版脚本
.\publish.ps1
```

脚本自动完成：git 提交打 tag → 推送 → 生成市场索引（锁定 commit）→ 推送索引。

## 协议考古

想看每个端点到底长什么样？翻 [docs/API.md](docs/API.md)——11 个工具的端点、协议、算法编码、关键坑全在里面。

## 免责

- 本仓库是**个人学习项目**，代码全部由 AI（DeepSeek Harness Web Coding）生成
- 仅利用平台公开的免费额度，不绕过任何计费机制
- "天翼AI"、"星辰"、"TeleAI"、"Xing" 等名称与商标归原所有者所有
- 使用者需自行遵守天翼AI开放平台的服务协议
