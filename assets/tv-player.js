// Loaded only in an opaque sandbox. Do not grant this frame allow-same-origin.
(async () => {
  if (
    window === top ||
    window.origin !== "null" ||
    location.protocol !== "https:"
  )
    return;
  const host = "https://playapi.cyou";
  const params = new URLSearchParams(location.search);
  const id = params.get("id"),
    season = params.get("s"),
    episode = params.get("e");
  const series = params.get("type") === "tv";
  const number = (n) => /^[1-9]\d{0,9}$/.test(n);
  if (
    (!series && params.get("type") !== "movie") ||
    !number(id) ||
    (series && (!number(season) || !number(episode)))
  )
    return;
  const path = series ? "tv/" + [id, season, episode].join("/") : "movie/" + id;
  const notify = (payload) => parent.postMessage(payload, location.origin);
  let stopped = false;
  function failed() {
    if (stopped) return;
    stopped = true;
    notify({ type: "wee:tv-error" });
    if (document.body)
      document.body.textContent = "This player is unavailable.";
  }
  // If a module navigates its own frame, have WeeMovies unload that frame.
  window.addEventListener("pagehide", (event) => {
    if (!event.persisted) notify({ type: "wee:tv-error" });
  });
  // Only the original media element gets a display slot. The provider's
  // DOM stays available for its controls, but isn't rendered or focusable.
  // No text matching, screen polling, or stacking-order races.
  function projectVideo(video) {
    const body = document.body;
    const view = body.attachShadow({ mode: "closed" });
    const slot = document.createElement("slot");
    slot.name = "screen";
    const status = document.createElement("p");
    status.textContent = "Starting player…";
    slot.append(status);
    view.append(slot);
    body.append(video);
    video.controls = true;
    video.playsInline = true;
    video.tabIndex = 0;
    const html = document.documentElement;
    const head = document.head;
    let visible = false,
      nativeControls = true;
    let action;
    // Hidden autoplay elements can still produce sound. Stop secondary
    // media on insertion and on play without touching the real video's tracks.
    function rejectMedia(el) {
      if (el === video || !(el instanceof HTMLMediaElement)) return;
      el.muted = true;
      el.pause();
      el.removeAttribute("src");
      el.remove();
    }
    document.addEventListener("play", (e) => rejectMedia(e.target), true);
    const keepMedia = () => {
      if (
        document.documentElement !== html ||
        document.body !== body ||
        document.head !== head ||
        video.parentNode !== body
      )
        return failed();
      for (const node of Array.from(html.children))
        if (node !== body && node !== head) node.remove();
      for (const child of body.children)
        if (child !== video && child.hasAttribute("slot"))
          child.removeAttribute("slot");
      if (video.controls !== nativeControls) video.controls = nativeControls;
      const name = visible ? slot.name : "";
      if (video.slot !== name) video.slot = name;
      if (video.hasAttribute("poster")) video.removeAttribute("poster");
    };
    keepMedia();
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const el of record.addedNodes) {
          if (el.nodeType !== 1 || !el.isConnected) continue;
          if (el instanceof HTMLMediaElement) rejectMedia(el);
          else if (el.childElementCount)
            for (const media of el.querySelectorAll("video,audio"))
              rejectMedia(media);
        }
      }
      if (
        records.some(
          ({ target }) =>
            target === document ||
            target === html ||
            target === body ||
            target.parentNode === body,
        )
      )
        keepMedia();
    });
    observer.observe(document, { childList: true });
    observer.observe(html, { childList: true });
    observer.observe(head, { childList: true, subtree: true });
    observer.observe(body, {
      childList: true,
      attributes: true,
      subtree: true,
      attributeFilter: ["slot"],
    });
    observer.observe(video, {
      attributes: true,
      attributeFilter: ["poster", "controls", "slot"],
    });
    // Disallow top-layer surfaces and self-navigation by provider links.
    document.addEventListener(
      "click",
      (event) => {
        if (event.target.closest?.("a,area")) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      },
      true,
    );
    document.addEventListener(
      "beforetoggle",
      (event) => {
        if (event.newState === "open") event.preventDefault();
      },
      true,
    );
    // A device picker may need a gesture inside this frame. Only trusted
    // WeeMovies buttons are drawn alongside the media slot.
    function offer(label, run) {
      if (!visible) return;
      action?.remove();
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      Object.assign(button.style, {
        position: "fixed",
        left: "50%",
        top: "35%",
        transform: "translateX(-50%)",
        font: "600 16px system-ui",
        padding: "12px 20px",
        background: "#18181c",
        border: "2px solid white",
        borderRadius: "8px",
        color: "white",
        cursor: "pointer",
      });
      button.onclick = (e) => {
        if (!e.isTrusted || !visible || action !== button) return;
        button.remove();
        run();
      };
      view.append(button);
      action = button;
      button.focus({ preventScroll: true });
      setTimeout(() => button.remove(), 15000);
    }
    return {
      offer,
      pickerFocused: () => !!action && view.activeElement === action,
      useNativeControls(enabled) {
        nativeControls = enabled;
        keepMedia();
      },
      display(show) {
        visible = show;
        if (!visible) action?.remove();
        keepMedia();
      },
    };
  }

  // These are menu choices in one supported player, not more iframe origins.
  // Never pass markup, provider names or stream URLs over the message channel.
  const families = ["Crown", "Express", "Swift"];
  function sourceMenu(menu) {
    const sources = new Map();
    let selected;
    for (const button of menu.querySelectorAll(
      ":scope > button.ap-menu-option",
    )) {
      if (button.disabled || button.getAttribute("aria-disabled") === "true")
        continue;
      const label = button.textContent.trim().replace(/\s+/g, " ");
      const match =
        /^(?:👑 |🌟 |✨ )?(Crown|Express|Swift) (Original Audio|English|Hindi|Tamil|Telugu|Malayalam|Kannada) (Auto|\d{3,4}p?)$/.exec(
          label,
        );
      if (!match || (series && match[1] === "Express")) continue;
      const id = families.indexOf(match[1]);
      const audio = match[2] === "Original Audio" ? "Original" : match[2];
      const item = { id, audio, button, quality: parseInt(match[3], 10) || 0 };
      if (item.quality > 8640 || (item.quality < 100 && match[3] !== "Auto"))
        continue;
      let family = sources.get(id);
      if (!family) sources.set(id, (family = new Map()));
      // Keep each resolution. Copies of one menu item are not new servers.
      let variants = family.get(audio);
      if (!variants) family.set(audio, (variants = new Map()));
      if (!variants.has(item.quality)) variants.set(item.quality, item);
      if (button.classList.contains("active")) selected = item;
    }
    return { sources, selected };
  }
  function installSources(video, menu, display) {
    let previous = "",
      started = false,
      switching = null,
      keepPaused = false,
      restore = 0;
    let requested = "auto",
      lastMenu = "";
    // Remember what this track actually delivered when offering it again.
    // A provider's single-file label can differ from the decoded frame size.
    const measured = new Map();
    const trackKey = ({ id, audio, quality }) => [id, audio, quality].join(":");
    let engine;
    // Use the bundled HLS library's public level API for the video we display.
    // A provider menu can mark the previous level active until the next segment.
    function connectHls() {
      const Base = window.Hls;
      if (!Base?.Events) return;
      const events = Base.Events;
      window.Hls = class PlayerHls extends Base {
        constructor(...args) {
          super(...args);
          this.on(events.MEDIA_ATTACHED, (_, data) => {
            if (data.media !== video) return;
            engine = this;
            lastMenu = "";
          });
          this.on(events.MANIFEST_PARSED, () => {
            if (engine === this) updateQuality(true);
          });
          this.on(events.LEVEL_SWITCHED, () => {
            if (engine === this) updateQuality();
          });
          this.on(events.MEDIA_DETACHING, () => {
            if (engine === this) {
              engine = null;
              lastMenu = "";
            }
          });
        }
      };
    }
    function renditions() {
      const choices = new Map();
      let active = 0;
      for (const button of document.querySelectorAll(
        "#ap-quality-options > button.ap-menu-option",
      )) {
        const label = button.textContent.trim().replace(/\s+/g, " ");
        if (
          button.disabled ||
          button.getAttribute("aria-disabled") === "true" ||
          !/^(?:Auto|[1-8]\d{2,3}p(?:\s*(?:SD|HD|FHD|UHD|4K))?)$/i.test(label)
        )
          continue;
        const height = parseInt(label, 10) || 0;
        if (height > 8640) continue;
        choices.set(height, button);
        if (button.classList.contains("active")) active = height;
      }
      return { choices, active };
    }
    function target(variants) {
      const heights = [...variants.keys()].sort((a, b) => b - a);
      if (requested === "best") return heights[0];
      if (variants.has(requested)) return requested;
      if (variants.has(0)) return 0;
      return heights.find((n) => n <= 1080) || heights.at(-1);
    }
    function choose(id, audio, qualityChange = false) {
      const { sources, selected } = sourceMenu(menu);
      const family = sources.get(id);
      const variants =
        family &&
        (family.get(audio) ||
          family.get("English") ||
          family.get("Original") ||
          family.values().next().value);
      if (!variants) return notify({ type: "wee:tv-unavailable" });
      const item = variants.get(target(variants));
      if (
        selected?.id === id &&
        selected.audio === item.audio &&
        selected.quality === item.quality
      )
        return;
      if (!switching && !restore) {
        restore = video.currentTime || 0;
        keepPaused =
          qualityChange &&
          video.paused &&
          video.readyState >= 2 &&
          !video.ended;
      }
      switching = item;
      lastMenu = "";
      if (qualityChange) notify({ type: "wee:tv-changing" });
      display(false);
      item.button.click();
    }
    function updateQuality(apply = false) {
      if (switching || stopped) return;
      const { sources, selected } = sourceMenu(menu);
      if (!selected) return;
      const variants = sources.get(selected.id).get(selected.audio);
      const { choices, active } = renditions();
      // A progressive source can have several file choices. Ignore the HLS
      // menu left behind by the previous source when changing to a file.
      const files = variants.size > 1;
      const adaptive = !files || selected.quality === 0;
      const hlsLevels = [
        ...new Set(
          (engine?.levels || [])
            .map((level) => level.height)
            .filter((h) => Number.isInteger(h) && h >= 100 && h <= 8640),
        ),
      ].sort((a, b) => b - a);
      function publish(levels, auto, active) {
        const height = video.videoHeight;
        if (
          !files &&
          video.readyState >= 2 &&
          (levels.length > 1 || height >= 100)
        ) {
          measured.set(
            trackKey(selected),
            levels.length > 1 ? levels : [height],
          );
        }
        notify({ type: "wee:media", levels, auto, selected: active, height });
      }
      if (adaptive && hlsLevels.length) {
        const levels = files
          ? [...new Set([...hlsLevels, ...variants.keys()])]
              .filter((n) => n > 0)
              .sort((a, b) => b - a)
          : hlsLevels;
        const key = "hls:" + levels.join(",");
        if (apply || lastMenu !== key) {
          lastMenu = key;
          const height = requested === "best" ? levels[0] : requested;
          const index = engine.levels.findIndex(
            (level) => level.height === height,
          );
          if (files && index < 0 && variants.has(height))
            return choose(selected.id, selected.audio, true);
          if (index !== engine.manualLevel) {
            engine.capLevelToPlayerSize = index < 0;
            engine.currentLevel = index;
          }
        }
        const current = engine.autoLevelEnabled
          ? 0
          : engine.levels[engine.manualLevel]?.height || 0;
        return publish(levels, true, current);
      }
      const menuLevels = files ? variants : choices;
      const levels = [...menuLevels.keys()]
        .filter((h) => h > 0)
        .sort((a, b) => b - a);
      const key = JSON.stringify([selected.id, selected.audio, levels]);
      const automatic = files
        ? variants.has(0)
        : choices.has(0) || !selected.quality;
      if (apply || lastMenu !== key) {
        lastMenu = key;
        if (files && selected.quality !== target(variants))
          return choose(selected.id, selected.audio, true);
        if (!files && choices.size) {
          const height = target(choices);
          if (height !== active && choices.has(height))
            choices.get(height).click();
        }
      }
      publish(
        levels,
        automatic,
        files
          ? selected.quality
          : choices.size
            ? renditions().active
            : selected.quality,
      );
    }
    function setQuality(value) {
      if (
        value !== "auto" &&
        value !== "best" &&
        !(Number.isInteger(value) && value >= 100 && value <= 8640)
      )
        return;
      requested = value;
      updateQuality(true);
    }
    const panel = document.querySelector("#ap-quality-options");
    if (panel)
      new MutationObserver(() => updateQuality()).observe(panel, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["class", "disabled", "aria-disabled"],
      });
    video.addEventListener("resize", () => updateQuality());
    function update() {
      const { sources, selected } = sourceMenu(menu);
      if (!selected) {
        display(false);
        if (menu.querySelector(".active") && !switching) failed();
        return;
      }
      if (
        switching &&
        (selected.id !== switching.id ||
          selected.audio !== switching.audio ||
          selected.quality !== switching.quality)
      )
        return;
      const list = families.flatMap((_, id) => {
        const family = sources.get(id);
        if (!family) return [];
        const variants =
          family.get(selected.audio) ||
          family.get("English") ||
          family.get("Original") ||
          family.values().next().value;
        const track = variants.values().next().value;
        const known = variants.size === 1 && measured.get(trackKey(track));
        const levels = (known || [...variants.keys()])
          .filter((n) => n > 0)
          .sort((a, b) => b - a)
          .slice(0, 32);
        return [
          {
            id,
            audio: [...family.keys()],
            track: track.audio,
            levels,
            auto: variants.has(0) && (!known || levels.length > 1),
            max: levels[0] || 0,
          },
        ];
      });
      const state = {
        type: "wee:tv-sources",
        list,
        active: selected.id,
        audio: selected.audio,
      };
      const key = JSON.stringify(state);
      if (key !== previous) {
        previous = key;
        notify(state);
      }
      if (!started) {
        started = true;
        const family = sources.get(selected.id);
        if (
          !["English", "Original"].includes(selected.audio) &&
          (family.has("English") || family.has("Original"))
        )
          return choose(selected.id);
      }
      if (!switching && video.readyState >= 2) {
        display(true);
        updateQuality();
      }
    }
    const observer = new MutationObserver(update);
    observer.observe(menu, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "disabled", "aria-disabled"],
    });
    video.addEventListener("loadedmetadata", () => {
      switching = null;
      update();
    });
    function restorePosition() {
      // Some sources reset their playhead after metadata has loaded.
      if (switching || !restore) return;
      const position = restore;
      restore = 0;
      if (
        position < video.duration &&
        Math.abs(video.currentTime - position) > 0.75
      )
        video.currentTime = position;
    }
    video.addEventListener("playing", () => {
      if (switching) return;
      restorePosition();
      if (keepPaused) {
        keepPaused = false;
        video.pause();
      }
    });
    video.addEventListener("canplay", () => {
      if (keepPaused && video.paused) restorePosition();
    });
    function allowPlay() {
      keepPaused = false;
    }
    video.addEventListener("pointerdown", allowPlay);
    video.addEventListener("keydown", allowPlay);
    video.addEventListener("canplay", update);
    window.addEventListener("message", (event) => {
      if (
        event.source !== parent ||
        event.origin !== location.origin ||
        event.data?.type !== "wee:tv-select"
      )
        return;
      const { id, audio, quality } = event.data;
      if (quality !== undefined) {
        if (
          !sourceMenu(menu).sources.get(id)?.has(audio) ||
          !(
            quality === "auto" ||
            (Number.isInteger(quality) && quality >= 100 && quality <= 8640)
          )
        )
          return notify({ type: "wee:tv-unavailable" });
        requested = quality;
        return choose(id, audio, true);
      }
      choose(id, audio);
    });
    update();
    return { setQuality, updateQuality, connectHls, allowPlay };
  }
  function trackVideo(video, projection, sources) {
    const { offer, pickerFocused, useNativeControls } = projection;
    let last = 0,
      interacted = false,
      tried = false;
    // Keep browser controls until the owning page attaches its toolbar. Native
    // video fullscreen (including iOS) moves the video outside that toolbar.
    let overlay = false,
      chrome = true,
      nativeFullscreen = false;
    let lastTime = -Infinity,
      lastMove = -Infinity;
    const custom = () => overlay && !nativeFullscreen;
    function time(force = false) {
      if (!custom() || !chrome || !video.slot || stopped) return;
      const now = performance.now();
      if (!force && now - lastTime < 950) return;
      lastTime = now;
      notify({
        type: "wee:time",
        currentTime: video.currentTime,
        duration: video.duration,
        playing: !video.paused && !video.ended,
      });
    }
    function syncControls() {
      useNativeControls(!custom());
      if (custom() && !chrome)
        video.style.setProperty("cursor", "none", "important");
      else video.style.removeProperty("cursor");
      time(true);
    }
    function fullscreen(e) {
      nativeFullscreen =
        e.type === "webkitbeginfullscreen" ||
        document.fullscreenElement === video ||
        document.webkitFullscreenElement === video;
      syncControls();
    }
    video.addEventListener("webkitbeginfullscreen", fullscreen);
    video.addEventListener("webkitendfullscreen", fullscreen);
    document.addEventListener("fullscreenchange", fullscreen);
    document.addEventListener("webkitfullscreenchange", fullscreen);
    // Forward only real gestures on the projected video. Leave the trusted
    // in-frame AirPlay and PiP buttons in charge of their own gestures.
    const interaction = (action, fields) =>
      notify({ type: "wee:interaction", action, ...fields });
    const onVideo = (e) =>
      custom() && video.slot && e.isTrusted && e.target === video;
    video.addEventListener(
      "pointermove",
      (e) => {
        if (!onVideo(e) || e.pointerType === "touch") return;
        const now = performance.now();
        if (now - lastMove < 100) return;
        lastMove = now;
        interaction("move");
      },
      { passive: true },
    );
    video.addEventListener("pointerleave", (e) => {
      if (!onVideo(e) || e.pointerType === "touch") return;
      lastMove = -Infinity;
      interaction("leave");
    });
    // Click covers both tap and mouse activation. Using it as the sole
    // activation signal avoids a touchend + compatibility click double tap.
    let pointerType;
    video.addEventListener(
      "pointerdown",
      (e) => {
        if (onVideo(e)) pointerType = e.pointerType;
      },
      { passive: true },
    );
    for (const type of ["click", "dblclick"])
      window.addEventListener(
        type,
        (e) => {
          if (!onVideo(e)) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          if (type === "click") {
            // WebKit may label a tap's compatibility click as a mouse event.
            interaction("tap", {
              pointerType: pointerType || e.pointerType || "mouse",
            });
            pointerType = undefined;
          }
        },
        true,
      );
    const forwarded = new Set([
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "Enter",
      "Escape",
      " ",
      "MediaPlayPause",
    ]);
    const aliases = new Map([
      ["Select", "Enter"],
      ["OK", "Enter"],
      ["Spacebar", " "],
    ]);
    for (const type of ["keydown", "keyup"])
      window.addEventListener(
        type,
        (e) => {
          if (
            !custom() ||
            !video.slot ||
            !e.isTrusted ||
            pickerFocused() ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey
          )
            return;
          const key = aliases.get(e.key) || e.key;
          if (!forwarded.has(key)) return;
          e.preventDefault();
          e.stopImmediatePropagation();
          if (type === "keyup" || (e.repeat && !key.startsWith("Arrow")))
            return;
          interacted = tried = true;
          sources.allowPlay();
          interaction("key", { key });
        },
        true,
      );
    const picker = () =>
      video.disableRemotePlayback
        ? ""
        : video.webkitShowPlaybackTargetPicker
          ? "AirPlay"
          : video.remote?.prompt
            ? "Cast video"
            : "";
    const pip = () =>
      !!(
        (document.pictureInPictureEnabled &&
          video.requestPictureInPicture &&
          !video.disablePictureInPicture) ||
        video.webkitSupportsPresentationMode?.("picture-in-picture")
      );
    let locked = false,
      preferences;
    function audioState() {
      notify({
        type: "wee:media",
        volume: Math.round(video.volume * 100),
        muted: video.muted,
        locked,
        rate: video.playbackRate,
      });
    }
    function mix(data) {
      if (
        ["mix", "sound"].includes(data.command) &&
        Number.isInteger(data.volume) &&
        data.volume >= 0 &&
        data.volume <= 100 &&
        typeof data.muted === "boolean"
      ) {
        if (!locked && Math.round(video.volume * 100) !== data.volume) {
          try {
            video.volume = data.volume / 100;
          } catch {}
          locked = Math.round(video.volume * 100) !== data.volume;
        }
        video.muted = data.muted;
        audioState();
      }
      if (
        ["mix", "fit"].includes(data.command) &&
        ["cover", "contain"].includes(data.fit)
      )
        video.style.setProperty("object-fit", data.fit, "important");
      if (["mix", "quality"].includes(data.command))
        sources.setQuality(data.quality);
    }
    video.addEventListener("volumechange", audioState);
    video.addEventListener("ratechange", audioState);
    const report = (extra = {}) => {
      if (!video.slot) return;
      notify({
        type: "wee:state",
        controls: true,
        overlay: true,
        mixer: true,
        pip: pip(),
        picker: picker(),
        playing: !video.paused && !video.ended,
        ended: video.ended,
        currentTime: video.currentTime,
        duration: video.duration,
        interaction: interacted,
        ...extra,
      });
      interacted = false;
    };
    for (const type of ["pointerdown", "keydown"])
      document.addEventListener(
        type,
        (e) => {
          if (e.isTrusted) interacted = tried = true;
        },
        true,
      );
    for (const type of ["playing", "pause", "ended", "seeked"])
      video.addEventListener(type, () => report());
    video.addEventListener("timeupdate", () => {
      time();
      if (video.paused || performance.now() - last < 5000) return;
      last = performance.now();
      report();
    });
    let stalled;
    const unavailable = () => {
      clearTimeout(stalled);
      notify({ type: "wee:tv-unavailable" });
    };
    video.addEventListener("error", unavailable);
    video.addEventListener("waiting", () => {
      clearTimeout(stalled);
      if (!video.paused && !video.ended && video.slot)
        stalled = setTimeout(() => {
          if (!video.paused && !video.ended && video.readyState < 3)
            unavailable();
        }, 15000);
    });
    for (const event of ["playing", "pause", "ended", "emptied", "canplay"])
      video.addEventListener(event, () => clearTimeout(stalled));
    video.addEventListener("canplay", () => {
      if (!video.slot) return;
      notify({ type: "wee:tv-ready" });
      report();
      sources.updateQuality();
      if (!tried && video.paused)
        video.play().catch(() => report({ playError: true }));
      tried = true;
    });
    function applyPreferences() {
      const data = preferences;
      if (!data) return;
      if (["small", "medium", "large"].includes(data.size))
        video.dataset.cueSize = data.size;
      if (["standard", "contrast", "yellow"].includes(data.style))
        video.dataset.cueStyle = data.style;
      if (
        [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].includes(data.rate) &&
        video.playbackRate !== data.rate
      )
        video.playbackRate = data.rate;
      const tracks = Array.from(video.textTracks).filter((t) =>
        ["subtitles", "captions"].includes(t.kind),
      );
      const match = tracks.find(
        (t) => t.language && t.language.split("-")[0] === data.language,
      );
      if (match || data.language === "off")
        for (const t of tracks) t.mode = t === match ? "showing" : "disabled";
    }
    video.addEventListener("loadedmetadata", applyPreferences);
    video.textTracks.addEventListener("addtrack", applyPreferences);
    window.addEventListener("message", (e) => {
      if (e.source !== parent || e.origin !== location.origin) return;
      const data = e.data;
      if (data?.type !== "wee:control" && data?.type !== "wee:resume") return;
      if (data.type === "wee:control" && data.command === "overlay") {
        if (typeof data.enabled !== "boolean" || overlay === data.enabled)
          return;
        overlay = data.enabled;
        chrome = true;
        return syncControls();
      }
      if (data.type === "wee:control" && data.command === "chrome") {
        if (
          !overlay ||
          typeof data.visible !== "boolean" ||
          chrome === data.visible
        )
          return;
        chrome = data.visible;
        return syncControls();
      }
      if (
        data.type === "wee:control" &&
        ["mix", "sound", "fit", "quality"].includes(data.command)
      )
        return mix(data);
      if (data.type === "wee:control" && data.command === "cast" && picker()) {
        return offer(picker(), async () => {
          try {
            if (video.webkitShowPlaybackTargetPicker)
              video.webkitShowPlaybackTargetPicker();
            else await video.remote.prompt();
          } catch (error) {
            if (error.name !== "AbortError") report({ castError: true });
          }
        });
      }
      if (data.type === "wee:control" && data.command === "pip" && pip()) {
        return offer("Picture-in-picture", async () => {
          try {
            if (document.pictureInPictureElement === video)
              await document.exitPictureInPicture();
            else if (
              document.pictureInPictureEnabled &&
              video.requestPictureInPicture
            )
              await video.requestPictureInPicture();
            else
              video.webkitSetPresentationMode(
                video.webkitPresentationMode === "picture-in-picture"
                  ? "inline"
                  : "picture-in-picture",
              );
          } catch {
            report({ pipBlocked: true });
          }
        });
      }
      if (data.type === "wee:resume" || data.command === "seek") {
        if (!Number.isFinite(data.position)) return;
        if (data.type === "wee:resume") {
          if (
            video.currentTime < 4 &&
            data.position > 0 &&
            data.position < video.duration
          )
            video.currentTime = data.position;
        } else if (data.position >= 0 && data.position <= video.duration) {
          video.currentTime = data.position;
          time(true);
        }
      } else if (data.command === "pause") {
        tried = true;
        video.pause();
      } else if (data.command === "play") {
        tried = true;
        sources.allowPlay();
        video.play().catch(() => report({ playError: true }));
      } else if (data.command === "preferences") {
        preferences = data;
        applyPreferences();
      }
    });
  }
  // The provider uses Web Storage for controls. Give it a per-frame scratchpad,
  // never access to WeeMovies sessions or persistent storage on the TV.
  const memory = new Map();
  try {
    Object.defineProperty(window, "localStorage", {
      value: {
        get length() {
          return memory.size;
        },
        key: (index) => [...memory.keys()][index] ?? null,
        getItem: (key) => memory.get(String(key)) ?? null,
        setItem: (key, value) => memory.set(String(key), String(value)),
        removeItem: (key) => memory.delete(String(key)),
        clear: () => memory.clear(),
      },
    });
  } catch {
    return failed();
  }
  const script = (src, module = false) =>
    new Promise((resolve, reject) => {
      const el = document.createElement("script");
      if (module) el.type = "module";
      el.crossOrigin = "anonymous";
      el.onload = resolve;
      el.onerror = reject;
      el.src = src;
      document.head.append(el);
    });
  try {
    const response = await fetch(host + "/embed/" + path + "?autoplay=true", {
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (
      !response.ok ||
      new URL(response.url).origin !== host ||
      !response.headers.get("content-type")?.includes("text/html")
    )
      throw Error();
    const template = document.createElement("template");
    template.innerHTML = await response.text();
    const tree = template.content;
    if (
      !tree.querySelector('script[src="/js/main.js"]') ||
      tree.querySelectorAll("video").length !== 1 ||
      !tree.querySelector("#ap-server-options")
    )
      throw Error();
    // Nothing from the remote page runs during parsing. Attach only inert
    // controls and explicitly load the two player dependencies below.
    tree
      .querySelectorAll(
        "script,link,meta,base,title,iframe,object,embed,form,template,noscript,style,dialog,audio,source,track",
      )
      .forEach((el) => el.remove());
    for (const element of tree.querySelectorAll("*")) {
      for (const attr of element.getAttributeNames())
        if (
          /^on|^(?:href|xlink:href|target|ping|slot|popover|style|src|srcset|poster|srcdoc|autofocus|contenteditable)$/i.test(
            attr,
          )
        )
          element.removeAttribute(attr);
    }
    const base = document.createElement("base");
    base.href = host + "/";
    document.head.append(base);
    document.body.replaceChildren(tree);
    const video = document.querySelector("video");
    const projection = projectVideo(video);
    const sources = installSources(
      video,
      document.querySelector("#ap-server-options"),
      projection.display,
    );
    trackVideo(video, projection, sources);
    await script("https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js");
    sources.connectHls();
    await script(host + "/js/main.js", true);
  } catch {
    failed();
  }
})();
