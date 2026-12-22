import { randomFillSync } from "node:crypto";

/**
 * GET /api/v1/speed-test : 4 MB that don't compress, which the home editor
 * downloads a few times to measure a home's Wi-Fi. Made once at build time
 * and served from the CDN near the member, so the server's own speed and
 * distance don't count against their connection.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response(randomFillSync(new Uint8Array(4 * 1024 * 1024)), {
    headers: { "Content-Type": "application/octet-stream" },
  });
}
