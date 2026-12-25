#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

const casesData = JSON.parse(fs.readFileSync(path.join(repoRoot, 'data', 'cases.json'), 'utf8'));
const showcasesData = JSON.parse(fs.readFileSync(path.join(repoRoot, 'data', 'showcases.json'), 'utf8'));

const REPO = 'awesome-minimax-h3-image-prompts';
const UTM_README = `utm_source=github&utm_medium=referral&utm_campaign=${REPO}`;
const UTM_CARD = `utm_source=github&utm_medium=referral&utm_campaign=${REPO}`;

const CATEGORIES = [
  { id: 'official-workflows', en: 'Official workflows', zh: '官方流程', file: 'official-workflows.md' },
  { id: 'photography', en: 'Photography', zh: '摄影', file: 'photography.md' },
  { id: 'image-editing', en: 'Image editing', zh: '图片编辑', file: 'image-editing.md' },
  { id: 'art-and-illustration', en: 'Art & illustration', zh: '艺术与插画', file: 'art-illustration.md' },
  { id: 'typography', en: 'Typography', zh: '文字排版', file: 'typography.md' },
  { id: 'instruction-following', en: 'Instruction following', zh: '指令遵循', file: 'instruction-following.md' },
  { id: 'prompt-comparison', en: 'Prompt comparison', zh: '提示词对比', file: 'prompt-comparison.md' },
  { id: 'multi-turn-editing', en: 'Multi-turn editing', zh: '多轮编辑', file: 'multi-turn-editing.md' },
];

const catByEn = new Map(CATEGORIES.map((c) => [c.en, c]));

function escHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function ghAnchor(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/ /g, '-');
}

// Merge cases (5 with full prompts) + showcases (58) in canonical order
const allItems = [
  ...casesData.map((item) => ({ ...item, hasPrompt: Boolean(item.originalPrompt) })),
  ...showcasesData.map((item) => ({ ...item, hasPrompt: Boolean(item.originalPrompt) })),
];

const totalOutputs = allItems.reduce(
  (sum, item) => sum + 1 + (Array.isArray(item.additionalOutputs) ? item.additionalOutputs.length : 0),
  0,
);
const totalRefs = allItems.reduce(
  (sum, item) => sum + (Array.isArray(item.references) ? item.references.length : 0),
  0,
);

// Group by category & verify exact heading match in prompts/use-cases/<file>
const grouped = new Map(CATEGORIES.map((c) => [c.id, []]));
for (const item of allItems) {
  const cat = catByEn.get(item.category);
  if (!cat) {
    throw new Error(`Unknown category: ${item.category} (${item.slug})`);
  }
  grouped.get(cat.id).push(item);
}

for (const cat of CATEGORIES) {
  const ucPath = path.join(repoRoot, 'prompts', 'use-cases', cat.file);
  if (!fs.existsSync(ucPath)) {
    throw new Error(`Missing use-case file: prompts/use-cases/${cat.file}`);
  }
  const ucText = fs.readFileSync(ucPath, 'utf8');
  const headings = [...ucText.matchAll(/^###\s+(.+)$/gm)].map((m) => m[1].trim());
  const items = grouped.get(cat.id);
  if (headings.length !== items.length) {
    throw new Error(`Heading count mismatch in ${cat.file}: ${headings.length} vs ${items.length}`);
  }
  items.forEach((item, idx) => {
    item._detailHref = `./prompts/use-cases/${cat.file}#${ghAnchor(headings[idx])}`;
    item._outputCount = 1 + (Array.isArray(item.additionalOutputs) ? item.additionalOutputs.length : 0);
    item._refCount = Array.isArray(item.references) ? item.references.length : 0;
  });
}

function buildTag(item, cat, lang) {
  const parts = [];
  if (item.hasPrompt) {
    parts.push(lang === 'zh' ? '完整提示词' : 'full prompt');
  } else if (item.comparison) {
    parts.push(lang === 'zh' ? '模型对比' : 'comparison');
  } else {
    parts.push(lang === 'zh' ? cat.zh : cat.en.toLowerCase());
  }
  if (item._outputCount > 1) {
    parts.push(lang === 'zh' ? `${item._outputCount} 张成图` : `${item._outputCount} images`);
  }
  if (item._refCount > 0) {
    parts.push(lang === 'zh' ? `${item._refCount} 张参考图` : `${item._refCount} ref`);
  }
  return parts.join(' · ');
}

function renderGrid(items, cat, lang) {
  const cardGalleryUrl =
    lang === 'zh'
      ? `https://beatapi.io/zh/minimax-h3-image-prompts?${UTM_CARD}`
      : `https://beatapi.io/minimax-h3-image-prompts?${UTM_CARD}`;
  const webLabel = lang === 'zh' ? '在线画廊' : 'Web Gallery';

  const rows = [];
  for (let i = 0; i < items.length; i += 3) {
    const chunk = items.slice(i, i + 3);
    const cells = chunk.map((item) => {
      const detailHref = item._detailHref;
      const titleRaw = lang === 'zh' ? item.translations?.zh?.title || item.title : item.title;
      const title = escHtml(titleRaw);
      const creator = escHtml(item.source.author);
      const sourceUrl = escHtml(item.source.url);
      const actionLabel = item.hasPrompt
        ? lang === 'zh'
          ? '完整提示词'
          : 'Full prompt'
        : lang === 'zh'
          ? '查看详情'
          : 'Case sheet';
      const tag = escHtml(buildTag(item, cat, lang));
      return [
        '<td width="33%" valign="top">',
        `<a href="${detailHref}"><img src="${escHtml(item.output.url)}" alt="${title}" width="100%" /></a><br />`,
        `<a href="${detailHref}"><strong>${title}</strong></a><br />`,
        `<a href="${sourceUrl}">${creator}</a> · <a href="${detailHref}">${actionLabel}</a><br />`,
        `<sub>${tag} · <a href="${cardGalleryUrl}">${webLabel}</a></sub>`,
        '</td>',
      ].join('\n');
    });
    while (cells.length < 3) {
      cells.push('<td width="33%"></td>');
    }
    rows.push(`<tr>\n${cells.join('\n')}\n</tr>`);
  }
  return `<table>\n${rows.join('\n')}\n</table>`;
}

function buildEn() {
  const galleryUrl = `https://beatapi.io/minimax-h3-image-prompts?${UTM_README}`;
  const apiUrl = `https://beatapi.io/minimax-h3-image-api?${UTM_README}`;
  const pricingUrl = `https://beatapi.io/pricing?${UTM_README}`;
  const docsUrl = `https://beatapi.io/docs/quick-guide?${UTM_README}`;

  const navLinks = CATEGORIES.map((c) => `[${c.en} (${grouped.get(c.id).length})](#${c.id})`).join(' · ');

  const sections = CATEGORIES.map((c) => {
    const items = grouped.get(c.id);
    return `<a id="${c.id}"></a>\n\n## ${c.en} (${items.length}) · [Full sheet](./prompts/use-cases/${c.file})\n\n${renderGrid(items, c, 'en')}`;
  });

  return [
    `<p align="center"><a href="${galleryUrl}"><img src="./assets/readme-hero-v2.png" alt="Awesome MiniMax H3 Image Prompts by BeatAPI" width="100%" /></a></p>`,
    '',
    '# Awesome MiniMax H3 Image Prompts',
    '',
    `MiniMax H3 Image prompts, images, and editing references curated by [BeatAPI](${galleryUrl}). **${allItems.length} examples · ${totalOutputs} result images · ${totalRefs} reference inputs** (${casesData.length} complete prompt workflows + ${showcasesData.length} showcases) — click any card to view all outputs, references, and prompts.`,
    '',
    `**[Live Prompt Gallery](${galleryUrl})** · **[Use MiniMax H3 Image API](${apiUrl})** · **[Pricing](${pricingUrl})** · **[API Docs](${docsUrl})** · [简体中文](./README.zh-CN.md) · [Contribute](https://github.com/BeatAPI/awesome-minimax-h3-image-prompts/issues)`,
    '',
    `**Browse by category:** ${navLinks}`,
    '',
    sections.join('\n\n'),
    '',
    '## Related resources',
    '',
    '- [MiniMax H3 Image](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image)',
    '- [MiniMax H3 Video gallery](https://github.com/BeatAPI/awesome-minimax-h3-prompts)',
    '- [Seedream 5.5 gallery](https://beatapi.io/seedream-5-5-prompts)',
    '- [GPT Image 2.6 gallery](https://beatapi.io/gpt-image-2-6-prompts)',
    '- [BeatAPI image models](https://beatapi.io/model)',
    '',
    '## Media and rights',
    '',
    'Images are converted to WebP and hosted by BeatAPI. Images and prompts remain subject to the original creators’ rights; no additional redistribution license is asserted. See the official repository for the model weights license. These are source-published results, not independent BeatAPI reproductions. Cover artwork is illustrative and is not presented as a model-generated case.',
    '',
    '## More galleries',
    '',
    '- [Nano Banana 3](https://beatapi.io/nano-banana-3-prompts) · [GitHub](https://github.com/BeatAPI/awesome-nano-banana-3-prompts)',
    '- [Fable 5.2](https://beatapi.io/fable-5-2-videos) · [GitHub](https://github.com/BeatAPI/awesome-fable-5-2-videos)',
    '- [Seedream 5.5](https://beatapi.io/seedream-5-5-prompts) · [GitHub](https://github.com/BeatAPI/awesome-seedream-5-5-prompts)',
    '- [GPT Image 2.6](https://beatapi.io/gpt-image-2-6-prompts) · [GitHub](https://github.com/BeatAPI/awesome-gpt-image-2-6-prompts)',
    '- [MiniMax H3 Image](https://beatapi.io/minimax-h3-image-prompts) · [GitHub](https://github.com/BeatAPI/awesome-minimax-h3-image-prompts)',
    '- [MiniMax H3 Video](https://beatapi.io/minimax-h3-prompts) · [GitHub](https://github.com/BeatAPI/awesome-minimax-h3-prompts)',
    '',
    `[BeatAPI](${galleryUrl}) · [MiniMax H3 Image API](${apiUrl}) · [Pricing](${pricingUrl}) · [API Docs](${docsUrl})`,
    '',
  ].join('\n');
}

function buildZh() {
  const galleryUrl = `https://beatapi.io/zh/minimax-h3-image-prompts?${UTM_README}`;
  const apiUrl = `https://beatapi.io/zh/minimax-h3-image-api?${UTM_README}`;
  const pricingUrl = `https://beatapi.io/zh/pricing?${UTM_README}`;
  const docsUrl = `https://beatapi.io/docs/quick-guide?${UTM_README}`;

  const navLinks = CATEGORIES.map((c) => `[${c.zh} (${grouped.get(c.id).length})](#${c.id})`).join(' · ');

  const sections = CATEGORIES.map((c) => {
    const items = grouped.get(c.id);
    return `<a id="${c.id}"></a>\n\n## ${c.zh} (${items.length}) · [完整分卷](./prompts/use-cases/${c.file})\n\n${renderGrid(items, c, 'zh')}`;
  });

  return [
    `<p align="center"><a href="${galleryUrl}"><img src="./assets/readme-hero-v2.png" alt="MiniMax H3 Image 提示词精选 — BeatAPI" width="100%" /></a></p>`,
    '',
    '# MiniMax H3 Image 提示词精选',
    '',
    `由 [BeatAPI](${galleryUrl}) 整理的 MiniMax H3 Image 图片、提示词与编辑参考。共收录 **${allItems.length} 组案例 · ${totalOutputs} 张结果图 · ${totalRefs} 张参考输入**（${casesData.length} 组完整提示词案例 + ${showcasesData.length} 组作品展示），点击任意卡片查看多图成片、参考输入与提示词详情。`,
    '',
    `**[在线提示词画廊](${galleryUrl})** · **[调用 MiniMax H3 Image API](${apiUrl})** · **[查看定价](${pricingUrl})** · **[API 文档](${docsUrl})** · [English](./README.md) · [参与贡献](https://github.com/BeatAPI/awesome-minimax-h3-image-prompts/issues)`,
    '',
    `**按分类浏览：** ${navLinks}`,
    '',
    sections.join('\n\n'),
    '',
    '## 相关资源',
    '',
    '- [MiniMax H3 Image](https://huggingface.co/MiniMaxAI/MiniMax-H3-Image)',
    '- [MiniMax H3 视频案例库](https://github.com/BeatAPI/awesome-minimax-h3-prompts)',
    '- [Seedream 5.5 案例库](https://beatapi.io/zh/seedream-5-5-prompts)',
    '- [GPT Image 2.6 案例库](https://beatapi.io/zh/gpt-image-2-6-prompts)',
    '- [BeatAPI 图像模型](https://beatapi.io/zh/model)',
    '',
    '## 素材与许可',
    '',
    '图片已转换为 WebP 并托管于 BeatAPI。原作者保留图片与提示词的权利；本仓库不主张获得了额外转载授权。模型权重许可请看官方仓库。案例来自原作者公开展示，非 BeatAPI 独立复测。封面为示意设计，不作为模型生成案例。',
    '',
    '## 更多案例库',
    '',
    '- [Nano Banana 3](https://beatapi.io/zh/nano-banana-3-prompts) · [GitHub](https://github.com/BeatAPI/awesome-nano-banana-3-prompts)',
    '- [Fable 5.2](https://beatapi.io/zh/fable-5-2-videos) · [GitHub](https://github.com/BeatAPI/awesome-fable-5-2-videos)',
    '- [Seedream 5.5](https://beatapi.io/zh/seedream-5-5-prompts) · [GitHub](https://github.com/BeatAPI/awesome-seedream-5-5-prompts)',
    '- [GPT Image 2.6](https://beatapi.io/zh/gpt-image-2-6-prompts) · [GitHub](https://github.com/BeatAPI/awesome-gpt-image-2-6-prompts)',
    '- [MiniMax H3 Image](https://beatapi.io/zh/minimax-h3-image-prompts) · [GitHub](https://github.com/BeatAPI/awesome-minimax-h3-image-prompts)',
    '- [MiniMax H3 Video](https://beatapi.io/zh/minimax-h3-prompts) · [GitHub](https://github.com/BeatAPI/awesome-minimax-h3-prompts)',
    '',
    `[BeatAPI](${galleryUrl}) · [MiniMax H3 Image API](${apiUrl}) · [查看定价](${pricingUrl}) · [API 文档](${docsUrl})`,
    '',
  ].join('\n');
}

const checkOnly = process.argv.includes('--check');
const enOut = buildEn();
const zhOut = buildZh();
const enPath = path.join(repoRoot, 'README.md');
const zhPath = path.join(repoRoot, 'README.zh-CN.md');
if (checkOnly) {
  if (fs.readFileSync(enPath, 'utf8') !== enOut || fs.readFileSync(zhPath, 'utf8') !== zhOut) {
    throw new Error('README.md or README.zh-CN.md is out of date; run node scripts/build-readme.mjs');
  }
  console.log(
    `Checked README.md and README.zh-CN.md for ${REPO} (${allItems.length} cases, ${totalOutputs} outputs, ${totalRefs} refs across ${CATEGORIES.length} categories).`,
  );
} else {
  fs.writeFileSync(enPath, enOut, 'utf8');
  fs.writeFileSync(zhPath, zhOut, 'utf8');
  console.log(
    `Built README.md and README.zh-CN.md for ${REPO} (${allItems.length} cases, ${totalOutputs} outputs, ${totalRefs} refs across ${CATEGORIES.length} categories).`,
  );
}
