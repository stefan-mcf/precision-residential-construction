import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";

const site = new URL("../site/", import.meta.url);
const html = await readFile(new URL("index.html", site), "utf8");

const check = (pattern, description) => assert.ok(pattern.test(html), description);
check(/^<!DOCTYPE html>/i, "Missing HTML doctype");
check(/<meta name="viewport"/i, "Missing viewport");
check(/<title>[^<]+<\/title>/i, "Missing page title");
assert.equal(JSON.parse(html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)?.[1])["@type"], "LocalBusiness");

const config = JSON.parse(html.match(/<script [^>]*id="automation-config"[^>]*>([^]*?)<\/script>/)?.[1]);
const form = html.match(/<form\b[^>]*id="quoteForm"[^>]*>[^]*?<\/form>/)?.[0];
assert.ok(form, "Missing quote form");
const fields = ["full_name", "phone", "email", "suburb", "service_type", "urgency", "preferred_contact_method", "message"];
const required = ["full_name", "phone", "service_type", "urgency", "preferred_contact_method"];
const metadata = { lead_source: "website_quote_form", page_variant: "production_dark_orange", form_version: "1.2.0" };
const names = [...fields, ...Object.keys(metadata)].sort();
const controls = form.match(/<(?:input|select|textarea)\b[^>]*>/gi);
const attr = (tag, key) => tag.match(new RegExp('\\s' + key + '="([^"]*)"'))?.[1];
assert.deepEqual(controls.map(tag => attr(tag, "name")).sort(), names, "Quote fields changed");
assert.deepEqual(config.crm_fields.sort(), names, "Form metadata differs from the submitted fields");
assert.equal(config.form_id, "quoteForm");

for (const tag of controls) {
  const name = attr(tag, "name");
  assert.equal(attr(tag, "data-crm-field"), name);
  if (fields.includes(name)) {
    assert.equal(attr(tag, "id"), name);
    assert.notEqual(attr(tag, "type"), "hidden");
    assert.ok(new RegExp('<label\\b[^>]*for="' + name + '"[^>]*>\\s*[^<\\s]').test(form), "Missing label for " + name);
    assert.equal(/\srequired(?:\s|>|=)/.test(tag), required.includes(name), name);
  } else {
    assert.equal(attr(tag, "type"), "hidden");
    assert.equal(attr(tag, "value"), metadata[name]);
    assert.equal(config[name], metadata[name]);
  }
}

check(/quoteForm\.addEventListener\(\s*["']submit["']/, "Missing submit handler");
check(/location\.origin\s*===\s*["']https:\/\/prconstruction\.au["']/, "Missing origin guard");
check(/https:\/\/[\w-]+\.app\.n8n\.cloud\/webhook\/[\w-]+/, "Missing delivery endpoint");
check(/new AbortController\(/, "Missing abort controller");
check(/setTimeout\([^;]*\.abort\(\)/, "Missing delivery timeout");
check(/<button\b[^>]*id="menuToggle"[^>]*aria-controls="navLinks"/, "Missing menu controls");
check(/\.js-reveal\s+\.reveal\s*\{/, "Reveal effects must require JavaScript");
const fallback = html.match(/<noscript>[^]*?<\/noscript>/)?.[0] ?? "";
assert.match(fallback, /href="tel:/);
assert.match(fallback, /href="mailto:/);

const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]));
for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) {
  assert.ok(ids.has(target), "Missing anchor target #" + target);
}

const assets = new Set([...html.matchAll(/(?:src=|href=|url\()["']\.\/assets\/([^"']+)["']/g)].map(m => m[1]));
assert.ok(assets.size >= 10, "Expected the deployed image and icon set");
for (const asset of assets) await access(new URL("assets/" + asset, site));

const images = html.match(/<img\b[^>]*>/gi);
assert.ok(images.length >= 10);
assert.ok(images.every(image => attr(image, "alt")?.trim()), "Every image requires alt text");

console.log("Static checks passed for", names.length, "quote fields,", images.length, "images and", assets.size, "assets.");
