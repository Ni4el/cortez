import { cors } from "./cors.ts";

Deno.test("CORS permits headers sent by Supabase and the scheduler", () => {
  const headers = cors["Access-Control-Allow-Headers"].split(",").map((header) => header.trim().toLowerCase());
  for (const header of ["authorization", "x-client-info", "apikey", "content-type", "x-cron-secret", "x-supabase-api-version"]) {
    if (!headers.includes(header)) throw new Error(`Missing CORS header: ${header}`);
  }
  if (cors["Access-Control-Allow-Origin"] !== "*" || !cors["Access-Control-Allow-Methods"].includes("POST")) {
    throw new Error("CORS does not permit invoking the function");
  }
});
