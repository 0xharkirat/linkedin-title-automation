const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');

/**
 * Interactive LinkedIn login to save authentication state
 * Run this once to authenticate, then the main scraper can reuse the session
 */
async function authenticateLinkedIn() {
  const authDir = path.join(__dirname, '.auth');
  const authFile = path.join(authDir, 'linkedin-state.json');
  
  // Create .auth directory if it doesn't exist
  try {
    await fs.mkdir(authDir, { recursive: true });
  } catch (error) {
    // Directory already exists
  }
  
  console.log('Starting LinkedIn authentication...\n');
  console.log('A browser window will open. Please:');
  console.log('1. Log in to LinkedIn with your credentials');
  console.log('2. Complete any security challenges');
  console.log('3. Wait until you see your LinkedIn feed');
  console.log('4. The session will be saved automatically\n');
  
  const browser = await chromium.launch({ 
    headless: false // Must be visible for manual login
  });
  
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });
  
  const page = await context.newPage();
  
  try {
    // Navigate to LinkedIn
    await page.goto('https://www.linkedin.com/login', { 
      waitUntil: 'domcontentloaded',
      timeout: 60000 
    });
    
    console.log('Waiting for you to log in...');

    // Wait up to 5 minutes for a successful login.
    // Using polling instead of waitForURL avoids flaky navigation aborts.
    const deadline = Date.now() + 300000;
    while (Date.now() < deadline) {
      const url = page.url();
      if (url.includes('/feed')) break;
      await page.waitForTimeout(1000);
    }

    if (!page.url().includes('/feed')) {
      throw new Error('Timeout waiting for LinkedIn feed after login');
    }
    
    console.log('\n✓ Login successful!');
    
    // Save the authentication state
    await context.storageState({ path: authFile });
    
    console.log(`✓ Authentication state saved to ${authFile}`);
    console.log('\nYou can now run the scraper with authenticated access:');
    console.log('  npm run scrape\n');
    
  } catch (error) {
    if (error.message.includes('Timeout')) {
      console.error('\n✗ Timeout: Please log in within 5 minutes and wait for the feed page to load');
    } else {
      console.error('\n✗ Authentication failed:', error.message);
    }
    throw error;
  } finally {
    await browser.close();
  }
}

// Run authentication
authenticateLinkedIn()
  .then(() => {
    console.log('✓ Authentication setup completed');
    process.exit(0);
  })
  .catch((error) => {
    console.error('✗ Authentication setup failed');
    process.exit(1);
  });
