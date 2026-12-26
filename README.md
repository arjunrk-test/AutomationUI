# Automation Studio (template)

A complete test automation project: a **Playwright framework** plus **Automation Studio**, a web UI that runs on your own computer to write, run and report on tests.

The framework is a ready-to-use test automation framework built on [Playwright](https://playwright.dev) (JavaScript), for testing web applications and their APIs. Start a new project from this template, add your tests, and you get:

- **Automation Studio**: dashboard, code editor, test runner with live logs, suites, history, reports, comparison tools, Jenkins and settings, all in the browser.
- **File comparison**: PDF, Excel, Word, JSON and image comparison, from the UI or in tests.
- **Browser selection per test**: Chrome, Edge or both, set in one JSON file (`test-plans/browsers.json`), with no annotations in test code.
- **TestNG-style suites**: `test-plans/suites/*.json` (like `testng.xml`), run with `suite.bat smoke` (like `testng.bat`), or every suite with `suite.bat --all`.
- **Reports**: a colourful self-contained dashboard (charts, execution timeline, failures, every test's steps, errors and screenshots), plus the Playwright HTML report, JUnit XML and JSON. Several suites in one run also get one consolidated dashboard.
- **Email reports** with charts and the dashboard attached (SMTP, e.g. Microsoft 365).
- **Microsoft Teams reporting**: a result card per run in your project's channel, via Teams Workflows (free), with Run IDs and history.
- **API testing**: tests organised by HTTP method, a request log in every report, and **flows** that link requests across methods (POST → GET → DELETE) in plain JSON.

**New here? Read [AUTOMATION-UI-GUIDE.md](AUTOMATION-UI-GUIDE.md)**: what this is, how to start it, stop it and use it. For writing tests in depth, continue with [FRAMEWORK-GUIDE.md](FRAMEWORK-GUIDE.md).

The template contains no real project's tests or settings. It ships with a small demo application (`sample-app/`) and example tests for it, so every feature works right after installation. Replace them with your own.

## Requirements

- [Node.js](https://nodejs.org) 22.13 or newer (22 or 24 LTS recommended)
- Google Chrome and/or Microsoft Edge installed (tests run in the real branded browsers)
- Windows 10/11 for the UI launcher and `suite.bat`. The framework alone also runs on macOS/Linux with `npm run suite -- <name>`

## Quick start

1. Copy this folder to where you keep your projects (and run `git init` in it if you want version control).
2. Double-click **`start-automation.bat`**.

The first start takes a few minutes: it installs the packages, creates `.env.local` from `.env.example`, builds the UI and downloads the optional in-browser VS Code ("God Mode"). Then <http://127.0.0.1:20000> opens. Later starts take seconds.

3. In the UI, click **Execute Suite**, choose **smoke** and run it: 3 example tests pass against the demo application.
4. In **Project Settings**, enter your project's name and settings. Then [connect your own application](FRAMEWORK-GUIDE.md#4-connect-your-own-application).

Stop it with **`stop-automation.bat`**.

> **Good to know**
> - If this computer has a **Jenkins Windows service**, the start script starts it and the stop script **stops it** (Windows may ask for administrator rights). Don't use `stop-automation.bat` on a shared Jenkins server.
> - One project's Studio can run at a time, because they all use port 20000. Stop one before starting another.

### Without the UI

```powershell
npm ci                               # install
copy .env.example .env.local         # create your settings file (macOS/Linux: cp)
npm run test:list                    # list the example tests
.\suite.bat smoke                    # run a suite against the demo application
start reports/smoke/dashboard.html   # open the report
```

Then connect your own application: [FRAMEWORK-GUIDE.md, section 4](FRAMEWORK-GUIDE.md#4-connect-your-own-application).

## Settings (`.env.local`)

All secrets and machine-specific settings live in **`.env.local`** in the project root. Create it by copying **`.env.example`**, which lists every variable: the application's address, a login per role, API, email and Teams settings.

Fill in only what you use. On CI, set the same names as secret environment variables. **Never commit `.env.local`**: it's listed in `.gitignore`, keep it there. `.env.example` is committed, so never put a real secret in it.

## Project structure

```
├── start-automation.bat               Start Automation Studio (the UI)
├── stop-automation.bat                Stop it
├── automation-ui/
│   ├── backend/                       The local server (Express, port 20000, this computer only)
│   └── frontend/                      The web pages (React)
├── AUTOMATION-UI-GUIDE.md             Start here: the UI, for complete beginners
├── FRAMEWORK-GUIDE.md                 Complete guide to the test framework
├── .github/workflows/playwright.yml   Run the tests on GitHub Actions
├── Jenkinsfile                        Run a suite on Jenkins
├── docs/                              Documentation (start with docs/README.md)
├── reporters/                         The dashboard reporter and its page template
├── scripts/
│   ├── run-suite.js                   The suite runner (what suite.bat calls)
│   ├── send-report.js                 Report email
│   ├── report-charts.js               Charts for the email
│   ├── combine-dashboards.js          One dashboard for several suites
│   ├── *.ps1                          Start, supervise and stop the UI; optional start at Windows logon
│   └── notifications/                 Email + Teams notifications, Run IDs, run history
├── test-plans/
│   ├── browsers.json                  Which browser(s) each test runs in
│   └── suites/                        One JSON file per suite (see its README)
├── tests/
│   ├── *.spec.js                      Your UI tests
│   └── api/
│       ├── support/                   API fixtures, request logging, step registry
│       ├── flows/                     Flow runner (+ your *.flow.json flows)
│       └── <get|post|put|...>/        Your API tests and steps, one folder per method
├── utilities/
│   ├── browserPlan.js                 Builds the browser projects and applies suites
│   ├── globalUrl.js                   Your page URLs
│   ├── globalElements.js              Your locators
│   ├── globalConstants.js             Expected texts and test data
│   ├── globalActions.js               Reusable steps: log in, upload, sign, dates
│   ├── globalApi.js                   Your API endpoints and authentication
│   └── *Compare.js, pdf/              PDF, Excel, Word, JSON and image comparison
├── File Uploads/                      Files your tests upload, and approved files to compare with
├── sample-app/                        The demo application (delete it when you no longer need it)
├── .env.example                       Template for .env.local
├── .env.local                         Secrets and settings (you create it; git-ignored)
├── playwright.config.js               Playwright settings
├── project.json                       Project details, email and Teams settings
└── suite.bat                          Run suites on Windows
```

## Common commands

| Command | What it does |
|---|---|
| `npm test` | Run every test |
| `npm run test:list` | List tests and their browsers without running them |
| `npm run test:ui` | Playwright UI mode (best for writing and debugging tests) |
| `npm run test:api` | Run only the API tests |
| `.\suite.bat <suite>` | Run a suite: reports, email, Teams |
| `.\suite.bat --all` | Run every suite, one combined email and Teams card |
| `.\suite.bat <suite> --no-email --no-teams` | Run a suite without notifications |
| `npm run test:teams` | Send a sample card to the Teams channel |
| `npm run notify -- <suite>` | Re-send the notifications for a suite's last results |
| `npm run sample-app` | Start the demo application to look at it yourself |
| `npm run codegen -- <url>` | Record a test by clicking through the application |

## Before you share your own copy

These are created on each computer and are in `.gitignore`. If you share the project as a **zip** instead of through git, delete them first:

- `.env.local`, `.mcp.json` and `.agents/`: they can contain real passwords and API tokens
- `audit-log.json`, `reports/`, `test-plans/jenkins-config.json`, `test-plans/mcp-servers.json`, `test-plans/agent-workspaces.json`: your history and machine settings
- every `node_modules/` folder

## Documentation

Everything is explained in [docs/](docs/README.md): setup, writing UI and API tests, browser selection, suites, reports, email, Teams, CI and troubleshooting.
