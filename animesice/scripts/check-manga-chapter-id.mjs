import assert from "node:assert/strict";
import { normalizeChapterId } from "../src/features/manga/chapter-id.ts";

assert.equal(
  normalizeChapterId("pepper-and-carrot%3A1%3Apt-br"),
  "pepper-and-carrot:1:pt-br",
  "route params decode the chapter's encoded colons once before reaching the reader",
);
assert.equal(
  normalizeChapterId("pepper-and-carrot%3a1%3apt-br"),
  "pepper-and-carrot:1:pt-br",
  "normalization handles lowercase encoded colons in the real stable chapter ID",
);
assert.equal(
  normalizeChapterId("pepper-and-carrot:1:pt-br"),
  "pepper-and-carrot:1:pt-br",
);
assert.equal(normalizeChapterId("chapter-id"), "chapter-id");
