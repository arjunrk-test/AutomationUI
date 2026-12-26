# Automation Studio

**Automation Studio** is a professional, user-friendly localhost web application for the Playwright test automation framework. It allows QA engineers to configure browsers, manage suites, execute tests, stream logs in real time, and inspect interactive reports through a modern web UI without having to edit JSON configuration files or run CLI commands manually.

---

## 1. Prerequisites

- **Operating System**: Windows 10/11
- **Node.js**: v22.13 or newer
- **Browsers**: Google Chrome and/or Microsoft Edge installed on the local machine
- **Terminal/Shell**: Command Prompt or PowerShell

---

## 2. Quick Start & Everyday Launch

### One-Click Launch (Recommended)
Double-click or run from the project root:
```cmd
start-automation.bat
```
What this does:
1. Checks Node.js and npm, and installs missing packages (first start only).
2. Creates `.env.local` from `.env.example` if you don't have one.
3. Builds the web pages (first start only) and downloads code-server for God Mode if it isn't installed. If that download fails, everything except God Mode still works.
4. Starts the Jenkins Windows service, **if this computer has one**.
5. Starts the server in the background on `http://127.0.0.1:20000`, restarts it if it crashes, and opens your browser. You can close the window.

Stop it with `stop-automation.bat`. This also **stops the Jenkins Windows service**, if there is one.

Logs are in `%TEMP%\AutomationStudio\`.

### Start automatically when you log on to Windows (optional)
```powershell
powershell -ExecutionPolicy Bypass -File ".\scripts\install-startup-task.ps1"     # turn on
powershell -ExecutionPolicy Bypass -File ".\scripts\uninstall-startup-task.ps1"   # turn off
```

### Change the UI itself
```powershell
npm run studio:install     # once
npm run studio:build       # after every change in automation-ui/frontend
npm test --prefix automation-ui/backend   # the server's own tests
```

---

## 3. Application Features & Guide for QA Engineers

### 1. Dashboard
- **Discovered Tests**: View total discovered spec files and tests.
- **Configured Suites**: Review available JSON test suites.
- **Configured Browsers**: View active browsers (Chrome, Edge).
- **Latest Run Summary**: Quick glance at the latest pass/fail status, duration, and test counts.
- **Quick Launch**: Trigger any suite directly from the dashboard with one click.

### 2. Test Cases (`/test-cases`)
- Discovers test files dynamically directly from `tests/`.
- Search by file name, describe block, or test title.
- Filter by suite membership.
- Shows exact code line numbers and configured browser assignments.

### 3. Test Suites (`/test-suites`)
- Visual management of test suites in `test-plans/suites/<suite>.json` (e.g. `smoke.json`, `regression.json`).
- **Create New Suite**: Provide a suite name, choose workers (parallelism), retries, and pick spec files from the discovered list.
- **Edit Suite**: Update workers, retries, or toggle included spec files.
- **Delete Suite**: Removes suite file safely while preserving an atomic backup (`<suite>.json.bak`).

### 4. Browser Configuration (`/browser-config`)
- Source of truth: `test-plans/browsers.json`.
- **Default Browsers**: Choose default browsers (`Chrome`, `Edge`) for tests that do not have custom overrides.
- **Per-Test Overrides**: Assign specific browsers (`Chrome` only, `Edge` only, or both) to individual test titles.
- **Safety Safeguard**: Unsaved changes indicator and atomic file replacement with automatic `browsers.json.bak` backup.

### 5. Test Execution (`/test-execution`)
- Select any configured suite or choose **Run All Suites (`--all`)**.
- Execution options:
  - **Headed Mode**: Open the real browser window during execution (`--headed`).
  - **Email Notification**: Enable/disable automatic email reporting.
  - **Browser Override**: Force execution on Chrome or Edge only.
  - **Title Grep**: Run only tests matching a specific title substring (`-g`).
- **Single-Execution Lock**: Prevents conflicting concurrent runs. Only one test run is permitted at a time.
- **Live Console Streaming**: Live terminal streaming with line numbers, stderr highlighting, and auto-scroll.
- **Safe Cancellation**: Stop running tests cleanly at any time using child process tree termination (`taskkill /T /F`).
- **Direct Report Link**: Immediately open the generated interactive dashboard once the run completes.

### 6. Execution History (`/execution-history`)
- Historical run records collected atomically from `reports/history/`.
- Search and filter by Run ID or status.
- Review total tests, passed, failed, duration, and notification statuses (Email, Microsoft Teams).

### 7. Reports (`/reports`)
- Direct access to generated artifacts in `reports/<suite>/`:
  - **Interactive Dashboard (`dashboard.html`)**: Rich visual charts, failure diagnostics, screenshots, and timeline.
  - **Playwright HTML Report (`html/index.html`)**: Step-by-step traces, console logs, and network inspections.
  - **JUnit XML (`results.xml`)**: Standard XML report for CI integrations.
  - **JSON Results (`results.json`)**: Raw execution results.
  - **Email Preview (`email.html`)**: Preview of the formatted email notification.

### 8. Project Settings (`/project-settings`)
- View and update project parameters in `project.json` (Project Name, Description, Team, Environment, Application URL, Email recipients).
- **Environment variables**: Add, edit and delete the values in `.env.local`. The audit trail records that a value changed, never the value.

### 9. More pages
| Page | What it's for |
|---|---|
| API Flows | Build and run chains of API requests without code |
| Utilities | Browse and add locators, constants, URLs and actions |
| Comparison Tools | Compare JSON, PDF, Excel, Word and image files with an approved copy from `File Uploads/` |
| File Uploads | Manage and preview the files your tests use |
| CI / Jenkins | Watch builds, trigger them, edit the `Jenkinsfile` and simulate the pipeline. Enter your server under Connection Settings |
| MCP Servers | Connect AI tool servers (MCP) |
| AI Agents | Run AI command-line tools you have installed (Claude Code, Copilot, Antigravity, Ollama) |
| Terminal, God Mode | A terminal and a full VS Code in the browser |
| Help | The complete guide to every page |

---

## 4. Which Files QA Engineers May Edit

| Files You May Edit | Purpose |
|---|---|
| `tests/**/*.spec.js` | Write your Playwright test automation scripts |
| `utilities/` | Add custom page object models, locators, or helper functions |
| `.env.local` | Set your local credentials, passwords, or webhook URLs (kept locally on your machine) |

| Framework Files Do NOT Modify | Why |
|---|---|
| `scripts/run-suite.js` | Core suite execution and reporting engine |
| `utilities/browserPlan.js` | Playwright project and browser assignment mapper |
| `reporters/dashboard-reporter.js` | Generates the HTML dashboard |
| `playwright.config.js` | Root Playwright configuration |

---

## 5. Security & Safety Safeguards

1. **Localhost Only**: Backend server strictly binds to `127.0.0.1` and validates Host and Origin headers.
2. **Path Traversal Protection**: Sandbox path containment using `path.relative` and `fs.realpathSync` prevents directory traversal or symlink escapes.
3. **No Command Injection**: Processes are spawned strictly via `child_process.spawn` using validated argument arrays without shell interpolation.
4. **Secrets**: `.env.local` stays on your computer and is git-ignored. Anyone who can use your computer can open the UI and edit it, so lock your screen. AI agent sessions write MCP tokens to `.mcp.json` and `.agents/`; both are git-ignored too, so never commit or send them.
5. **Atomic Writes & Backups**: Configuration updates (`browsers.json`, `suites/*.json`, `project.json`) write to temporary files first and create `.bak` backups before replacement.

---

## 6. Troubleshooting

- **Port 20000 is occupied**:
  Another project's Studio may be running: run `stop-automation.bat` there. If another program uses the port, choose a different one:
  ```powershell
  powershell -ExecutionPolicy Bypass -File ".\scripts\startup-controller.ps1" -Port 4100
  powershell -ExecutionPolicy Bypass -File ".\scripts\shutdown-controller.ps1" -Port 4100
  ```
- **Tests fail with timeout on login**:
  Verify that `.env.local` contains valid credentials (`USER_USERNAME`, `USER_PASSWORD`, etc.) and that the environment URL (`https://your-application.example.com`) is reachable from your network.
- **Suite fails pre-flight check**:
  `scripts/run-suite.js` validates that every file and test title in a suite exists. Check spelling against your `*.spec.js` files and verify that `test-plans/browsers.json` gives them a browser.
