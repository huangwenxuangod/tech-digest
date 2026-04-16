import Parser from "rss-parser";

// ===================== 配置区 =====================

const BLACKLIST = [
  "sponsored", "advertisement", " ad ",
  "招聘", "career", "hiring", "recruit",
  "discount", "sale", "抽奖", "giveaway", "free trial"
];

// backup: 主源挂了自动切备用
const RSS_LIST = [
  // 优先级1：大厂核心动态
  {
    url: "https://openai.com/news/rss.xml",
    backup: "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_openai_research.xml",
    priority: 1,
    name: "OpenAI",
  },
  {
    url: "https://www.anthropic.com/rss/blog.xml",
    backup: "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_news.xml",
    priority: 1,
    name: "Anthropic",
  },
  {
    url: "https://research.google/blog/rss/",
    backup: "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_google_ai.xml",
    priority: 1,
    name: "Google Research",
  },
  {
    // DeepMind 官方格式不稳定，直接用社区维护版
    url: "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_google_ai.xml",
    priority: 1,
    name: "Google DeepMind",
  },
  {
    // xAI 官方无 RSS，用社区维护版
    url: "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_xainews.xml",
    priority: 1,
    name: "xAI",
  },

  // 优先级2：一线个人 / 高质量通讯
  {
    url: "https://karpathy.substack.com/feed",
    priority: 2,
    name: "Andrej Karpathy",
  },
  {
    url: "https://bensbites.substack.com/feed",
    priority: 2,
    name: "Ben's Bites",
  },
  {
    // Paul Graham 官方无 RSS，用社区维护版
    url: "https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_paulgraham.xml",
    priority: 2,
    name: "Paul Graham",
  },

  // 优先级3：创投 / 行业 / 科技新闻
  {
    url: "https://a16z.substack.com/feed",
    priority: 3,
    name: "a16z",
  },
  {
    // NVIDIA 官方不稳定，换 The Verge AI 专题
    url: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml",
    priority: 3,
    name: "The Verge AI",
  },
  {
    url: "https://news.ycombinator.com/rss",
    priority: 3,
    name: "Hacker News",
  },
  {
    url: "https://arstechnica.com/feed",
    priority: 3,
    name: "Ars Technica",
  },

  // 优先级4：中文博客
  {
    url: "https://baoyu.io/feed.xml",
    priority: 4,
    name: "宝玉的博客",
  },
];

const CONFIG = {
  TG_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN!,
  TG_CHAT_ID: process.env.TELEGRAM_CHAT_ID!,
  DOUBAO_API_KEY: process.env.DOUBAO_API_KEY!,
  DOUBAO_MODEL_ID: process.env.DOUBAO_MODEL_ID!,
  DOUBAO_URL: "https://ark.cn-beijing.volces.com/api/v3/chat/completions",
};

const ONE_DAY_AGO = Date.now() - 24 * 60 * 60 * 1000;
const parser = new Parser();

// ===================== 核心函数 =====================

type RssSource = (typeof RSS_LIST)[0];

/** 抓取单个源，主源失败自动切备用 */
async function fetchFeed(source: RssSource) {
  const urls = [source.url, ...("backup" in source && source.backup ? [source.backup] : [])];

  for (const url of urls) {
    try {
      const feed = await parser.parseURL(url);
      if (feed.items.length > 0) {
        if (url !== source.url) {
          console.log(`  ⚠️  ${source.name} 主源失败，已切换备用源`);
        }
        return feed;
      }
    } catch {
      console.log(`  ✗ 失败: ${url}`);
    }
  }

  console.log(`  ✗ ${source.name} 所有源均失败，跳过`);
  return null;
}

/** 抓取全部源并过滤，返回按优先级排序的前10条 */
async function fetchAllNews() {
  const matched: {
    source: string;
    priority: number;
    title: string;
    link: string | undefined;
    summary: string;
  }[] = [];

  for (const source of RSS_LIST) {
    console.log(`📡 抓取: ${source.name}`);
    const feed = await fetchFeed(source);
    if (!feed) continue;

    for (const item of feed.items.slice(0, 10)) {
      if (!item.pubDate) continue;

      const pubTime = new Date(item.pubDate).getTime();
      if (pubTime < ONE_DAY_AGO) continue;

      const title = item.title || "";
      const summary = item.contentSnippet || "";
      const text = (title + " " + summary).toLowerCase();

      const isBlocked = BLACKLIST.some((word) => text.includes(word.toLowerCase()));
      if (isBlocked) continue;

      matched.push({
        source: source.name,
        priority: source.priority,
        title: title.slice(0, 120),
        link: item.link,
        summary: summary.slice(0, 400),
      });
    }
  }

  // 按优先级排序，取前10条
  return matched.sort((a, b) => a.priority - b.priority).slice(0, 10);
}

/** 调用豆包生成日报 */
async function generateDigest(articles: Awaited<ReturnType<typeof fetchAllNews>>) {
  if (articles.length === 0) {
    return "今日无值得关注的科技/AI动态 ✅";
  }

  const prompt = `
你是我的专属AI实战助手，帮我整理今日科技AI日报，严格按以下规则执行：

1. 按来源优先级排序，优先大厂官方动态和一线高质量内容
2. 只保留对AI实战有价值的核心信息，剔除废话、广告、无意义内容
3. 每条格式：
   【来源】标题
   🔗 链接
   ▶ 核心重点（一句话，必须带关键数据/结论，比如模型参数、性能提升幅度、发布时间、影响等，直接说干货）

4. 语言用中文，语气直接犀利，像朋友聊天，突出重点
5. 英文内容自动翻译为中文，关键术语保留原文（如 LLM、fine-tune、inference）
6. 不要任何开场白、问候语、总结语，直接输出清单
7. 链接原样保留，不要修改

今日内容：
${JSON.stringify(articles, null, 2)}
`.trim();

  try {
    const res = await fetch(CONFIG.DOUBAO_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${CONFIG.DOUBAO_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: CONFIG.DOUBAO_MODEL_ID,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1,
        max_tokens: 2000,
      }),
    });

    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
      error?: { message: string };
    };

    if (data.error) throw new Error(data.error.message);
    return data.choices?.[0]?.message?.content?.trim() || "AI生成内容为空";
  } catch (e) {
    return `❌ AI生成失败：${String(e)}`;
  }
}

/** 发送到 Telegram（自动截断防超限） */
async function sendToTelegram(text: string) {
  const today = new Date().toLocaleDateString("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const header = `📅 科技/AI 日报 · ${today}\n${"─".repeat(28)}\n\n`;
  const full = header + text;

  // Telegram 单条消息上限 4096 字符，保险起见截到 4000
  const msg = full.length > 4000 ? full.slice(0, 3980) + "\n\n…（内容过长已截断）" : full;

  const res = await fetch(
    `https://api.telegram.org/bot${CONFIG.TG_BOT_TOKEN}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: CONFIG.TG_CHAT_ID,
        text: msg,
        // 用 HTML 而非 Markdown，避免特殊字符转义问题
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    }
  );

  const result = (await res.json()) as { ok: boolean; description?: string };
  if (!result.ok) {
    throw new Error(`Telegram 发送失败：${result.description}`);
  }
}

// ===================== 主流程 =====================

async function main() {
  console.log("🚀 开始抓取科技新闻...\n");
  const news = await fetchAllNews();
  console.log(`\n✅ 共 ${news.length} 条有效内容\n`);

  console.log("🤖 调用豆包生成日报...");
  const digest = await generateDigest(news);

  console.log("📤 发送到 Telegram...");
  await sendToTelegram(digest);

  console.log("🎉 完成！");
}

main().catch((e) => {
  console.error("💥 运行失败：", e);
  process.exit(1);
});
