const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');

/**
 * Scrape SSW employee information from the people page
 * and their LinkedIn headlines
 */
async function scrapeEmployees() {
  const headed = process.env.HEADED === '1' || process.env.HEADED === 'true';
  const browser = await chromium.launch({ 
    headless: !headed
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
    
    console.log('Waiting 3 seconds for page to fully load...');
    await page.waitForTimeout(3000);
    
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
      
      function nameFromPeopleUrl(url) {
        try {
          const u = new URL(url);
          const parts = u.pathname.split('/').filter(Boolean);
          const idx = parts.indexOf('people');
          if (idx === -1 || !parts[idx + 1]) return '';
          const slug = parts[idx + 1];
          // Skip generic pages like /people/alumni
          if (slug === 'alumni') return '';
          return slug
            .split('-')
            .map(p => (p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : p))
            .join(' ');
        } catch {
          return '';
        }
      }

      profileLinks.forEach(link => {
        const href = link.href;
        
        // Skip if we've already processed this URL or if it's the main people page
        if (processedUrls.has(href) || href.endsWith('/people/') || href.endsWith('/people')) {
          return;
        }
        
        processedUrls.add(href);
        
        // Prefer a stable name derived from the URL slug.
        // The page markup contains nested images/HTML that can pollute textContent.
        const name = nameFromPeopleUrl(href);

        // Find a best-effort container for related links (e.g. LinkedIn icon).
        let container = link.closest('article, div[class*="card"], div[class*="profile"], li');
        if (!container) container = link.parentElement;
        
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
    
    const outputFile = 'employee-linkedin-data.json';

    // Load previous results if available
    let employeeData = [];
    try {
      const prev = await fs.readFile(outputFile, 'utf-8');
      employeeData = JSON.parse(prev);
    } catch (e) {
      employeeData = [];
    }

    // Create a map for fast lookup
    const processedMap = new Map();
    employeeData.forEach(e => {
      processedMap.set(e.sswProfileUrl, e);
    });

    // Ensure we have an entry for every employee and keep employeeName clean/up-to-date.
    for (const employee of employees) {
      const existing = processedMap.get(employee.sswProfileUrl);
      if (existing) {
        existing.employeeName = employee.name;
        existing.sswProfileUrl = employee.sswProfileUrl;
        processedMap.set(employee.sswProfileUrl, existing);
      } else {
        processedMap.set(employee.sswProfileUrl, {
          employeeName: employee.name,
          sswProfileUrl: employee.sswProfileUrl,
          linkedinUrl: employee.linkedinUrl || null,
          linkedinName: null,
          linkedinHeadline: null,
          error: null
        });
      }
    }

    for (let i = 0; i < employees.length; i++) {
      const employee = employees[i];
      const result = processedMap.get(employee.sswProfileUrl);

      // Skip visiting the profile if we already have a LinkedIn URL.
      if (result && result.linkedinUrl) {
        continue;
      }

      console.log(`\nProcessing ${i + 1}/${employees.length}: ${employee.name}`);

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

      // Add or update result in employeeData
      employeeData = Array.from(processedMap.values());

      // Save after each profile
      await fs.writeFile(
        outputFile, 
        JSON.stringify(employeeData, null, 2),
        'utf-8'
      );
      console.log(`  💾 Progress saved`);

      // Small delay to avoid rate limiting
      await page.waitForTimeout(1000);
    }

    console.log(`\n✓ Saved results to ${outputFile}`);
    console.log(`Total employees: ${employeeData.length}`);
    console.log(`With LinkedIn URLs: ${employeeData.filter(e => e.linkedinUrl).length}`);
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
