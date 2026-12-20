import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersResponseStoreServiceBindingConfig } from "@vinext/cloudflare/cache/config";

const responseStore = await createWorkersResponseStoreServiceBindingConfig({
  worker: {
    name: "cortez-art-portfolio-response-store",
    compatibilityDate: "2026-11-29",
  },
  bucket: "cortez-art-portfolio-response-store-cache-bodies",
});

export const responseStoreServiceBinding = responseStore.serviceBindingWorker;

export default defineConfig({
  worker: defineWorker({
    ...responseStore.applicationWorker,
    name: "cortez-art-portfolio",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-11-29",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*", "!/media/*"],
    },
    env: {
      ...responseStore.applicationWorker.env,
      ASSETS: bindings.assets(),
      IMAGES: bindings.images(),
      NEXT_PUBLIC_SUPABASE_URL: bindings.text(process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""),
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: bindings.text(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? ""),
      NEXT_PUBLIC_SUPABASE_ANON_KEY: bindings.text(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""),
      NEXT_PUBLIC_SITE_URL: bindings.text(process.env.NEXT_PUBLIC_SITE_URL ?? ""),
      NEXT_PUBLIC_GA_MEASUREMENT_ID: bindings.text(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? ""),
    },
  }),
});
