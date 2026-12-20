const fs = require('fs');
const path = require('path');
const { marked } = require('marked');

const ROOT = __dirname;

// ===== 站点配置：只改这里 =====
const SITE = 'https://314ai.top';
const SITE_NAME = '314AI';
const SITE_DESC = '314AI 全部文章目录：ChatGPT Plus、Claude Pro、Gemini 等海外 AI 服务充值与订阅教程汇总。';
const AUTHOR = '314AI'; // Article schema 的作者名
// ============================

const sitemapUrls = [];
const articles = [];

// 遍历时要跳过的目录/文件
const SKIP_DIRS = new Set(['node_modules', '.git', '.github', '_site']);

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ===== [SEO 修复 1] 从 md 正文首段自动生成 description =====
// 取 # 标题之后、第一个 ## 标题之前的正文段落，去掉 markdown 标记与裸链接，
// 控制到约 150 字。写 md 时只要在标题下写一段导语，SEO 描述就自动是好的。
function makeDescription(md, title) {
  const afterTitle = md.replace(/^#\s+.+$/m, '');
  const firstSection = afterTitle.split(/^##\s+/m)[0];
  let para = '';
  for (const line of firstSection.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) { if (para) break; continue; }
    if (/^[#>\-*`\[\]!]/.test(t)) continue; // 跳过标题/引用/列表/标记行
    para += (para ? ' ' : '') + t;
  }
  // 去 markdown 残留：链接 [text](url)->text、裸 <url>、尖括号标签、加粗/斜体/代码标记
  para = para
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/https?:\/\/[^\s，。；]+/g, '')       // 裸 URL（无尖括号）
    .replace(/(官网入口|充值订阅入口|充值入口|购买入口|访问官网)[：:]\s*/g, '') // 去链接引导词残留
    .replace(/[*_`]/g, '')
    .replace(/[，。]\s*[，。]+/g, '。')             // 合并连续标点
    .replace(/\s+/g, ' ')
    .trim();
  if (para.length < 30) {
    para = `本文详细介绍${title}，涵盖相关平台背景、操作步骤、付款方式与常见问题，帮助读者快速了解并完成相关流程。`;
  }
  if (para.length > 150) {
    para = para.slice(0, 150);
    const cut = Math.max(para.lastIndexOf('。'), para.lastIndexOf('；'), para.lastIndexOf('，'));
    para = (cut > 80 ? para.slice(0, cut + 1) : para + '。');
  } else if (!/[。！？]$/.test(para)) {
    para += '。';
  }
  return para;
}

// 取文件修改时间作为 lastmod（取 date 到分钟）
function fileLastmod(full) {
  const mtime = fs.statSync(full).mtime;
  const p = n => String(n).padStart(2, '0');
  return `${mtime.getFullYear()}-${p(mtime.getMonth() + 1)}-${p(mtime.getDate())}T${p(mtime.getHours())}:${p(mtime.getMinutes())}:+08:00`;
}

function walk(dir) {
  for (const item of fs.readdirSync(dir)) {
    if (SKIP_DIRS.has(item)) continue;
    const full = path.join(dir, item);
    const stat = fs.statSync(full);

    if (stat.isDirectory()) {
      walk(full);
      continue;
    }

    // 只处理 .md 文件，原地生成同名 .html（例如：充值教程.md -> 充值教程.html）
    // Cloudflare 会自动把 /充值教程 这种无扩展名地址指向 充值教程.html
    if (!item.endsWith('.md')) continue;
    if (item === 'README.md') continue;

    const rel = path.relative(ROOT, full);
    const md = fs.readFileSync(full, 'utf8');
    const titleMatch = md.match(/^#\s+(.+)$/m);
    const title = titleMatch ? titleMatch[1].trim() : item.replace(/\.md$/, '');
    const description = makeDescription(md, title); // [SEO 修复 1]
    const body = marked.parse(md);

    const noExt = rel.replace(/\.md$/, '').replace(/\\/g, '/');
    const pageUrl = `${SITE}/${encodeURI(noExt)}`;
    const lastmod = fileLastmod(full);

    // [SEO 修复 2] Article 结构化数据 + [SEO 修复 3] OG/Twitter 标签
    const articleJsonLd = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: title,
      description: description,
      author: { '@type': 'Organization', name: AUTHOR },
      publisher: { '@type': 'Organization', name: SITE_NAME },
      mainEntityOfPage: { '@type': 'WebPage', '@id': pageUrl }
    }).replace(/</g, '\\u003c');

    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${pageUrl}">
<meta property="og:type" content="article">
<meta property="og:url" content="${pageUrl}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:locale" content="zh_CN">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<script type="application/ld+json">${articleJsonLd}</script>
<style>
body{max-width:820px;margin:0 auto;padding:32px 20px;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;line-height:1.8;color:#333;background:#fff}
h1{font-size:28px;border-bottom:2px solid #eee;padding-bottom:12px}
h2{font-size:22px;margin-top:32px}h3{font-size:18px;margin-top:24px}
img{max-width:100%;height:auto}
pre{background:#f6f8fa;padding:14px;border-radius:6px;overflow:auto}
code{background:#f6f8fa;padding:2px 5px;border-radius:4px;font-size:.9em}
a{color:#0366d6}
blockquote{border-left:4px solid #dfe2e5;margin:0;padding-left:16px;color:#6a737d}
.nav{display:flex;gap:16px;margin-bottom:20px}
.nav a{color:#0366d6;text-decoration:none;font-size:14px}
</style>
</head>
<body>
<div class="nav">
  <a href="/">← 返回主页面</a>
</div>
${body}
</body>
</html>`;

    const outPath = full.replace(/\.md$/, '.html');
    fs.writeFileSync(outPath, html);
    console.log('md -> html:', rel);

    sitemapUrls.push({ url: pageUrl, lastmod });
    articles.push({ url: pageUrl, title });
  }
}
walk(ROOT);

// ===== 生成 sitemap.xml（仓库根目录）=====
sitemapUrls.unshift({ url: SITE + '/', lastmod: fileLastmod(path.join(ROOT, 'index.html')) });
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapUrls.map(u => `  <url>\n    <loc>${u.url}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n  </url>`).join('\n')}
</urlset>`;
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), sitemap);
console.log(`Sitemap generated with ${sitemapUrls.length} URLs`);

// ===== 生成 articles.html 全部文章目录页（仓库根目录）=====
const sorted = articles.sort((x, y) => x.title.localeCompare(y.title, 'zh'));
const items = sorted.map(a => `<li><a href="${a.url}">${esc(a.title)}</a></li>`).join('');

const articlesHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>全部文章 - ${SITE_NAME}</title>
<meta name="description" content="${esc(SITE_DESC)}">
<link rel="canonical" href="${SITE}/articles">
<style>
body{max-width:820px;margin:0 auto;padding:32px 20px;font-family:-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;line-height:1.8;color:#333;background:#fff}
h1{font-size:28px;border-bottom:2px solid #eee;padding-bottom:12px}
ul{list-style:none;padding-left:0}
li{padding:6px 0;border-bottom:1px dashed #eee}
a{color:#0366d6;text-decoration:none}
a:hover{text-decoration:underline}
.back{display:inline-block;margin-bottom:20px;color:#0366d6;text-decoration:none}
.count{color:#999;font-size:14px;font-weight:normal}
</style>
</head>
<body>
<a class="back" href="/">← 返回首页</a>
<h1>全部文章 <span class="count">共 ${articles.length} 篇</span></h1>
<p>汇总本站所有教程与评测文章，点击标题即可阅读。</p>
<ul>
${items}
</ul>
</body>
</html>`;
fs.writeFileSync(path.join(ROOT, 'articles.html'), articlesHtml);
console.log(`articles.html generated with ${articles.length} articles`);

console.log('Build done!');
