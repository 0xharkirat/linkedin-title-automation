# LinkedIn Title Automation

Automation tool to extract and validate SSW employee LinkedIn headlines using Playwright.

## Overview

This project automates the process of:
1. Scraping employee information from https://www.ssw.com.au/people/
2. Extracting LinkedIn profile data (name and headline) for each employee
3. Validating headlines against SSW rules
4. Outputting results in JSON format

## Setup

### Prerequisites
- Node.js (v16 or higher)
- npm or yarn

### Installation

```bash
# Install dependencies
npm install

# Install Playwright browsers
npx playwright install chromium
```

## Usage

### 1. Authenticate with LinkedIn (First Time Only)

Before scraping, you need to log in to LinkedIn once to save your session:

```bash
npm run login
```

This will:
- Open a browser window
- Navigate to LinkedIn login page
- Wait for you to manually log in
- Save your authentication state to `.auth/linkedin-state.json`
- This session will be reused for future scrapes

**Note:** You only need to do this once, unless your session expires.

### 2. Scrape Employee Data from SSW

Run the scraper to collect employee information and LinkedIn URLs:

```bash
npm run scrape
```

This will:
- Navigate to the SSW people page
- Extract employee names and SSW profile URLs
- Visit each SSW profile to get LinkedIn URLs
- Save results to `employee-linkedin-data.json`

### 3. Scrape LinkedIn Headlines

After getting the LinkedIn URLs, scrape the headlines:

```bash
npm run scrape-linkedin
```

This will:
- Read the existing `employee-linkedin-data.json`
- Visit each LinkedIn profile
- Extract the name and headline/bio
- Update the JSON file with the results

**Output format:**
### 4. Validate LinkedIn Titles
[
  {
    "employeeName": "John Smith",
    "sswProfileUrl": "https://www.ssw.com.au/people/john-smith",
    "linkedinUrl": "https://www.linkedin.com/in/john-smith",
    "linkedinName": "John Smith",
    "linkedinHeadline": "Software Engineer at SSW",
    "error": null
  }
]
```

### 2. Validate LinkedIn Titles

Run the validator to check headlines against SSW rules:

```bash
npm run validate
```

This will:
- Read the scraped data
- Apply SSW rules to each headline
- Generate a validation report
- Save results to `validation-results.json`

## Configuration

### Scraper Settings

Edit `scrape-employees.js` to configure:
- `headless: false` - Set to `true` for headless mode
- Timeouts and wait conditions
- Selectors for different page structures

### Validation Rules

Edit `validate-titles.Use `npm run login` to authenticate once. The script saves your session to `.auth/linkedin-state.json`
  - Session may expire after some time - just run `npm run login` again
  - Keep `.auth/` directory private (already in .gitignore)
  - Consider LinkedIn's Terms of Service when scraping
- Role-specific rules

**TODO: Define SSW LinkedIn headline rules**

## Output Files

- `employee-linkedin-data.json` - Raw scraped data
- `validation-results.json` - Validation results with issues

## Notes

### LinkedIn Scraping Considerations

- **Authentication**: LinkedIn may require login for full access. You may need to:
  - Add authentication flow to the script
  - Use saved browser contexts with cookies
  - Consider LinkedIn's Terms of Service

- **Rate Limiting**: The script includes delays to avoid rate limiting
- **Selectors**: LinkedIn frequently changes their HTML structure. Selectors may need updates.

### Troubleshooting

If scraping fails:
1. Check if SSW people page structure has changed
2. Verify LinkedIn is accessible
3. Try running in non-headless mode to see what's happening
4. Check for CAPTCHA or authentication requirements

## Future Enhancements

- [ ] Add LinkedIn authentication
- [ ] Implement comprehensive SSW rules
- [ ] Add reporting/dashboard
- [ ] Schedule automated checks
- [ ] Send notifications for non-compliant headlines
- [ ] Add retry logic for failed scrapes
