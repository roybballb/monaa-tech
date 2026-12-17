(() => {
  const btn = document.getElementById("mayoSoundBtn");
  const vid = document.getElementById("mayoVideo");
  if (!btn || !vid) return;
  const sync = () => {
    const on = !vid.muted;
    btn.setAttribute("aria-pressed", String(on));
    btn.textContent = on ? "Sound FX: On" : "Sound FX: Muted";
  };
  btn.addEventListener("click", () => {
    vid.muted = !vid.muted;
    if (!vid.muted && vid.paused) vid.play().catch(() => {});
    sync();
  });
  sync();
})();
