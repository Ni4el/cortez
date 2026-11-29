import { existsSync, readFileSync } from "node:fs";

const env = { ...process.env };

for (const file of [".env", ".env.local", ".env.production", ".env.production.local"]) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    const [, key, rawValue] = match;
    env[key] = rawValue.replace(/^(['"])(.*)\1$/, "$2");
  }
}

const missing = [];
if (!env.NEXT_PUBLIC_SUPABASE_URL) missing.push("NEXT_PUBLIC_SUPABASE_URL");
if (!env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && !env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
  missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY lub NEXT_PUBLIC_SUPABASE_ANON_KEY");
}

if (missing.length) {
  console.error(`Brak konfiguracji Supabase: ${missing.join(", ")}. Uzupełnij .env.local.`);
  process.exit(1);
}
