const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');

/**
 * Scrape SSW employee information from the people page
 * and their LinkedIn headlines
 */
async function scrapeEmployees() {
  const browser = await chromium.launch({ 
    headless: false // Set to true for production
  });
  
  // Check if authentication state exists
  const authFile = path.join(__dirname, '.auth', 'linkedin-state.json');
  let contextOptions = {
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  };
  
  try {
    await fs.access(authFile);
    contextOptions.storageState = authFile;
    console.log('✓ Using saved LinkedIn authentication\n');
  } catch (error) {
    console.log('⚠ No saved authentication found. LinkedIn may require login.');
    console.log('  Run "npm run login" first to authenticate\n');
  }
  
  const context = await browser.newContext(contextOptions);
  
  const page = await context.newPage();
  
  try {
    console.log('Navigating to SSW people page...');
    await page.goto('https://www.ssw.com.au/people/', { 
      waitUntil: 'networkidle',
      timeout: 60000 
    });
    
    console.log('Waiting 10 seconds for page to fully load...');
    await page.waitForTimeout(10000);
    
    console.log('Extracting employee information...');
    
    // Take a screenshot for debugging
    await page.screenshot({ path: 'ssw-people-page.png', fullPage: true });
    console.log('Screenshot saved as ssw-people-page.png');
    
    // Extract employee data from the page
    const employees = await page.evaluate(() => {
      const results = [];
      
      // Find all profile links on the page
      const profileLinks = document.querySelectorAll('a[href*="/people/"]');
      console.log('Found profile links:', profileLinks.length);
      
      // Process each profile link to find associated employee data
      const processedUrls = new Set();
      
      profileLinks.forEach(link => {
        const href = link.href;
        
        // Skip if we've already processed this URL or if it's the main people page
        if (processedUrls.has(href) || href.endsWith('/people/') || href.endsWith('/people')) {
          return;
        }
        
        processedUrls.add(href);
        
        // Try to find the employee card/container for this link
        let container = link.closest('article, div[class*="card"], div[class*="profile"], li');
        if (!container) {
          container = link.parentElement;
        }
        
        // Extract name - try multiple approaches
        let name = '';
        const nameEl = container.querySelector('h1, h2, h3, h4, h5, [class*="name"], [class*="title"]');
        if (nameEl) {
          name = nameEl.textContent.trim();
        } else {
          // Fallback to link text or alt text
          name = link.textContent.trim() || link.querySelector('img')?.alt || '';
        }
        
        // Try to find LinkedIn link in the same container
        let linkedinUrl = '';
        const linkedinLink = container.querySelector('a[href*="linkedin.com"]');
        if (linkedinLink) {
          linkedinUrl = linkedinLink.href;
        }
        
        if (name && href) {
          results.push({
            name: name,
            sswProfileUrl: href,
            linkedinUrl: linkedinUrl
          });
        }
      });
      
      return results;
    });
    
    console.log(`Found ${employees.length} employees`);
    
    // Log first few employees for verification
    if (employees.length > 0) {
      console.log('\nFirst 3 employees found:');
      employees.slice(0, 3).forEach(emp => {
        console.log(`  - ${emp.name}`);
        console.log(`    SSW: ${emp.sswProfileUrl}`);
      });
    } else {
      console.log('\n⚠️ No employees found! Check ssw-people-page.png to debug.');
    }
    
    // Step 1: Visit each SSW profile page to extract LinkedIn URL
    const employeeData = [];
    
    for (let i = 0; i < employees.length; i++) {
      const employee = employees[i];
      console.log(`\nProcessing ${i + 1}/${employees.length}: ${employee.name}`);
      
      const result = {
        employeeName: employee.name,
        sswProfileUrl: employee.sswProfileUrl,
        linkedinUrl: null,
        linkedinName: null,
        linkedinHeadline: null,
        error: null
      };
      
      try {
        // Visit the SSW profile page
        console.log(`  Visiting: ${employee.sswProfileUrl}`);
        await page.goto(employee.sswProfileUrl, { 
          waitUntil: 'domcontentloaded',
          timeout: 30000 
        });
        
        await page.waitForTimeout(2000);
        
        // Extract LinkedIn URL from the profile page
        const linkedinUrl = await page.evaluate(() => {
          // Look for <li class="social linkedin"><a href="...">LinkedIn</a></li>
          const linkedinLi = document.querySelector('li.social.linkedin a, li.linkedin a, a[href*="linkedin.com/in/"]');
          return linkedinLi ? linkedinLi.href : null;
        });
        
        if (linkedinUrl) {
          result.linkedinUrl = linkedinUrl;
          console.log(`  ✓ LinkedIn URL: ${linkedinUrl}`);
        } else {
          result.error = 'No LinkedIn URL found on profile page';
          console.log(`  ✗ No LinkedIn URL found`);
        }
        
      } catch (error) {
        result.error = `Failed to load profile: ${error.message}`;
        console.log(`  ✗ Error: ${error.message}`);
      }
      
      employeeData.push(result);
      
      // Small delay to avoid rate limiting
      await page.waitForTimeout(1000);
    }
    
    /* ===== COMMENTED OUT: LinkedIn scraping (Step 2 - to be enabled later) =====
    
    // Step 2: Visit each LinkedIn profile to get their headline
    for (let i = 0; i < employeeData.length; i++) {
      const employee = employeeData[i];
      
      if (!employee.linkedinUrl) {
        continue;
      }
      
      console.log(`\nScraping LinkedIn ${i + 1}/${employeeData.length}: ${employee.employeeName}`);
      
      try {
        await page.goto(employee.linkedinUrl, { 
          waitUntil: 'domcontentloaded',
          timeout: 30000 
        });
        
        await page.waitForTimeout(2000);
        
        const linkedinData = await page.evaluate(() => {
          // Try multiple selectors for name
          const nameSelectors = [
            'h1.text-heading-xlarge',
            'h1[class*="top-card"]',
            'h1.inline',
            '.pv-text-details__left-panel h1'
          ];
          
          let name = null;
          for (const selector of nameSelectors) {
            const el = document.querySelector(selector);
            if (el) {
              name = el.textContent.trim();
              break;
            }
          }
          
          // Try multiple selectors for headline
          const headlineSelectors = [
            '.text-body-medium.break-words',
            '.pv-top-card--list-bullet .text-body-medium',
            '[class*="top-card"] .text-body-medium',
            '.pv-text-details__left-panel .text-body-medium'
          ];
          
          let headline = null;
          for (const selector of headlineSelectors) {
            const el = document.querySelector(selector);
            if (el && el.textContent.trim() !== name) {
              headline = el.textContent.trim();
              break;
            }
          }
          
          return { name, headline };
        });
        
        employee.linkedinName = linkedinData.name;
        employee.linkedinHeadline = linkedinData.headline;
        
        console.log(`  ✓ LinkedIn headline: ${linkedinData.headline}`);
        
      } catch (error) {
        console.log(`  ✗ Error: ${error.message}`);
      }
      
      await page.waitForTimeout(1000);
    }
    
    ===== END COMMENTED SECTION ===== */
    
    // Save results to JSON
    const outputFile = 'employee-linkedin-data.json';
    await fs.writeFile(
      outputFile, 
      JSON.stringify(employeeData, null, 2),
      'utf-8'
    );
    
    console.log(`\n✓ Saved results to ${outputFile}`);
    console.log(`Total employees: ${employeeData.length}`);
    console.log(`With LinkedIn data: ${employeeData.filter(e => e.linkedinHeadline).length}`);
    console.log(`Errors: ${employeeData.filter(e => e.error).length}`);
    
  } catch (error) {
    console.error('Error during scraping:', error);
    throw error;
  } finally {
    await browser.close();
  }
}

// Run the scraper
scrapeEmployees()
  .then(() => {
    console.log('✓ Scraping completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('✗ Scraping failed:', error);
    process.exit(1);
  });
