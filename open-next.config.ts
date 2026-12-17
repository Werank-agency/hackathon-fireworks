// OpenNext config for Cloudflare Workers (https://opennext.js.org/cloudflare)
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

export default defineCloudflareConfig({
  // This app has no ISR/revalidation — prerendered pages are baked into the
  // worker's static assets, so no R2 bucket or KV namespace is required.
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: false,
});
