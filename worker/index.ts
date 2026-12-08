import { handleApi } from "../server/app";
import type { Database, Fetcher } from "../server/db";

interface WorkerEnv {
  DB: Database;
  ASSETS: Fetcher;
  APP_NAME?: string;
  ALLOWED_ORIGINS?: string;
  CROSS_SITE_COOKIES?: string;
}

function withSecurity(response: Response): Response {
  const copy = new Response(response.body, response);
  copy.headers.set("X-Content-Type-Options", "nosniff");
  copy.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  copy.headers.set("Permissions-Policy", "geolocation=(), camera=(), microphone=(), payment=()");
  copy.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  copy.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'self' https://*.freebuff.site https://*.agent37.app; form-action 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'",
  );
  return copy;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      // Static assets normally bypass the Worker (see run_worker_first).
      return withSecurity(await env.ASSETS.fetch(request));
    }
    return handleApi(request, env);
  },
};

export type { Database } from "../server/db";
