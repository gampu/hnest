const analyticsOrigin = "https://hnest-analytics.marcus-aurelius.workers.dev";

chrome.runtime.onInstalled.addListener(({ reason }) => {
  // Register on updates too, including upgrades from versions without analytics.
  if (reason === "install" || reason === "update") {
    chrome.runtime.setUninstallURL(analyticsOrigin + "/uninstall#removed");
  }

  if (reason !== "install") return;

  // The counter isn't idempotent. A missed event is preferable to a duplicate.
  fetch(analyticsOrigin + "/install", {
    method: "POST",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    redirect: "error",
  }).catch(() => {});
});
