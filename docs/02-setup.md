# 2. Setup

This guide takes you from a fresh machine to a successful first test run. It's written for **Windows**, which is what the team uses; the commands work the same on macOS/Linux except `suite.bat` (use `npm run suite -- <name>` there).

## What you need

| Tool | Version | Why | Check with |
|---|---|---|---|
| **Node.js** | 22.13 or newer (22 or 24 LTS recommended) | Runs Playwright and the scripts | `node -v` |
| **npm** | Comes with Node.js | Installs packages, runs scripts | `npm -v` |
| **Git** | Any recent version | Gets the code | `git --version` |
| **Google Chrome** | Installed normally | Tests marked `chrome` run in it | Open Chrome |
| **Microsoft Edge** | Comes with Windows | Tests marked `edge` run in it | Open Edge |
| **VS Code** (recommended) | Any | Editing, plus the Playwright extension | |

> **Why "installed" Chrome and Edge?** The framework runs tests in the real, branded Chrome and Edge your users have, not Playwright's own "Chromium" build. So both must be installed on the machine that runs the tests.

### Installing Node.js
1. Download the **LTS** installer from <https://nodejs.org>.
2. Run it with the default options.
3. Close and reopen your terminal, then check: `node -v` should print `v22.x` or newer.

## Step 1: Get the code

```powershell
git clone <your repository URL>
cd <your-project>
```

(If you don't have SSH access set up, ask the team for access to the repository, or use the HTTPS URL from the GitHub page.)

## Step 2: Install the dependencies

```powershell
npm ci
```

This reads `package-lock.json` and installs exactly the versions the project uses into `node_modules/`:
- `@playwright/test`: Playwright and its test runner
- `nodemailer`: sends the report email
- `@types/node`: editor auto-complete for Node.js

> Use `npm ci` (not `npm install`) for setup: it installs exactly what's locked and never changes `package-lock.json`. Run it again whenever someone changes `package.json`.

## Step 3: Make sure Chrome and Edge are available

On a normal Windows PC both are usually already installed (Edge always is). If Chrome is missing, either install it normally from <https://www.google.com/chrome>, or let Playwright install it:

```powershell
npx playwright install chrome
```

(`npx playwright install msedge` does the same for Edge, which is only needed on machines without it, such as Linux build servers.)

## Step 4: Fill in `.env.local` (secrets and settings)

`.env.local` in the project root (next to `package.json`) holds every setting the framework reads. Create it from the template:

```powershell
copy .env.example .env.local
```

It starts with working values for the demo application. Fill in only what you use:

| Variables | Needed for | Guide |
|---|---|---|
| `BASE_URL` | UI tests: the application's address | [Framework guide](../FRAMEWORK-GUIDE.md#4-connect-your-own-application) |
| `USER_USERNAME`, `USER_PASSWORD`, `ADMIN_…` | UI tests: one pair per role, used by `loginAs()` | [Framework guide](../FRAMEWORK-GUIDE.md#4-connect-your-own-application) |
| `SMTP_USER`, `SMTP_PASS` | Sending the report email | [Email reports](08-email-reports.md#smtp-login-envlocal) |
| `TEAMS_PROJECT1_WEBHOOK_URL` | Posting results to Microsoft Teams | [Teams reporting](14-teams-reporting.md#setup) |
| `API_BASE_URL`, `API_TOKEN` or `API_USERNAME`/`API_PASSWORD` | API tests | [API testing](11-api-testing.md#connecting-to-your-api) |

`.env.local` is listed in `.gitignore`, so it is **never committed**. Never put passwords anywhere else (not in `project.json`, `.env.example`, chat or code).

## Step 5: Fill in `project.json`

Replace the placeholders with your project's details: `projectName`, `environment`, `applicationUrl`, and, when you're ready, the email recipients and Teams project. Email and Teams start **disabled** (`"enabled": false`) so nothing is sent until you've configured them.

## Step 6: Run the example tests

The template ships with example tests for a small demo application that Playwright starts by itself.

1. **Check the tests are found** (fast, opens no browser):

   ```powershell
   npm run test:list
   ```

   You should see 23 tests: 10 marked `[chrome]` and 13 marked `[api]`.

2. **Run them all:**

   ```powershell
   npm test
   ```

   At the end you see `23 passed`. If a test failed, the HTML report opens automatically in your browser.

3. **Run a suite:**

   ```powershell
   .\suite.bat smoke --no-email --no-teams
   ```

   Reports appear in `reports/smoke/`; double-click `reports/smoke/dashboard.html`.

4. **Connect your own application:** follow the [Framework guide](../FRAMEWORK-GUIDE.md#4-connect-your-own-application).

5. **Turn on email / Teams** when you're ready: set `"enabled": true` in `project.json`, fill in `.env.local`, and run `.\suite.bat smoke`.

## Recommended: VS Code Playwright extension

Install **"Playwright Test for VSCode"** (by Microsoft) from the Extensions panel. It lets you:
- run or debug a single test by clicking the green ▶ next to it,
- pick a browser project (chrome / edge) to run in,
- record new tests by clicking in a browser ("Record new").

## Keeping up to date

When you pull new changes:

```powershell
git pull
npm ci          # only needed if package.json / package-lock.json changed
```

## Next step

Read [Writing tests](03-writing-tests.md).
