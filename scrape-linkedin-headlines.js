const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');

/**
 * Save progress to JSON file
 */
async function saveProgress(employees) {
  const outputFile = 'employee-linkedin-data.json';
  await fs.writeFile(
    outputFile, 
    JSON.stringify(employees, null, 2),
    'utf-8'
  );
}

/**
 * Create browser with authentication
 */
async function createBrowser() {
  const headed = process.env.HEADED === '1' || process.env.HEADED === 'true';
  const browser = await chromium.launch({ 
    headless: !headed
  });
  
  const authFile = path.join(__dirname, '.auth', 'linkedin-state.json');
  let contextOptions = {
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  };
  
  try {
    await fs.access(authFile);
    contextOptions.storageState = authFile;
  } catch (error) {
    // No auth file
  }
  
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  
  return { browser, page };
}

/**
 * Read employee data from JSON and scrape LinkedIn headlines
 */
async function scrapeLinkedInHeadlines() {
  // Read the employee data file
  console.log('Reading employee data from employee-linkedin-data.json...');
  const data = await fs.readFile('employee-linkedin-data.json', 'utf-8');
  const employees = JSON.parse(data);
  
  console.log(`Found ${employees.length} employees\n`);
  
  // Filter employees who have LinkedIn URLs but no headline yet (incremental)
  let employeesToScrape = employees.filter(emp => emp.linkedinUrl && !emp.linkedinHeadline);
  const limit = Number.parseInt(process.env.LIMIT || '0', 10);
  if (Number.isFinite(limit) && limit > 0) {
    employeesToScrape = employeesToScrape.slice(0, limit);
  }
  console.log(`${employeesToScrape.length} employees need LinkedIn scraping\n`);
  
  if (employeesToScrape.length === 0) {
    console.log('✓ All employees with LinkedIn URLs already have headlines!');
    return;
  }
  
  let browser = null;
  let page = null;
  
  try {
    // Create initial browser
    console.log('✓ Using saved LinkedIn authentication\n');
    const browserData = await createBrowser();
    browser = browserData.browser;
    page = browserData.page;
    
    // Scrape each LinkedIn profile
    for (let i = 0; i < employeesToScrape.length; i++) {
      const employee = employeesToScrape[i];
      console.log(`\nProcessing ${i + 1}/${employeesToScrape.length}: ${employee.employeeName}`);
      console.log(`  LinkedIn: ${employee.linkedinUrl}`);
      
      // Every 10 profiles, close and reopen browser to avoid detection
      if (i > 0 && i % 10 === 0) {
        console.log('\n⏸ Reached 10 profiles - closing browser for 10 seconds...');
        await browser.close();
        await new Promise(resolve => setTimeout(resolve, 10000));
        
        console.log('🔄 Reopening browser...\n');
        const browserData = await createBrowser();
        browser = browserData.browser;
        page = browserData.page;
      }
      
      try {
        await page.goto(employee.linkedinUrl, { 
          waitUntil: 'domcontentloaded',
          timeout: 30000 
        });
        
        // Wait for content to load
        await page.waitForTimeout(3000);
        
        // Extract LinkedIn name and headline
        const linkedinData = await page.evaluate(() => {
          const cleanText = (v) => (v || '').replace(/\s+/g, ' ').trim();

          const isPlausibleName = (text) => {
            if (!text) return false;
            if (text.length < 3 || text.length > 80) return false;
            const lower = text.toLowerCase();
            const blocked = [
              'highlights',
              'about',
              'featured',
              'activity',
              'experience',
              'education',
              'skills',
              'interests'
            ];
            if (blocked.includes(lower)) return false;
            // Simple heuristic: names usually contain a space and no obvious UI words.
            if (!text.includes(' ')) return false;
            if (lower.includes('followers') || lower.includes('connections')) return false;
            return true;
          };

          const main = document.querySelector('main') || document.body;

          let name = null;
          let nameEl = null;
          const nameCandidates = Array.from(main.querySelectorAll('h1, h2'));
          for (const el of nameCandidates) {
            const text = cleanText(el.textContent);
            if (isPlausibleName(text)) {
              name = text;
              nameEl = el;
              break;
            }
          }
          
          const isPlausibleHeadline = (text) => {
            if (!text) return false;
            if (name && text === name) return false;
            if (text.length < 5) return false;
            if (text.length > 220) return false;
            // Avoid obvious non-headline snippets
            const lower = text.toLowerCase();
            if (lower.includes('followers') || lower.includes('connections')) return false;
            if (lower.includes('message') && lower.includes('connect')) return false;
            return true;
          };

          const looksLikeHeadline = (text) => {
            const lower = text.toLowerCase();
            return (
              text.includes('|') ||
              text.includes('@') ||
              /\sat\s/.test(lower) ||
              /\bssw\b/.test(lower)
            );
          };

          // Prefer headline from the same "top card" area as the name.
          let headline = null;
          const allEls = Array.from(main.querySelectorAll('*'));
          const startIdx = nameEl ? Math.max(0, allEls.indexOf(nameEl)) : 0;
          const endIdx = Math.min(allEls.length, startIdx + 500);
          for (let i = startIdx; i < endIdx; i++) {
            const el = allEls[i];
            if (!el) continue;

            // Skip headings and buttons/links; headline is usually plain text.
            const tag = el.tagName;
            if (tag === 'H1' || tag === 'H2' || tag === 'H3') continue;
            if (tag === 'BUTTON' || tag === 'A') continue;

            const text = cleanText(el.textContent);
            if (!text) continue;
            if (!looksLikeHeadline(text)) continue;
            if (!isPlausibleHeadline(text)) continue;

            headline = text;
            break;
          }

          // Fallback: broader scan for older profile layouts.
          if (!headline) {
            const headlineSelectors = [
              '.text-body-medium.break-words',
              '.pv-top-card--list-bullet .text-body-medium',
              '[class*="top-card"] .text-body-medium',
              '.pv-text-details__left-panel .text-body-medium',
              'div.text-body-medium:not(.text-body-small)',
              '[data-test-id*="headline"]',
              '[aria-label*="Headline" i]'
            ];

            for (const selector of headlineSelectors) {
              const elements = document.querySelectorAll(selector);
              for (const el of elements) {
                const text = cleanText(el.textContent);
                if (isPlausibleHeadline(text)) {
                  headline = text;
                  break;
                }
              }
              if (headline) break;
            }
          }

          // Last resort: OG description often matches the visible headline.
          if (!headline) {
            const og = document.querySelector('meta[property="og:description"]');
            const content = cleanText(og?.getAttribute('content'));
            if (looksLikeHeadline(content) && isPlausibleHeadline(content)) headline = content;
          }
          
          return { name, headline };
        });
        
        employee.linkedinName = linkedinData.name;
        employee.linkedinHeadline = linkedinData.headline;
        
        if (linkedinData.headline) {
          console.log(`  ✓ Name: ${linkedinData.name}`);
          console.log(`  ✓ Headline: ${linkedinData.headline}`);
        } else {
          console.log(`  ⚠ Could not find headline`);
        }
        
        // Save progress immediately after each successful scrape
        await saveProgress(employees);
        console.log(`  💾 Progress saved`);
        
      } catch (error) {
        employee.error = `Failed to scrape LinkedIn: ${error.message}`;
        console.log(`  ✗ Error: ${error.message}`);
        
        // Save even on error
        await saveProgress(employees);
        console.log(`  💾 Progress saved with error`);
      }
      
      // 10 second delay between profiles to avoid detection
      console.log(`  ⏱ Waiting 10 seconds before next profile...`);
      await page.waitForTimeout(10000);
    }
    
    // Print summary
    const withHeadlines = employees.filter(e => e.linkedinHeadline).length;
    const withUrls = employees.filter(e => e.linkedinUrl).length;
    const withErrors = employees.filter(e => e.error && e.linkedinUrl).length;
    
    console.log('\n' + '='.repeat(50));
    console.log('Summary:');
    console.log(`  Total employees: ${employees.length}`);
    console.log(`  With LinkedIn URLs: ${withUrls}`);
    console.log(`  Successfully scraped headlines: ${withHeadlines}`);
    console.log(`  Errors: ${withErrors}`);
    console.log('='.repeat(50));
    
  } catch (error) {
    console.error('\n✗ Error during scraping:', error);
    throw error;
  } finally {
    if (browser) {
      await browser.close();
    }
  }
}

// Run the scraper
scrapeLinkedInHeadlines()
  .then(() => {
    console.log('\n✓ LinkedIn headline scraping completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('✗ LinkedIn headline scraping failed:', error);
    process.exit(1);
  });
