# Codeless browser testing agent

Write a browser test in plain English. An AI agent carries it out in a real browser and reports PASS, FAIL or ERROR.

```
Test: Account locks after 3 wrong passwords

Steps:
- Log in as demo with an invalid password, 3 times

Expect:
- The page says the account is locked
```

## How it works

```
read the test -> look at the page -> AI picks ONE action -> code does it -> look again ... -> report
```

**The AI chooses the actions. The code decides the result.** A test passes only when Playwright finds the expected words on the page for every line under `Expect:`. The AI can't just say "passed".

| Result | Meaning |
| --- | --- |
| PASS | Every expectation was found on the page |
| FAIL | At least one expectation was looked for and not found |
| ERROR | The test could not be finished, for example the AI got stuck |

## Run it

You need Node.js 22.9 or newer.

```
npm install
npx playwright install chromium
npm test
```

Expect **13 tests to pass**. They use a stand-in for the AI, so you need no key.

### Use a real AI model

Copy `env.example` to `.env`, then choose one:

- **Free:** install [Ollama](https://ollama.com) and run `ollama pull llama3.1` (about 5 GB). The settings in the file already match. Small models can lose track of longer tests.
- **Paid:** use the OpenAI lines in the file, with your key and a model your account can use.

Then run a test on the built-in demo page:

```
npm run agent instructions/account-lockout.txt
```

The report and a screenshot are saved in `reports/`.

**See it catch a bug.** This switches off the account lock, so the test should FAIL:

- Windows PowerShell: `$env:DEMO_BUGS="on"; npm run agent instructions/account-lockout.txt`
- macOS or Linux: `DEMO_BUGS=on npm run agent instructions/account-lockout.txt`

**Test another site, or watch the browser:**

```
node --env-file=.env src/run.js my-test.txt --url https://staging.example.com --headed
```

Only test sites you have permission to test.

## Passwords

Write `{{NAME}}` in the instructions and set `SECRET_NAME` in `.env`. The code types the real value. The AI and the report only see `{{NAME}}`.

## Safety limits

- The agent can only click, fill, select and check. It runs no code that the AI writes.
- It can't open pages outside the site under test.
- It stops after 30 steps, or after 3 mistakes in a row.
- It gets 2 tries per expectation, so it can't keep guessing until some text matches.

## Limits

- The AI picks the words to look for. Read the "Words looked for" column in the report to make sure they prove the expectation.
- It checks text only, not colours, layout or images. It doesn't handle iframes, file uploads or pop-up tabs.
- It is slower than a normal Playwright test, and two runs may take different steps. Use coded tests for your main regression suite.
- Page text is sent to the AI service you choose. Don't use it on pages with real customer data.

Built with help from Claude (AI).
