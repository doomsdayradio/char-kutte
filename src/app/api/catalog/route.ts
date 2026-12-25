import { catalogQuerySchema } from "@/lib/catalog";
import { allowCatalogRequest, clientAddress } from "@/lib/catalog-limit";
import { CatalogError, searchCatalog } from "@/lib/catalog-server";

export async function GET(request: Request) {
  if (!allowCatalogRequest(clientAddress(request))) {
    return Response.json({ error: "Zu viele Kataloganfragen. Bitte warte kurz und suche erneut." }, { status: 429, headers: { "Retry-After": "60" } });
  }
  const { searchParams } = new URL(request.url);
  const query = catalogQuerySchema.safeParse({ category: searchParams.get("category"), q: searchParams.get("q") });
  if (!query.success) return Response.json({ error: "Bitte wähle eine Kategorie und gib 2 bis 80 Suchzeichen ein." }, { status: 400 });
  try {
    return Response.json({ items: await searchCatalog(query.data.category, query.data.q) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (!(error instanceof CatalogError)) {
      console.error("Kutte: Unerwarteter Katalogfehler.");
      return Response.json({ error: "Ein unerwarteter Katalogfehler ist aufgetreten." }, { status: 500 });
    }
    console.warn(`Kutte: Katalog ${query.data.category}, Status ${error.status}.`);
    return Response.json({ error: error.message }, { status: error.status, headers: error.status === 429 ? { "Retry-After": "2" } : {} });
  }
}
