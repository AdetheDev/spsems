import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Defaults: no incremental cache. Every page here is per-user (session cookies), so there's
// nothing worth caching between visitors.
export default defineCloudflareConfig();
