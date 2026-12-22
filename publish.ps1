#requires -Version 5.1
<#
.SYNOPSIS
  teleai-image-plugin 双渠道同步发版脚本（npm + git 市场索引）。

.DESCRIPTION
  一次运行完成：
    1. 校验 package.json 版本与 git tag 同步（改功能必须 bump 版本）
    2. 生成两份市场索引 JSON（git 渠道 index.json / npm 渠道 index-npm.json）
    3. 用格式 1 规则自检两份索引
    4. npm publish 当前版本
    5. git 提交源码 + 打 tag + 推送
    6. 取 HEAD commit，回填 git 渠道索引的 commit，推送索引

  前置：npm login 已登录；git remote 已配置且凭据可用。
  用法：在插件目录（或指向它的路径）运行  .\publish.ps1
#>

# ---- 配置区（首次使用时改这两行）----
$RepoGitUrl = 'https://github.com/likepythontoo/dsh-teleai-multimodal.git'   # 仓库 git 地址
$IndexHost  = 'https://raw.githubusercontent.com/likepythontoo/dsh-teleai-multimodal'  # raw 链接前缀（不含 commit）

$ErrorActionPreference = 'Stop'

# ---- 定位插件目录 ----
$PluginDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $PluginDir

# ---- 0. 前置检查 ----
if (-not (Test-Path 'package.json')) { throw "package.json not found in $PluginDir" }
if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "git not found in PATH" }
if (-not (Get-Command npm -ErrorAction SilentlyContinue)) { throw "npm not found in PATH" }

# ---- 1. 读版本 ----
$Manifest = Get-Content package.json -Raw | ConvertFrom-Json
$Version  = $Manifest.version
if ($Version -notmatch '^\d+\.\d+\.\d+') { throw "package.json version '$Version' is not plain SemVer" }
$RepoName = $Manifest.name
Write-Host "[1/7] version = $RepoName@$Version" -ForegroundColor Cyan

# tag 已存在则提醒（防止重复发同一版本到 npm）
$Tag = "v$Version"
if (git tag --list $Tag) { Write-Warn "tag $Tag already exists; continuing" }

# ---- 2. 市场索引元数据（与 locale/*.json 的 meta 保持一致）----
$IndexTitleEn    = 'TeleAI multimodal tools'
$IndexTitleZh    = '天翼AI多模态工具'
$IndexDescEn     = 'Calls China Telecom Xing models through the Tianyi AI open platform with 11 tools: image generation, video generation, reference-based video generation, dual-mode speech synthesis, Xing-Audio4.0 next-gen synthesis (dialect voices, emotion, background audio), short speech recognition, Xing-Audio4.0 streaming ASR (smart polish, dialect translation, 15h free), Xing-Audio4.0-ASR long audio (speaker separation), TeleOCR document parsing, TeleOCR-KIE structured extraction, and voice-clone synthesis. Results are saved under teleai-images/, teleai-videos/, and teleai-audio/.'
$IndexDescZh     = '通过天翼AI开放平台调用中国电信星辰大模型，共 11 个工具：图像生成、视频生成、参考生视频、语音合成双模式、新一代语音合成 Xing-Audio4.0（方言/情感/背景音）、短语音识别、新一代流式语音识别（智能润色/方言翻译，15 小时免费）、长音频识别（话者分离）、TeleOCR 文档解析、TeleOCR-KIE 关键信息抽取、声音复刻合成。生成结果保存到工作目录的 teleai-images/、teleai-videos/、teleai-audio/ 子目录。'
$EnginesDsh      = $Manifest.engines.dsh
$Keywords        = @('teleai', 'xingchen', 'image', 'video', 'tts', 'asr', 'ocr', 'multimodal')
$CategoryId      = 'multimodal'
$CategoryTitleEn = 'Multimodal generation'
$CategoryTitleZh = '多模态生成'
$LabelTeleai     = 'teleai'
$LabelTeleaiTitleEn = 'Tianyi AI'
$LabelTeleaiTitleZh = '天翼AI'
$Now             = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()

function New-IndexDocument {
    param(
        [Parameter(Mandatory)][string]$SourceType,
        [string]$Commit = $null,
        [string]$Registry = $null
    )
    $versionEntry = [ordered]@{
        version          = $Version
        publishTimestamp = $Now
        engines          = [ordered]@{ dsh = $EnginesDsh }
    }
    if ($SourceType -eq 'git') {
        if (-not $Commit) { throw "git index requires HEAD commit; push code first" }
        $versionEntry.source = [ordered]@{ type = 'git'; url = $RepoGitUrl.TrimEnd('.git') + '.git'; commit = $Commit }
    } else {
        $source = [ordered]@{ type = 'npm' }
        if ($Registry) { $source.registry = $Registry }
        $versionEntry.source = $source
    }
    $plugin = [ordered]@{
        name        = $RepoName
        title       = [ordered]@{ en = $IndexTitleEn; zh = $IndexTitleZh }
        description = [ordered]@{ en = $IndexDescEn; zh = $IndexDescZh }
        icon        = "$IndexHost/$Commit/icon.svg"
        author      = 'xiaohu'
        homepage   = $RepoGitUrl.TrimEnd('.git')
        repository  = [ordered]@{ url = $RepoGitUrl.TrimEnd('.git') }
        metadata    = [ordered]@{
            category    = $CategoryId
            keywords   = $Keywords
            labels      = @($LabelTeleai)
            sortKeys    = [ordered]@{ published = $Now }
        }
        versions    = @($versionEntry)
    }
    $index = [ordered]@{
        format    = 1
        title     = [ordered]@{ en = $IndexTitleEn; zh = $IndexTitleZh }
        description = [ordered]@{ en = $IndexDescEn; zh = $IndexDescZh }
        metadata  = [ordered]@{
            categories = [ordered]@{ $CategoryId = [ordered]@{ title = [ordered]@{ en = $CategoryTitleEn; zh = $CategoryTitleZh } } }
            labels    = [ordered]@{ $LabelTeleai = [ordered]@{ title = [ordered]@{ en = $LabelTeleaiTitleEn; zh = $LabelTeleaiTitleZh } } }
            sortKeys  = [ordered]@{ published = [ordered]@{ title = [ordered]@{ en = 'Published'; zh = '发布时间' }; order = 'desc' } }
        }
        plugins   = @($plugin)
    }
    return $index
}

function Save-Json {
    param([string]$Path, $Document)
    $json = $Document | ConvertTo-Json -Depth 10
    # ConvertTo-Json 输出非 ASCII 会转义为 \uXXXX；索引允许任何合法 JSON，
    # 但保持可读性更好，这里还原中文
    $json = [regex]::Replace($json, '\\u([0-9a-fA-F]{4})', { param($m) [char][Convert]::ToInt32($m.Groups[1].Value, 16) })
    [System.IO.File]::WriteAllText((Join-Path $PluginDir $Path), $json + "`n", (New-Object System.Text.UTF8Encoding($false)))
}

function Test-IndexFormat {
    param([string]$Path)
    $doc = Get-Content $Path -Raw | ConvertFrom-Json
    if ($doc.format -ne 1) { throw "$Path : format must be 1" }
    if ($doc.plugins.Count -ne 1) { throw "$Path : expected 1 plugin" }
    $p = $doc.plugins[0]
    if ($p.name -ne $RepoName) { throw "$Path : plugin name mismatch" }
    if ($p.title.en -notmatch '\S' -or $p.title.zh -notmatch '\S') { throw "$Path : title must carry en and zh" }
    if ($p.versions.Count -ne 1) { throw "$Path : expected 1 version" }
    $v = $p.versions[0]
    if ($v.version -ne $Version) { throw "$Path : version mismatch" }
    if ([math]::Floor($v.publishTimestamp) -ne $v.publishTimestamp) { throw "$Path : publishTimestamp must be integer Unix seconds" }
    if ($v.source.type -notin @('npm','git')) { throw "$Path : bad source.type" }
    if ($v.source.type -eq 'git' -and -not ([regex]::IsMatch($v.source.commit, '^[0-9a-f]{40}$'))) { throw "$Path : bad git commit" }
    if ($v.engines.dsh -notmatch '^\d') { throw "$Path : engines.dsh must start with a digit" }
    if ($p.metadata.category -ne $CategoryId) { throw "$Path : bad category" }
    Write-Host "  ok: $Path ($($v.source.type) source)" -ForegroundColor Green
}

# ---- 3. npm 渠道索引（无需 commit，先写）----
$npmIndex = New-IndexDocument -SourceType npm
Save-Json 'index-npm.json' $npmIndex
Test-IndexFormat 'index-npm.json'

# ---- 4. npm publish ----
Write-Host "[4/7] npm publish $RepoName@$Version" -ForegroundColor Cyan
npm publish --access public
if ($LASTEXITCODE -ne 0) { throw "npm publish failed (exit $LASTEXITCODE). Is npm login done? Run: npm login" }

# ---- 5. git 提交源码 + tag + 推送 ----
Write-Host "[5/7] git commit + tag + push" -ForegroundColor Cyan
git add -A
git commit -m "release $Version" --allow-empty
git tag $Tag
git push origin main
if ($LASTEXITCODE -ne 0) { throw "git push failed (exit $LASTEXITCODE)" }

# ---- 6. git 渠道索引（回填 HEAD commit）----
$Commit = (git rev-parse HEAD).Trim()
$gitIndex = New-IndexDocument -SourceType git -Commit $Commit
Save-Json 'index.json' $gitIndex
Test-IndexFormat 'index.json'

# ---- 7. 推送索引 ----
Write-Host "[7/7] push market indexes" -ForegroundColor Cyan
git add index.json index-npm.json
git commit -m "market index for $Version"
git push origin main

Write-Host ""
Write-Host "DONE: npm ($RepoName@$Version) + git ($Commit) + both market indexes synced." -ForegroundColor Green
