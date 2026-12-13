import type { NextConfig } from "next";

// `npm run build:static` sets KUTTE_STATIC: plain files in `out/`, no server, no catalog search.
// KUTTE_BASE_PATH is the sub-path the files are served from (default "/kutte", empty for a domain root).
const isStatic = process.env.KUTTE_STATIC === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = isStatic
  ? { output: "export", trailingSlash: true, ...(basePath ? { basePath } : {}) }
  : { cacheComponents: true, partialPrefetching: true };

export default nextConfig;
