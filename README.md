# Tech Digest Bot

每天北京时间 9 点，自动抓取科技/AI 日报推送到 Telegram。

## 部署步骤

### 1. 新建私有 GitHub 仓库，上传全部文件

保持目录结构：
```
├── .github/workflows/daily.yml
├── src/index.ts
├── package.json
├── tsconfig.json
└── README.md
```

### 2. 添加 Secrets

进入仓库 `Settings → Secrets and variables → Actions → New repository secret`，添加以下 4 个：

| Secret 名称 | 说明 |
|---|---|
| `DOUBAO_API_KEY` | 火山引擎豆包 API Key |
| `DOUBAO_MODEL_ID` | 推理接入点 ID，如 `ep-20250227220449-rz7z2` |
| `TELEGRAM_BOT_TOKEN` | Telegram Bot Token（找 @BotFather 创建） |
| `TELEGRAM_CHAT_ID` | 你的 Telegram Chat ID（找 @userinfobot 获取） |

### 3. 手动触发测试

进入仓库 `Actions → Tech Digest → Run workflow`，点击运行。

约 1 分钟后检查 Telegram 是否收到消息，同时看 Actions 日志确认哪些源抓取成功。

### 4. 之后每天自动运行

无需任何操作，GitHub Actions 会在每天 UTC 01:00（北京时间 09:00）自动执行。

---

## RSS 源说明

| 优先级 | 源 | 策略 |
|---|---|---|
| 1 | OpenAI、Anthropic、Google Research、DeepMind、xAI | 大厂官方 + 社区备用源 |
| 2 | Karpathy、Ben's Bites、Paul Graham | 一线个人/高质量通讯 |
| 3 | a16z、The Verge AI、Hacker News、Ars Technica | 创投/行业/科技新闻 |
| 4 | 宝玉的博客 | 中文博客 |

所有源均配置了主源 + 备用源（来自 [Olshansk/rss-feeds](https://github.com/Olshansk/rss-feeds)），主源失败自动切换。

## 自定义

- **增减源**：修改 `src/index.ts` 中的 `RSS_LIST`
- **修改黑名单**：修改 `BLACKLIST` 数组
- **修改日报条数**：修改 `.slice(0, 10)` 的数字
- **修改推送时间**：修改 `daily.yml` 中的 cron 表达式
