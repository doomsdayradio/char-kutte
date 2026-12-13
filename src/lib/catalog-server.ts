import { z } from "zod";
import { type Category } from "./design";
import { catalogResultSchema, type CatalogItem } from "./catalog";

export class CatalogError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

const artistsSchema = z.object({
  artists: z.array(z.object({
    id: z.string(), name: z.string(), country: z.string().optional(),
    disambiguation: z.string().optional(), type: z.string().optional(),
  })),
});
const filmsSchema = z.object({
  results: z.array(z.object({
    id: z.number().int(), title: z.string(), release_date: z.string().optional(),
    poster_path: z.string().nullable().optional(),
  })),
});
const booksSchema = z.object({
  docs: z.array(z.object({
    key: z.string(), title: z.string(), author_name: z.array(z.string()).optional(),
    first_publish_year: z.number().optional(), cover_i: z.number().int().optional(),
  })),
});

export function normalizeCatalog(category: Category, data: unknown): CatalogItem[] {
  let items: CatalogItem[];
  if (category === "band") {
    items = artistsSchema.parse(data).artists.slice(0, 12).map((artist) => ({
      id: artist.id, category, title: artist.name.slice(0, 100),
      detail: [artist.type, artist.country, artist.disambiguation].filter(Boolean).join(" · "),
    }));
  } else if (category === "film") {
    items = filmsSchema.parse(data).results.slice(0, 12).map((film) => ({
      id: String(film.id), category, title: film.title.slice(0, 100), detail: film.release_date?.slice(0, 4) ?? "",
      ...(/^\/[a-zA-Z0-9_-]+\.jpg$/.test(film.poster_path ?? "") ? { image: { provider: "tmdb" as const, path: film.poster_path! } } : {}),
    }));
  } else {
    items = booksSchema.parse(data).docs.slice(0, 12).map((book) => ({
      id: book.key, category, title: book.title.slice(0, 100),
      detail: [...(book.author_name ?? []).slice(0, 2), book.first_publish_year].filter(Boolean).join(" · "),
      ...(book.cover_i && book.cover_i > 0 && book.cover_i <= 1000000000 ? { image: { provider: "openlibrary" as const, id: book.cover_i } } : {}),
    }));
  }
  return catalogResultSchema.parse({ items }).items;
}

const cache = new Map<string, { expires: number; items: CatalogItem[] }>();
const starts = new Map<Category, number>();

export async function searchCatalog(category: Category, query: string): Promise<CatalogItem[]> {
  const key = `${category}:${query.toLowerCase()}`;
  const cached = cache.get(key);
  if (cached && cached.expires > Date.now()) return cached.items;
  const token = process.env.TMDB_READ_TOKEN?.trim();
  const agent = process.env.CATALOG_USER_AGENT?.trim();
  if (category === "film" && !token) throw new CatalogError("Die Filmsuche ist nicht konfiguriert. Bitte TMDB_READ_TOKEN lokal setzen.", 503);
  if (category !== "film" && !agent) throw new CatalogError("Die Katalogsuche ist nicht konfiguriert. Bitte CATALOG_USER_AGENT mit einer echten Kontaktadresse setzen.", 503);
  const interval = category === "film" ? 250 : 1000;
  if (Date.now() - (starts.get(category) ?? 0) < interval) throw new CatalogError("Der Katalog wird gedrosselt. Bitte warte kurz und suche erneut.", 429);
  starts.set(category, Date.now());
  let url: URL;
  const headers: Record<string, string> = { Accept: "application/json" };
  if (category === "band") {
    url = new URL("https://musicbrainz.org/ws/2/artist/");
    url.searchParams.set("query", `artist:"${query.replace(/["\\]/g, "\\$&")}"`);
    url.searchParams.set("fmt", "json");
    url.searchParams.set("limit", "12");
    headers["User-Agent"] = agent!;
  } else if (category === "film") {
    url = new URL("https://api.themoviedb.org/3/search/movie");
    url.searchParams.set("query", query);
    url.searchParams.set("language", "de-DE");
    url.searchParams.set("include_adult", "false");
    headers.Authorization = `Bearer ${token}`;
  } else {
    url = new URL("https://openlibrary.org/search.json");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "12");
    url.searchParams.set("fields", "key,title,author_name,first_publish_year,cover_i");
    headers["User-Agent"] = agent!;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 7000);
  try {
    let response = await fetch(url, { headers, signal: controller.signal, cache: "no-store", redirect: "error" });
    // MusicBrainz sheds search load with short 503s (Retry-After: 1); three quick retries usually get through.
    for (let retry = 0; retry < 3 && response.status === 503; retry++) {
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, 1100));
      response = await fetch(url, { headers, signal: controller.signal, cache: "no-store", redirect: "error" });
    }
    if (response.status === 429) throw new CatalogError("Der Anbieter begrenzt gerade die Anfragen. Bitte später erneut versuchen.", 429);
    if (!response.ok) throw new CatalogError(`Der Anbieter ist momentan nicht verfügbar (HTTP ${response.status}).`, 502);
    if (!response.body) throw new CatalogError("Der Anbieter hat keine lesbaren Daten geliefert.", 502);
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 1000000) { await reader.cancel(); throw new CatalogError("Die Anbieterantwort ist zu groß.", 502); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
    const items = normalizeCatalog(category, JSON.parse(new TextDecoder().decode(bytes)));
    if (cache.size >= 100) cache.delete(cache.keys().next().value!);
    cache.set(key, { expires: Date.now() + 300000, items });
    return items;
  } catch (error) {
    if (error instanceof CatalogError) throw error;
    if (controller.signal.aborted) throw new CatalogError("Die Kataloganfrage hat zu lange gedauert. Bitte erneut versuchen.", 504);
    if (error instanceof z.ZodError || error instanceof SyntaxError) throw new CatalogError("Der Anbieter hat ungültige Daten geliefert.", 502);
    throw new CatalogError("Die Verbindung zum Katalog ist fehlgeschlagen. Bitte erneut versuchen.", 502);
  } finally { clearTimeout(timeout); }
}
