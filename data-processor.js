// data-processor.js
// Run this script to analyze your data and add validation fields
// Usage: node data-processor.js input.json output.json

const fs = require('fs');

function extractNameFromUrl(url) {
    try {
        const match = url.match(/\/people\/([^\/]+)/);
        if (match && match[1]) {
            const nameParts = match[1].split('-');
            return nameParts
                .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
                .join(' ');
        }
    } catch (e) {
        console.error('Error extracting name from URL:', e);
    }
    return '';
}

function analyzeLinkedInHeadline(headline) {
    if (!headline || headline === 'N/A') {
        return {
            hasCompanyName: false,
            followsRule: false,
            issue: 'No headline provided'
        };
    }

    const headlineLower = headline.toLowerCase();
    
    // Check if SSW is mentioned
    const hasSSW = headlineLower.includes('ssw');
    
    if (!hasSSW) {
        return {
            hasCompanyName: false,
            followsRule: false,
            issue: 'No company name (SSW) in headline'
        };
    }

    // Check if SSW comes before the title (proper format)
    // Proper format examples:
    // "SSW Software Engineer"
    // "SSW | Solution Architect"
    // "SSW France CEO"
    
    // Improper format examples:
    // "Solution Architect at SSW"
    // "Solution Architect @ SSW"
    // "Software Engineer | SSW"
    
    // Find position of SSW
    const sswIndex = headlineLower.indexOf('ssw');
    
    // Split by common separators to check structure
    const beforeSSW = headline.substring(0, sswIndex).trim();
    const afterSSW = headline.substring(sswIndex + 3).trim();
    
    // Check if there's substantial content before SSW (job title before company)
    // This would be the WRONG format
    const hasContentBeforeSSW = beforeSSW.length > 10 || 
                                 beforeSSW.match(/\b(engineer|architect|developer|manager|ceo|director|consultant|designer)\b/i);
    
    if (hasContentBeforeSSW) {
        return {
            hasCompanyName: true,
            followsRule: false,
            issue: 'Company name comes after job title (should be: SSW [Title])'
        };
    }
    
    // Check if SSW is at the beginning or very early in the headline
    if (sswIndex < 20 && afterSSW.length > 0) {
        return {
            hasCompanyName: true,
            followsRule: true,
            issue: null
        };
    }
    
    return {
        hasCompanyName: true,
        followsRule: false,
        issue: 'Unusual format - review manually'
    };
}

function processData(inputData) {
    return inputData.map(item => {
        // Extract name from SSW profile URL
        const nameFromUrl = extractNameFromUrl(item.sswProfileUrl || '');
        
        // Analyze LinkedIn headline
        const headlineAnalysis = analyzeLinkedInHeadline(item.linkedinHeadline);
        
        // Return enhanced item with new fields
        return {
            ...item,
            name: nameFromUrl || item.linkedinName || 'Unknown',
            hasCompanyName: headlineAnalysis.hasCompanyName,
            followsRule: headlineAnalysis.followsRule,
            headlineIssue: headlineAnalysis.issue
        };
    });
}

// Main execution
if (require.main === module) {
    // Hardcoded file paths
    const inputFile = 'employee-linkedin-data.json';
    const outputFile = 'data.json';
    
    try {
        // Read input file
        const rawData = fs.readFileSync(inputFile, 'utf8');
        const inputData = JSON.parse(rawData);
        
        // Process data
        const processedData = processData(inputData);
        
        // Write output file
        fs.writeFileSync(outputFile, JSON.stringify(processedData, null, 2));
        
        // Generate summary
        const total = processedData.length;
        const withCompany = processedData.filter(i => i.hasCompanyName).length;
        const followingRule = processedData.filter(i => i.followsRule).length;
        const noHeadline = processedData.filter(i => i.headlineIssue === 'No headline provided').length;
        
        console.log('\n✅ Data processed successfully!');
        console.log(`📊 Summary:`);
        console.log(`   Total employees: ${total}`);
        console.log(`   With SSW in headline: ${withCompany} (${Math.round(withCompany/total*100)}%)`);
        console.log(`   Following rule (SSW before title): ${followingRule} (${Math.round(followingRule/total*100)}%)`);
        console.log(`   No headline: ${noHeadline}`);
        console.log(`\n📁 Output saved to: ${outputFile}`);
        
    } catch (error) {
        console.error('❌ Error:', error.message);
        process.exit(1);
    }
}

// Export for use as module
module.exports = { processData, analyzeLinkedInHeadline, extractNameFromUrl };