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
    let visible = false;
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
      if (!video.controls) video.controls = true;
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
      let family = sources.get(id);
      if (!family) sources.set(id, (family = new Map()));
      const previous = family.get(audio);
      // Prefer a TV-friendly rendition. Multiple resolutions aren't backups.
      if (
        !previous ||
        (item.quality <= 1080 &&
          (previous.quality > 1080 || item.quality > previous.quality))
      )
        family.set(audio, item);
      if (button.classList.contains("active")) selected = item;
    }
    return { sources, selected };
  }
  function installSources(video, menu, display) {
    let previous = "",
      started = false,
      switching = null,
      restore = 0;
    function choose(id, audio) {
      const { sources, selected } = sourceMenu(menu);
      const family = sources.get(id);
      const item =
        family &&
        (family.get(audio) ||
          family.get("English") ||
          family.get("Original") ||
          family.values().next().value);
      if (!item) return notify({ type: "wee:tv-unavailable" });
      if (selected?.id === id && selected.audio === item.audio) return;
      if (!switching && !restore) restore = video.currentTime || 0;
      switching = item;
      display(false);
      item.button.click();
    }
    function update() {
      const { sources, selected } = sourceMenu(menu);
      if (!selected) {
        display(false);
        if (menu.querySelector(".active") && !switching) failed();
        return;
      }
      if (
        switching &&
        (selected.id !== switching.id || selected.audio !== switching.audio)
      )
        return;
      const list = families.flatMap((_, id) =>
        sources.has(id) ? [{ id, audio: [...sources.get(id).keys()] }] : [],
      );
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
      if (!switching && video.readyState >= 2) display(true);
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
    video.addEventListener("playing", () => {
      // Some sources reset their playhead after metadata has loaded.
      if (switching || !restore) return;
      const position = restore;
      restore = 0;
      if (
        position < video.duration &&
        Math.abs(video.currentTime - position) > 0.75
      )
        video.currentTime = position;
    });
    video.addEventListener("canplay", update);
    window.addEventListener("message", (event) => {
      if (
        event.source !== parent ||
        event.origin !== location.origin ||
        event.data?.type !== "wee:tv-select"
      )
        return;
      choose(event.data.id, event.data.audio);
    });
    update();
  }
  function trackVideo(video, offer) {
    let last = 0,
      interacted = false,
      tried = false;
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
    const report = (extra = {}) => {
      if (!video.slot) return;
      notify({
        type: "wee:state",
        controls: true,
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
      if (!tried && video.paused)
        video.play().catch(() => report({ playError: true }));
      tried = true;
    });
    window.addEventListener("message", (e) => {
      if (e.source !== parent || e.origin !== location.origin) return;
      const data = e.data;
      if (data?.type !== "wee:control" && data?.type !== "wee:resume") return;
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
        if (
          Number.isFinite(data.position) &&
          data.position > 0 &&
          data.position < video.duration &&
          (data.type === "wee:control" || video.currentTime < 4)
        )
          video.currentTime = data.position;
      } else if (data.command === "pause") video.pause();
      else if (data.command === "play")
        video.play().catch(() => report({ playError: true }));
      else if (data.command === "preferences") {
        if (["small", "medium", "large"].includes(data.size))
          video.dataset.cueSize = data.size;
        if (["standard", "contrast", "yellow"].includes(data.style))
          video.dataset.cueStyle = data.style;
        if ([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].includes(data.rate))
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
    const { display, offer } = projectVideo(video);
    installSources(
      video,
      document.querySelector("#ap-server-options"),
      display,
    );
    trackVideo(video, offer);
    await script("https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js");
    await script(host + "/js/main.js", true);
  } catch {
    failed();
  }
})();
