// Runs before scripts in each third-party document, including nested frames.
(function guard() {
  if (window === window.top) return;
  const chain = location.ancestorOrigins;
  if (
    !chain?.length ||
    !/^(https:\/\/(hob32\.github\.io|(?:www\.)?weemovies\.online)|http:\/\/(localhost|127\.0\.0\.1):\d+)$/.test(
      chain[chain.length - 1],
    )
  )
    return;
  if (
    ![location.origin, ...chain].some((o) =>
      /^https:\/\/(player\.vidzee\.wtf|vaplayer\.ru|multiembed\.mov|streamingnow\.mov|playapi\.cyou|cinesrc\.st|embedwave\.cc|web\.nxsha\.app|streamec\.st|streamer\.st|embedcenter\.st|matchora\.(pro|st|cyou)|streams\.esportex\.site|embed\.vidsrc\.pk|videasy\.xyz|([a-z0-9-]+\.)*vidnest\.pro)$/.test(
        o,
      ),
    )
  )
    return;

  // Only exchange playback controls and timing with the app that owns this frame.
  // Never send media URLs, account identifiers or title data.
  let active,
    lastReport = 0;
  const appOrigin = chain[chain.length - 1];
  const sport = [
    "streamec.st",
    "streamer.st",
    "embedcenter.st",
    "streams.esportex.site",
    "matchora.pro",
    "matchora.st",
    "matchora.cyou",
  ].includes(location.hostname);
  const supported =
    sport ||
    [
      "vidnest.pro",
      "player.vidzee.wtf",
      "vaplayer.ru",
      "multiembed.mov",
      "streamingnow.mov",
      "videasy.xyz",
      "playapi.cyou",
      "cinesrc.st",
      "embedwave.cc",
      "web.nxsha.app",
      "embed.vidsrc.pk",
    ].includes(location.hostname);
  const trackDefaults = new WeakMap();
  function captionPrefs(video, prefs) {
    video.playbackRate = prefs.rate;
    const tracks = Array.from(video.textTracks || []).filter((x) =>
      ["captions", "subtitles"].includes(x.kind),
    );
    const match = tracks.find(
      (x) => x.language?.toLowerCase().split("-")[0] === prefs.language,
    );
    for (const track of tracks) {
      if (!prefs.language) {
        if (trackDefaults.has(track)) {
          track.mode = trackDefaults.get(track);
          trackDefaults.delete(track);
        }
      } else if (match || prefs.language === "off") {
        if (!trackDefaults.has(track)) trackDefaults.set(track, track.mode);
        track.mode = match === track ? "showing" : "disabled";
      }
    }
    video.dataset.cueSize = prefs.size;
    video.dataset.cueStyle = prefs.style;
  }
  function pipAllowed(video) {
    return !!(
      (document.pictureInPictureEnabled &&
        video.requestPictureInPicture &&
        !video.disablePictureInPicture) ||
      video.webkitSupportsPresentationMode?.("picture-in-picture")
    );
  }
  async function togglePip(video) {
    if (document.pictureInPictureElement === video)
      return document.exitPictureInPicture();
    if (video.requestPictureInPicture && document.pictureInPictureEnabled)
      return video.requestPictureInPicture();
    if (video.webkitSetPresentationMode)
      return video.webkitSetPresentationMode(
        video.webkitPresentationMode === "picture-in-picture"
          ? "inline"
          : "picture-in-picture",
      );
    throw Error("Picture-in-picture unavailable");
  }

  let interaction = false,
    styled = false,
    preferences;
  // Leave the embedded player's gestures and keys intact. Only signal activity
  // to the owning app, without transmitting key values or pointer coordinates.
  let lastWake = -Infinity;
  function wakeControls(event) {
    if (!event.isTrusted) return;
    if (event.type !== "pointermove" && event.type !== "mousemove")
      interaction = true;
    if (!supported || !active?.isConnected || document.hidden) return;
    const now = performance.now();
    if (now - lastWake < 150) return;
    if (
      event.type === "keydown" &&
      (event.target?.isContentEditable ||
        event.target?.matches?.("input, textarea, select"))
    )
      return;
    lastWake = now;
    const box = active.getBoundingClientRect();
    if (
      !box.width ||
      !box.height ||
      box.right <= 0 ||
      box.bottom <= 0 ||
      box.left >= innerWidth ||
      box.top >= innerHeight ||
      active.checkVisibility?.({
        checkOpacity: true,
        checkVisibilityCSS: true,
      }) === false
    )
      return;
    window.top.postMessage(
      { type: "wee:interaction", action: "move" },
      appOrigin,
    );
  }
  const inputs = window.PointerEvent
    ? ["pointermove", "pointerdown", "keydown"]
    : ["mousemove", "touchstart", "keydown"];
  if (supported)
    for (const type of inputs)
      document.addEventListener(type, wakeControls, {
        capture: true,
        passive: true,
      });
  function applyPreferences() {
    if (!active || !preferences) return;
    if (!styled) {
      styled = true;
      const rules = document.createElement("style");
      rules.textContent =
        "video[data-cue-size=small]::cue{font-size:80%}\nvideo[data-cue-size=large]::cue{font-size:135%}\nvideo[data-cue-style=standard]::cue{color:white;background-color:transparent;text-shadow:0 1px 3px black,1px 1px 2px black,-1px -1px 2px black}\nvideo[data-cue-style=contrast]::cue{color:white;background-color:black}\nvideo[data-cue-style=yellow]::cue{color:#ffe858;background-color:black}\n";
      document.documentElement.appendChild(rules);
    }
    captionPrefs(active, preferences);
  }

  // Some browsers require a direct gesture in the video frame itself.
  let pipButton;
  function pickerLabel(video) {
    if (video.disableRemotePlayback) return "";
    if (video.webkitShowPlaybackTargetPicker) return "AirPlay";
    return video.remote?.prompt ? "Cast video" : "";
  }
  function offerAction(video, cast = false) {
    pipButton?.remove();
    const button = document.createElement("button");
    pipButton = button;
    button.type = "button";
    button.textContent = cast ? pickerLabel(video) : "Picture-in-picture";
    Object.assign(button.style, {
      position: "fixed",
      bottom: "26%",
      right: "5%",
      zIndex: "2147483647",
      background: "#17171a",
      color: "white",
      border: "2px solid white",
      borderRadius: "8px",
      font: "600 15px sans-serif",
      padding: "10px 14px",
      cursor: "pointer",
    });
    button.onclick = () => {
      button.remove();
      if (cast && active === video) {
        try {
          if (video.webkitShowPlaybackTargetPicker)
            video.webkitShowPlaybackTargetPicker();
          else
            video.remote.prompt().catch((error) => {
              if (error.name !== "AbortError")
                sendState(video, !video.paused, false, { castError: true });
            });
        } catch {
          sendState(video, !video.paused, false, { castError: true });
        }
        return;
      }
      if (active === video)
        togglePip(video).catch(() =>
          sendState(video, !video.paused, false, { pipBlocked: true }),
        );
    };
    (document.fullscreenElement || document.body).append(button);
    button.focus({ preventScroll: true });
    setTimeout(() => button.remove(), 15000);
  }
  function sendState(video, playing, ended = false, extra = {}) {
    if (!supported) return;
    window.top.postMessage(
      {
        type: "wee:state",
        controls: true,
        mixer: true,
        pip: pipAllowed(video),
        picker: pickerLabel(video),
        interaction,
        ...extra,
        playing,
        ended,
        currentTime: video.currentTime,
        duration: video.duration,
      },
      appOrigin,
    );
    interaction = false;
  }
  // Report the visible video's controls, never media addresses or page text.
  let hardwareVolume = false;
  function mediaState() {
    if (!active || !supported) return;
    window.top.postMessage(
      {
        type: "wee:media",
        volume: Math.round(active.volume * 100),
        muted: active.muted,
        locked: hardwareVolume,
        rate: active.playbackRate,
        height: active.videoHeight,
        levels: [],
        auto: false,
      },
      appOrigin,
    );
  }
  for (const type of ["volumechange", "ratechange", "resize"])
    document.addEventListener(
      type,
      (e) => {
        if (e.target === active) mediaState();
      },
      true,
    );
  window.addEventListener("message", (event) => {
    if (
      !supported ||
      !active ||
      event.source !== window.top ||
      event.origin !== appOrigin ||
      !["wee:resume", "wee:control"].includes(event.data?.type)
    )
      return;
    const offset = event.data.position;
    if (event.data.type === "wee:control") {
      const video = active;
      const { command, rate, language, size, style } = event.data;
      switch (command) {
        case "mix":
        case "sound":
        case "fit": {
          const { fit, volume, muted } = event.data;
          if (
            command !== "fit" &&
            Number.isInteger(volume) &&
            volume >= 0 &&
            volume <= 100 &&
            typeof muted === "boolean"
          ) {
            if (!hardwareVolume && Math.round(video.volume * 100) !== volume) {
              try {
                video.volume = volume / 100;
              } catch {}
              hardwareVolume = Math.round(video.volume * 100) !== volume;
            }
            video.muted = muted;
          }
          if (command !== "sound" && ["cover", "contain"].includes(fit))
            video.style.setProperty("object-fit", fit, "important");
          mediaState();
          break;
        }
        case "preferences":
          if (
            ![0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].includes(rate) ||
            typeof language !== "string" ||
            !/^(?:off|[a-z]{2,3})?$/.test(language) ||
            !["small", "medium", "large"].includes(size) ||
            !["standard", "contrast", "yellow"].includes(style)
          )
            return;
          preferences = { rate, language, size, style };
          applyPreferences();
          break;
        case "seek":
          if (Number.isFinite(offset) && offset > 0 && offset < video.duration)
            video.currentTime = offset;
          break;
        case "pause":
          video.pause();
          break;
        case "play":
          video.play().catch(() => {
            if (video === active)
              sendState(video, false, false, { playError: true });
          });
          break;
        case "cast":
          if (pickerLabel(video)) offerAction(video, true);
          break;
        case "pip":
          if (pipAllowed(video))
            togglePip(video).catch(() => {
              if (video === active) {
                offerAction(video);
                sendState(video, !video.paused, false, { pipError: true });
              }
            });
          break;
      }
      return;
    }
    if (
      Number.isFinite(offset) &&
      offset > 3 &&
      offset < active.duration - 3 &&
      active.currentTime < 4
    )
      active.currentTime = offset;
  });
  for (const type of [
    "playing",
    "pause",
    "waiting",
    "seeking",
    "ended",
    "error",
    "emptied",
    "timeupdate",
  ]) {
    document.addEventListener(
      type,
      (event) => {
        const video = event.target;
        if (!(video instanceof HTMLVideoElement)) return;
        if (
          type === "playing" &&
          (sport
            ? video.clientWidth >= 200 && video.clientHeight >= 100
            : Number.isFinite(video.duration) && video.duration > 60) &&
          active !== video
        ) {
          active = video;
          hardwareVolume = false;
          video.textTracks.addEventListener("addtrack", applyPreferences);
          applyPreferences();
        }
        if (
          type === "error" &&
          !active &&
          video.error?.code >= 2 &&
          video.clientWidth >= 200 &&
          video.clientHeight >= 100
        ) {
          sendState(video, false, false, { failed: true });
          return;
        }
        if (active !== video) return;
        if (type === "timeupdate") {
          if (
            video.paused ||
            video.seeking ||
            performance.now() - lastReport <
              (video.currentTime < 600 ? 1000 : 10000)
          )
            return;
          lastReport = performance.now();
          sendState(video, true);
          return;
        }
        const playing = type === "playing";
        window.weePlayed?.(playing);
        sendState(video, playing, type === "ended", {
          buffering: (type === "seeking" || type === "waiting") && !video.paused,
          failed: type === "error" && video.error?.code !== 1,
        });
        if (type === "ended" || type === "error" || type === "emptied") {
          video.textTracks.removeEventListener("addtrack", applyPreferences);
          pipButton?.remove();
          active = null;
        }
      },
      true,
    );
  }

  // The player is isolated. Do not give its scripts access to normal browser tabs.
  const ads = [
    "[data-ad-slot]",
    "[data-ad-client]",
    "ins.adsbygoogle",
    '[id^="google_ads_"]',
    '[id^="div-gpt-ad"]',
    ".ad-banner",
    ".ad-overlay",
    ".popup-ad",
    ".popunder",
    ".ad-container",
    ".ad-interstitial",
    ".popunder-overlay",
    "[data-popunder-url]",
    "[data-ad-placement]",
    "[data-ad-wrapper]",
    "[data-advertising-id]",
    ".ad-splash",
    ".ad-modal",
    ".ad-backdrop",
    ".popunder-trigger",
    "a[rel~=sponsored]",
    "[data-popunder]",
    "[data-ad-format]",
    "[data-ad-zone]",
    "[data-advertisement]",
    "[data-ad-unit]",
    "[data-ad-banner]",
    "[data-popunder-target]",
    "[data-ad-network]",
    "[data-popup-ad]",
    'iframe[src*="doubleclick.net"]',
  ].join(",");
  const pitch =
    /ad\s*blocker\s*(?:unlimited|pro)|(?:install|download|add to (?:chrome|edge))[^.]{0,115}(?:unlock|continue (?:watching|playing)|play (?:this |the )?video|watch (?:this |the )?video)|(?:allow|enable) notifications to (?:play|watch|continue|unlock)|(?:install|download|update) (?:your |a |the )?(?:vpn|codec|browser extension|video player|flash player|hd player)\b|(?:click|tap|press) ["'“]?allow["'”]? to (?:continue|watch|play|verify)/i;
  const deceptivePrompt =
    /(?:update|install|download|add)\b.{0,65}\b(?:extension|media player|video codec|vpn|ad ?blocker|security plugin)\b.{0,55}\b(?:required|continue|unlock|watch|play|now)\b|(?:allow|enable)\b.{0,28}\b(?:push|notifications?)\b.{0,40}\b(?:access|proceed|verify|resume|continue|watch)\b|(?:click|tap|press)\s+["“']?(?:ok|allow|accept)["”']?\s+to\s+(?:unlock|prove|confirm you|resume playback)/i;
  function isPitch(text) {
    const normalized = text
      .normalize("NFKC")
      .replace(/[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, "")
      .replace(/\s+/g, " ");
    return pitch.test(normalized) || deceptivePrompt.test(normalized);
  }
  const media =
    'video,audio,[role="region"],iframe:not([src*="doubleclick.net"])';
  const outbound = "a[href],area[href],[data-href],[data-redirect]";
  const observeRoot = (root) =>
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [
        "id",
        "class",
        "role",
        "data-ad-slot",
        "data-ad-client",
        "data-ad-unit",
        "data-ad-banner",
        "data-popunder",
        "data-ad-format",
        "data-ad-zone",
        "data-advertisement",
        "data-popunder-url",
        "data-ad-placement",
        "data-ad-wrapper",
        "data-advertising-id",
        "data-popunder-target",
        "data-ad-network",
        "data-popup-ad",
        "data-href",
        "data-redirect",
        "aria-label",
        "open",
        "rel",
        "href",
        "src",
        "target",
      ],
    });
  function removePitch(node) {
    let el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || el.closest("script,style,textarea,template")) return;
    // A prompt can be assembled from several spans in separate updates.
    for (let i = 0; i < 4 && el; i++) {
      if (
        el === document.body ||
        el === document.documentElement ||
        el.matches("video,audio")
      )
        return;
      if (
        isPitch(
          (el.getAttribute("aria-label") || "") +
            " " +
            (el.textContent || "").slice(0, 800),
        )
      )
        break;
      if (i === 3 || el.querySelector(media)) return;
      el = el.parentElement;
    }
    let layer;
    while (el && el !== document.body && el !== document.documentElement) {
      if (
        el.matches("video,audio") ||
        el.querySelector(media) ||
        el.shadowRoot?.querySelector(media)
      )
        break;
      if (
        el.matches("[role=dialog],dialog,[role=alertdialog]") ||
        ["fixed", "absolute"].includes(getComputedStyle(el).position)
      )
        layer = el;
      el = el.parentElement || el.getRootNode().host;
    }
    if (layer) {
      layer.remove();
      // These pitches sometimes blur the playing video separately.
      for (const video of document.querySelectorAll("video")) {
        for (let parent = video; parent; parent = parent.parentElement) {
          if (getComputedStyle(parent).filter.includes("blur("))
            parent.style.setProperty("filter", "none", "important");
        }
      }
    }
  }
  // A large outbound click target is distinct from a real player control.
  // Check geometry only for links, including icon-only and delayed targets.
  function coversPlayer(el) {
    if (!el.isConnected || !el.matches(outbound) || !innerWidth || !innerHeight)
      return false;
    const value =
      el.getAttribute("data-redirect") ||
      el.getAttribute("data-href") ||
      el.getAttribute("href");
    if (!value || value.startsWith("#")) return false;
    let url;
    try {
      url = new URL(value, location.href);
    } catch {
      return false;
    }
    if (
      !["https:", "http:"].includes(url.protocol) ||
      url.origin === location.origin ||
      el.querySelector(media) ||
      el.shadowRoot?.querySelector(media)
    )
      return false;
    const box = el.getBoundingClientRect();
    const width = Math.max(
      0,
      Math.min(box.right, innerWidth) - Math.max(0, box.left),
    );
    const height = Math.max(
      0,
      Math.min(box.bottom, innerHeight) - Math.max(0, box.top),
    );
    if (width * height < innerWidth * innerHeight * 0.5) return false;
    for (
      let node = el;
      node && node !== document.body;
      node = node.parentElement
    ) {
      const style = getComputedStyle(node);
      if (style.pointerEvents === "none") return false;
      if (
        ["fixed", "absolute"].includes(style.position) ||
        Number(style.opacity) < 0.1
      )
        return true;
    }
    return false;
  }
  function removeAd(el) {
    if (coversPlayer(el)) {
      el.remove();
      return true;
    }
    if (
      el.matches(ads) &&
      !el.matches("html, body, video, audio") &&
      !el.shadowRoot?.querySelector(media) &&
      !el.querySelector(media)
    ) {
      el.remove();
      return true;
    }
    return false;
  }

  // A document can load normally yet render only a terminal provider error.
  // Report stable, visible errors. Never forward the provider's page text.
  const unavailable = sport
    ? /channel unavailable|stream (?:is )?(?:unavailable|offline)|failed to load(?: (?:stream|video)|\s*(?:$|silakan coba))|no (?:working|available) (?:channels|streams)|sandbox iframe not allowed/i
    : /this media is unavailable|we couldn[’']t find a playable source|this movie or episode is not available|this player cannot be loaded inside a restricted|sandboxing is not allowed/i;
  let errorTimer,
    reported = false;
  function checkError(text) {
    if (
      !supported ||
      reported ||
      errorTimer ||
      active ||
      !unavailable.test(text)
    )
      return;
    errorTimer = setTimeout(() => {
      errorTimer = null;
      if (
        active ||
        !document.body ||
        !unavailable.test(document.body.innerText.slice(0, 2500))
      )
        return;
      reported = true;
      window.top.postMessage({ type: "wee:state", failed: true }, appOrigin);
    }, 1800);
  }
  function inspect(node) {
    if (node.nodeType === 3) {
      if (node.parentElement?.closest("script,style,textarea,template")) return;
      checkError(node.data.slice(0, 500));
      if (node.data.trim()) removePitch(node);
      return;
    }
    if (
      !(node instanceof Element) ||
      node.matches("script,style,template") ||
      removeAd(node)
    )
      return;
    for (const ad of node.querySelectorAll(ads + "," + outbound)) removeAd(ad);
    if (
      node.matches("[role=dialog],[role=alertdialog],dialog") &&
      node.hasAttribute("aria-label")
    )
      removePitch(node);
    if (node.shadowRoot) observeRoot(node.shadowRoot);
    if (!node.childNodes.length) return;
    const text = (node.textContent || "").slice(0, 3000);
    checkError(text);
    if (text.length < 800 && text.trim() && !node.querySelector(media)) {
      removePitch(node);
    }
    if (node.isConnected && isPitch(text)) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const matches = [];
      while (walker.nextNode() && matches.length < 16)
        if (
          /install|download|blocker|notification|unlock|allow|update|click|extension|accept/i.test(
            walker.currentNode.data,
          )
        )
          matches.push(walker.currentNode);
      for (const match of matches) removePitch(match);
    }
  }
  const observer = new MutationObserver((changes) => {
    const seen = new Set();
    for (const c of changes) {
      if (c.type === "attributes") {
        if (!c.target.isConnected || seen.has(c.target)) continue;
        seen.add(c.target);
        if (
          !removeAd(c.target) &&
          c.target.matches("[role=dialog],[role=alertdialog],dialog")
        )
          removePitch(c.target);
      } else if (c.type === "characterData") inspect(c.target);
      else for (const node of c.addedNodes) if (node.isConnected) inspect(node);
    }
  });
  observeRoot(document);
  // During document_start an iframe can have zero dimensions until layout.
  // Recheck outbound links once the player is sized, including on rotation.
  let resizeJob;
  function recheckLinks() {
    clearTimeout(resizeJob);
    resizeJob = setTimeout(() => {
      for (const link of document.querySelectorAll(outbound)) removeAd(link);
    }, 80);
  }
  window.addEventListener("load", recheckLinks, { once: true });
  window.addEventListener("resize", recheckLinks, { passive: true });
  if (document.readyState === "complete") recheckLinks();
  const attach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = attach.call(this, init);
    observeRoot(root);
    return root;
  };
  function prevent(event) {
    const trap = event
      .composedPath()
      .find((el) => el instanceof Element && coversPlayer(el));
    if (trap) {
      event.preventDefault();
      event.stopImmediatePropagation();
      trap.remove();
      return;
    }
    if (event.type === "pointerdown") return;
    const link = event
      .composedPath()
      .find(
        (el) =>
          el instanceof HTMLAnchorElement || el instanceof HTMLAreaElement,
      );
    if (
      event.type === "submit" ||
      (link &&
        ((link.target && link.target !== "_self") ||
          link.hasAttribute("download") ||
          link.origin !== location.origin))
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }
  for (const name of ["pointerdown", "click", "auxclick", "submit"])
    window.addEventListener(name, prevent, true);
})();
