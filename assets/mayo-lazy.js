(() => {
  const videos = document.querySelectorAll("video[data-lazy-mayo]");
  if (!videos.length || !("IntersectionObserver" in window)) return;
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
})();
