# Automation UI: the complete guide

This guide is for someone who has never seen this project. It explains what the Automation UI is, how to start it, how to stop it and how to use it. Follow sections 1 to 5 in order the first time; use the rest when you need it.

If you are an AI assistant, read the whole file. [Section 11](#11-reference-for-ai-assistants-and-developers) has the file map, formats, commands and rules.

## Contents

1. [What is the Automation UI?](#1-what-is-the-automation-ui)
2. [What you need](#2-what-you-need)
3. [How to start it](#3-how-to-start-it)
4. [How to stop it](#4-how-to-stop-it)
5. [Your first 10 minutes](#5-your-first-10-minutes)
6. [Find your way around](#6-find-your-way-around)
7. [Test your own application](#7-test-your-own-application)
8. [Common tasks](#8-common-tasks)
9. [Email, Teams and Jenkins](#9-email-teams-and-jenkins)
10. [When something goes wrong](#10-when-something-goes-wrong)
11. [Reference for AI assistants and developers](#11-reference-for-ai-assistants-and-developers)

---

## 1. What is the Automation UI?

The Automation UI (its full name is **Automation Studio**) is a website that runs **only on your own computer**. You use it to create, run and check automated tests.

An **automated test** is a small script that uses an application the way a person would: it opens a page, types, clicks, and checks that the right thing happens. The computer repeats this whenever you ask and reports what passed and what failed.

The project has two parts:

| Part | What it does | Where it is |
|---|---|---|
| **The framework** | Runs the tests and makes the reports. It is built on [Playwright](https://playwright.dev), a tool that controls real browsers | The main folder: `tests/`, `utilities/`, `test-plans/`, `scripts/` |
| **The Automation UI** | Gives you buttons and pages for the framework, so you don't have to type commands or edit settings files | `automation-ui/` |

The UI reads and changes the framework's ordinary files. There is no database: a test you create in the UI is a file in `tests/`, and a file you add there by hand appears in the UI.

A small **demo application** with 23 example tests is included, so you can try everything before you test your own application.

### Words you will meet

| Word | Meaning |
|---|---|
| **Test** | One scenario with checks, such as "user can log in" |
| **Spec file** | A file that contains tests. Its name ends in `.spec.js` |
| **Suite** | A named group of tests that run together, such as `smoke` (a few quick, important tests) |
| **Locator** | How a test finds something on a page, such as "the button named Save" |
| **Headed / headless** | With / without a visible browser window |
| **Report** | The result of a run: what passed, what failed, and why |
| **`.env.local`** | A file on your computer with passwords and addresses. It is never shared |

---

## 2. What you need

| Needed | How to check | Where to get it |
|---|---|---|
| Windows 10 or 11 | | |
| **Node.js 22.13 or newer** | Open PowerShell and type `node -v` | <https://nodejs.org> (choose LTS, keep the default options) |
| **Google Chrome** | Open it | <https://www.google.com/chrome> |
| Microsoft Edge | Included with Windows | Only for tests you choose to run in Edge |
| Internet connection | | For the first start only |

You don't need to know how to program to run tests and read reports. To write tests, basic JavaScript helps, but you can also [record them](#record-a-test-by-clicking).

---

## 3. How to start it

1. Put the project folder where you keep your work, for example `C:\Projects\my-tests`. If you received a zip file, **extract it first**; don't run it from inside the zip.
2. Open the folder and double-click **`start-automation.bat`**.
3. Wait. The **first** start takes a few minutes, because it installs what it needs. Later starts take seconds.
4. Your browser opens **<http://127.0.0.1:20000>**. If it doesn't, open that address yourself.

You can close the black window. The UI keeps running in the background until you [stop it](#4-how-to-stop-it).

**How to know it worked:** the page shows a **Dashboard**, and the window said `Automation Studio is online and healthy!`

<details>
<summary>What the start script does</summary>

1. Checks that Node.js is installed.
2. Installs missing packages (first start).
3. Creates `.env.local` from `.env.example` if you don't have one. It is filled in for the demo application.
4. Builds the web pages (first start).
5. Downloads VS Code for the browser, used only by [God Mode](#the-top-bar), if it is missing. If this fails, everything else still works.
6. Starts the Jenkins service **if Jenkins is installed on this computer**. Windows may ask for permission. If you don't have Jenkins, this is skipped.
7. Starts the server in the background, restarts it if it crashes, and opens your browser.
</details>

**Start it from a terminal instead:** open PowerShell in the project folder and type `.\start-automation.bat`. Add `--no-browser` to not open the browser.

**Start it automatically when you log on to Windows (optional):**

```powershell
powershell -ExecutionPolicy Bypass -File ".\scripts\install-startup-task.ps1"     # turn on
powershell -ExecutionPolicy Bypass -File ".\scripts\uninstall-startup-task.ps1"   # turn off
```

---

## 4. How to stop it

Closing the browser tab does **not** stop it. Use one of these:

- Double-click **`stop-automation.bat`** in the project folder, or
- in the UI, click **your name** (top right) → **Stop Automation & Jenkins**.

A summary shows `Automation Studio UI [Port 20000]: STOPPED`. The page in your browser no longer works, which is expected. Your tests, settings and reports are kept.

> **Warning:** stopping also stops the **Jenkins service** on this computer, if there is one. Don't do this on a computer whose Jenkins other people use.

---

## 5. Your first 10 minutes

This uses the demo application, so nothing real is touched and no email is sent.

**Run some tests**

1. [Start the UI](#3-how-to-start-it).
2. In the menu on the left, click **Runner Studio**. (The menu shows icons; point at it to see the names.)
3. Under **Target Suite**, choose **Smoke (smoke)**.
4. Click **Run Selected Suite**.
5. Watch the messages. After some seconds you see `3 passed`.

**Look at the report**

6. In the menu, click **Test Reports** and open the dashboard of the **smoke** suite. It shows each test, its steps and how long it took.
7. Click **History & Audit**. Your run is in the list.

**Watch a test work**

8. Click **Test Cases**, then click `login.spec.js` in the list.
9. Click **Run Spec**, tick **Headed Browser (Watch UI)**, and click **Launch Test**. A browser opens and the tests log in by themselves.

You now know the main cycle: **choose tests → run → read the report**.

---

## 6. Find your way around

### The menu on the left

| Menu item | What you do there |
|---|---|
| **Dashboard** | See the latest results, pass rate and trends |
| **History & Audit** | Every past run, and a log of file changes made in the UI |
| **Test Reports** | Open the detailed reports, one set per suite |
| **Test Cases** | Read, edit, create, record and run test files |
| **Utilities & Locators** | Browse and add locators, shared actions and constants |
| **API Flows** | Chains of API requests (create → read → delete) without code |
| **Comparison Tools** | Compare two JSON, PDF, Excel/CSV, Word or image files |
| **File Uploads** | Manage the files your tests use |
| **Test Suites** | Create and edit suites |
| **Browser Plan** | Choose Chrome, Edge or both, for all tests or one test |
| **AI Agent Workspace** | Run AI tools that you have installed (Claude Code, Antigravity, GitHub Copilot, Ollama) |
| **MCP Servers** | Connect AI tools to services such as Jira or GitHub |
| **Runner Studio** | Run suites and watch the live output |
| **CI / Jenkins** | See and start Jenkins builds, and edit the `Jenkinsfile` |
| **Settings** | Project details, `.env.local` values, light/dark theme |
| **Help** | Detailed help for every page |

You can ignore **AI Agent Workspace**, **MCP Servers** and **CI / Jenkins** if you don't use those tools.

### The top bar

- **Search**: find tests, suites and specs.
- **Terminal** (or `Ctrl` + `` ` ``): a PowerShell window in the project folder.
- **LOCK: IDLE**: no test is running. Only one run can happen at a time.
- **Execute Suite**: go and run a suite.
- **Your name**: computer details and **Stop Automation & Jenkins**.

**God Mode** is a hidden, full VS Code in the browser. To open it, click your name, then click the **Host Machine** name 7 times quickly.

---

## 7. Test your own application

Do this once per project.

**Step 1: describe the project.** In **Settings**, under **Project Parameters**, fill in the name, environment and application URL. Click **Save Parameters & Log Audit**. The URL here is used in reports and as the recorder's start page; the tests use `BASE_URL` from step 2.

**Step 2: enter the address and logins.** In **Settings**, under **Environment Variables & Secrets**, click **Edit** on each:

| Variable | Value |
|---|---|
| `BASE_URL` | Your application's address, such as `https://qa.example.com` |
| `USER_USERNAME`, `USER_PASSWORD` | A **test account** for a normal user |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | A test account for an administrator, if you need one |
| `API_BASE_URL`, `API_TOKEN` | Only if you test an API |

For another role, use **Add Variable** and the same pattern: `MANAGER_USERNAME` and `MANAGER_PASSWORD` work with `loginAs(page, 'MANAGER')`.

**Step 3: tell the tests where things are.** Click **Utilities & Locators** → **Source & Monaco Studio** and change:

- `globalUrl.js`: your page addresses. `URLS.login` must be your login page.
- `globalElements.js`: your login page's elements: `usernameInput`, `passwordInput` and `loginButton`.

**Step 4: check it.** Create the [login test below](#create-a-test-by-writing-it) and run it. If it passes, you're connected.

The demo application's example tests now fail, because they expect the demo application. That's normal. [Remove the examples](FRAMEWORK-GUIDE.md#15-remove-the-examples) when you no longer need them.

---

## 8. Common tasks

### Run tests

| To run | Do this |
|---|---|
| A suite | **Runner Studio** → choose it → **Run Selected Suite** |
| Every suite | **Runner Studio** → tick **Run All Suites** → run |
| One file | **Test Cases** → choose the file → **Run Spec** → **Launch Test** |
| Some tests of a suite | **Runner Studio** → type part of the test's name in **Title Filter** |
| With a visible browser | Tick **Headed Mode** (Runner Studio) or **Headed Browser** (Run Spec) |

To cancel a suite run, click **Stop Execution**. Only suite runs create reports under **Test Reports**; **Run Spec** is for quick checks.

### Read a failed test

1. Open **Test Reports** and the suite's dashboard.
2. Open the failed test. Look at the **error**, the **last step** and the **screenshot**.
3. Decide which it is:
   - **The application is wrong**: report a bug.
   - **The page changed**: correct the locator in `globalElements.js`.
   - **`Timeout`**: the element never appeared. The locator may be wrong, or the page slow or not open.

### Create a test by writing it

1. **Test Cases** → **Create Test**.
2. Enter a name, such as `myLogin`. `.spec.js` is added for you.
3. Choose a starter template and click **Create Spec File**.
4. Write the test and click **Save** (`Ctrl` + `S`). A complete example:

```js
import { test, expect } from '@playwright/test';
import { URLS } from '../utilities/globalUrl';
import { loginAs } from '../utilities/globalActions';

test('user reaches the dashboard after login', async ({ page }) => {
  await loginAs(page, 'USER');                    // USER_USERNAME / USER_PASSWORD from .env.local
  await expect(page).toHaveURL(URLS.dashboard);   // the check
});
```

5. Click **Run Spec**. A new test isn't in any suite yet: [add it to one](#create-or-change-a-suite).

### Record a test by clicking

1. **Test Cases** → **Record Flow**.
2. Enter the address of your application and click **Launch Playwright Inspector**. A browser and a small code window open.
3. Use the application normally. The code window writes down each step.
4. Copy the code, paste it into the box in the UI, and save it as a new spec file.
5. Add at least one check (`expect(...)`). A recording only repeats clicks; it doesn't know what is correct.
6. Remove any real password from the recording and use `loginAs(page, 'USER')` instead.

### Create or change a suite

**Test Suites** → **New Suite**. Enter a **Suite ID** (letters, numbers, `-` and `_`), a display name, and tick the test files. Then click **Save Suite**.

- **Workers**: how many tests run at once. Use 1 if your tests disturb each other.
- **Retries**: how often a failed test is tried again.

### Choose the browser

**Browser Plan** → choose the default browsers. For one test, click **Add Override** and enter its **exact** title. Click **Save Plan**. If you rename a test later, rename it here too.

### Compare files

Put the approved file in **File Uploads**. Open **Comparison Tools**, choose the file type, give it the new file and the approved one, and run the comparison. The page also shows code to do the same in a test. Try it with `sample-report.pdf` and `sample-report-changed.pdf`.

---

## 9. Email, Teams and Jenkins

All of these are optional. **Email and Teams are off in a new project, so nothing is sent.**

| Feature | To turn it on | Details |
|---|---|---|
| **Email reports** | In `project.json`, set `email.enabled` to `true` and fill in `from`, `to` and `smtp`. Put `SMTP_USER` and `SMTP_PASS` in `.env.local`. Tick **Send Email Notification** when you run | [Email guide](docs/08-email-reports.md) |
| **Microsoft Teams** | In `project.json`, set `teams.enabled` to `true`. Put the channel's address in `TEAMS_PROJECT1_WEBHOOK_URL` in `.env.local` | [Teams guide](docs/14-teams-reporting.md) |
| **Jenkins** | **CI / Jenkins** → **Connection Settings**: server address, job name, username and API token. Then **Test Connection** | The **Help** page |

Once Teams is on, **every** suite run posts to the channel unless you untick **Send Teams Notification**.

---

## 10. When something goes wrong

| Problem | What to do |
|---|---|
| `Node.js is not installed` | Install it (section 2), then **restart the computer** or open a new window, and start again |
| The first start fails while installing | Check your internet connection. On a company network, ask IT whether `registry.npmjs.org` is blocked. Then run `start-automation.bat` again; it continues where it stopped |
| `Another project's Automation Studio is running` | Only one can run at a time. Run `stop-automation.bat` in the folder that the message shows |
| The page doesn't open | Check that it is running: start it again, which is safe. If another program uses port 20000, use a [different port](#ports) |
| The left menu or tests look out of date | Click **Re-discover** on **Test Cases**, or refresh the page |
| `No tests found` | The title filter matches nothing, or the test's title in **Browser Plan** or the suite is spelled differently |
| `Set USER_USERNAME and USER_PASSWORD in .env.local` | Add them in **Settings** (section 7) |
| You edited `.env.local` by hand and nothing changed | Stop and start the UI. Changes made in **Settings** work immediately |
| Chrome isn't found | Install Google Chrome, or run `npx playwright install chrome` in the terminal |
| Something else | Read the logs: type `%TEMP%\AutomationStudio` in the File Explorer address bar. `backend-error.log` and `startup.log` are the most useful. Then see [Troubleshooting](docs/10-troubleshooting.md) |

### Ports

The UI uses port 20000. To use another one, start **and** stop it with the same number:

```powershell
powershell -ExecutionPolicy Bypass -File ".\scripts\startup-controller.ps1" -Port 4100
powershell -ExecutionPolicy Bypass -File ".\scripts\shutdown-controller.ps1" -Port 4100
```

### Keep it safe

- Use test accounts, never your personal login.
- Never share `.env.local`, `.mcp.json` or the `.agents` folder. They can contain real passwords and tokens. Delete them before you zip the project for someone.
- Only people using this computer can open the UI, but it has no login of its own. Lock your screen when you leave.

---

## 11. Reference for AI assistants and developers

### Facts

- **Platform:** the launcher scripts are Windows only (batch and PowerShell). The framework also runs on macOS/Linux with `npm run suite -- <name>`.
- **Backend:** Node.js and Express, CommonJS, `automation-ui/backend/src/server.js`. It listens on `127.0.0.1` only, port 20000 or `PORT`. Paths are defined in `src/config.js`.
- **Frontend:** React, TypeScript, Vite and Tailwind, `automation-ui/frontend/src/`. The backend serves the build in `frontend/dist`.
- **Tests:** Playwright with ES `import` syntax. Three Playwright projects: `chrome`, `edge` and `api` (everything in `tests/api/`, no browser).
- **State:** plain files only. The backend runs the same `scripts/run-suite.js` as `suite.bat`.
- **Lifecycle:** `start-automation.bat` → `scripts/startup-controller.ps1` → `scripts/backend-supervisor.ps1` → `server.js`. Process IDs and logs are in `%TEMP%\AutomationStudio\`.

### Which file to change

| To change | File |
|---|---|
| UI tests | `tests/*.spec.js` |
| API tests and reusable API steps | `tests/api/<method>/*.spec.js`, `*.steps.js` |
| API flows | `tests/api/flows/*.flow.json` |
| Page addresses | `utilities/globalUrl.js` (`URLS`) |
| Locators | `utilities/globalElements.js` (`ELEMENTS`): functions that take `page` |
| Expected texts and test data | `utilities/globalConstants.js` (`CONSTANTS`) |
| Shared steps (`loginAs`, `uploadFile`, `fillSecret`...) | `utilities/globalActions.js` |
| API endpoints | `utilities/globalApi.js` |
| Suites | `test-plans/suites/<id>.json` |
| Browsers | `test-plans/browsers.json` |
| Project details, email, Teams | `project.json` |
| Secrets and addresses | `.env.local` (names are listed in `.env.example`) |

Created by the tools, so don't edit: `reports/`, `test-results/`, `playwright-report/`, `audit-log.json`, `node_modules/`, `automation-ui/frontend/dist/`.

### File formats

`test-plans/suites/smoke.json`: needs at least one entry in `files` (paths inside `tests/`, or a folder) or `tests` (exact titles). `workers` and `retries` are optional.

```json
{ "name": "Smoke", "workers": 2, "retries": 1, "files": ["login.spec.js"], "tests": [] }
```

`test-plans/browsers.json`: the keys in `tests` are exact test titles. The values are `chrome` and `edge`.

```json
{ "defaultBrowsers": ["chrome"], "tests": { "user can log in with valid credentials": ["chrome", "edge"] } }
```

### Commands (run in the project folder)

| Command | Does |
|---|---|
| `npm run test:list` | List all tests without running them. Use it to check your changes |
| `npx playwright test tests/login.spec.js --project=chrome` | Run one file |
| `npx playwright test -g "part of title" --headed` | Run matching tests in a visible browser |
| `.\suite.bat smoke --no-email --no-teams` | Run a suite and make reports, without sending anything |
| `.\suite.bat --all` | Run every suite |
| `npm run studio:install` | Install the UI's packages |
| `npm run studio:build` | Rebuild the UI after changing `automation-ui/frontend/` |
| `npm run studio` | Run the UI in this terminal, without the launcher. `Ctrl` + `C` stops it |
| `npm test --prefix automation-ui/backend` | Test the backend |

A suite's results are in `reports/<suite>/`: `dashboard.html`, `html/`, `results.xml` (JUnit) and `results.json`.

### HTTP API (for scripts)

| Request | Does |
|---|---|
| `GET /api/health` | `{ "status": "ok", "projectName": ..., "frameworkRoot": ... }` |
| `GET /api/tests`, `GET /api/suites` | List tests and suites |
| `POST /api/executions` with `{ "suites": ["smoke"], "noEmail": true, "noTeams": true }` | Start a run. Returns its `id` |
| `GET /api/executions/<id>` | Status and output of that run |
| `POST /api/executions/<id>/cancel` | Stop it |
| `GET /api/history` | Past runs |

### Rules

1. Never write a password or token in a test, `project.json`, `.env.example` or any committed file. Read it from `.env.local`, and fill password fields with `fillSecret()` or `loginAs()`, which keep it out of the reports.
2. Never print or share the contents of `.env.local`, `.mcp.json` or `.agents/`.
3. Use `--no-email --no-teams` for trial runs, so nobody gets a message by mistake.
4. Don't run `stop-automation.bat` without asking the user: it also stops the Jenkins service on the computer.
5. Put addresses and locators in `utilities/`, not in the tests. Prefer `getByRole`, `getByLabel` and `getByText` to CSS selectors.
6. Test titles must be unique and must match `browsers.json` and the suites exactly.
7. Every test needs at least one `expect`. Don't use fixed waits (`waitForTimeout`); `expect` waits by itself.
8. After a change, run `npm run test:list` and then the test you changed.

### More documentation

- [FRAMEWORK-GUIDE.md](FRAMEWORK-GUIDE.md): writing tests, step by step
- [docs/](docs/README.md): one document per topic
- [automation-ui/README.md](automation-ui/README.md): technical notes on the UI
