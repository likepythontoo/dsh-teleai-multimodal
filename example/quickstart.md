# 5 分钟上手

## 1. 安装插件

**方式 A — 插件市场**：打开 DSH → 插件页 → Discover → 搜"天翼AI" → 点安装。

**方式 B — 手动**：在 `cordis.patch.yml` 加（见 `example/cordis.patch.yml`）：

```yaml
- insert:
    - id: teleai-image
      name: 'dsh-teleai-multimodal'
      inject: [tools, credentials]
      config:
        appId: <你的 AppID>
```

## 2. 配置 API Key

在 DSH 凭据库设置 `XINGCHEN_MAAS_API_KEY`（与聊天模型共用同一把密钥），或在插件 config 里填 `apiKey`。

## 3. 跑通第一个工具

跟智能体说：

> 画一张赛博朋克城市夜景

智能体会调用 `teleai_generate_image`，几秒后图像保存到 `teleai-images/` 子目录。

## 4. 跑通语音闭环

> 把"你好世界"合成成语音，然后识别回来

智能体会调用 `teleai_speech_synthesize` → `teleai_speech_recognize`，PCM 文件保存到 `teleai-audio/`。

## 5. 搞定

11 个工具全部就绪。翻 README 的工具参数表和排错指南按需使用。
