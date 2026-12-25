import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogResultSchema } from "../src/lib/catalog";
import { allowCatalogRequest, clientAddress } from "../src/lib/catalog-limit";
import { normalizeCatalog, searchCatalog } from "../src/lib/catalog-server";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("catalog adapters", () => {
  it("normalizes all providers and only allows provider image references", () => {
    expect(normalizeCatalog("band", { artists: [{ id: "mb-1", name: "Death", country: "US", disambiguation: "metal" }] })[0])
      .toMatchObject({ category: "band", title: "Death", detail: "US · metal" });
    expect(normalizeCatalog("film", { results: [{ id: 1, title: "Alien", poster_path: "/alien.jpg", release_date: "1979-05-25" }] })[0])
      .toMatchObject({ image: { provider: "tmdb", path: "/alien.jpg" }, detail: "1979" });
    expect(normalizeCatalog("film", { results: [{ id: 2, title: "Film", poster_path: "https://untrusted.test/image.jpg" }] })[0].image).toBeUndefined();
    expect(normalizeCatalog("book", { docs: [{ key: "/works/OL1W", title: "Dune", author_name: ["Frank Herbert"], cover_i: 123 }] })[0])
      .toMatchObject({ image: { provider: "openlibrary", id: 123 }, detail: "Frank Herbert" });
    expect(normalizeCatalog("book", { docs: [] })).toEqual([]);
    expect(() => normalizeCatalog("band", { error: "bad" })).toThrow();
  });

  it("limits catalog requests per client address", () => {
    const request = new Request("http://kutte.test/api/catalog", { headers: { "x-forwarded-for": "203.0.113.8, 10.0.0.1" } });
    expect(clientAddress(request)).toBe("203.0.113.8");
    const ip = `limit-${Date.now()}`;
    for (let i = 0; i < 30; i++) expect(allowCatalogRequest(ip, 1_000)).toBe(true);
    expect(allowCatalogRequest(ip, 1_000)).toBe(false);
    expect(allowCatalogRequest(ip, 61_001)).toBe(true);
  });

  it("rejects local patch images in catalog responses", () => {
    expect(catalogResultSchema.safeParse({
      items: [{ id: "astro", category: "band", title: "ASTRO", detail: "Eigener Patch", image: { provider: "local", id: "astro" } }],
    }).success).toBe(false);
    expect(catalogResultSchema.safeParse({
      items: [{ id: "1", category: "film", title: "Alien", detail: "1979", image: { provider: "tmdb", path: "/alien.jpg" } }],
    }).success).toBe(true);
  });

  it("reports missing configuration without fetching", async () => {
    vi.stubEnv("TMDB_READ_TOKEN", "");
    vi.stubEnv("CATALOG_USER_AGENT", "");
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    await expect(searchCatalog("film", "not-configured")).rejects.toMatchObject({ status: 503 });
    await expect(searchCatalog("band", "not-configured")).rejects.toMatchObject({ status: 503 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("caches successful results and enforces provider limits", async () => {
    vi.stubEnv("CATALOG_USER_AGENT", "Kutte test (https://example.org)");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ artists: [{ id: "1", name: "Test" }] })));
    vi.stubGlobal("fetch", fetcher);
    const first = await searchCatalog("band", "cache-test");
    expect(await searchCatalog("band", "CACHE-TEST")).toEqual(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(searchCatalog("band", "other-test")).rejects.toMatchObject({ status: 429 });
    const [url, options] = fetcher.mock.calls[0];
    expect(url.hostname).toBe("musicbrainz.org");
    expect(options.headers["User-Agent"]).toContain("Kutte test");
  });

  it("distinguishes rate limiting, malformed data and timeout", async () => {
    vi.useFakeTimers(); vi.setSystemTime(1000000);
    vi.stubEnv("TMDB_READ_TOKEN", "test-token");
    const fetcher = vi.fn().mockResolvedValue(new Response("", { status: 429 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(searchCatalog("film", "rate-test")).rejects.toMatchObject({ status: 429 });
    vi.advanceTimersByTime(1000);
    fetcher.mockResolvedValue(new Response("not-json"));
    await expect(searchCatalog("film", "malformed-test")).rejects.toMatchObject({ status: 502 });
    vi.advanceTimersByTime(1000);
    fetcher.mockImplementation((_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener("abort", () => reject(new Error("aborted")))));
    const pending = expect(searchCatalog("film", "timeout-test")).rejects.toMatchObject({ status: 504 });
    await vi.advanceTimersByTimeAsync(7001);
    await pending;
  });
});
