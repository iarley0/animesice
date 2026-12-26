import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSlugFromArchiveId,
  encodePath,
  extractScandataLeafCount,
  fetchArchiveTemplate,
  parseArchiveId,
  resolveArchiveBookReader,
  type ArchiveFetch,
  type ArchiveMetadata,
} from "./archive-template.ts";

// Mirrors backend MangaImportCreateDto / MangaImportPatchDto validation rules.
const BACKEND_TEMPLATE_REGEX = /^https:\/\/[^\s]*\{\{page\}\}[^\s]*$/;
const BACKEND_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function textResponse(body: string, status = 200): Response {
  return new Response(body, { status });
}

describe("parseArchiveId", () => {
  it("extracts IDs from supported archive.org URL forms", () => {
    assert.equal(
      parseArchiveId(
        "https://archive.org/details/ordem-paranormal-o-segredo-na-floresta-parte-1",
      ),
      "ordem-paranormal-o-segredo-na-floresta-parte-1",
    );
    assert.equal(
      parseArchiveId(
        "https://www.archive.org/embed/ordem-paranormal-1?ui=embed#page/n3",
      ),
      "ordem-paranormal-1",
    );
    assert.equal(
      parseArchiveId("https://archive.org/stream/my_item.v1/page/n0/mode/2up"),
      "my_item.v1",
    );
    assert.equal(
      parseArchiveId("https://archive.org/download/my-item/my-item_jp2.zip"),
      "my-item",
    );
    assert.equal(
      parseArchiveId("http://archive.org/metadata/my-item/"),
      "my-item",
    );
    assert.equal(
      parseArchiveId("archive.org/details/protocol-less-item"),
      "protocol-less-item",
    );
    assert.equal(
      parseArchiveId("www.archive.org/embed/protocol-less-embed/"),
      "protocol-less-embed",
    );
  });

  it("accepts bare identifiers with optional trailing slashes", () => {
    assert.equal(parseArchiveId("my-item_01"), "my-item_01");
    assert.equal(parseArchiveId("  my-item.v2/  "), "my-item.v2");
  });

  it("rejects non-archive URLs, unsupported archive paths, and invalid IDs", () => {
    assert.equal(parseArchiveId(""), null);
    assert.equal(parseArchiveId("   "), null);
    assert.equal(parseArchiveId("https://notarchive.org/details/foo"), null);
    assert.equal(parseArchiveId("https://example.com/manga/1"), null);
    assert.equal(parseArchiveId("example.com/details/foo"), null);
    assert.equal(parseArchiveId("javascript:alert(1)"), null);
    assert.equal(parseArchiveId("https://archive.org/details/"), null);
    assert.equal(parseArchiveId("https://archive.org/about"), null);
    assert.equal(parseArchiveId("archive.org"), null);
    assert.equal(parseArchiveId("archive.org/"), null);
    assert.equal(parseArchiveId("../secret"), null);
    assert.equal(parseArchiveId("has spaces"), null);
    assert.equal(parseArchiveId("%E0%A4%A"), null);
  });
});

describe("buildSlugFromArchiveId", () => {
  it("normalizes and caps slugs to backend @MaxLength(120) contract", () => {
    assert.equal(buildSlugFromArchiveId("My_Comic.Vol.1"), "my-comic-vol-1");
    const longId = `${"a".repeat(119)}---extra-chars`;
    const slug = buildSlugFromArchiveId(longId);
    assert.ok(slug.length <= 120);
    assert.match(slug, BACKEND_SLUG_REGEX);
    assert.equal(slug, "a".repeat(119));
  });
});

describe("extractScandataLeafCount", () => {
  it("extracts positive integer leafCount and ignores zero/invalid values", () => {
    assert.equal(
      extractScandataLeafCount("<book><leafCount>177</leafCount></book>"),
      177,
    );
    assert.equal(extractScandataLeafCount("<leafCount>0</leafCount>"), null);
    assert.equal(extractScandataLeafCount("<leafCount>-3</leafCount>"), null);
    assert.equal(extractScandataLeafCount("<book />"), null);
  });
});

describe("resolveArchiveBookReader", () => {
  it("matches the production BookReader template and keeps {{page}} unencoded", () => {
    const id = "ordem-paranormal-o-segredo-na-floresta-parte-1";
    const meta: ArchiveMetadata = {
      d2: "ia800807.us.archive.org",
      dir: "/14/items/ordem-paranormal-o-segredo-na-floresta-parte-1",
      metadata: { imagecount: "177" },
      files: [
        { name: "Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_jp2.zip" },
        { name: "Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_scandata.xml" },
      ],
    };

    const plan = resolveArchiveBookReader(id, meta);

    assert.equal(
      plan.template,
      "https://ia800807.us.archive.org/BookReader/BookReaderImages.php?zip=/14/items/ordem-paranormal-o-segredo-na-floresta-parte-1/Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_jp2.zip&file=Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_jp2/Ordem-Paranormal-O-Segredo-Na-Floresta-Parte-1_{{page}}.jp2&id=ordem-paranormal-o-segredo-na-floresta-parte-1&scale=1&rotate=0",
    );
    assert.match(plan.template, BACKEND_TEMPLATE_REGEX);
    assert.equal(plan.template.includes("{{page}}"), true);
    assert.equal(plan.template.includes("%7B%7Bpage%7D%7D"), false);
    assert.equal(
      plan.template.replaceAll("{{page}}", "0000").includes("_0000.jp2"),
      true,
    );
    assert.equal(plan.metadataImageCount, 177);
  });

  it("encodes spaces and special characters without encoding {{page}}", () => {
    const plan = resolveArchiveBookReader("comic-special", {
      d1: "ia900100.us.archive.org",
      dir: "/2/items/My Comic #1",
      files: [{ name: "Vol 1 & Extra_jp2.zip" }],
    });

    assert.match(plan.template, BACKEND_TEMPLATE_REGEX);
    assert.equal(
      plan.template,
      "https://ia900100.us.archive.org/BookReader/BookReaderImages.php?zip=/2/items/My%20Comic%20%231/Vol%201%20%26%20Extra_jp2.zip&file=Vol%201%20%26%20Extra_jp2/Vol%201%20%26%20Extra_{{page}}.jp2&id=comic-special&scale=1&rotate=0",
    );
  });

  it("handles subdirectory jp2.name and trims duplicate slashes", () => {
    const plan = resolveArchiveBookReader("nested-item", {
      server: "ia800100.us.archive.org",
      dir: "/10/items/nested-item///",
      files: [
        { name: "/vol1/book_jp2.zip" },
        { name: "/vol1/book_scandata.xml" },
      ],
    });

    assert.match(plan.template, BACKEND_TEMPLATE_REGEX);
    assert.equal(
      plan.template,
      "https://ia800100.us.archive.org/BookReader/BookReaderImages.php?zip=/10/items/nested-item/vol1/book_jp2.zip&file=book_jp2/book_{{page}}.jp2&id=nested-item&scale=1&rotate=0",
    );
    assert.equal(plan.scandataPath, "vol1/book_scandata.xml");
  });

  it("supports plain scandata.xml and matches volume-specific scandata on multi-JP2 items", () => {
    const plainPlan = resolveArchiveBookReader("plain-scan", {
      d2: "ia800100.us.archive.org",
      dir: "/1/items/plain-scan",
      files: [{ name: "book_jp2.zip" }, { name: "scandata.xml" }],
    });
    assert.equal(plainPlan.scandataPath, "scandata.xml");

    const multiPlan = resolveArchiveBookReader("multi-vol", {
      d2: "ia800100.us.archive.org",
      dir: "/1/items/multi-vol",
      metadata: { imagecount: "300" },
      files: [
        { name: "vol2/second_scandata.xml" },
        { name: "vol1/first_jp2.zip" },
        { name: "vol1/first_scandata.xml" },
        { name: "vol2/second_jp2.zip" },
      ],
    });
    assert.equal(multiPlan.jp2Count, 2);
    assert.equal(multiPlan.jp2Name, "vol1/first_jp2.zip");
    assert.equal(multiPlan.scandataPath, "vol1/first_scandata.xml");
    assert.equal(multiPlan.metadataImageCount, null);
  });

  it("distinguishes empty {} metadata (not found), missing JP2, and invalid server", () => {
    assert.throws(
      () => resolveArchiveBookReader("missing", {}),
      /Item não encontrado no archive\.org\./,
    );
    assert.throws(
      () =>
        resolveArchiveBookReader("no-jp2", {
          d2: "ia800100.us.archive.org",
          dir: "/1/items/no-jp2",
          files: [{ name: "book.pdf" }],
        }),
      /Item sem JP2 do BookReader/,
    );
    assert.throws(
      () =>
        resolveArchiveBookReader("bad-server", {
          d2: "evil.com/path#bad",
          dir: "/1/items/bad-server",
          files: [{ name: "book_jp2.zip" }],
        }),
      /Servidor inválido/,
    );
  });
});

describe("fetchArchiveTemplate", () => {
  it("uses metadata.imagecount on single-JP2 items without fetching scandata", async () => {
    const urls: string[] = [];
    const fetchImpl: ArchiveFetch = async (input) => {
      const url = String(input);
      urls.push(url);
      return jsonResponse({
        d2: "ia800807.us.archive.org",
        dir: "/14/items/sample",
        metadata: { imagecount: "42" },
        files: [
          { name: "sample_jp2.zip" },
          { name: "sample_scandata.xml" },
        ],
      });
    };

    const result = await fetchArchiveTemplate(
      "https://archive.org/embed/sample",
      { fetchImpl },
    );

    assert.equal(urls.length, 1);
    assert.equal(urls[0], "https://archive.org/metadata/sample");
    assert.equal(result.pageCount, 42);
    assert.match(result.template, BACKEND_TEMPLATE_REGEX);
    assert.match(result.message, /42 páginas/);
  });

  it("isolates CORS/network failures in optional scandata.xml and encodes nested paths with encodePath", async () => {
    const urls: string[] = [];
    const fetchImpl: ArchiveFetch = async (input) => {
      const url = String(input);
      urls.push(url);
      if (url.includes("/metadata/")) {
        return jsonResponse({
          d2: "ia800807.us.archive.org",
          dir: "/14/items/nested-cors",
          files: [
            { name: "sub dir/book_jp2.zip" },
            { name: "sub dir/book_scandata.xml" },
          ],
        });
      }
      throw new TypeError("Failed to fetch");
    };

    const result = await fetchArchiveTemplate("nested-cors", { fetchImpl });

    assert.equal(urls.length, 2);
    assert.equal(
      urls[1],
      `https://archive.org/download/nested-cors/${encodePath("sub dir/book_scandata.xml")}`,
    );
    assert.equal(result.pageCount, null);
    assert.match(result.template, BACKEND_TEMPLATE_REGEX);
    assert.match(result.message, /confirme a quantidade de páginas/);
  });

  it("warns when leafCount exceeds backend limit (500) and notes multi-JP2 selection", async () => {
    const fetchImpl: ArchiveFetch = async (input) => {
      const url = String(input);
      if (url.includes("/metadata/")) {
        return jsonResponse({
          d2: "ia800807.us.archive.org",
          dir: "/14/items/big-book",
          files: [
            { name: "vol1/big_jp2.zip" },
            { name: "vol1/big_scandata.xml" },
            { name: "vol2/big2_jp2.zip" },
          ],
        });
      }
      return textResponse("<book><leafCount>620</leafCount></book>");
    };

    const result = await fetchArchiveTemplate("big-book", { fetchImpl });

    assert.equal(result.pageCount, 620);
    assert.match(result.message, /limite por receita é 500/);
    assert.match(result.message, /Vários arquivos JP2 encontrados; usando "vol1\/big_jp2\.zip"/);
  });

  it("rejects invalid non-archive URLs without issuing any network call", async () => {
    let called = false;
    const fetchImpl: ArchiveFetch = async () => {
      called = true;
      return jsonResponse({});
    };

    await assert.rejects(
      () => fetchArchiveTemplate("https://example.com/manga/1", { fetchImpl }),
      /Informe um link ou ID válido do archive\.org\./,
    );
    assert.equal(called, false);
  });

  it("surfaces a friendly timeout error when metadata request stalls", async () => {
    const fetchImpl: ArchiveFetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      });

    await assert.rejects(
      () => fetchArchiveTemplate("slow-item", { fetchImpl, timeoutMs: 15 }),
      /Tempo esgotado ao consultar o archive\.org\./,
    );
  });

  it("propagates external AbortSignal cancellation even during optional scandata fetch", async () => {
    const controller = new AbortController();
    const fetchImpl: ArchiveFetch = async (input, init) => {
      const url = String(input);
      if (url.includes("/metadata/")) {
        return jsonResponse({
          d2: "ia800807.us.archive.org",
          dir: "/14/items/cancel-mid-scan",
          files: [
            { name: "book_jp2.zip" },
            { name: "scandata.xml" },
          ],
        });
      }
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
        controller.abort();
      });
    };

    await assert.rejects(
      () =>
        fetchArchiveTemplate("cancel-mid-scan", {
          fetchImpl,
          signal: controller.signal,
        }),
      (err: unknown) => err instanceof Error && err.name === "AbortError",
    );
  });
});
