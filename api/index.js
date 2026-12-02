import proxyModule from "../proxy-server/proxy.js";

const { app } = proxyModule;

/**
 * Vercel Serverless adapter wrapping the Express classroom & portal API.
 * Restores original `/api/...` route paths forwarded via vercel.json rewrites
 * while preserving query string parameters safely.
 */
export default function handler(req, res) {
  try {
    const parsedUrl = new URL(req.url || "/", "http://localhost");
    const rewrittenPath = parsedUrl.searchParams.get("__path");
    if (rewrittenPath && rewrittenPath.startsWith("/api/")) {
      parsedUrl.searchParams.delete("__path");
      const query = parsedUrl.searchParams.toString();
      const restoredUrl = query ? `${rewrittenPath}?${query}` : rewrittenPath;
      req.url = restoredUrl;
      req.originalUrl = restoredUrl;
    }
  } catch {
    // Keep original request URL if parsing fails
  }
  return app(req, res);
}
