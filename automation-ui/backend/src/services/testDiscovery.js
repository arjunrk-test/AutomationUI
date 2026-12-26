const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT_DIR, TEST_DIR } = require('../config');
const { loadBrowserConfig } = require('./browserConfig');
const { listSuites } = require('./suiteService');

let PLAYWRIGHT_CLI;
try {
  PLAYWRIGHT_CLI = require.resolve('@playwright/test/cli', { paths: [ROOT_DIR] });
} catch {
  PLAYWRIGHT_CLI = path.join(ROOT_DIR, 'node_modules', '@playwright/test', 'cli.js');
}

/**
 * Normalizes backslashes to forward slashes.
 */
const normalize = (f) => f.replace(/\\/g, '/');

/**
 * Discovers all test files directly under tests/ recursively.
 */
function discoverTestFiles(dir = TEST_DIR, base = '') {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const rel = base ? `${base}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...discoverTestFiles(full, rel));
    } else if (/\.(spec|test)\.(js|ts|mjs)$/.test(entry.name)) {
      results.push(normalize(rel));
    }
  }
  return results;
}

/**
 * Runs Playwright test listing to discover all tests, suites, and projects.
 */
function discoverAllTests() {
  const filesOnDisk = discoverTestFiles();
  const suites = listSuites();
  const browserPlan = loadBrowserConfig();

  // Run Playwright test listing
  let playwrightListing = null;
  let listingError = null;

  try {
    const res = spawnSync(process.execPath, [PLAYWRIGHT_CLI, 'test', '--list', '--reporter=json'], {
      cwd: ROOT_DIR,
      encoding: 'utf-8',
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env },
    });

    if (res.status === 0 && res.stdout) {
      playwrightListing = JSON.parse(res.stdout);
    } else {
      listingError = res.stderr || 'Failed to list tests';
    }
  } catch (err) {
    listingError = err.message;
  }

  // Parse discovered tests from Playwright listing
  const discoveredSpecs = [];
  if (playwrightListing && Array.isArray(playwrightListing.suites)) {
    const collect = (node, titlePath) => {
      for (const spec of node.specs ?? []) {
        const fullTitle = [...titlePath, spec.title].join(' ');
        const projects = (spec.tests ?? []).map((t) => t.projectName).filter(Boolean);
        discoveredSpecs.push({
          file: normalize(spec.file),
          title: fullTitle,
          line: spec.line,
          column: spec.column,
          projects: [...new Set(projects)],
        });
      }
      for (const child of node.suites ?? []) {
        collect(child, child.type === 'describe' ? [...titlePath, child.title] : titlePath);
      }
    };

    for (const fileSuite of playwrightListing.suites) {
      collect(fileSuite, []);
    }
  }

  // Map file and test suite memberships
  const testFilesMap = new Map();

  for (const file of filesOnDisk) {
    const matchingSpecs = discoveredSpecs.filter((s) => s.file === file || s.file.endsWith(`/${file}`));
    
    // Determine which suites this file belongs to
    const memberSuites = suites.filter((s) => {
      return s.files.some((f) => {
        const normF = normalize(f);
        return normF === file || file.startsWith(`${normF.replace(/\/+$/, '')}/`);
      });
    }).map((s) => s.name);

    testFilesMap.set(file, {
      file,
      name: path.basename(file),
      suites: memberSuites,
      testCount: matchingSpecs.length,
      tests: matchingSpecs.map((s) => {
        // Individual test suite membership
        const testMemberSuites = [
          ...memberSuites,
          ...suites.filter((st) => st.tests.includes(s.title)).map((st) => st.name),
        ];

        // Configured browser assignments
        const assignedBrowsers = browserPlan.tests[s.title] || browserPlan.defaultBrowsers;

        return {
          title: s.title,
          line: s.line,
          column: s.column,
          projects: s.projects,
          configuredBrowsers: assignedBrowsers,
          suites: [...new Set(testMemberSuites)],
        };
      }),
    });
  }

  const testFiles = Array.from(testFilesMap.values());
  const totalTests = testFiles.reduce((acc, f) => acc + f.testCount, 0);

  return {
    testFiles,
    totalFiles: testFiles.length,
    totalTests,
    supportedBrowsers: ['chrome', 'edge'],
    defaultBrowsers: browserPlan.defaultBrowsers,
    suitesCount: suites.length,
    listingError,
  };
}

module.exports = {
  discoverTestFiles,
  discoverAllTests,
};
