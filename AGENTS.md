# AGENTS.md

Instructions for AI coding agents, and a quick start for people.

A CSV, TSV and JSON explorer that runs entirely in the browser: plain HTML, CSS and JavaScript.

## Set up and check

There is nothing to install or build. Open `index.html` in a browser.

```bash
node --check app.js   # syntax check
```

There is no automated test suite yet. Try the change in a browser with a small file that shows the bug, and also load the sample data to check that filters, sorting, charts and export still work. Put the contents of your test file in the pull request.

## Where things are

- `app.js`: parsing, filters, sorting, charts and export
- `index.html`: the page
- `style.css`: the styles

## Rules for this project

- No dependencies, no build step and no framework.
- Files never leave the browser. Don't add uploads, analytics or network requests.
- Don't change people's data without asking. If a value doesn't survive a round trip as a number, such as `00501`, keep it as text.
- Data from files is untrusted. Never insert it into the page as HTML.
- What you export should load again and look the same.

## Pull requests

- Fix one issue per pull request, and keep the change small.
- Start with a test that fails, then fix the code. The test should pass afterwards.
- Run every check above and say in the pull request what you ran and what happened. If something fails, say so.
- Link the issue, for example `Fixes #1`, and explain in plain words what was wrong and why the change fixes it.
- Don't reformat code you didn't change, add dependencies without a reason, or weaken a test to make it pass.
- Never commit keys, tokens or personal data. Use made-up values in tests.

Good places to start: [issues labelled `agent-friendly`](https://github.com/Sanjays2402/data-forge/issues?q=is%3Aissue+is%3Aopen+label%3Aagent-friendly). Each one says when the work counts as done.
