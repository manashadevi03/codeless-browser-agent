// Everything the agent can see and do. It cannot do anything that is not in this file.
const { chromium } = require('playwright');

const CHECK_TIMEOUT = 3000;

async function openBrowser(url, { headed = false } = {}) {
  const origin = new URL(url).origin;
  const browser = await chromium.launch({ headless: !headed, executablePath: process.env.CHROME_PATH || undefined });
  const context = await browser.newContext();
  context.setDefaultTimeout(5000);
  // Keep the agent on the site under test, even if a page or the AI tries to go elsewhere.
  await context.route('**/*', (route) => {
    const req = route.request();
    if (req.isNavigationRequest() && new URL(req.url()).origin !== origin) return route.abort();
    return route.continue();
  });
  const page = await context.newPage();
  await page.goto(url);
  return { page, close: () => browser.close() };
}

// Describes the page in a few lines of text and gives each control a short id, such as e2.
async function look(page) {
  await page.waitForLoadState('domcontentloaded');
  return page.evaluate(() => {
    const visible = (el) => el.checkVisibility() && el.getClientRects().length > 0;
    document.querySelectorAll('[data-agent-id]').forEach((el) => el.removeAttribute('data-agent-id'));
    const controls = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link]')]
      .filter(visible).slice(0, 60)
      .map((el, i) => {
        const id = `e${i + 1}`;
        el.setAttribute('data-agent-id', id);
        const kind = el.tagName === 'INPUT' ? `${el.type} field` : el.tagName === 'TEXTAREA' ? 'text field' : el.tagName === 'A' ? 'link' : el.tagName.toLowerCase();
        const label = el.labels && el.labels[0] ? el.labels[0].innerText : '';
        const name = (el.getAttribute('aria-label') || label || el.innerText || el.placeholder || el.name || 'no name').trim().slice(0, 80);
        const filled = 'value' in el && el.tagName !== 'BUTTON' ? (el.type === 'password' ? (el.value ? ' (filled)' : ' (empty)') : ` (value: "${String(el.value).slice(0, 80)}")`) : '';
        return `${id} ${kind} "${name}"${filled}${el.disabled ? ' (disabled)' : ''}`;
      });
    return { url: location.href, title: document.title, controls, text: document.body.innerText.trim().slice(0, 3000) };
  });
}

async function act(page, step, secrets) {
  const control = () => {
    if (!/^e\d+$/.test(step.id || '')) throw new Error(`"id" must be one of the ids on the page, such as e1`);
    return page.locator(`[data-agent-id="${step.id}"]`);
  };
  const need = async (locator) => {
    if (!(await locator.count())) throw new Error(`There is no ${step.id} on the page now`);
    return locator;
  };
  switch (step.action) {
    case 'click':
      await (await need(control())).click();
      return 'clicked';
    case 'fill': {
      const value = String(step.value ?? '').replace(/\{\{(\w+)\}\}/g, (_, name) => {
        if (!(name in secrets)) throw new Error(`No value is set for {{${name}}}`);
        return secrets[name];
      });
      await (await need(control())).fill(value);
      return 'filled';
    }
    case 'select':
      await (await need(control())).selectOption({ label: String(step.value) });
      return 'selected';
    case 'check': {
      const text = String(step.text || '').trim();
      if (text.length < 3) throw new Error('"text" must be the words to look for, at least 3 letters');
      try {
        await page.getByText(text).filter({ visible: true }).first().waitFor({ timeout: CHECK_TIMEOUT });
        return 'found';
      } catch { return 'not found'; }
    }
    default:
      throw new Error(`Unknown action "${step.action}"`);
  }
}

module.exports = { openBrowser, look, act };
