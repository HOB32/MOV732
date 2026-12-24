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
      /^https:\/\/([a-z0-9-]+\.)*(vidzee\.site|vidnest\.pro)$/.test(o),
    )
  )
    return;

  // Only relay play state. No title, URL, account or media data crosses frames.
  let active;
  for (const type of [
    "playing",
    "pause",
    "waiting",
    "seeking",
    "ended",
    "error",
    "emptied",
  ]) {
    document.addEventListener(
      type,
      (event) => {
        const video = event.target;
        if (!(video instanceof HTMLVideoElement)) return;
        const playing = type === "playing";
        if (playing && video.duration > 60) active = video;
        if (active !== video) return;
        window.weePlayed?.(playing);
        if (location.hostname === "vidnest.pro")
          window.top.postMessage(
            { type: "wee:state", playing },
            chain[chain.length - 1],
          );
        if (!playing) active = null;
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
    'iframe[src*="doubleclick.net"]',
  ].join(",");
  const pitch =
    /ad\s*blocker\s*(?:unlimited|pro)|(?:please\s+)?install[\s\S]{0,100}(?:unlock|continue watching|play (?:this |the )?video)/i;
  const observeRoot = (root) =>
    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["id", "data-ad-slot", "data-ad-client"],
    });
  function removePitch(node) {
    let el = node.nodeType === 3 ? node.parentElement : node;
    if (!el || !pitch.test((el.textContent || "").trim().slice(0, 700))) return;
    let layer;
    while (el && el !== document.body && el !== document.documentElement) {
      if (
        el.matches("video,audio") ||
        el.querySelector('video,audio,[role="region"],iframe')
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
  function inspect(node) {
    if (node.nodeType === 3) {
      removePitch(node);
      return;
    }
    if (!(node instanceof Element)) return;
    if (node.matches(ads)) {
      node.remove();
      return;
    }
    for (const ad of node.querySelectorAll(ads)) ad.remove();
    if (node.shadowRoot) observeRoot(node.shadowRoot);
    if (node.matches("script,style,template")) return;
    if (pitch.test((node.textContent || "").slice(0, 2000))) {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const matches = [];
      while (walker.nextNode())
        if (
          !walker.currentNode.parentElement?.closest("script,style") &&
          pitch.test(walker.currentNode.data)
        )
          matches.push(walker.currentNode);
      for (const match of matches) removePitch(match);
      removePitch(node);
    }
  }
  const observer = new MutationObserver((changes) => {
    for (const c of changes) {
      if (c.type !== "childList") inspect(c.target);
      else for (const node of c.addedNodes) inspect(node);
    }
  });
  observeRoot(document);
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
