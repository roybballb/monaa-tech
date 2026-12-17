(() => {
  const videos = document.querySelectorAll("video[data-lazy-mayo]");
  if (videos.length && "IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const v = entry.target;
          if (entry.isIntersecting) {
            if (v.preload === "none") v.preload = "auto";
            v.play().catch(() => {});
          } else {
            v.pause();
          }
        }
      },
      { rootMargin: "240px 0px", threshold: 0.08 },
    );
    videos.forEach((v) => io.observe(v));
  }

  const verNodes = document.querySelectorAll("[data-live-version]");
  if (verNodes.length && typeof fetch === "function") {
    const ac = typeof AbortController === "function" ? new AbortController() : null;
    const tid = ac ? setTimeout(() => ac.abort(), 1800) : null;
    fetch("/health", { cache: "no-store", signal: ac ? ac.signal : undefined })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (tid) clearTimeout(tid);
        const v = data && typeof data.version === "string" ? data.version.trim() : "";
        if (/^\d+\.\d+\.\d+$/.test(v)) {
          verNodes.forEach((el) => {
            el.textContent = "v" + v;
          });
        }
      })
      .catch(() => {
        if (tid) clearTimeout(tid);
      });
  }
})();
