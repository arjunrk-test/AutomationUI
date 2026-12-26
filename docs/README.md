# Automation Framework: Documentation

This folder explains how the test automation framework works and how to use it day to day. It's written for people who are new to the project, and it assumes no prior knowledge of Playwright.

The framework is built on [Playwright](https://playwright.dev) (JavaScript) and adds a few things you may know from a Selenium + TestNG setup:

- **Choose the browser per test** (Chrome, Edge or both) from one JSON file, with no annotations in the test code.
- **Test suites** like `testng.xml`, run with `suite.bat` like `testng.bat`, one suite or all of them.
- **Reports**: a colourful dashboard with charts and a timeline, plus HTML, JUnit XML and JSON for every suite run, and one consolidated dashboard when several suites run.
- **Email reports** with colour charts, sent automatically to the project's mailing list.
- **API testing**: tests organised by HTTP method, and **flows** that link requests across methods.
- **Microsoft Teams reporting**: every suite run posts a result card to the project's Teams channel.

## Where to start

**New here? Start with the [Framework guide](../FRAMEWORK-GUIDE.md)**: one document that takes you from installation to your own tests. The documents below cover each topic in depth (there is no number 12):

For the web UI, read the [Automation Studio guide](../automation-ui/README.md).

| # | Document | What you'll learn |
|---|---|---|
| 1 | [Overview](01-overview.md) | What the framework does, how the parts fit together, what every folder and file is for |
| 2 | [Setup](02-setup.md) | Installing everything on your machine and doing your first run |
| 3 | [Writing tests](03-writing-tests.md) | How to write a UI test, where URLs and locators go, naming rules |
| 4 | [Browser selection](04-browser-selection.md) | Choosing which browser(s) each test runs in (`browsers.json`) |
| 5 | [Test suites](05-test-suites.md) | Grouping tests into suites like smoke and regression (the `testng.xml` equivalent) |
| 6 | [Running tests](06-running-tests.md) | Every way to run tests: all, one suite, one test, one browser, headed, debug |
| 7 | [Reports](07-reports.md) | Where reports are saved and how to read them to debug a failure |
| 8 | [Email reports](08-email-reports.md) | `project.json`, mailing lists, SMTP login, charts |
| 9 | [CI with GitHub Actions](09-ci-github-actions.md) | How tests run automatically on GitHub |
| 10 | [Troubleshooting](10-troubleshooting.md) | Common errors and how to fix them |
| 11 | [API testing](11-api-testing.md) | Connecting to your API, the folder per method, writing API tests |
| 13 | [API flows](13-api-flows.md) | Linking requests from different methods into one scenario (POST → GET → DELETE) |
| 14 | [Teams reporting](14-teams-reporting.md) | Posting run results to a Microsoft Teams channel: setup, Run IDs, history, more projects |
| 15 | [Testability guidelines for developers](15-testability-guidelines.md) | What the application's developers can do so pages are easy to automate: test data, labels, names and identifiers |

## Quick reference

```powershell
npm ci                                   # install dependencies (first time, or after package.json changes)
npm run test:list                        # show which tests run in which browser, without running them
npm test                                 # run every test
.\suite.bat smoke                        # run the smoke suite, save reports, send the email / Teams card
.\suite.bat regression --no-email        # run the regression suite without sending email
.\suite.bat smoke --headed               # watch the browser while the suite runs
.\suite.bat --all                        # run EVERY suite one after another, ONE combined email / card
.\suite.bat smoke api                    # run chosen suites one after another
npm run test:api                         # run all API tests (no suite)
npm run test:teams                       # send a sample result card to the Teams channel
.\suite.bat smoke --no-teams             # run without posting to Teams
start reports/smoke/dashboard.html               # open the dashboard of the last smoke run
npx playwright show-report reports/smoke/html   # open the Playwright HTML report (traces)
```

## The files you will edit most

| File | Why you edit it |
|---|---|
| `tests/*.spec.js` | Writing and changing UI tests |
| `utilities/globalUrl.js` | Adding a page URL |
| `utilities/globalElements.js` | Adding a locator (element) |
| `utilities/globalConstants.js` | Changing expected texts and test data |
| `utilities/globalActions.js` | Adding steps that several tests share |
| `test-plans/browsers.json` | Choosing the browser(s) for a test |
| `test-plans/suites/*.json` | Adding a test to a suite, or creating a new suite |
| `project.json` | Project name, environment, email recipients, Teams projects |
| `tests/api/<method>/*.spec.js` | Writing API tests |
| `tests/api/<method>/*.steps.js` | Adding reusable API requests (steps) |
| `tests/api/flows/*.flow.json` | Linking API steps into a flow |
| `utilities/globalApi.js` | Adding an API endpoint |
| `.env.local` | Your SMTP login, Teams webhook URL and API settings (on your machine only, never committed) |
