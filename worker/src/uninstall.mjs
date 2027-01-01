// The extension opens /uninstall#removed. The shared fragment keeps ordinary
// visits to the page out of the count, but does not authenticate an uninstall.
export function uninstallPage() {
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    },
  });
}

const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Thanks for trying HNest</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100svh;
      display: grid;
      place-items: center;
      background: #f6f6ef;
      color: #282822;
      font: 1rem/1.6 system-ui, sans-serif;
    }
    main { width: min(100%, 34rem); padding: clamp(1.25rem, 6vw, 3rem); }
    header { display: flex; align-items: center; gap: .65rem; font-size: 1.2rem; font-weight: 700; }
    h1 { font-size: clamp(1.7rem, 5vw, 2.2rem); line-height: 1.2; letter-spacing: -.035em; margin: 1.5rem 0 .75rem; }
    p { margin: 0 0 1.25rem; color: #505047; }
    a { color: #873500; text-underline-offset: .2em; }
    .feedback { display: inline-block; background: #ae4200; color: white; padding: .65rem 1rem; border-radius: 2rem; font-weight: 600; text-decoration: none; }
    .feedback:hover { background: #863300; }
    a:focus-visible { outline: 3px solid #284e80; outline-offset: 4px; }
    footer { margin-top: 2rem; padding-top: 1rem; border-top: 1px solid #d6d6cd; font-size: .875rem; }
    footer p { margin: 0; }
  </style>
</head>
<body>
  <main>
    <header>
      <svg width="36" height="36" viewBox="0 0 16 16" aria-hidden="true">
        <rect width="16" height="16" rx="3.6" fill="#f15a0a"/>
        <path d="M4.5 4v8M11.5 8.9V12M4.5 6Q4.5 9 7.5 9H11.5" fill="none" stroke="white" stroke-linecap="round" stroke-width="2.35"/>
        <circle cx="11.5" cy="4.3" r="1.55" fill="white"/>
      </svg>
      HNest
    </header>
    <h1>Thanks for trying HNest.</h1>
    <p>Was there something that made Hacker News harder to use? If you have a minute, tell us what happened.</p>
    <a class="feedback" href="https://github.com/gampu/hnest/issues/new">Share feedback on GitHub ↗</a>
    <footer>
      <p>Feedback is optional and public. You can close this tab.</p>
      <p>HNest keeps a daily uninstall count without user IDs.
        <a href="https://github.com/gampu/hnest/blob/main/PRIVACY.md">Privacy policy</a>
      </p>
    </footer>
  </main>
  <script>
    function recordRemoval() {
      if (location.hash !== "#removed") return;
      const key = "hnest-uninstall-sent";
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, "1");
      } catch {
        // Skip the event if the browser cannot guard against refreshes.
        return;
      }
      fetch("/uninstall", { method: "POST", credentials: "omit", keepalive: true })
        .catch(() => {}); // Best effort only. Never retry an ambiguous delivery.
    }
    recordRemoval();
  </script>
</body>
</html>`;
