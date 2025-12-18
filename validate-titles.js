const fs = require('fs').promises;

/**
 * Validate LinkedIn headlines against SSW rules
 * TODO: Define SSW rules for LinkedIn headlines
 */
async function validateTitles() {
  try {
    // Read the employee data
    const data = await fs.readFile('employee-linkedin-data.json', 'utf-8');
    const employees = JSON.parse(data);
    
    console.log('Validating LinkedIn headlines against SSW rules...\n');
    
    // TODO: Define SSW rules
    const rules = {
      // Example rules - to be defined
      mustContainSSW: false,
      mustStartWithRole: false,
      bannedWords: [],
      preferredFormat: null
    };
    
    const results = employees.map(employee => {
      const validation = {
        ...employee,
        validationStatus: 'pending',
        validationIssues: []
      };
      
      if (!employee.linkedinHeadline) {
        validation.validationStatus = 'no_data';
        validation.validationIssues.push('No LinkedIn headline available');
        return validation;
      }
      
      const headline = employee.linkedinHeadline;
      
      // Example validation (placeholder)
      // TODO: Implement actual SSW rules
      
      // Check if headline contains SSW
      if (rules.mustContainSSW && !headline.toLowerCase().includes('ssw')) {
        validation.validationIssues.push('Headline does not contain "SSW"');
      }
      
      // Check for banned words
      for (const bannedWord of rules.bannedWords) {
        if (headline.toLowerCase().includes(bannedWord.toLowerCase())) {
          validation.validationIssues.push(`Headline contains banned word: "${bannedWord}"`);
        }
      }
      
      // Set validation status
      validation.validationStatus = validation.validationIssues.length === 0 
        ? 'passed' 
        : 'failed';
      
      return validation;
    });
    
    // Save validation results
    await fs.writeFile(
      'validation-results.json',
      JSON.stringify(results, null, 2),
      'utf-8'
    );
    
    // Print summary
    const summary = {
      total: results.length,
      passed: results.filter(r => r.validationStatus === 'passed').length,
      failed: results.filter(r => r.validationStatus === 'failed').length,
      noData: results.filter(r => r.validationStatus === 'no_data').length
    };
    
    console.log('Validation Summary:');
    console.log(`  Total employees: ${summary.total}`);
    console.log(`  Passed: ${summary.passed}`);
    console.log(`  Failed: ${summary.failed}`);
    console.log(`  No data: ${summary.noData}`);
    
    console.log('\n✓ Validation results saved to validation-results.json');
    
  } catch (error) {
    console.error('Error during validation:', error);
    throw error;
  }
}

// Run validation
validateTitles()
  .then(() => {
    console.log('✓ Validation completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('✗ Validation failed:', error);
    process.exit(1);
  });
