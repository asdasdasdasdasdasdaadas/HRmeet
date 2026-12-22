(() => {
  let pending = false;
  async function ping() {
    if (pending || document.hidden) return;
    pending = true;
    const send = async () => {
      if (document.hidden) return;
      await fetch("/api/presence", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-HRmeet": "1" },
        body: "{}",
        signal: AbortSignal.timeout(8000),
      });
    };
    try {
      // Serialize simultaneous first visits before the shared cookie exists.
      if (navigator.locks) await navigator.locks.request("hrmeet-presence", send);
      else await send();
    } catch {
      // A missed heartbeat is retried at the next interval.
    } finally { pending = false; }
  }
  document.addEventListener("visibilitychange", ping);
  window.addEventListener("pageshow", ping);
  window.addEventListener("online", ping);
  setInterval(ping, 20000);
  ping();
})();
