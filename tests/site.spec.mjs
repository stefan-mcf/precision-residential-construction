import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const site = new URL("../site/", import.meta.url);
const html = await readFile(new URL("index.html", site), "utf8");
const canonical = "https://prconstruction.au";
let browser;

before(async () => {
  browser = await chromium.launch({
    channel: process.env.PLAYWRIGHT_CHANNEL,
    args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-background-networking"],
  });
});
after(() => browser?.close());

async function openSite(t, { origin = "https://preview.invalid", javaScriptEnabled = true } = {}) {
  const context = await browser.newContext({
    offline: true, serviceWorkers: "block", javaScriptEnabled,
    reducedMotion: javaScriptEnabled ? "reduce" : "no-preference",
  });
  const errors = [];
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });

  // Both origins serve exactly the same local files. No request can reach the network.
  await context.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === "GET" && url.origin === origin) {
      if (url.pathname === "/") return route.fulfill({ contentType: "text/html", body: html });
      if (/^\/assets\/[\w.-]+$/.test(url.pathname)) {
        return route.fulfill({ path: fileURLToPath(new URL(url.pathname.slice(1), site)) });
      }
    }
    if (url.hostname !== "fonts.googleapis.com" || request.method() !== "GET") {
      errors.push("Unexpected request: " + request.method() + " " + request.resourceType());
    }
    return route.abort();
  });

  // Capture fetch before any page script runs. Tests control replies and abort timing.
  await context.addInitScript(() => {
    window.attempts = [];
    window.fetch = (url, options) => new Promise((resolve, reject) => {
      const { method, headers, body, signal } = options;
      const webhook = /^https:\/\/[\w-]+\.app\.n8n\.cloud\/webhook\/[\w-]+$/.test(url);
      window.attempts.push({ webhook, method, type: new Headers(headers).get("Content-Type"), data: JSON.parse(body) });
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
      window.reply = ([status, text]) => {
        if (status) resolve(new Response(text, { status }));
        else reject(new TypeError("Offline"));
      };
    });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + "/");
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  return page;
}

test("Quote link stays on screen and the tablet grid has no empty cells", async t => {
  const page = await openSite(t);
  const expectedRows = { 390: [1, 1, 1, 1, 1, 1], 900: [2, 2, 2], 1280: [3, 3] };
  for (const width of [360, 390, 761, 768, 820, 880, 900, 960, 961, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "Overflow at " + width);
    const box = await page.locator("header .nav-quote").boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= width + 0.5, "Clipped quote link at " + width);
    if (expectedRows[width]) {
      const rows = await page.locator(".bento .cell").evaluateAll(cells =>
        Object.values(Object.groupBy(cells, cell => cell.offsetTop)).map(row => row.length));
      assert.deepEqual(rows, expectedRows[width]);
    }
    if (width === 390 || width === 1280) {
      await page.click("header .nav-quote");
      const heading = await page.locator("#quote h2").boundingBox();
      const header = await page.locator("header").boundingBox();
      assert.ok(heading.y >= header.y + header.height && heading.y < 900, "Quote heading at " + width);
    }
  }
});

test("Mobile navigation closes on Escape and link selection", async t => {
  const page = await openSite(t);
  await page.setViewportSize({ width: 390, height: 844 });
  const menu = page.locator("#menuToggle");
  await menu.click();
  assert.equal(await menu.getAttribute("aria-expanded"), "true");
  await page.keyboard.press("Escape");
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  assert.equal(await page.locator(":focus").getAttribute("id"), "menuToggle");
  await menu.click();
  await page.click('#navLinks a[href="#projects"]');
  assert.equal(await page.isVisible("#navLinks"), false);
});

test("Without JavaScript, content and direct contact options remain visible", async t => {
  const page = await openSite(t, { javaScriptEnabled: false });
  assert.ok(await page.locator(".reveal").evaluateAll(items =>
    items.length > 0 && items.every(item => getComputedStyle(item).opacity === "1")));
  assert.ok(await page.isVisible('#quote a[href^="tel:"]'));
  assert.ok(await page.isVisible('#quote a[href^="mailto:"]'));
  assert.ok(await page.isHidden("#quoteForm"));
});

const enquiry = {
  full_name: "Test Customer", phone: "0400 000 000", email: "test@example.invalid",
  suburb: "Example", message: "Sample project", service_type: "decking",
  urgency: "1_3_months", preferred_contact_method: "email",
};
const payload = {
  ...enquiry, lead_source: "website_quote_form", page_variant: "production_dark_orange", form_version: "1.2.0",
};
const submit = "#quoteForm button[type=submit]";
const values = page => page.locator("#quoteForm").evaluate(form => Object.fromEntries(new FormData(form)));

async function fillEnquiry(page) {
  for (const [name, value] of Object.entries(enquiry)) {
    const control = page.locator("#" + name);
    if (await control.evaluate(el => el.matches("select"))) await control.selectOption(value);
    else await control.fill(value);
  }
}

test("Invalid fields receive accessible feedback and previews never send an enquiry", async t => {
  const page = await openSite(t);
  async function expectError(name) {
    await page.click(submit);
    const field = page.locator("#" + name + ":focus");
    assert.equal(await field.getAttribute("aria-invalid"), "true");
    const errorId = await field.getAttribute("aria-describedby");
    assert.ok(await page.isVisible("#" + errorId));
  }
  await expectError("full_name");
  await fillEnquiry(page);
  for (const phone of ["", "abc0400000000", "1234567", "1234567890123456"]) {
    await page.fill("#phone", phone);
    await expectError("phone");
  }
  await page.fill("#phone", enquiry.phone);
  assert.equal(await page.getAttribute("#email", "aria-required"), "true");
  for (const email of ["", "invalid"]) {
    await page.fill("#email", email);
    await expectError("email");
  }
  for (const method of ["phone", "sms", "email"]) {
    const email = method === "email" ? enquiry.email : "";
    await page.selectOption("#preferred_contact_method", method);
    await page.fill("#email", email);
    await page.click(submit);
    assert.match(await page.textContent("#quoteFormStatus"), /preview/i);
    assert.deepEqual(await values(page), { ...payload, email, preferred_contact_method: method });
  }
  assert.deepEqual(await page.evaluate(() => window.attempts), []);
});

test("Simulated delivery preserves the payload through failures and resets only on acceptance", async t => {
  const page = await openSite(t, { origin: canonical });
  await page.clock.install();
  const defaults = await values(page);
  await fillEnquiry(page);
  const accepted = [200, '{"ok":true}'];
  const replies = [[200, '{"ok":false}'], [500, '{"ok":true}'], [200, "invalid JSON"], [0], "timeout", accepted];
  for (const [index, reply] of replies.entries()) {
    await page.click(submit);
    assert.ok(await page.isDisabled(submit));
    const attempts = await page.evaluate(() => window.attempts);
    assert.equal(attempts.length, index + 1);
    assert.deepEqual(attempts.at(-1), { webhook: true, method: "POST", type: "application/json", data: payload });
    if (reply === "timeout") await page.clock.fastForward(15000);
    else await page.evaluate(response => window.reply(response), reply);
    await page.locator(reply === accepted ? "#quoteFormStatus.success" : "#quoteFormStatus.error").waitFor();
    assert.ok(await page.isEnabled(submit));
    assert.deepEqual(await values(page), reply === accepted ? defaults : payload);
  }
});
