import { uninstallPage } from "./uninstall.mjs";

const recordEvent = `
  INSERT INTO daily_stats (date, installs, uninstalls)
  VALUES (date('now'), ?, ?)
  ON CONFLICT(date) DO UPDATE SET
    installs = installs + excluded.installs,
    uninstalls = uninstalls + excluded.uninstalls
`;

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== "/install" && pathname !== "/uninstall") {
      return new Response(null, { status: 404 });
    }
    const uninstall = pathname === "/uninstall";
    if (uninstall && request.method === "GET") return uninstallPage();
    if (request.method !== "POST") {
      const allow = uninstall ? "GET, POST" : "POST";
      return new Response(null, { status: 405, headers: { Allow: allow } });
    }

    const increments = uninstall ? [0, 1] : [1, 0];
    try {
      await env.DB.prepare(recordEvent).bind(...increments).run();
      return new Response(null, { status: 204 });
    } catch {
      return new Response(null, { status: 503 });
    }
  },
};
