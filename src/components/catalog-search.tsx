"use client";

import { useEffect, useState } from "react";
import { catalogResultSchema, type CatalogItem } from "@/lib/catalog";
import { type Category } from "@/lib/design";

export default function CatalogSearch({ onAdd }: { onAdd: (item: CatalogItem) => void }) {
  const [category, setCategory] = useState<Category>("band");
  const [query, setQuery] = useState("");
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ key: string; items: CatalogItem[]; error?: string } | null>(null);
  const key = `${category}:${query.trim()}:${retry}`;
  useEffect(() => {
    if (query.trim().length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const url = `/api/catalog?${new URLSearchParams({ category, q: query.trim() })}`;
        let response = await fetch(url, { signal: controller.signal });
        // MusicBrainz and the server-side throttle fail briefly now and then; one quiet retry hides most of it.
        if ([429, 502, 503].includes(response.status)) {
          const preview: unknown = await response.clone().json().catch(() => null);
          const configError = response.status === 503 && typeof preview === "object" && preview !== null && "error" in preview && typeof preview.error === "string" && preview.error.includes("nicht konfiguriert");
          if (!configError) {
            await new Promise((resolve) => setTimeout(resolve, 1500));
            if (controller.signal.aborted) return;
            response = await fetch(url, { signal: controller.signal });
          }
        }
        const data: unknown = await response.json();
        if (!response.ok) {
          const message = typeof data === "object" && data !== null && "error" in data && typeof data.error === "string" ? data.error : "Die Suche ist fehlgeschlagen.";
          throw new Error(message);
        }
        const parsed = catalogResultSchema.safeParse(data);
        if (!parsed.success) throw new Error("Die Suchantwort ist nicht lesbar.");
        if (!controller.signal.aborted) setResult({ key, items: parsed.data.items });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ key, items: [], error: error instanceof Error ? error.message : "Die Suche ist fehlgeschlagen." });
      }
    }, 550);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [category, query, retry, key]);
  const current = result?.key === key ? result : null;
  return (
    <section className="catalog-search">
      <div className="segmented" aria-label="Katalog">
        {([["band", "Bands"], ["film", "Filme"], ["book", "Bücher"]] as const).map(([value, label]) => <button key={value} aria-pressed={category === value} onClick={() => setCategory(value)}>{label}</button>)}
      </div>
      <label className="sr-only" htmlFor="catalog-query">Katalog durchsuchen</label>
      <input id="catalog-query" type="search" value={query} maxLength={80} placeholder="Suchen …" onChange={(event) => setQuery(event.target.value)} />
      {query.trim().length >= 2 && !current && <p className="muted" role="status">Suche …</p>}
      {current?.error && <div className="inline-error" role="alert">{current.error}<button className="text-button" onClick={() => setRetry((value) => value + 1)}>Erneut versuchen</button></div>}
      {current && !current.error && current.items.length === 0 && <p className="muted" role="status">Keine Treffer.</p>}
      <ul className="search-results">{current?.items.map((item) => <li key={item.id}><button onClick={() => onAdd(item)}><span><strong>{item.title}</strong><small>{item.detail}</small></span><span aria-hidden="true">＋</span></button></li>)}</ul>
    </section>
  );
}
