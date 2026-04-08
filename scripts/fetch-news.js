const Parser = require('rss-parser');
const fs = require('fs/promises');
const path = require('path');

const parser = new Parser({
  timeout: 15000,
  customFields: {
    item: ['guid']
  }
});

const FEEDS = [
  {
    source: "AWS What's New",
    url: 'https://aws.amazon.com/about-aws/whats-new/recent/feed/'
  },
  {
    source: 'AWS News Blog',
    url: 'https://aws.amazon.com/blogs/aws/feed/'
  },
  {
    source: 'AWS Architecture Blog',
    url: 'https://aws.amazon.com/blogs/architecture/feed/'
  },
  {
    source: 'AWS Security Blog',
    url: 'https://aws.amazon.com/blogs/security/feed/'
  }
];

function normalizeUrl(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url.trim());
    parsed.hash = '';
    let formatted = parsed.toString();
    if (formatted.endsWith('/')) {
      formatted = formatted.slice(0, -1);
    }
    return formatted;
  } catch {
    return url.trim();
  }
}

function toIsoDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return new Date(0).toISOString();
  }
  return date.toISOString();
}

async function fetchFeed(feedConfig) {
  const { source, url } = feedConfig;
  const feed = await parser.parseURL(url);
  return (feed.items || []).map((item) => {
    const link = normalizeUrl(item.link || item.guid || '');
    return {
      title: (item.title || '').trim() || 'Untitled update',
      link,
      source,
      pubDate: toIsoDate(item.isoDate || item.pubDate || item.pubdate)
    };
  }).filter((item) => item.link);
}

async function main() {
  const results = await Promise.all(
    FEEDS.map(async (feed) => {
      try {
        return await fetchFeed(feed);
      } catch (error) {
        console.warn(`Failed to fetch ${feed.source}: ${error.message}`);
        return [];
      }
    })
  );

  const uniqueByLink = new Map();
  for (const item of results.flat()) {
    if (!uniqueByLink.has(item.link)) {
      uniqueByLink.set(item.link, item);
    }
  }

  const items = Array.from(uniqueByLink.values())
    .sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate))
    .slice(0, 30);

  if (!items.length) {
    throw new Error('No feed items fetched from AWS sources.');
  }

  const output = {
    lastUpdated: new Date().toISOString(),
    items
  };

  const outputPath = path.resolve(__dirname, '..', 'news.json');
  await fs.writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(`Saved ${items.length} items to ${outputPath}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
