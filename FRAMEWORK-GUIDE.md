# Framework guide for new users

Everything you need to go from an empty machine to your own tests, suites and reports. Read it top to bottom the first time (about 30 minutes, doing the steps as you go); later, use the contents list to find things.

This guide covers the framework: the tests, suites and reports. Almost everything here can also be done in the web UI, **Automation Studio**: see [its guide](automation-ui/README.md) and start it with `start-automation.bat`.

This guide covers all of the framework. For more depth on one topic, each part links to a document in [docs/](docs/README.md).

## Contents

1. [What this framework is](#1-what-this-framework-is)
2. [Install and see it work](#2-install-and-see-it-work)
3. [How the parts fit together](#3-how-the-parts-fit-together)
4. [Connect your own application](#4-connect-your-own-application)
5. [Write your first UI test](#5-write-your-first-ui-test)
6. [Run and debug tests](#6-run-and-debug-tests)
7. [Choose browsers](#7-choose-browsers)
8. [Group tests into suites](#8-group-tests-into-suites)
9. [Test APIs](#9-test-apis)
10. [Read the reports](#10-read-the-reports)
11. [Send results by email and Teams](#11-send-results-by-email-and-teams)
12. [Run on CI](#12-run-on-ci)
13. [Keep secrets safe](#13-keep-secrets-safe)
14. [Rules for good tests](#14-rules-for-good-tests)
15. [Remove the examples](#15-remove-the-examples)
16. [When something goes wrong](#16-when-something-goes-wrong)
17. [Cheat sheet](#17-cheat-sheet)

---

## 1. What this framework is

A ready-made project for testing **web pages** and **APIs** automatically. It is built on [Playwright](https://playwright.dev) and written in JavaScript. Playwright opens a real browser, clicks and types like a user, and checks the result.

On top of Playwright, this framework adds:

| Feature | What it does for you |
|---|---|
| Shared files for URLs, elements, data and actions | When a page changes, you fix one line instead of every test |
| Browser selection | Choose Chrome, Edge or both for each test, in a JSON file |
| Suites | Named groups of tests, such as smoke and regression |
| Dashboard | One HTML page with charts, a timeline and every test's steps and errors |
| Email and Microsoft Teams | Results are sent automatically after a suite run |
| API testing | Tests per HTTP method, and "flows" that chain requests without code |
| Automation Studio | A web UI on your computer for all of the above ([guide](automation-ui/README.md)) |
| Comparison utilities | Compare PDF, Excel, Word, JSON files and images with an approved copy |
| CI files | Ready for GitHub Actions and Jenkins |

It comes with a small **demo application** and example tests, so everything works before you connect your own application.

### Words used in this guide

| Word | Meaning |
|---|---|
| **Test** | One scenario with steps and checks: `test('user can log in', ...)` |
| **Spec file** | A file of tests. Its name ends in `.spec.js` |
| **Locator / element** | How a test finds something on the page, e.g. "the button named Save" |
| **Assertion** | A check: `expect(...)`. If it isn't true, the test fails |
| **Suite** | A named list of tests to run together |
| **Headless / headed** | Without / with a visible browser window |
| **Trace** | A recording of a test that you can replay step by step |
| **CI** | A server that runs the tests automatically (GitHub Actions, Jenkins) |

If you know Selenium and TestNG, see [the comparison table](docs/01-overview.md#if-you-come-from-selenium--testng).

---

## 2. Install and see it work

### What you need

| Tool | Check with | Get it |
|---|---|---|
| Node.js 22.13 or newer (LTS recommended) | `node -v` | <https://nodejs.org> |
| Google Chrome | open it | <https://www.google.com/chrome> |
| Microsoft Edge (only for tests you run in Edge) | open it | Included with Windows |
| Git | `git --version` | <https://git-scm.com> |
| VS Code (recommended), with the **Playwright Test for VSCode** extension | | <https://code.visualstudio.com> |

### Steps

Copy this folder to where you keep your projects, open it in VS Code, and open a terminal there (**Terminal → New Terminal**).

**1. Install the packages**

```powershell
npm ci
```

**2. Create your settings file**

```powershell
copy .env.example .env.local
```

(macOS/Linux: `cp .env.example .env.local`.) It is filled in for the demo application, so don't change anything yet.

**3. List the tests** (nothing runs)

```powershell
npm run test:list
```

You should see 23 tests: 10 marked `[chrome]` and 13 marked `[api]`.

**4. Run a suite**

```powershell
.\suite.bat smoke
```

(macOS/Linux: `npm run suite -- smoke`.) It should end with `3 passed`. Email and Teams are switched off in a new project, so nothing is sent.

**5. Open the report**

```powershell
start reports/smoke/dashboard.html
```

**6. Watch a test in a visible browser**

```powershell
npx playwright test -g "add a user" --headed
```

That's a working installation. To click through the demo application yourself, run `npm run sample-app`, open <http://127.0.0.1:4599>, and log in with the `USER_...` values from `.env.local`. Stop it with Ctrl+C.

---

## 3. How the parts fit together

```
framework
├── FRAMEWORK-GUIDE.md         This guide
├── README.md                  Short summary
├── docs/                      One detailed document per topic
│
├── tests/                     ★ YOUR TESTS
│   ├── login.spec.js              example UI tests
│   ├── users.spec.js              example UI tests: form, upload, signature, grid
│   └── api/                       API tests
│       ├── get/ post/ put/ patch/ delete/ head/ options/
│       ├── flows/                 scenarios that chain several requests
│       └── support/               shared API code (rarely edited)
│
├── utilities/                 ★ WHAT YOUR TESTS SHARE
│   ├── globalUrl.js               page addresses
│   ├── globalElements.js          elements (locators)
│   ├── globalConstants.js         expected texts and test data
│   ├── globalActions.js           reusable steps: log in, upload, sign...
│   ├── globalApi.js               API address, endpoints, login
│   └── browserPlan.js             browser and suite logic (rarely edited)
│
├── test-plans/                ★ WHAT RUNS WHERE
│   ├── browsers.json              which browser each test uses
│   └── suites/                    smoke.json, regression.json, api.json
│
├── File Uploads/              Files your tests upload
├── project.json               ★ Project name, email recipients, Teams
├── .env.local                 ★ Passwords and addresses. Yours only, never in git
├── .env.example               The template for .env.local, safe to commit
│
├── playwright.config.js       Playwright settings: retries, screenshots, reports
├── suite.bat                  Runs suites on Windows
├── scripts/                   Suite runner, email, charts, Teams (rarely edited)
├── reporters/                 The dashboard (rarely edited)
├── sample-app/                The demo application (delete it later)
├── Jenkinsfile                CI for Jenkins
└── .github/workflows/         CI for GitHub Actions
```

You work in the places marked ★.

**What happens when you run `.\suite.bat smoke`:**

1. `scripts/run-suite.js` reads `test-plans/suites/smoke.json` and checks that every test it names exists.
2. Playwright runs those tests in the browsers set in `test-plans/browsers.json`.
3. The reports are written to `reports/smoke/`.
4. The email and Teams card are sent, if they are switched on.
5. The command ends with exit code 0 if everything passed and 1 if not. CI uses this to mark the build.

---

## 4. Connect your own application

**1. Address and logins: `.env.local`**

```
BASE_URL=https://qa.your-application.com
USER_USERNAME=a.test.user@your-company.com
USER_PASSWORD=...
```

Use a **test environment** and **test accounts**, never production or your own account. Add a pair for each role you test: `loginAs(page, 'MANAGER')` reads `MANAGER_USERNAME` and `MANAGER_PASSWORD`. Whenever you add a variable, also add it to `.env.example` **without its value**, so colleagues know it exists.

**2. Pages: `utilities/globalUrl.js`**

```js
export const URLS = {
  login: `${BASE_URL}/login`,
  dashboard: `${BASE_URL}/dashboard`,
  orders: `${BASE_URL}/orders`,
};
```

**3. Login elements: `utilities/globalElements.js`**

Change `usernameInput`, `passwordInput` and `loginButton` to match your login page. `loginAs()` uses these three. If your login has extra steps (a second page, a cookie banner), add them to `loginAs()` in `utilities/globalActions.js`.

**4. Project details: `project.json`**

Fill in `projectName`, `environment` and `applicationUrl`. They appear in the reports. They do **not** decide which site is tested: `BASE_URL` does.

**5. Check it**

In `tests/login.spec.js`, change the expected page and title to your application's, then:

```powershell
npx playwright test -g "user can log in" --headed
```

The demo application stops starting by itself once neither `BASE_URL` nor `API_BASE_URL` points at it.

---

## 5. Write your first UI test

A test never contains addresses or selectors itself; it takes them from `utilities/`. Say you want to test a search on an Orders page.

**1. Find the elements.** Record yourself using the page:

```powershell
npm run codegen -- https://qa.your-application.com
```

Every click becomes a line of code with a locator you can copy.

**2. Add them to `utilities/globalElements.js`**

```js
  // Orders page
  /** @param {Page} page */
  orderSearchInput: (page) => page.getByLabel('Search orders'),
```

Choose locators in this order: `getByRole`, `getByLabel`, `getByPlaceholder`, `getByText`, `getByTestId`, and CSS only when nothing else works.

**3. Create `tests/orders.spec.js`**

```js
// @ts-check
import { test, expect } from '@playwright/test';
import { URLS } from '../utilities/globalUrl';
import { ELEMENTS } from '../utilities/globalElements';
import { loginAs } from '../utilities/globalActions';

test('user can find an order by its number', async ({ page }) => {
  await loginAs(page, 'USER');
  await expect(page).toHaveURL(URLS.dashboard);   // wait until the login has finished
  await page.goto(URLS.orders);

  await ELEMENTS.orderSearchInput(page).fill('10045');

  await expect(ELEMENTS.gridRow(page, '10045')).toBeVisible();
});
```

**4. Run it**

```powershell
npx playwright test tests/orders.spec.js --headed
```

Put `await` before every action and every `expect` on the page. Playwright waits for elements by itself, so don't add fixed pauses.

### Ready-made actions

From `utilities/globalActions.js`. `tests/users.spec.js` uses nearly all of them.

| Action | Use |
|---|---|
| `loginAs(page, 'USER')` | Log in as a role from `.env.local` |
| `fillSecret(input, value)` | Fill in a password without it appearing in the reports |
| `fillDate(input, '26/11/2025')` | Type a date and leave the field |
| `chooseOption(page, dropdown, 'Developer')` | Pick from a custom dropdown (for a plain `<select>`, use `selectOption()`) |
| `uploadFile(page, button, 'file.pdf')` | Upload a file from `File Uploads/` |
| `drawSignature(page)` | Draw on a signature box |
| `uniqueText()` | A different text every time, for names and emails |

When several tests repeat the same steps, add your own action there.

More: [Writing tests](docs/03-writing-tests.md). To make your application easier to test, share [Testability guidelines](docs/15-testability-guidelines.md) with its developers.

---

## 6. Run and debug tests

| I want to... | Command |
|---|---|
| Run everything | `npm test` |
| Run one file | `npx playwright test tests/login.spec.js` |
| Run tests by part of the title | `npx playwright test -g "log in"` |
| Run tests by tag | `npx playwright test -g "@login"` |
| See the browser | add `--headed --workers=1` |
| Explore and re-run with one click | `npm run test:ui` |
| Go step by step | `npx playwright test -g "log in" --debug` |
| Re-run only what failed | `npx playwright test --last-failed` |
| Record a trace | add `--trace on` |

**When a test fails:**

1. Read the error: what was **expected**, what was **received**, and on which line.
2. Look at the screenshot in the dashboard.
3. If that isn't enough, replay the trace (add `--trace on`, then open the Playwright report).
4. Decide which it is: a bug in the application, a mistake in the test, or a problem with the environment (site down, slow).

More: [Running tests](docs/06-running-tests.md).

---

## 7. Choose browsers

Edit `test-plans/browsers.json`:

```json
{
  "defaultBrowsers": ["chrome"],
  "tests": {
    "user can log in with valid credentials": ["chrome", "edge"]
  }
}
```

- `defaultBrowsers` applies to every test you don't list.
- Under `tests`, use the **exact test title**. If you rename a test, rename it here too: a title that matches nothing is ignored without an error.
- API tests don't use a browser, so this file doesn't affect them.

Check with `npm run test:list`. More: [Browser selection](docs/04-browser-selection.md).

---

## 8. Group tests into suites

A suite is a file in `test-plans/suites/`. The file name is the suite's name. For example, `orders.json`:

```json
{
  "name": "Orders",
  "workers": 2,
  "retries": 1,
  "files": ["orders.spec.js"],
  "tests": ["user can log in with valid credentials"]
}
```

| Field | Meaning |
|---|---|
| `files` | Whole files or folders, relative to `tests/` |
| `tests` | Single tests, by exact title |
| `workers` | How many tests run at the same time (optional) |
| `retries` | How often a failed test is tried again (optional) |
| `teamsProject` | Which Teams project gets the result (optional) |

```powershell
.\suite.bat orders                   # one suite
.\suite.bat smoke orders             # several, with one combined report
.\suite.bat --all                    # all of them
.\suite.bat orders --no-email --no-teams
.\suite.bat orders --headed          # Playwright options work too
```

A new test in a **listed file** joins the suite by itself. A test in a **new file** runs in no suite until you add it, so check this every time you create a file.

A common split: **smoke** is a few quick, vital checks after every deployment; **regression** is everything, every night. More: [Test suites](docs/05-test-suites.md).

---

## 9. Test APIs

API tests send requests directly, without a browser, so they are fast.

**Connect your API:**

1. In `.env.local`, set `API_BASE_URL`, and either `API_TOKEN` or `API_USERNAME` and `API_PASSWORD`.
2. In `utilities/globalApi.js`, list your endpoints. Set `login` to your login endpoint, or to `''` if you use a token or need none.
3. If your API returns its token under a name other than `token`, change `getToken()` in `tests/api/support/fixtures.js`.

**Each method folder has two kinds of files:**

- `*.steps.js`: reusable requests with a name, such as `'POST create user'`. Each sends one request, checks its status and returns the result.
- `*.spec.js`: the tests.

```js
import { test, expect } from '../support/fixtures';   // not from '@playwright/test'
import { call } from '../support/http';
import { ENDPOINTS } from '../../../utilities/globalApi';

test('POST /api/users rejects a missing email', async ({ api }) => {
  const res = await call(api, 'POST', ENDPOINTS.users, { data: { name: 'No Email' } });
  expect(res.status).toBe(400);
});
```

Use `api` for requests with a login and `anonApi` for requests without one.

**Flows** chain steps into a scenario in plain JSON. Each `tests/api/flows/*.flow.json` file is one test:

```json
{
  "name": "Flow: a new user can be found",
  "steps": [
    { "step": "POST create user",
      "with": { "name": "User {{unique}}", "email": "{{unique}}@example.com" },
      "save": { "userId": "id" } },
    { "step": "GET user by id", "with": { "id": "{{userId}}" }, "expect": { "status": "active" } },
    { "step": "DELETE user", "with": { "id": "{{userId}}" } }
  ]
}
```

`save` keeps a value for later steps, `{{userId}}` uses it, and `{{unique}}` is a new text in every run.

Run them with `npm run test:api` or `.\suite.bat api`. Requests and responses are saved in the report, so don't send real personal data or secrets through `call()`.

More: [API testing](docs/11-api-testing.md) and [API flows](docs/13-api-flows.md).

---

## 10. Read the reports

| Report | Where | Best for |
|---|---|---|
| **Dashboard** | `reports/<suite>/dashboard.html` (double-click) | Start here: charts, failures, steps, screenshots |
| **Combined dashboard** | `reports/all-suites/dashboard.html` | Several suites run together |
| **Playwright report** | `npx playwright show-report reports/<suite>/html` | Replaying traces |
| **JUnit XML** | `reports/<suite>/results.xml` | Jenkins and other tools |
| Reports of `npm test` | `reports/local/dashboard.html`, and `npm run report` | Runs without a suite |

| Result | Meaning |
|---|---|
| Passed | Worked the first time |
| Failed | Failed on every attempt |
| **Flaky** | Failed, then passed on a retry. Look into it: something is unstable |
| Skipped | Did not run |

Each run overwrites the previous reports of the same suite. Copy the folder if you want to keep them. More: [Reports](docs/07-reports.md).

---

## 11. Send results by email and Teams

Both are off in a new project and work only for suite runs, not for `npm test`.

**Email**

1. In `project.json` → `email`: set `from`, `to` and `smtp`, then `"enabled": true`. Set `"sendOn": "failure"` to hear only about failures.
2. In `.env.local`: set `SMTP_USER` and `SMTP_PASS`. With Microsoft 365, `from` must be the same address as `SMTP_USER`.
3. Preview it without sending: `.\suite.bat smoke --email-dry-run`, then open `reports/smoke/email.html`.

**Microsoft Teams**

1. In the Teams channel: **⋯ → Workflows → Send webhook alerts to a channel**. Copy the URL.
2. In `.env.local`: `TEAMS_PROJECT1_WEBHOOK_URL=<the URL>`.
3. In `project.json` → `teams`: set the `displayName`, then `"enabled": true`.
4. Send a sample card: `npm run test:teams`.

To send the last results again without running the tests: `npm run notify -- smoke`. A problem with email or Teams never changes the test result.

> The email headline looks only at failed tests, so an interrupted run can say PASSED. The Teams card and the CI result do show such a run as an error.

More: [Email reports](docs/08-email-reports.md) and [Teams reporting](docs/14-teams-reporting.md).

---

## 12. Run on CI

**GitHub Actions** (`.github/workflows/playwright.yml`) runs every test on each push and pull request to `main` or `master`. It starts with the demo settings. For your application:

1. Add your values under **Settings → Secrets and variables → Actions**.
2. In the workflow, delete the step *Use the demo settings* and uncomment the `env:` block. Add a line for every variable your tests need.

**Jenkins** (`Jenkinsfile`) runs one suite on a Windows agent, and sends the notifications.

1. Create a **Secret file** credential with the ID `automation-env-local`, containing your `.env.local`.
2. Create a Pipeline job that points at your repository.
3. Choose the suite with `SUITE_NAME` at the top of the `Jenkinsfile`.
4. To run it on a schedule, set *Build periodically* in the job.

> **Before you switch CI on,** check what your tests change. Every push will run them, so tests that delete shared data don't belong there.

More: [CI with GitHub Actions](docs/09-ci-github-actions.md).

---

## 13. Keep secrets safe

- Passwords, tokens and webhook URLs belong **only** in `.env.local` or in CI secrets. Git ignores `.env.local`; keep it that way.
- Never write a password in a test, in `project.json` or in `.env.example`. If one is committed by mistake, **change the password**. Deleting the line isn't enough, because git keeps the history.
- Use `fillSecret()` for passwords. Playwright writes whatever you give to `fill()` into its reports, which are emailed and archived.
- The dashboard and the page snapshots of failed tests show `***` instead of any value whose variable name ends in `PASSWORD`, `PASS`, `TOKEN`, `SECRET` or `WEBHOOK_URL`. Name your own secrets that way.
- **Traces record network traffic, including login requests.** They are kept in `reports/<suite>/html/data/` and `test-results/`. Share them only with people who may know the test passwords.
- Use invented data in tests, not details of real people.
- Before sharing this project as a zip, leave out `.env.local`, `node_modules/`, `reports/`, `playwright-report/` and `test-results/`.

---

## 14. Rules for good tests

1. **Each test stands alone.** It logs in, creates what it needs, and doesn't rely on another test having run.
2. **Use unique data** (`uniqueText()`), because tests run at the same time and failed ones are retried.
3. **Clean up only what you created.** Find it by its unique name, never by "the first row".
4. **Give every test a unique, descriptive title.** Suites and `browsers.json` find tests by title.
5. **Never use `page.waitForTimeout()`.** Wait for something visible instead: `await expect(...).toBeVisible()`.
6. **Keep addresses and selectors in `utilities/`.**
7. **Don't copy a test to change one detail.** Move the shared steps to `globalActions.js`.
8. **Fix flaky tests** instead of adding retries.
9. **Give long scenarios more time** with `test.setTimeout(3 * 60 * 1000)`; the default is 30 seconds.

**Before you push:** the test passes on its own and with the others (`npm test`), it's in a suite, there is no `test.only`, and there are no passwords in the code.

---

## 15. Remove the examples

Once your own login test works:

1. Delete `sample-app/`, `tests/users.spec.js`, `tests/comparisons.spec.js` with the `sample-*` and `login-screen-*` files in `File Uploads/`, the example files in `tests/api/<method>/`, and the two example flows in `tests/api/flows/`. **Keep** `tests/api/support/` and `tests/api/flows/flow-runner.spec.js`.
2. In `globalElements.js`, `globalConstants.js` and `globalApi.js`, remove the entries marked as examples that you don't use.
3. In `test-plans/suites/regression.json`, remove `users.spec.js` and `comparisons.spec.js`. Delete `api.json` if you have no API tests.
4. In `playwright.config.js`, remove `SAMPLE_APP_URL`, `usesSampleApp` and `webServer`. In `package.json`, remove the `sample-app` script.
5. In `.env.example`, replace the demo values with empty ones.
6. In `package.json`, change `name` and `description`.
7. Run `npm run test:list`: it should list only your tests, without errors.

---

## 16. When something goes wrong

| Message or problem | What to do |
|---|---|
| `Cannot find module '@playwright/test'` | Run `npm ci` |
| `process.loadEnvFile is not a function` | Install a newer Node.js (22.13+) |
| `Set USER_USERNAME and USER_PASSWORD in .env.local` | Create `.env.local` ([section 2](#2-install-and-see-it-work)), or add that role |
| `Chromium distribution 'chrome' is not found` | Install Chrome, or run `npx playwright install chrome` |
| `API_BASE_URL is not set` | Add it to `.env.local` |
| `suite.bat is not recognized` | In PowerShell, type `.\suite.bat` |
| `Suite "..." lists entries that match no test` | A title or file name in the suite file is misspelled |
| `strict mode violation ... resolved to 2 elements` | The locator matches several elements; make it more specific |
| `Test timeout of 30000ms exceeded` | An element was not found, or the test needs more time |
| My new test doesn't run | The file name must end in `.spec.js`; for a suite, add it to the suite file |
| Passes alone, fails with others | Tests share data; use unique data |
| The demo app behaves oddly, or shows old data | Close a demo app still running in another terminal |

More: [Troubleshooting](docs/10-troubleshooting.md).

---

## 17. Cheat sheet

```powershell
npm ci                                  # install
copy .env.example .env.local            # create the settings file (once)
npm run test:list                       # what would run, and where
npm test                                # run everything
npx playwright test -g "title" --headed # run one test and watch it
npm run test:ui                         # write and debug tests
npm run codegen -- <url>                # record a test
npm run test:api                        # API tests only
.\suite.bat smoke                       # run a suite, with reports and notifications
.\suite.bat --all                       # run every suite
start reports/smoke/dashboard.html      # open the dashboard
npm run notify -- smoke                 # send the last results again
npm run test:teams                      # send a sample Teams card
```

| To change... | Edit |
|---|---|
| A page address | `utilities/globalUrl.js` |
| An element | `utilities/globalElements.js` |
| Expected text or test data | `utilities/globalConstants.js` |
| Shared steps | `utilities/globalActions.js` |
| An API endpoint | `utilities/globalApi.js` |
| The browser of a test | `test-plans/browsers.json` |
| What a suite contains | `test-plans/suites/<suite>.json` |
| Who receives the results | `project.json` |
| Passwords and addresses | `.env.local` |
