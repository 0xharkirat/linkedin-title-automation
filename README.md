# LinkedIn Title Automation

Automation tool to extract and validate SSW employee LinkedIn headlines using Playwright.

## Overview

This project automates the process of:

1. Scraping employee information from https://www.ssw.com.au/people/
2. Extracting LinkedIn profile data (name and headline) for each employee
3. Validating headlines against SSW naming convention rules
4. Displaying results in a web-based dashboard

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
```json
[
  {
    "employeeName": "John Smith",
    "sswProfileUrl": "https://www.ssw.com.au/people/john-smith",
    "linkedinUrl": "https://www.linkedin.com/in/john-smith",
    "linkedinName": "John Smith",
    "linkedinHeadline": "SSW Software Engineer | .NET Specialist",
    "error": null
  }
]
```

### 4. Process and Validate LinkedIn Titles

Run the data processor to analyze headlines and validate against SSW rules:

```bash
npm run validate
```

This will:
- Read `employee-linkedin-data.json`
- Extract names from SSW profile URLs
- Validate LinkedIn headlines against SSW naming convention
- Save enhanced data to `data.json`
- Display summary statistics

**SSW LinkedIn Headline Rules:**

✅ **Correct Format:** Company name (SSW) should come BEFORE the job title
- ✓ "SSW Software Engineer"
- ✓ "SSW | Solution Architect"
- ✓ "SSW Chief Architect"

❌ **Incorrect Format:** Job title before company name
- ✗ "Software Engineer at SSW"
- ✗ "Solution Architect @ SSW"
- ✗ "Developer | SSW"

**Validation checks:**
- Does the headline contain "SSW"?
- Is "SSW" positioned before the job title?
- What specific issue exists (if any)?

**Enhanced output format (`data.json`):**
```json
[
  {
    "employeeName": "...",
    "sswProfileUrl": "https://www.ssw.com.au/people/john-smith",
    "linkedinUrl": "https://www.linkedin.com/in/john-smith",
    "linkedinName": "John Smith",
    "linkedinHeadline": "SSW Software Engineer",
    "error": null,
    "name": "John Smith",
    "hasCompanyName": true,
    "followsRule": true,
    "headlineIssue": null
  }
]
```

### 5. View Results in Dashboard

After processing, deploy the dashboard to GitHub Pages to view results:

1. **First time setup:**
   ```bash
   # Create GitHub repository and enable GitHub Pages
   # (See "GitHub Pages Deployment" section below)
   ```

2. **Update dashboard:**
   ```bash
   # After running npm run validate, commit and push
   git add data.json
   git commit -m "Update employee data"
   git push
   ```

3. **View dashboard:**
   - Navigate to `https://YOUR_USERNAME.github.io/YOUR_REPO_NAME/`
   - Click "Refresh Data" to see latest results
   - View statistics and compliance details

## GitHub Pages Deployment

### Initial Setup

1. **Create repository on GitHub:**
   ```bash
   git init
   git add index.html data.json .gitignore README.md
   git commit -m "Initial commit"
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPO_NAME.git
   git branch -M main
   git push -u origin main
   ```

2. **Enable GitHub Pages:**
   - Go to repository Settings → Pages
   - Under "Source", select `main` branch
   - Click Save
   - Your site will be available at: `https://YOUR_USERNAME.github.io/YOUR_REPO_NAME/`

### Regular Updates

```bash
# 1. Scrape latest data
npm run scrape
npm run scrape-linkedin

# 2. Process and validate
npm run validate

# 3. Deploy to GitHub Pages
git add data.json
git commit -m "Update employee data $(date +%Y-%m-%d)"
git push
```

The dashboard will automatically show updated data within seconds!

## Configuration

### Scraper Settings

Edit `scrape-employees.js` to configure:
- Default is headless; set `HEADED=1` to run with a visible browser window
- Timeouts and wait conditions
- Selectors for different page structures

### Data Processor

Edit `data-processor.js` to modify:
- Input file: `raw-data.json` (hardcoded)
- Output file: `data.json` (hardcoded)
- Validation rules and logic

## Output Files

- `employee-linkedin-data.json` - Scraped employee + LinkedIn data
- `data.json` - Processed and validated data (used by dashboard)
- `index.html` - Web dashboard for viewing results

## Dashboard Features

The web dashboard (`index.html`) displays:
- **Statistics:** Total employees, compliance percentages
- **Employee Table:** All employees with validation status
- **Validation Badges:** Visual indicators for compliance
- **Issue Details:** Specific problems with each headline
- **Manual Refresh:** Button to reload latest data

## Notes

### LinkedIn Scraping Considerations

- **Authentication:** Use `npm run login` to authenticate once. The script saves your session to `.auth/linkedin-state.json`
- **Session Expiry:** Session may expire after some time - just run `npm run login` again
- **Privacy:** Keep `.auth/` directory private (already in .gitignore)
- **Terms of Service:** Consider LinkedIn's Terms of Service when scraping
- **Rate Limiting:** The script includes delays to avoid rate limiting
- **Selectors:** LinkedIn frequently changes their HTML structure. Selectors may need updates.

### Troubleshooting

If scraping fails:
1. Check if SSW people page structure has changed
2. Verify LinkedIn is accessible
3. Try running in non-headless mode to see what's happening
4. Check for CAPTCHA or authentication requirements
5. Run `npm run login` if session expired

## File Structure

```
linkedin-title-automation/
├── .auth/                      # LinkedIn authentication (gitignored)
│   └── linkedin-state.json
├── node_modules/               # Dependencies (gitignored)
├── index.html                  # Web dashboard
├── data-processor.js           # Validation and processing logic
├── linkedin-auth.js            # LinkedIn authentication script
├── scrape-employees.js         # SSW people scraper
├── scrape-linkedin-headlines.js # LinkedIn headline scraper
├── employee-linkedin-data.json # Scraped data (gitignored except allowlisted)
├── data.json                  # Processed data (gitignored, except on gh-pages)
├── package.json               # Node.js configuration
├── .gitignore                 # Git ignore rules
└── README.md                  # This file
```

## Future Enhancements

- [ ] Add automated scheduling (GitHub Actions)
- [ ] Email notifications for non-compliant headlines
- [ ] Historical tracking of compliance over time
- [ ] Bulk LinkedIn message feature for reminders
- [ ] Export compliance reports to CSV/PDF
- [ ] Add retry logic for failed scrapes
- [ ] More sophisticated headline analysis

## License

ISC
