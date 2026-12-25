import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { api } from "@/lib/api";
import {
  isHttpUrl,
  validateProfileBackgroundForm,
  type ProfileBackgroundFormState,
} from "./validation";

const BASE_FORM: ProfileBackgroundFormState = {
  key: "aurora",
  name: "Aurora",
  imageUrl: "https://cdn.exemplo.com/fundos/aurora.jpg",
  vipOnly: false,
  enabled: true,
  sort: "0",
};

describe("validateProfileBackgroundForm", () => {
  it("accepts a valid create form", () => {
    assert.equal(validateProfileBackgroundForm(BASE_FORM, false), null);
  });

  it("rejects empty sort instead of treating Number('') as 0", () => {
    assert.equal(
      validateProfileBackgroundForm({ ...BASE_FORM, sort: "" }, false),
      "Ordem é obrigatória.",
    );
    assert.equal(
      validateProfileBackgroundForm({ ...BASE_FORM, sort: "   " }, true),
      "Ordem é obrigatória.",
    );
  });

  it("rejects non-integer sort", () => {
    assert.equal(
      validateProfileBackgroundForm({ ...BASE_FORM, sort: "1.5" }, false),
      "Ordem deve ser um número inteiro.",
    );
  });

  it("validates imageUrl uses http or https", () => {
    assert.equal(isHttpUrl("https://cdn.exemplo.com/a.jpg"), true);
    assert.equal(isHttpUrl("http://cdn.exemplo.com/a.jpg"), true);
    assert.equal(isHttpUrl("javascript:alert(1)"), false);
    assert.equal(isHttpUrl("ftp://cdn.exemplo.com/a.jpg"), false);
    assert.equal(
      validateProfileBackgroundForm(
        { ...BASE_FORM, imageUrl: "javascript:alert(1)" },
        false,
      ),
      "URL da imagem deve usar http:// ou https://.",
    );
  });

  it("validates key only when creating", () => {
    assert.equal(
      validateProfileBackgroundForm({ ...BASE_FORM, key: "INVALID KEY!" }, false),
      "key deve usar apenas minúsculas, números, _ ou -.",
    );
    assert.equal(
      validateProfileBackgroundForm({ ...BASE_FORM, key: "INVALID KEY!" }, true),
      null,
    );
  });
});

describe("api admin profile backgrounds", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("lists, creates, updates, and deletes (deleted & disabled)", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    const responses = [
      {
        id: "bg-1",
        key: "aurora",
        name: "Aurora",
        imageUrl: "https://cdn.exemplo.com/aurora.jpg",
        vipOnly: false,
        enabled: true,
        sort: 0,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "bg-2",
        key: "nebula",
        name: "Nebula",
        imageUrl: "https://cdn.exemplo.com/nebula.jpg",
        vipOnly: true,
        enabled: true,
        sort: 1,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "bg-2",
        key: "nebula",
        name: "Nebula v2",
        imageUrl: "https://cdn.exemplo.com/nebula-v2.jpg",
        vipOnly: true,
        enabled: false,
        sort: 2,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        disabled: true,
        message: "Fundo em uso por perfis: desabilitado em vez de excluído.",
      },
      { deleted: true },
    ];
    let idx = 0;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      const payload = idx === 0 ? [responses[idx++]] : responses[idx++];
      return new Response(JSON.stringify(payload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const list = await api.adminListProfileBackgrounds();
    assert.equal(list.length, 1);

    const created = await api.adminCreateProfileBackground({
      key: "nebula",
      name: "Nebula",
      imageUrl: "https://cdn.exemplo.com/nebula.jpg",
      vipOnly: true,
      sort: 1,
    });
    assert.equal(created.key, "nebula");

    const updated = await api.adminUpdateProfileBackground("bg-2", {
      name: "Nebula v2",
      imageUrl: "https://cdn.exemplo.com/nebula-v2.jpg",
      vipOnly: true,
      enabled: false,
      sort: 2,
    });
    assert.equal(updated.name, "Nebula v2");
    assert.equal(updated.enabled, false);

    const disabledRes = await api.adminDeleteProfileBackground("bg-2");
    assert.deepEqual(disabledRes, {
      disabled: true,
      message: "Fundo em uso por perfis: desabilitado em vez de excluído.",
    });

    const deletedRes = await api.adminDeleteProfileBackground("bg-1");
    assert.deepEqual(deletedRes, { deleted: true });

    assert.deepEqual(
      calls.map((c) => c.method),
      ["GET", "POST", "PATCH", "DELETE", "DELETE"],
    );
    assert.ok(calls[0].url.includes("/admin/profile-backgrounds"));
    assert.ok(calls[2].url.includes("/admin/profile-backgrounds/bg-2"));
    assert.ok(calls[3].url.includes("/admin/profile-backgrounds/bg-2"));
    assert.ok(calls[4].url.includes("/admin/profile-backgrounds/bg-1"));
  });
});
