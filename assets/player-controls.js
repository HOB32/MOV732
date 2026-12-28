// Sound and display choices stay on this device, scoped to the current profile.
// The active player advertises its own renditions. Never invent a higher one.
function mediaBar(
  screen,
  { live = false, qualitySources, switchQuality } = {},
) {
  const validHeight = (n) => Number.isInteger(n) && n >= 100 && n <= 8640;
  let saved;
  try {
    saved = JSON.parse(readPref("videoControls"));
  } catch {}
  const settings = {
    volume:
      Number.isInteger(saved?.volume) &&
      saved.volume >= 0 &&
      saved.volume <= 100
        ? saved.volume
        : 100,
    muted: saved?.muted === true,
    fit: saved?.fit === "cover" ? "cover" : "contain",
    quality:
      validHeight(saved?.quality) || saved?.quality === "best"
        ? saved.quality
        : "auto",
  };
  function save() {
    try {
      localWrite("videoControls", JSON.stringify(settings));
    } catch {}
  }
  const bar = document.createElement("div");
  bar.className = "mediaBar";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Video controls");
  bar.hidden = true;
  bar.innerHTML = `
    <div class="sound">
      <button type="button" class="soundToggle" aria-label="Mute"></button>
      <input class="soundLevel" type="range" aria-label="Volume" min="0" max="100" step="1">
      <span class="volumeValue"></span>
    </div>
    <label class="resolution"><span>Quality</span><select aria-label="Video quality"></select>${icon("down", 14)}</label>
    ${live ? "" : '<label class="quickSpeed"><select title="Playback speed" aria-label="Playback speed"></select>' + icon("down", 14) + "</label>"}
    <button class="screenFit" type="button">${icon("aspect", 21)}<span></span></button>`;
  const footer = screen.parentElement.querySelector(".playerFooter");
  if (footer) footer.prepend(bar);
  else screen.after(bar);
  const mute = bar.querySelector(".soundToggle"),
    slider = bar.querySelector(".soundLevel"),
    value = bar.querySelector(".volumeValue"),
    quality = bar.querySelector(".resolution select"),
    fit = bar.querySelector(".screenFit"),
    speed = bar.querySelector(".quickSpeed select");
  let video,
    peer,
    engine,
    listener,
    locked = false,
    lastVolume = settings.volume || 80,
    lastOptions = "";
  const cleanup = new AbortController();
  const signal = cleanup.signal;
  const send = (command, fields) =>
    peer?.source.postMessage(
      { type: "wee:control", command, ...fields },
      peer.origin,
    );
  const mix = () => ({
    volume: settings.volume,
    muted: settings.muted,
    fit: settings.fit,
    quality: settings.quality,
  });
  function paintSound(volume, muted) {
    const silent = muted || volume === 0;
    slider.value = String(volume);
    slider.style.setProperty("--level", volume + "%");
    slider.setAttribute(
      "aria-valuetext",
      volume + " percent" + (muted ? ", muted" : ""),
    );
    slider.hidden = locked;
    value.textContent = locked
      ? muted
        ? "Muted"
        : "Device volume"
      : volume + "%";
    if (mute.getAttribute("aria-pressed") !== String(silent))
      mute.innerHTML = icon(silent ? "mute" : "volume", 21);
    mute.title = silent ? "Unmute" : "Mute";
    mute.setAttribute("aria-label", mute.title);
    mute.setAttribute("aria-pressed", String(silent));
  }
  function displayFit() {
    const crop = settings.fit === "cover";
    fit.querySelector("span").textContent = crop ? "Fill" : "Fit";
    fit.title = crop ? "Fit entire video" : "Fill screen and crop edges";
    fit.setAttribute("aria-label", fit.title);
    fit.setAttribute("aria-pressed", String(crop));
    if (video) video.style.setProperty("object-fit", settings.fit, "important");
  }
  function setSound() {
    if (video) {
      if (!locked && Math.round(video.volume * 100) !== settings.volume) {
        try {
          video.volume = settings.volume / 100;
        } catch {}
        locked = Math.round(video.volume * 100) !== settings.volume;
      }
      video.muted = settings.muted;
    } else send("sound", { volume: settings.volume, muted: settings.muted });
    paintSound(settings.volume, settings.muted);
  }
  mute.onclick = () => {
    settings.muted = mute.getAttribute("aria-pressed") !== "true";
    if (!settings.muted && !settings.volume) settings.volume = lastVolume;
    setSound();
    save();
  };
  slider.oninput = () => {
    settings.volume = Number(slider.value);
    if (settings.volume) lastVolume = settings.volume;
    settings.muted = !settings.volume;
    setSound();
  };
  slider.onchange = save;
  fit.onclick = () => {
    settings.fit = settings.fit === "cover" ? "contain" : "cover";
    displayFit();
    send("fit", { fit: settings.fit });
    save();
  };
  if (speed) {
    for (const rate of rates) speed.add(new Option(rate + "×", String(rate)));
    speed.value = String(playbackPrefs().rate);
    speed.onchange = () => {
      const control = screen
        .closest(".cinema")
        ?.querySelector('[data-pref="rate"]');
      if (!control) return;
      control.value = speed.value;
      control.dispatchEvent(new Event("change", { bubbles: true }));
    };
  }
  const label = (n) => (n === 2160 ? "2160p · 4K" : n + "p");
  const transfers = new Map();
  function showQuality(raw, adaptive, active, height) {
    const levels = [
      ...new Set(
        Array.isArray(raw) ? raw.slice(0, 32).filter(validHeight) : [],
      ),
    ].sort((a, b) => b - a);
    const current = validHeight(height) ? height : 0;
    const selectedServer = footer?.parentElement.querySelector(
      'button[data-tv-choice][aria-pressed="true"]',
    );
    const fixed = levels.length < 2;
    const available = fixed ? current || levels[0] : levels[0];
    if (selectedServer && available) {
      selectedServer.dataset.resolution =
        available === 2160 ? "4K" : available + "p";
      selectedServer.title =
        (fixed ? "Playing at " : "Up to ") + available + "p";
    }
    const sources = peer?.expected === "null" ? qualitySources?.() || [] : [];
    const key = JSON.stringify([
      levels,
      adaptive,
      active,
      current,
      settings.quality,
      sources,
    ]);
    if (key === lastOptions) return;
    lastOptions = key;
    transfers.clear();
    quality.replaceChildren();
    const add = (text, id) => quality.add(new Option(text, String(id)));
    const auto = adaptive === true;
    if (fixed) {
      add(available ? label(available) : auto ? "Auto" : "Source", "source");
    } else {
      const actual = current || active;
      if (auto) add("Auto" + (actual ? " · " + actual + "p" : ""), "auto");
      add("Best · " + (levels[0] === 2160 ? "4K" : label(levels[0])), "best");
      for (const level of levels) add(label(level), level);
      const selected = levels.includes(active)
        ? active
        : auto
          ? "auto"
          : levels[0];
      quality.value = String(
        settings.quality === "best" && active === levels[0] ? "best" : selected,
      );
    }
    // Selecting a backup is explicit. Never load a second stream to probe it.
    for (const source of sources) {
      const group = document.createElement("optgroup");
      group.label = source.name + " · " + source.audio;
      const options = [...new Set(source.levels)].sort((a, b) => b - a);
      if (fixed && source.auto) options.unshift("auto");
      for (const level of options) {
        if (fixed ? level === available : levels.includes(level)) continue;
        const id = "source-" + source.id + "-" + level;
        transfers.set(id, { id: source.id, audio: source.audio, level });
        group.append(
          new Option(level === "auto" ? "Try Auto" : label(level), id),
        );
      }
      if (group.childElementCount) quality.append(group);
    }
    quality.dataset.current = quality.value;
    quality.disabled = fixed && !transfers.size;
    if (quality.disabled && available) quality.options[0].text += " only";
    quality.title = quality.disabled
      ? "No other resolutions available for this stream"
      : (current ? "Playing at " + current + "p. " : "") +
        (transfers.size
          ? "Choose quality or switch to a listed server"
          : "Choose video quality");
  }
  function hlsUpdate() {
    if (!engine || !video) return;
    const levels = engine.levels || [];
    showQuality(
      levels.map((l) => l.height),
      true,
      engine.autoLevelEnabled ? 0 : levels[engine.manualLevel]?.height,
      video.videoHeight,
    );
  }
  function applyLevel() {
    if (!engine) return;
    const levels = engine.levels || [];
    const best = Math.max(0, ...levels.map((l) => l.height || 0));
    const target = settings.quality === "best" ? best : settings.quality;
    const index = levels.findIndex((l) => l.height === target);
    engine.capLevelToPlayerSize = index < 0;
    if (index !== engine.manualLevel) engine.currentLevel = index;
    hlsUpdate();
  }
  quality.onchange = () => {
    const selected = quality.value;
    const transfer = transfers.get(selected);
    if (transfer) {
      // Keep displaying the current quality until the replacement is ready.
      quality.value = quality.dataset.current;
      if (switchQuality?.(transfer.id, transfer.audio, transfer.level)) {
        settings.quality = transfer.level;
        save();
      }
      return;
    }
    if (
      selected !== "auto" &&
      selected !== "best" &&
      !validHeight(Number(selected))
    )
      return;
    settings.quality = Number(selected) || selected;
    quality.dataset.current = selected;
    save();
    if (engine) applyLevel();
    else send("quality", { quality: settings.quality });
  };
  function update(data) {
    if (typeof data.locked === "boolean") locked = data.locked;
    if (
      Number.isInteger(data.volume) &&
      data.volume >= 0 &&
      data.volume <= 100 &&
      typeof data.muted === "boolean"
    ) {
      paintSound(data.volume, data.muted);
      if (
        !locked &&
        !slider.matches(":active") &&
        data.volume !== settings.volume
      ) {
        settings.volume = data.volume;
        if (data.volume) lastVolume = data.volume;
        save();
      }
    }
    if (speed && rates.includes(data.rate)) speed.value = String(data.rate);
    if (Array.isArray(data.levels))
      showQuality(
        data.levels,
        data.auto === true,
        validHeight(data.selected) ? data.selected : 0,
        data.height,
      );
  }
  window.addEventListener(
    "message",
    (e) => {
      if (
        !peer ||
        e.source !== peer.source ||
        e.origin !== peer.expected ||
        e.data?.type !== "wee:media"
      )
        return;
      update(e.data);
    },
    { signal },
  );
  function reset() {
    listener?.abort();
    listener = peer = engine = video = null;
    lastOptions = "";
    transfers.clear();
    locked = false;
    bar.hidden = true;
  }
  function bindVideo(el) {
    reset();
    video = el;
    bar.hidden = false;
    listener = new AbortController();
    const on = (type, action) =>
      el.addEventListener(type, action, { signal: listener.signal });
    const refresh = () =>
      engine ? hlsUpdate() : showQuality([], false, 0, el.videoHeight);
    on("resize", refresh);
    on("loadedmetadata", refresh);
    on("volumechange", () =>
      update({ volume: Math.round(el.volume * 100), muted: el.muted }),
    );
    on("ratechange", () => update({ rate: el.playbackRate }));
    displayFit();
    setSound();
    refresh();
  }
  function bindHls(hls) {
    engine = hls;
    const events = window.Hls.Events;
    hls.on(events.MANIFEST_PARSED, () => {
      if (engine === hls) applyLevel();
    });
    hls.on(events.LEVEL_SWITCHED, () => {
      if (engine === hls) hlsUpdate();
    });
  }
  function bindPeer(e) {
    if (e.data.mixer !== true || e.data.controls !== true) return;
    if (peer?.source === e.source && peer?.origin === e.origin) return;
    reset();
    peer = {
      source: e.source,
      origin: e.origin,
      expected: e.origin === "*" ? "null" : e.origin,
    };
    displayFit();
    paintSound(settings.volume, settings.muted);
    showQuality([], false, 0, 0);
    bar.hidden = false;
    send("mix", mix());
  }
  function dispose() {
    reset();
    cleanup.abort();
    bar.remove();
  }
  return { reset, bindPeer, bindVideo, bindHls, dispose };
}
