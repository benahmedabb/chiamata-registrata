// Visual demo only: this module has no audio, network or geolocation access.
(() => {
  const toggle = document.querySelector("#demo-toggle");
  const label = document.querySelector("#demo-toggle-label");
  const symbol = document.querySelector("#demo-symbol");
  const seek = document.querySelector("#demo-seek");
  const time = document.querySelector("#demo-time");
  const consent = document.querySelector("#share-location");
  const duration = 420;
  let position = 0;
  let startedAt = 0;
  let timer = null;

  const format = (seconds) =>
    `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  const currentPosition = () =>
    Math.min(
      duration,
      position + (timer === null ? 0 : (performance.now() - startedAt) / 1000),
    );

  function pause() {
    position = currentPosition();
    clearInterval(timer);
    timer = null;
  }

  function render() {
    if (!consent.checked && timer !== null) pause();
    toggle.disabled = !consent.checked;
    let current = currentPosition();
    if (current >= duration) {
      pause();
      current = duration;
    }
    time.textContent = format(current);
    seek.value = String(Math.floor(current));
    seek.setAttribute("aria-valuetext", `${format(current)} di 7:00`);
    toggle.setAttribute("aria-pressed", String(timer !== null));
    symbol.textContent = timer !== null ? "Ⅱ" : "▶";
    label.textContent =
      timer !== null
        ? "Pausa demo"
        : position >= duration
          ? "Ricomincia demo"
          : position > 0
            ? "Riprendi audio"
            : "Avvia audio registrato";
  }

  function togglePlayback() {
    if (!consent.checked) return;
    if (timer !== null) {
      pause();
    } else {
      if (position >= duration) position = 0;
      startedAt = performance.now();
      timer = setInterval(render, 250);
    }
    render();
  }

  toggle.addEventListener("click", togglePlayback);
  consent.addEventListener("change", render);

  seek.addEventListener("input", () => {
    const value = Number(seek.value);
    if (!Number.isFinite(value)) return;
    position = Math.max(0, Math.min(duration, value));
    startedAt = performance.now();
    render();
  });

  seek.disabled = false;
  render();
  if (new URLSearchParams(window.location.search).get("demo") === "play") {
    togglePlayback();
  }
})();
