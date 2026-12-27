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
  if (!number(id) || (series && (!number(season) || !number(episode)))) return;
  const path = series ? "tv/" + [id, season, episode].join("/") : "movie/" + id;
  const notify = (payload) => parent.postMessage(payload, location.origin);
  function failed() {
    document.body.textContent = "This player is unavailable.";
    notify({ type: "wee:tv-error" });
  }
  // Reject links, extra frames and advertising layers, including delayed prompts.
  // Keep the player itself and genuine playback errors intact.
  const unwanted =
    "iframe,object,embed,form,meta,base,link,[data-ad-slot],[data-ad-unit],[data-ad-banner],[data-advertisement],[data-popunder],[data-popunder-url],.ad-overlay,.ad-container,.ad-banner";
  const pitch =
    /ad\s*blocker\s*(unlimited|pro)|(?:install|download|update|add to (?:chrome|edge))\b.{0,100}\b(?:unlock|continue|watch|vpn|extension|player|codec|ad\s*blocker)\b|(?:allow|enable)\s+(?:push\s+)?notifications?|(?:press|click|tap)\s+["'“]?(?:allow|ok)["'”]? to (?:continue|verify|watch|unlock)/i;
  function clean(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (
      !el ||
      el === document.body ||
      el.matches("video,audio,source,track,script,style")
    )
      return;
    if (el.matches(unwanted) && !el.querySelector("video")) {
      el.remove();
      return;
    }
    if (node.nodeType === 1) {
      for (const item of el.querySelectorAll(unwanted))
        if (!item.querySelector("video")) item.remove();
    }
    const dialog = el.closest("dialog,[role=dialog],[role=alertdialog]");
    if (
      !pitch.test(
        ((dialog || node).textContent || "")
          .slice(0, 800)
          .replace(/[\u200b-\u200f\ufeff]/g, "")
          .replace(/\s+/g, " "),
      )
    )
      return;
    let layer;
    for (
      let p = el;
      p && p !== document.body && !p.querySelector("video");
      p = p.parentElement
    ) {
      if (
        p.matches("dialog,[role=dialog],[role=alertdialog]") ||
        ["fixed", "absolute"].includes(getComputedStyle(p).position)
      )
        layer = p;
    }
    if (layer) {
      layer.remove();
      for (let p = document.querySelector("video"); p; p = p.parentElement)
        if (getComputedStyle(p).filter.includes("blur("))
          p.style.setProperty("filter", "none", "important");
    }
  }
  function protect() {
    document.addEventListener(
      "click",
      (e) => {
        if (e.target.closest?.("a[href],area[href]")) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "characterData") clean(record.target);
        else for (const node of record.addedNodes) clean(node);
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    for (const el of document.querySelectorAll(
      "dialog,[role=dialog],[role=alertdialog],body > div",
    ))
      clean(el);
  }
  function trackVideo(video) {
    let last = 0,
      interacted = false,
      tried = false;
    const report = (extra = {}) => {
      notify({
        type: "wee:state",
        controls: true,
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
    video.addEventListener("canplay", () => {
      notify({ type: "wee:tv-ready" });
      if (!tried && video.paused)
        video.play().catch(() => report({ playError: true }));
      tried = true;
    });
    window.addEventListener("message", (e) => {
      if (e.source !== parent || e.origin !== location.origin) return;
      const data = e.data;
      if (data?.type !== "wee:control" && data?.type !== "wee:resume") return;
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
      !tree.querySelector("video")
    )
      throw Error();
    // Nothing from the remote page runs during parsing. Attach only inert
    // controls and explicitly load the two player dependencies below.
    tree
      .querySelectorAll(
        "script,link,meta,base,title,iframe,object,embed,form,template,noscript",
      )
      .forEach((el) => el.remove());
    for (const element of tree.querySelectorAll("*")) {
      for (const attr of element.getAttributeNames())
        if (
          /^on|^(?:href|xlink:href|target|ping|srcdoc|autofocus|contenteditable)$/i.test(
            attr,
          )
        )
          element.removeAttribute(attr);
    }
    const base = document.createElement("base");
    base.href = host + "/";
    document.head.append(base);
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = host + "/style.css";
    document.head.append(css);
    document.body.replaceChildren(tree);
    protect();
    trackVideo(document.querySelector("video"));
    await script("https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js");
    await script(host + "/js/main.js", true);
  } catch {
    failed();
  }
})();
