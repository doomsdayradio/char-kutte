import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";

// A static export cannot contain the catalog API route, so the build runs on a copy without it.
const root = resolve(import.meta.dirname, "..");
const stage = join(root, ".static-build");
rmSync(stage, { recursive: true, force: true });
rmSync(join(root, "out"), { recursive: true, force: true });
mkdirSync(stage);
for (const entry of ["src", "public", "package.json", "tsconfig.json", "next.config.ts"]) {
  if (existsSync(join(root, entry))) cpSync(join(root, entry), join(stage, entry), { recursive: true });
}
rmSync(join(stage, "src", "app", "api"), { recursive: true, force: true });
symlinkSync(join(root, "node_modules"), join(stage, "node_modules"), "junction");
const result = spawnSync("npx next build", {
  cwd: stage,
  stdio: "inherit",
  shell: true,
  env: { ...process.env, KUTTE_STATIC: "1", NEXT_PUBLIC_KUTTE_STATIC: "1", NEXT_PUBLIC_BASE_PATH: process.env.KUTTE_BASE_PATH ?? "/kutte" },
});
if (result.status === 0) cpSync(join(stage, "out"), join(root, "out"), { recursive: true });
rmSync(stage, { recursive: true, force: true });
process.exit(result.status ?? 1);
