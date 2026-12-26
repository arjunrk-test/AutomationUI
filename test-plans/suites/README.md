# Suites

Put one JSON file per suite in this folder. The file name is the suite's name on the command line:

```
test-plans/suites/smoke.json       → .\suite.bat smoke
test-plans/suites/regression.json  → .\suite.bat regression
test-plans/suites/api.json         → .\suite.bat api
```

Example (`smoke.json`):

```json
{
  "name": "Smoke",
  "workers": 2,
  "retries": 0,
  "files": ["login.spec.js"],
  "tests": ["user can log in with valid credentials"]
}
```

- `files`: spec files **or folders** (relative to `tests/`) whose every test belongs to the suite, e.g. `"login.spec.js"`, `"api"`, `"api/flows"`.
- `tests`: individual tests, by their exact title.
- `workers` / `retries`: optional, like TestNG's `thread-count` and retry analyzer.
- `teamsProject`: optional, the Teams project (from `project.json`) this suite reports to.

A suite needs at least one entry in `files` or `tests`, and every entry must match a real test. Run every suite with `.\suite.bat --all`.

Full guide: [docs/05-test-suites.md](../../docs/05-test-suites.md).
