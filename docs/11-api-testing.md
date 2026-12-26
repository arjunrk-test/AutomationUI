# 11. API testing

Besides testing web pages in a browser, the framework tests **APIs** directly: it sends HTTP requests and checks the responses, with no browser involved. This guide explains how API tests are organised, how to connect them to your API, and how to write one for each HTTP method.

Related guide: [API flows](13-api-flows.md), linking requests from different methods into one end-to-end scenario.

## What is API testing?

A web application usually has two layers: the **pages** people see, and an **API** behind them that the pages call to read and save data. An API is a set of URLs (called **endpoints**) that accept requests and answer with data, usually in JSON.

Testing the API directly is:
- **Fast:** no browser to start, no page to render. Dozens of API tests run in a few seconds.
- **Stable:** no waiting for elements, animations or slow pages.
- **Precise:** you check the exact status code, headers and data.

Every request has a **method** that says what it wants to do:

| Method | Meaning | Typical success status | Example |
|---|---|---|---|
| `GET` | Read data | `200 OK` | `GET /api/users/1` → user 1 |
| `POST` | Create something new | `201 Created` | `POST /api/users` with a new user's data |
| `PUT` | Replace a whole record | `200 OK` | `PUT /api/users/1` with all of user 1's fields |
| `PATCH` | Change some fields of a record | `200 OK` | `PATCH /api/users/1` with `{ "status": "inactive" }` |
| `DELETE` | Remove a record | `204 No Content` | `DELETE /api/users/1` |
| `HEAD` | Like GET, but headers only, no body | `200 OK` | "Does user 1 exist?" |
| `OPTIONS` | Which methods a URL allows | `204 No Content` | `Allow: GET, POST, HEAD, OPTIONS` |

And every response has a **status code** that says how it went:

| Code | Meaning |
|---|---|
| `200` OK, `201` Created, `204` No Content | It worked |
| `400` Bad Request | The request was wrong (missing field, invalid value, broken JSON) |
| `401` Unauthorized | No valid login token was sent |
| `403` Forbidden | Logged in, but not allowed to do this |
| `404` Not Found | The thing doesn't exist |
| `405` Method Not Allowed | That method isn't supported on that URL |
| `409` Conflict | It clashes with existing data (e.g. duplicate email) |
| `500` Internal Server Error | The server itself broke (always a bug) |

> **Where do I find the API's endpoints?** Ask the development team for the API's **Swagger / OpenAPI** page (often at `/swagger`, `/swagger-ui` or `/docs` on the API's address). It lists every endpoint, its parameters, request body and possible responses, and usually has a **Try it out** button to send real requests. That page is the contract your tests check.

## Folder layout

API tests live in `tests/api/`, with **one folder per HTTP method**. The template provides the shared pieces and an example per method, written for the demo API in `sample-app/`. Replace the examples with your own:

```
tests/api/
├── support/                    Provided: shared helpers (not tests)
│   ├── fixtures.js             test, expect, api / anonApi, unique()
│   ├── http.js                 call(): send a request and log it to the report
│   └── steps.js                The registry of every step, used by flows (finds *.steps.js itself)
├── flows/                      Provided: tests that LINK several methods (see the API flows guide)
│   └── flow-runner.spec.js     Runs every *.flow.json file in this folder
│
├── get/                        Examples: one folder per method
│   ├── users.get.steps.js      Reusable GET requests ("steps")
│   └── users.get.spec.js       GET tests
├── post/
├── put/
├── patch/
├── delete/
├── head/
└── options/
```

Name files `<resource>.<method>.steps.js` and `<resource>.<method>.spec.js` (e.g. `orders.post.spec.js`), so several resources can share a method folder.

### Two kinds of files in each method folder

| File | Contains | Used by |
|---|---|---|
| `*.steps.js` | **Steps**: named, reusable requests that include their own checks, e.g. `'POST create user'` sends the request, checks for `201`, and returns the new user. | The tests in the same folder, other folders' tests (for setup), and **flows** |
| `*.spec.js` | **Tests** for that method: the success case plus error cases (missing fields, wrong id, no token…). | Playwright |

Steps are what make the **linking** feature work: because each request is a named step, a flow can say "POST create user, then GET user by id, then DELETE user" even though those steps live in three different folders. See [API flows](13-api-flows.md).

## How API tests run

- API tests run in their own Playwright project called **`api`**, not in Chrome or Edge, because they don't need a browser. You'll see `[api]` in the output and "api" as the project in reports.
- `browsers.json` doesn't apply to API tests.
- Each test gets a fresh connection. Tests run in parallel, so each test should create its own data (unique names and emails) and never depend on another test.

## Connecting to your API

### 1. Settings in `.env.local`

The API's address and credentials are read from environment variables, so the same tests can run against QA, UAT, etc. Fill them in in `.env.local`:

```
API_BASE_URL=https://api.qa.your-company.com

# Either a ready-made token...
API_TOKEN=eyJhbGciOi...

# ...or a login the framework uses to get a token
API_USERNAME=qa-bot
API_PASSWORD=...
```

On CI, set the same names as secrets.

### 2. Endpoints in `utilities/globalApi.js`

```js
export const ENDPOINTS = {
  // The login endpoint used when API_TOKEN isn't set. Leave '' if the API needs no login.
  login: '/api/auth/login',

  users: '/api/users',
  user: (id) => `/api/users/${id}`,
};
```

Tests never hard-code URLs: they use `ENDPOINTS.user(5)`, not `'/api/users/5'`. When an endpoint changes, you fix it once here.

### 3. Authentication in `tests/api/support/fixtures.js`

The `api` fixture sends `Authorization: Bearer <token>` with every request. `getToken()` decides where the token comes from:

1. **`API_TOKEN` is set:** it's used as is.
2. **`ENDPOINTS.login` is set:** the fixture POSTs `{ username, password }` there once per worker and reads `token` from the response.
3. **Neither:** no token is sent (for APIs without authentication).

If your API works differently (a different field name such as `access_token`, an API-key header, OAuth client credentials…), adapt `getToken()` and the `extraHTTPHeaders` of the `api` fixture. It's the only place that needs to know.

## The building blocks

### `support/fixtures.js`: what every API test gets

Always import `test` and `expect` from here in API tests (not from `@playwright/test`):

```js
import { test, expect, unique } from '../support/fixtures';
```

| Name | What it is |
|---|---|
| `api` (fixture) | A connection that sends the auth token (if any) with every request. |
| `anonApi` (fixture) | A connection with **no token**: for public endpoints, and for checking that protected ones return `401`. |
| `unique()` | A short unique text, for unique names and emails so parallel tests never clash. |

### `support/http.js`: `call()`

`call()` sends one request and returns what came back:

```js
const res = await call(api, 'GET', ENDPOINTS.user(1));
res.status    // 200
res.headers   // { 'content-type': 'application/json; charset=utf-8', ... } (names in lower case)
res.body      // the parsed JSON (or text, or '' when there's no body)
```

Options (third argument):

```js
await call(api, 'GET', ENDPOINTS.users, { params: { role: 'admin', limit: 5 } });   // query string ?role=admin&limit=5
await call(api, 'POST', ENDPOINTS.users, { data: { name: 'Dana', email: 'dana@example.com' } });  // JSON body
await call(api, 'GET', ENDPOINTS.users, { headers: { 'Accept-Language': 'en' } });  // extra headers
```

**Every call is recorded in the report.** In the dashboard, open a test and you'll see one entry per request, e.g. `POST /api/users → 201`, showing the request body, the response status, headers and body, and the time it took. When a test fails, this shows exactly what was sent and received.

## Writing a step

A step is an entry in a `*.steps.js` file: a name, and an async function `(api, params) => result`. Example, `tests/api/post/users.post.steps.js`:

```js
// @ts-check
import { expect } from '@playwright/test';
import { ENDPOINTS } from '../../../utilities/globalApi';
import { call } from '../support/http';

export const postSteps = {
  /** Creates a user. Params: { name, email, role? }. Returns the new user (with its id). */
  'POST create user': async (api, user) => {
    const res = await call(api, 'POST', ENDPOINTS.users, { data: user });
    expect(res.status, 'POST user should return 201').toBe(201);
    expect(res.body).toMatchObject({ name: user.name, email: user.email });
    return res.body;
  },
};
```

Rules for steps:
1. **Name = method + what it does**, e.g. `'GET user by id'`, `'PATCH update user'`. Names must be unique across all folders (the registry stops with an error if two match).
2. **Check the expected status inside the step**, with a message (`expect(res.status, 'POST user should return 201')`), so a failure says which step broke.
3. **Return something useful**: the created or read record, so the caller (or a flow) can use its `id`.
4. **One step = one request.** Keep steps small; combine them in tests and flows.
5. **Document the params and the return value** in the comment above the step.

New steps files are picked up automatically by the registry (`support/steps.js`); there's nothing to register.

## Writing tests for each method

Tests follow the same pattern as UI tests: a `test(...)` with a descriptive, unique title. Name API tests after the **method and endpoint** plus what's checked: `'PATCH /api/users/{id} changes only the fields sent'`.

The examples below use the demo users API; the full versions are in `tests/api/`.

### GET: reading data

```js
test('GET /api/users filters by role', async ({ api }) => {
  const res = await call(api, 'GET', ENDPOINTS.users, { params: { role: 'admin' } });
  expect(res.status).toBe(200);
  expect(res.body.data.every((u) => u.role === 'admin')).toBe(true);
});
```

### POST: creating data, and its error cases

```js
const newUser = () => ({ name: `Test User ${unique()}`, email: `test.${unique()}@example.com` });

test('POST /api/users creates a user', async ({ api }) => {
  const data = newUser();
  const user = await postSteps['POST create user'](api, data);
  expect(user).toMatchObject(data);
});

test('POST /api/users rejects a missing email', async ({ api }) => {
  const res = await call(api, 'POST', ENDPOINTS.users, { data: { name: 'No Email' } });
  expect(res.status).toBe(400);
});

test('POST /api/users requires a token', async ({ anonApi }) => {
  const res = await call(anonApi, 'POST', ENDPOINTS.users, { data: newUser() });
  expect(res.status).toBe(401);
});
```

For **success cases** use the step (it already checks the status). For **error cases** use `call()` directly and check the error status and message yourself.

### PUT / PATCH / DELETE: changing data you created

Tests that change data first **create their own record**, so they never modify shared data and can run in parallel:

```js
test.describe('PATCH', () => {
  let user;
  test.beforeEach(async ({ api }) => {
    user = await postSteps['POST create user'](api, newUser());
  });

  test('PATCH /api/users/{id} changes only the fields sent', async ({ api }) => {
    const updated = await patchSteps['PATCH update user'](api, { id: user.id, status: 'inactive' });
    expect(updated).toMatchObject({ name: user.name, status: 'inactive' });
  });
});
```

Notice the setup uses a **POST step from another folder**: steps can be shared freely.

### HEAD: headers only

```js
test('HEAD /api/users/{id} returns headers only', async ({ api }) => {
  const res = await call(api, 'HEAD', ENDPOINTS.user(1));
  expect(res.status).toBe(200);
  expect(res.body).toBe('');                    // HEAD never has a body
});
```

### OPTIONS: allowed methods

```js
test('OPTIONS /api/users lists the allowed methods', async ({ anonApi }) => {
  const res = await call(anonApi, 'OPTIONS', ENDPOINTS.users);
  expect(res.headers.allow).toContain('GET');
});
```

### Useful assertions for APIs

```js
expect(res.status).toBe(200);
expect(res.body).toMatchObject({ name: 'Dana', role: 'tester' });     // these fields have these values (others ignored)
expect(res.body).toEqual(expect.objectContaining({ id: expect.any(Number) }));  // field types
expect(res.body.details).toContain('email is required');
expect(res.body.data).toHaveLength(1);
expect(res.headers['content-type']).toContain('application/json');
expect(Date.parse(res.body.createdAt)).not.toBeNaN();                  // a valid date
```

## Adding API tests for a new endpoint

1. **Add the endpoints** to `ENDPOINTS` in `utilities/globalApi.js`.
2. **Add steps** in each method folder that needs them, e.g. `tests/api/post/orders.post.steps.js` exporting `orderPostSteps` with `'POST create order'`.
3. **Write tests** next to them: `tests/api/post/orders.post.spec.js`.
4. **Run them:** `npx playwright test tests/api/post/orders.post.spec.js`.

## Running API tests

| Command | What it runs |
|---|---|
| `npm run test:api` | All API tests (the `api` project) |
| `.\suite.bat api` | An **API suite** (`test-plans/suites/api.json`, below): reports, email, Teams |
| `npx playwright test tests/api/post` | One method folder |
| `npx playwright test tests/api/post/users.post.spec.js` | One file |
| `npx playwright test --project=api -g "duplicate email"` | Tests whose title contains the text |
| `npx playwright test --project=api -g "@flow"` | Only the flows |
| `npm test` | Everything: UI tests in their browsers **and** API tests |

An API suite is one small file, `test-plans/suites/api.json`:

```json
{
  "name": "API",
  "workers": 4,
  "retries": 0,
  "files": ["api"],
  "tests": []
}
```

`"files": ["api"]` is a **folder**: it includes every test under `tests/api/`. You can also pick folders like `"api/get"` or `"api/flows"`, or mix API and UI tests in one suite (`"files": ["login.spec.js", "api"]`).

## API results in reports and email

- **Dashboard:** "Results by browser / API" shows an `api` row, and an extra chart **API tests by method** (GET, POST, PUT, PATCH, DELETE, HEAD, OPTIONS, Flows), one bar per method folder. Click a bar to list that method's tests. Each test's detail panel shows every request and response.
- **Email:** the same "API tests by method" chart and table are included whenever the run contains API tests, and failed API tests appear in the *Failed tests* table with project `api`.

## Testing another environment

Point `API_BASE_URL` (and the credentials) at it, in `.env.local` or for one run:

```powershell
$env:API_BASE_URL="https://api.uat.your-company.com"
npx playwright test --project=api
```

Real environment variables take priority over `.env.local`.
