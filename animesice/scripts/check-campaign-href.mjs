import assert from "node:assert/strict";
import { sanitizeCampaignHref } from "../src/lib/campaign-href.ts";

assert.equal(sanitizeCampaignHref("/eventos/verao"), "/eventos/verao");
assert.equal(sanitizeCampaignHref("/animes/frieren?tab=1"), "/animes/frieren?tab=1");
assert.equal(sanitizeCampaignHref("https://animesice.com/evento"), "https://animesice.com/evento");

assert.equal(sanitizeCampaignHref("//evil.com/phish"), "");
assert.equal(sanitizeCampaignHref("/\\evil.com"), "");
assert.equal(sanitizeCampaignHref("http://insecure.example"), "");
assert.equal(sanitizeCampaignHref("javascript:alert(1)"), "");
assert.equal(sanitizeCampaignHref("data:text/html,<script>alert(1)</script>"), "");
assert.equal(sanitizeCampaignHref("not a valid url"), "");
assert.equal(sanitizeCampaignHref("/bad\npath"), "");
assert.equal(sanitizeCampaignHref(""), "");
assert.equal(sanitizeCampaignHref(null), "");
assert.equal(sanitizeCampaignHref(undefined), "");

console.log("campaign-href checks passed");
