// Runs before scripts in each third-party document, including nested frames.
(function guard() {
  if (window === window.top) return;
  const chain = location.ancestorOrigins;
  if (
    !chain?.length ||
    !/^(https:\/\/hob32\.github\.io|http:\/\/(localhost|127\.0\.0\.1):\d+)$/.test(
      chain[chain.length - 1],
    )
  )
    return;
  if (
    ![location.origin, ...chain].some((o) =>
      /^https:\/\/(player\.vidzee\.wtf|vaplayer\.ru|multiembed\.mov|streamingnow\.mov|videasy\.xyz|([a-z0-9-]+\.)*vidnest\.pro)$/.test(
        o,
      ),
    )
  )
    return;

  // Only exchange playback timing with the app that owns this frame.
  // Never send media URLs, account identifiers or title data.
  let active,
    lastReport = 0;
  const appOrigin = chain[chain.length - 1];
  const supported = [
    "vidnest.pro",
    "player.vidzee.wtf",
    "vaplayer.ru",
    "multiembed.mov",
    "streamingnow.mov",
    "videasy.xyz",
  ].includes(location.hostname);
  function sendState(video, playing, ended = false) {
    if (!supported) return;
    window.top.postMessage(
      {
        type: "wee:state",
        playing,
        ended,
        currentTime: video.currentTime,
        duration: video.duration,
      },
      appOrigin,
    );
  }
  window.addEventListener("message", (event) => {
    if (
      !supported ||
      !active ||
      event.source !== window.top ||
      event.origin !== appOrigin ||
      event.data?.type !== "wee:resume"
    )
      return;
    const offset = event.data.position;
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
          Number.isFinite(video.duration) &&
          video.duration > 60
        )
          active = video;
        if (active !== video) return;
        if (type === "timeupdate") {
          if (
            video.paused ||
            video.seeking ||
            performance.now() - lastReport < 12000
          )
            return;
          lastReport = performance.now();
          sendState(video, true);
          return;
        }
        const playing = type === "playing";
        window.weePlayed?.(playing);
        sendState(video, playing, type === "ended");
        if (type === "ended" || type === "error" || type === "emptied")
          active = null;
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
    'iframe[src*="doubleclick.net"]',
  ].join(",");
  const pitch =
    /ad\s*blocker\s*(?:unlimited|pro)|(?:install|download|add to (?:chrome|edge))[^.]{0,115}(?:unlock|continue (?:watching|playing)|play (?:this |the )?video|watch (?:this |the )?video)|(?:allow|enable) notifications to (?:play|watch|continue|unlock)|(?:install|download|update) (?:your |a |the )?(?:vpn|codec|browser extension|video player|flash player|hd player)\b|(?:click|tap|press) ["'“]?allow["'”]? to (?:continue|watch|play|verify)/i;
  const deceptivePrompt =
    /(?:update|install|download|add)\b.{0,65}\b(?:extension|media player|video codec|vpn|ad ?blocker|security plugin)\b.{0,55}\b(?:required|continue|unlock|watch|play|now)\b|(?:allow|enable)\b.{0,28}\b(?:push|notifications?)\b.{0,40}\b(?:access|proceed|verify|resume|continue|watch)\b|(?:click|tap|press)\s+["“']?(?:ok|allow|accept)["”']?\s+to\s+(?:unlock|prove|confirm you|resume playback)/i;
  function isPitch(text) {
    const normalized = text
      .replace(/[\u200b-\u200f\ufeff]/g, "")
      .replace(/\s+/g, " ");
    return pitch.test(normalized) || deceptivePrompt.test(normalized);
  }
  const media =
    'video,audio,[role="region"],iframe:not([src*="doubleclick.net"])';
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
      if (isPitch((el.textContent || "").slice(0, 800))) break;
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
  function removeAd(el) {
    // Only discard an external click target if it covers the player and
    // contains no visible label, media, controls or accessibility target.
    if (
      el.matches("a[href]:empty:not([aria-label],[title],[role])") &&
      el.origin !== location.origin &&
      el.isConnected
    ) {
      const style = getComputedStyle(el);
      if (
        (style.position === "absolute" || style.position === "fixed") &&
        (style.backgroundImage === "none" || Number(style.opacity) < 0.1)
      ) {
        const box = el.getBoundingClientRect();
        if (
          box.width > innerWidth * 0.75 &&
          box.height > innerHeight * 0.75 &&
          box.left < innerWidth * 0.25 &&
          box.top < innerHeight * 0.25
        ) {
          el.remove();
          return true;
        }
      }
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
  function inspect(node) {
    if (node.nodeType === 3) {
      if (node.parentElement?.closest("script,style,textarea,template")) return;
      if (node.data.trim()) removePitch(node);
      return;
    }
    if (
      !(node instanceof Element) ||
      node.matches("script,style,template") ||
      removeAd(node)
    )
      return;
    for (const ad of node.querySelectorAll(ads + ",a[href]:empty"))
      removeAd(ad);
    if (node.shadowRoot) observeRoot(node.shadowRoot);
    if (!node.childNodes.length) return;
    const text = (node.textContent || "").slice(0, 3000);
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
  // Recheck empty outbound links once the player is sized, including on rotation.
  let resizeJob;
  function recheckLinks() {
    clearTimeout(resizeJob);
    resizeJob = setTimeout(() => {
      for (const link of document.querySelectorAll("a[href]:empty"))
        removeAd(link);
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
  for (const name of ["click", "auxclick", "submit"])
    window.addEventListener(name, prevent, true);
})();
