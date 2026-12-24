import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const pagePath = path.resolve(
  import.meta.dirname,
  "..",
  "app",
  "(app)",
  "notificacoes",
  "page.tsx",
);
const source = fs.readFileSync(pagePath, "utf8");

// Ensure the always-mounted unread filter button has a ref for focus return.
assert.match(
  source,
  /const\s+unreadFilterRef\s*=\s*useRef<HTMLButtonElement\s*\|\s*null>\(null\);/,
  "unreadFilterRef must be declared for focus restoration",
);
assert.match(
  source,
  /ref=\{unreadFilterRef\}/,
  "unreadFilterRef must be attached to the always-mounted unread filter button",
);

// After confirmMarkAllRead sets unreadCount to 0, confirmTriggerRef is unmounted.
// Focus must return to unreadFilterRef after state commit (requestAnimationFrame).
const confirmFnMatch = source.match(
  /async function confirmMarkAllRead\(\)\s*\{[\s\S]*?\n  \}/,
);
assert.ok(confirmFnMatch, "confirmMarkAllRead function must exist");
const confirmFnBody = confirmFnMatch[0];
assert.doesNotMatch(
  confirmFnBody,
  /confirmTriggerRef\.current\?\.focus\(\)/,
  "confirmMarkAllRead must not focus the unmounted confirmTriggerRef",
);
assert.match(
  confirmFnBody,
  /requestAnimationFrame\(\(\)\s*=>\s*\{\s*unreadFilterRef\.current\?\.focus\(\);\s*\}\);/,
  "confirmMarkAllRead must return focus to unreadFilterRef via requestAnimationFrame",
);

// Dialog accessibility attributes remain present.
assert.match(source, /role="dialog"/, 'dialog must have role="dialog"');
assert.match(source, /aria-modal="true"/, 'dialog must have aria-modal="true"');
assert.match(source, /event\.key === "Escape"/, "dialog must close on Escape");

console.log("PASS: notifications a11y & focus-return checks");
