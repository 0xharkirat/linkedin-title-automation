const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');

async function main() {
  const profileUrl = process.argv[2];
  const expectedSubstring = process.argv[3] || '';

  if (!profileUrl) {
    console.error('Usage: node debug-linkedin-headline.js <linkedinProfileUrl> [expectedHeadlineSubstring]');
    process.exit(2);
  }

  const headed = process.env.HEADED === '1' || process.env.HEADED === 'true';
  const browser = await chromium.launch({ headless: !headed });

  const authFile = path.join(__dirname, '.auth', 'linkedin-state.json');
  const contextOptions = {
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  };

  try {
    await fs.access(authFile);
    contextOptions.storageState = authFile;
  } catch {
    // ok
  }

  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();

  try {
    await page.goto(profileUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2500);

    const currentUrl = page.url();
    if (currentUrl.includes('/login') || currentUrl.includes('/checkpoint')) {
      throw new Error(`Not on a profile page (redirected to ${currentUrl}). Re-run: npm run login`);
    }

    // Wait for the top area to appear (best effort).
    await page.waitForSelector('main', { timeout: 15000 });

    const result = await page.evaluate(({ expectedSubstring }) => {
      const cleanText = (v) => (v || '').replace(/\s+/g, ' ').trim();
      const truncate = (v, n = 240) => {
        const t = cleanText(v);
        return t.length > n ? t.slice(0, n) + '…' : t;
      };

      const toAttrs = (el) => {
        const get = (name) => el.getAttribute(name);
        const dataset = {};
        for (const [k, v] of Object.entries(el.dataset || {})) dataset[k] = v;

        return {
          tag: el.tagName.toLowerCase(),
          id: el.id || null,
          class: el.className ? String(el.className) : null,
          role: get('role'),
          ariaLabel: get('aria-label'),
          ariaLabelledby: get('aria-labelledby'),
          ariaDescribedby: get('aria-describedby'),
          dataTestId: get('data-test-id'),
          dataControlName: get('data-control-name'),
          dataAnonymize: get('data-anonymize'),
          dataset
        };
      };

      const toAncestors = (el, max = 6) => {
        const out = [];
        let cur = el;
        for (let i = 0; i < max && cur; i++) {
          out.push(toAttrs(cur));
          cur = cur.parentElement;
        }
        return out;
      };

      const nameEl = document.querySelector('main h1');
      const name = cleanText(nameEl?.textContent);
      const ogDesc = cleanText(document.querySelector('meta[property="og:description"]')?.getAttribute('content'));

      const headings = Array.from(document.querySelectorAll('main h1, main h2, main h3'))
        .map((el) => ({ text: truncate(el.textContent), attrs: toAttrs(el) }))
        .slice(0, 20);

      const topCard =
        nameEl?.closest('section') ||
        document.querySelector('section.pv-top-card, section[class*="top-card"], main');

      const matches = [];
      if (expectedSubstring) {
        const all = Array.from((topCard || document).querySelectorAll('*'));
        for (const el of all) {
          const text = cleanText(el.textContent);
          if (!text) continue;
          if (text.includes(expectedSubstring)) {
            matches.push({
              text: truncate(text),
              attrs: toAttrs(el),
              ancestors: toAncestors(el)
            });
          }
        }
      }

      // Likely headline candidates around the h1/top card.
      const headlineCandidates = [];
      if (topCard) {
        const nodes = topCard.querySelectorAll(
          '.text-body-medium.break-words, .pv-text-details__left-panel .text-body-medium, [data-test-id*="headline"], [aria-label*="Headline" i]'
        );
        for (const el of nodes) {
          const text = cleanText(el.textContent);
          if (text && text !== name && text.length > 5) {
            headlineCandidates.push({
              text: truncate(text),
              attrs: toAttrs(el)
            });
          }
        }
      }

      return {
        name,
        ogDescription: ogDesc || null,
        headings,
        matchCount: matches.length,
        matches: matches.slice(0, 25),
        headlineCandidates: headlineCandidates.slice(0, 25)
      };
    }, { expectedSubstring });

    console.log(JSON.stringify({ url: page.url(), ...result }, null, 2));
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
