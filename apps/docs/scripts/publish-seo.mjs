import assert from 'node:assert/strict';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const site = 'https://qalma.dev';

// Validate the rendered output, including routes discovered through links.
export async function publishSeo(root, guides) {
  const { JSDOM } = await import('jsdom');
  const pages = readdirSync(root, { recursive: true })
    .filter((file) => /(^|\/)index\.html$/.test(file))
    .sort();
  const urls = new Set();
  const titles = new Set();
  const descriptions = new Set();
  const byUrl = new Map(guides.map((guide) => [guide.url, guide]));
  for (const file of pages) {
    const url = site + '/' + file.replace(/\/?index\.html$/, '');
    const dom = new JSDOM(readFileSync(join(root, file), 'utf8'), { url });
    const doc = dom.window.document;
    const one = (selector) => {
      const nodes = doc.querySelectorAll(selector);
      assert.equal(nodes.length, 1, url + ' expected one ' + selector);
      return nodes[0];
    };
    assert.equal(one('link[rel=canonical]').href, url);
    assert.equal(one('link[rel=describedby]').href, site + '/llms.txt');
    assert.equal(one('meta[property="og:url"]').content, url);
    assert.ok(one('h1').textContent.trim(), url);
    assert.ok(
      !/noindex/i.test(doc.querySelector('meta[name=robots]')?.content),
      url,
    );
    const description = one('meta[name=description]').content;
    assert.ok(
      doc.title && !titles.has(doc.title),
      'Missing or duplicate title ' + url,
    );
    assert.ok(
      description && !descriptions.has(description),
      'Missing or duplicate description ' + url,
    );
    titles.add(doc.title);
    descriptions.add(description);
    assert.equal(one('meta[property="og:description"]').content, description);
    assert.equal(one('meta[name="twitter:description"]').content, description);
    const guide = byUrl.get(url);
    if (guide) {
      assert.equal(description, guide.description, url);
      assert.equal(
        one('link[rel=alternate][type="text/markdown"]').href,
        url + '.md',
      );
      assert.ok(guide.body.trim(), url);
      writeFileSync(
        join(root, new URL(url).pathname + '.md'),
        guide.body + '\n',
      );
    }
    urls.add(url);
    dom.window.close();
  }
  for (const url of [
    site + '/',
    site + '/kit',
    site + '/examples',
    ...byUrl.keys(),
  ]) {
    assert.ok(urls.has(url), 'Missing rendered page ' + url);
  }
  // CloudFront serves this file at the requested URL, including nested paths.
  const errorPage = new JSDOM(readFileSync(join(root, '404.html'), 'utf8'));
  const errorDoc = errorPage.window.document;
  assert.equal(errorDoc.querySelector('meta[name=robots]')?.content, 'noindex');
  assert.ok(errorDoc.querySelector('a[href="/"]'), 'Missing link home on 404');
  for (const link of errorDoc.querySelectorAll('a[href]')) {
    const path = link.getAttribute('href');
    assert.ok(urls.has(site + path), 'Invalid recovery link ' + path);
  }
  errorPage.window.close();

  const index = readFileSync(join(root, 'llms.txt'), 'utf8');
  const full = readFileSync(join(root, 'llms-full.txt'), 'utf8');
  for (const [, target] of index.matchAll(
    /\]\((https:\/\/qalma\.dev\/[^)]+)\)/g,
  )) {
    const link = target.split('#')[0];
    if (link.endsWith('.md')) {
      assert.ok(byUrl.has(link.slice(0, -3)), 'Unknown guide ' + link);
    } else {
      assert.ok(
        urls.has(link) || link === site + '/llms-full.txt',
        'Unknown page ' + link,
      );
    }
  }
  for (const guide of guides) {
    assert.ok(
      full.includes('Source: ' + guide.url + '\n'),
      'Missing guide ' + guide.url,
    );
  }
  const lines = Array.from(
    urls,
    (url) => '  <url><loc>' + url.replaceAll('&', '&amp;') + '</loc></url>',
  );
  writeFileSync(
    join(root, 'sitemap.xml'),
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...lines,
      '</urlset>',
      '',
    ].join('\n'),
  );
  console.log(
    'Verified ' +
      urls.size +
      ' canonical pages and exported ' +
      guides.length +
      ' Markdown guides.',
  );
}
