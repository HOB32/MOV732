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
  let expectedSeconds = 0, releaseYear, seriesTitle = "", recheck;
  // Ask the owner for a reference while this frame loads the player document.
  // Only the parent, for this exact title and episode, can supply it.
  const identity = new Promise(resolve => {
    if (params.get("check") !== "1") return resolve();
    const timeout = setTimeout(resolve, 2500);
    window.addEventListener("message", event => {
      const data = event.data;
      if (event.source !== parent || event.origin !== location.origin ||
          data?.type !== "wee:identity" || data.path !== path ||
          !Number.isInteger(data.seconds) || data.seconds < 0 || data.seconds >= 86400) return;
      clearTimeout(timeout);
      expectedSeconds = data.seconds;
      releaseYear = data.year;
      if (series && typeof data.seriesTitle === "string") seriesTitle = data.seriesTitle.slice(0, 250);
      resolve();
      recheck?.();
    });
    notify({type:"wee:tv-check",path});
  });
  // Both error panels also exist on healthy pages. Their messages are
  // placeholders until the provider removes the hidden state.
  function visibleError(root) {
    return [...root.querySelectorAll("#app-error,#ap-overlay-error")].some(box => {
      if (box.closest('[hidden],.hidden,[aria-hidden="true"]') ||
          box.style.display === "none" || box.style.visibility === "hidden") return false;
      const text = (box.querySelector("#app-error-msg,#ap-error-message") || box).textContent;
      return /not available|unavailable|no (?:playable |available |working )?(?:sources?|streams?|servers?|video)|couldn[’']t find a playable source/i.test(text.slice(0,480));
    });
  }
  function failed(reason = "blocked") {
    if (stopped) return;
    stopped = true;
    notify({ type: "wee:tv-error", path, reason });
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
    let preview;
    return {
      offer,
      thumbnail(frame,x,bottom){
        preview?.remove();
        preview=null;
        if(!visible||!frame||!Number.isFinite(x)||!Number.isFinite(bottom))return;
        Object.assign(frame.style,{position:"fixed",pointerEvents:"none",width:"144px",height:"81px",borderRadius:"8px",
          left:Math.max(0,Math.min(innerWidth-144,x-72))+"px",bottom:Math.max(0,Math.min(innerHeight-81,bottom))+"px"});
        view.append(frame);
        preview=frame;
      },
      pickerFocused: () => !!action && view.activeElement === action,
      useNativeControls(enabled) {
        nativeControls = enabled;
        keepMedia();
      },
      display(show) {
        visible = show;
        if(!visible)preview?.remove();
        if (!visible) action?.remove();
        keepMedia();
      },
    };
  }

  // These are menu choices in one supported player, not more iframe origins.
  // Never pass markup, provider names or stream URLs over the message channel.
  const families = ["Crown", "Express", "Swift"];
  function parseHeight(label) {
    label=String(label).trim().replace(/\s+/g," ");
    if (/^Auto$/i.test(label)) return 0;
    if (/^2K$/i.test(label)) return "2k";
    if (/^(?:QHD|WQHD|Quad HD|2K QHD)$/i.test(label)) return 1440;
    if (/^(4K|UHD|4K UHD)$/i.test(label)) return 2160;
    if (/^(Full HD|FHD)$/i.test(label)) return 1080;
    const size=/^\d{3,5}\s*[x×]\s*(\d{3,4})(?:p)?(?:\s+(?:QHD|2K|4K|UHD))?$/i.exec(label);
    if(size&&+size[1]>=100&&+size[1]<=8640)return +size[1];
    const match =
      /^(?:(?:2K|4K|QHD|UHD|FHD)\s+)?([1-8]\d{2,3})p?(?:\s*[·\-]?\s*\(?(?:SD|HD|FHD|UHD|2K|4K|QHD|WQHD|Full HD)\)?)?$/i.exec(label);
    if (match && Number(match[1]) <= 8640) return Number(match[1]);
  }
  // "2K" alone is a source label. Don't claim a pixel height until decoding.
  const order = n => n==="2k"?1439:n;
  function levelHeight(level){
    return parseHeight(level.height)||parseHeight(level.attrs?.RESOLUTION)||parseHeight(level.name);
  }
  // A server can list multiple encodes of the same quality and language.
  // Assign duplicate keys before filtering so a rebuild can't recycle a bad
  // key for the next copy. The sandbox exists for one film or episode only.
  const rejectedCopies = new Set();
  const copySlots = new WeakMap();
  const trackKey = ({ id, audio, key }) => [id, audio, key].join(":");
  // Some episodes have only this alternate. Require the exact series name,
  // season and episode before considering it, and a matching runtime below.
  function matchesEpisode() {
    if (!seriesTitle || !expectedSeconds) return false;
    const label = document.getElementById("ap-video-title")?.textContent?.slice(0, 400) || "";
    const tag = /\bS(?:eason)?\s*(\d{1,5})\s*[·.:–-]?\s*E(?:p(?:isode)?)?\s*(\d{1,5})\b/i.exec(label);
    if (!tag || +tag[1] !== +season || +tag[2] !== +episode) return false;
    const clean = value => value.trim().replace(/\s+/g, " ").toLowerCase();
    return clean(label.slice(0, tag.index)) === clean(seriesTitle);
  }
  function sourceMenu(menu) {
    const sources = new Map();
    const checkSeries = series && !matchesEpisode();
    let selected;
    for (const button of menu.querySelectorAll(
      ":scope > button.ap-menu-option",
    )) {
      if (button.disabled || button.getAttribute("aria-disabled") === "true")
        continue;
      const label = button.textContent.trim().replace(/\s+/g, " ");
      const match =
        /^(?:👑 |🌟 |✨ )?(Crown|Express|Swift) (Original Audio|English|Hindi|Tamil|Telugu|Malayalam|Kannada) (.+)$/.exec(
          label,
        );
      if (!match || (checkSeries && match[1] === "Express")) continue;
      const id = families.indexOf(match[1]);
      const audio = match[2] === "Original Audio" ? "Original" : match[2];
      const quality = parseHeight(match[3]);
      if (quality === undefined) continue;
      const item = { id, audio, button, quality };
      let family = sources.get(id);
      if (!family) sources.set(id, (family = new Map()));
      // Equal labels can point at different encodes. Keep their routes separate
      // even when the provider replaces the buttons on each switch.
      let variants = family.get(audio);
      if (!variants) family.set(audio, (variants = new Map()));
      const prior = copySlots.get(button);
      item.key = prior?.id === id && prior.audio === audio && prior.quality === quality
        ? prior.key : quality;
      for(let n=2;variants.has(item.key);n++)item.key=quality+"#"+n;
      copySlots.set(button, item);
      variants.set(item.key,item);
      if (button.classList.contains("active")) selected = item;
    }
    for (const family of sources.values()) {
      for (const variants of family.values()) {
        for (const [key, item] of variants) {
          // Retain the last entry as a placeholder while the parent switches
          // servers. validate() never lets a rejected file reach the screen.
          if (variants.size > 1 && rejectedCopies.has(trackKey(item))) variants.delete(key);
        }
      }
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
      lastMenu = "", upgrade;
    // Keep the routing key separate from the actual heights. A single Auto
    // button can have many HLS levels, even alongside separate video files.
    const measured = new Map();
    const staleOptions = new WeakSet();
    function available(variants) {
      const routes = new Map();
      let adaptive = [...variants.values()].find(item => item.quality === 0)?.key;
      for (const [key, item] of variants) {
        const known = measured.get(trackKey(item));
        if (known?.auto && adaptive === undefined) adaptive = key;
        for (const h of known?.levels || [item.quality]) {
          if (order(h) > 0 && (!routes.has(h) || key === adaptive || item.button.classList.contains("active"))) routes.set(h, key);
        }
      }
      const levels = [...routes.keys()].sort((a, b) => order(b) - order(a));
      return { levels, adaptive, routes };
    }
    function target(variants) {
      const { levels, adaptive, routes } = available(variants);
      const goal = requested === "best" ? levels[0] : requested;
      if (routes.has(goal)) return routes.get(goal);
      if (adaptive !== undefined) return adaptive;
      return routes.get(levels.find((n) => n <= 1080) || levels.at(-1))??variants.keys().next().value;
    }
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
            if(this.levels?.length)queueMicrotask(()=>{if(engine===this)updateQuality()});
          });
          this.on(events.MANIFEST_PARSED, () => {
            if (engine === this) updateQuality(true);
          });
          this.on(events.LEVEL_SWITCHED, () => {
            if (engine === this) updateQuality();
          });
          if(events.LEVELS_UPDATED)this.on(events.LEVELS_UPDATED,()=>{
            if(engine===this)updateQuality();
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
        const height = parseHeight(
          button.textContent.trim().replace(/\s+/g, " "),
        );
        if (
          staleOptions.has(button) ||
          height === undefined ||
          button.disabled ||
          button.getAttribute("aria-disabled") === "true"
        )
          continue;
        choices.set(height, button);
        if (button.classList.contains("active")) active = height;
      }
      return { choices, active };
    }
    function choose(id, audio, qualityChange = false, restart = false) {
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
        selected.key === item.key
      )
        return;
      if (restart) {
        restore = 0;
        keepPaused = false;
      } else if (!switching && !restore) {
        restore = video.currentTime || 0;
        keepPaused =
          qualityChange &&
          video.paused &&
          video.readyState >= 2 &&
          !video.ended;
      }
      const goal=requested==="best"?available(variants).levels[0]:requested;
      if(qualityChange&&selected?.id===id&&selected.audio===item.audio&&
         video.videoHeight>0&&order(goal)>video.videoHeight){
        upgrade={key:trackKey(item),before:video.videoHeight};
      }else upgrade=null;
      switching = item;
      lastMenu = "";
      for (const button of renditions().choices.values())
        staleOptions.add(button);
      if (qualityChange) notify({ type: "wee:tv-changing" });
      display(false);
      item.button.click();
    }
    function updateQuality(apply = false) {
      if (switching || stopped) return;
      const { sources, selected } = sourceMenu(menu);
      if (!selected || rejectedCopies.has(trackKey(selected))) return;
      const variants = sources.get(selected.id).get(selected.audio);
      const height = video.videoHeight;
      const { choices, active } = renditions();
      const hlsLevels = (engine?.levels || []).map(levelHeight).filter(Boolean);
      // A provider can switch files via the quality menu while HLS reports
      // only one level for the file being decoded.
      const levels=[...new Set([...hlsLevels,...choices.keys()].filter(Boolean))]
        .sort((a,b)=>order(b)-order(a));
      const viaMenu=choices.size>1 && (hlsLevels.length<2 ||
        (choices.has(requested)&&!hlsLevels.includes(requested)) ||
        (requested==="best"&&choices.has(levels[0])&&!hlsLevels.includes(levels[0])));
      const adaptive =
        levels.length > 1 && (hlsLevels.length > 1 || choices.has(0));
      if (levels.length > 1 || (video.readyState >= 2 && height >= 100)) {
        measured.set(trackKey(selected), {
          levels: levels.length > 1 ? levels : [height],
          auto: adaptive,
        });
      }
      const menuState = available(variants);
      if(upgrade?.key===trackKey(selected)&&video.readyState>=2&&height>=100){
        const prior=upgrade.before;
        upgrade=null;
        if(!adaptive&&height<prior&&menuState.routes.has(prior)){
          requested=prior;
          notify({type:"wee:media",restoredQuality:prior});
          return choose(selected.id,selected.audio,true);
        }
      }
      const key = JSON.stringify([
        trackKey(selected),
        hlsLevels, [...choices.keys()],
        levels,
      ]);
      const desired = requested === "best" ? menuState.levels[0] : requested;
      if (apply || lastMenu !== key) {
        lastMenu = key;
        // Restrict a file switch to a new request or the first menu. A resize
        // that corrects a bad file label must not start a second switch.
        if (
          variants.size > 1 &&
          (apply || requested === "auto") &&
          selected.key !== target(variants) &&
          !(requested==="auto" && selected.quality===variants.get(target(variants))?.quality)
        )
          return choose(selected.id, selected.audio, true);
        if (hlsLevels.length && !viaMenu) {
          const index = engine.levels.findIndex(
            (level) => levelHeight(level) === desired,
          );
          if (index !== engine.manualLevel) {
            engine.capLevelToPlayerSize = index < 0;
            // An immediate currentLevel assignment discards buffered audio.
            // Keep the playing fragment and change on the next boundary.
            if ("nextLevel" in engine) engine.nextLevel = index;
            else engine.currentLevel = index;
          }
        } else if (choices.size > 1) {
          const level = choices.has(desired)
            ? desired
            : choices.has(0)
              ? 0
              : levels[0];
          if (level !== active && choices.has(level))
            choices.get(level).click();
        }
      }
      let picked = height || selected.quality;
      if (hlsLevels.length && adaptive && !viaMenu)
        picked = engine.autoLevelEnabled
          ? 0
          : levelHeight(engine.levels[engine.manualLevel]||{}) || 0;
      else if (viaMenu)
        picked = renditions().active;
      else if (selected.quality === 0 && requested === "auto") picked = 0;
      const mixed = variants.size > 1 && menuState.adaptive !== undefined;
      notify({
        type: "wee:media",
        sourceId: selected.id,
        levels: menuState.levels,
        auto: adaptive || mixed,
        mixed,
        selected: picked,
        height,
      });
    }
    function setQuality(value) {
      if (
        value !== "auto" &&
        value !== "2k" &&
        value !== "best" &&
        !(Number.isInteger(value) && value >= 100 && value <= 8640)
      )
        return;
      requested = value;
      updateQuality(true);
    }
    let panel;
    const watchPanel=new MutationObserver(changes=>{
      for(const c of changes)if(c.target.matches?.("button.ap-menu-option"))staleOptions.delete(c.target);
      updateQuality();
    });
    function findPanel(){
      const next=document.querySelector("#ap-quality-options");
      if(next===panel)return;
      watchPanel.disconnect();
      panel=next;
      if(panel)watchPanel.observe(panel, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["class", "disabled", "aria-disabled"],
      });
      updateQuality();
    }
    findPanel();
    new MutationObserver(()=>{if(!panel?.isConnected)findPanel()}).observe(document.body,{subtree:true,childList:true});
    video.addEventListener("resize", () => updateQuality());
    let lastChoice, onReady, announced = false, checkEmpty, checkSelection;
    function ready() {
      if (announced || !onReady || !video.slot || stopped || switching) return;
      announced = true;
      onReady();
    }
    // A menu update and a media event may arrive in either order.
    // Wait for a valid selection and usable video before telling the parent.
    video.addEventListener("emptied", () => { announced = false; });
    function missing() {
      if (stopped || (video.slot && video.readyState >= 3 && !video.error)) return false;
      if (visibleError(document)) return true;
      const buttons = [...menu.querySelectorAll(":scope > button.ap-menu-option")];
      return buttons.length > 0 && buttons.every(b => b.disabled ||
        b.getAttribute("aria-disabled") === "true" || /\b(offline|unavailable)\b/i.test(b.textContent));
    }
    function checkAvailability() {
      clearTimeout(checkEmpty);
      if (!missing()) return;
      // Re-check after rapid menu rebuilds. An empty loading menu and the
      // permanently hidden template messages are not evidence of failure.
      checkEmpty = setTimeout(() => {
        if (!missing()) return;
        const { sources, selected } = sourceMenu(menu);
        const item = switching || selected;
        if (!item || !sources.size) return failed("empty");
        reject(item, sources, "wee:tv-unavailable");
      }, 120);
    }
    const errors = new MutationObserver(checkAvailability);
    for (const box of document.querySelectorAll("#app-error,#ap-overlay-error")) {
      errors.observe(box, { attributes:true, attributeFilter:["class","hidden","aria-hidden","style"],
        childList:true, characterData:true, subtree:true });
    }
    function reject(item, sources, type, reason) {
      const key = trackKey(item);
      display(false);
      video.pause();
      if (rejectedCopies.has(key)) return;
      rejectedCopies.add(key);
      const variants = new Map(sources.get(item.id)?.get(item.audio));
      for (const [slot, candidate] of variants)
        if (rejectedCopies.has(trackKey(candidate))) variants.delete(slot);
      const next = variants.size ? variants.get(target(variants)) : null;
      // On a connection error, try a duplicate or lower rendition, never
      // force a higher bitrate. A wrong title can be fixed at any quality.
      const more = !!next && (type === "wee:tv-mismatch" || order(next.quality) <= order(item.quality));
      notify({ type, path, id:item.id, more, reason });
    }
    function unavailable() {
      const { sources, selected } = sourceMenu(menu);
      const item = switching || selected || lastChoice;
      const reason = video.error?.code === 2 ? "network" : "unavailable";
      if (item) reject(item, sources, "wee:tv-unavailable", reason);
      else if (missing()) failed("empty");
      else notify({ type: "wee:tv-unavailable", path, reason });
    }
    function validate(selected, sources) {
      if (stopped || switching || !selected || video.readyState < 1) return false;
      const label = document.getElementById("ap-video-title")?.textContent || "";
      const copy = trackKey(selected);
      const verifiedLength = !series || selected.id !== 1 || (
        Number.isFinite(video.duration) && video.duration > 0 &&
        Math.abs(expectedSeconds - video.duration) <= Math.max(60, expectedSeconds * 0.05)
      );
      if (verifiedLength && !rejectedCopies.has(copy) &&
          !playerPlus.wrongMedia(path,{title:label},{year:releaseYear}) &&
          !playerPlus.wrongLength(expectedSeconds,video.duration)) return true;
      reject(selected, sources, "wee:tv-mismatch");
      return false;
    }
    function update() {
      if (stopped) return;
      clearTimeout(checkSelection);
      const { sources, selected } = sourceMenu(menu);
      if (!selected) {
        display(false);
        const active = menu.querySelector(".active");
        const item = switching || lastChoice;
        // Providers can disable the active button before the video error
        // arrives. Treat those two signals as one failure of the same copy.
        if (active && item && active === item.button &&
            (active.disabled || active.getAttribute("aria-disabled") === "true" ||
             /\b(offline|unavailable)\b/i.test(active.textContent)))
          reject(item, sources, "wee:tv-unavailable");
        else if (active && !switching && sources.size === 0 &&
                 (active.disabled || active.getAttribute("aria-disabled") === "true" ||
                  /\b(offline|unavailable)\b/i.test(active.textContent))) checkAvailability();
        else if (!switching && !lastChoice &&
                 ((!active && sources.size) ||
                  (active && series && /^(?:🌟\s+)?Express\s/.test(active.textContent.trim())))) {
          // Some menus arrive without a selection or before an episode label.
          // Let the provider finish, then pick an eligible source once.
          if (active) video.pause();
          checkSelection = setTimeout(() => {
            if (stopped || switching || lastChoice) return;
            const menuState = sourceMenu(menu);
            if (menuState.selected) return update();
            const first = menuState.sources.keys().next().value;
            if (first === undefined) return failed("no-match");
            choose(first, "Original");
          }, active ? 250 : 600);
        } else if (active && !switching) failed();
        return;
      }
      if (
        switching &&
        (selected.id !== switching.id ||
          selected.audio !== switching.audio ||
          selected.key !== switching.key)
      )
        return;
      lastChoice = selected;
      const list = families.flatMap((_, id) => {
        const family = sources.get(id);
        if (!family) return [];
        const variants =
          family.get(selected.audio) ||
          family.get("English") ||
          family.get("Original") ||
          family.values().next().value;
        const track = variants.values().next().value;
        const known = measured.get(trackKey(track));
        const { levels, adaptive } = available(variants);
        return [
          {
            id,
            audio: [...family.keys()],
            track: track.audio,
            levels: levels.slice(0, 32),
            auto: adaptive !== undefined && (!known || levels.length > 1),
            max: levels.find(Number.isInteger) || 0,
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
      if (!switching && validate(selected, sources) && video.readyState >= 2) {
        display(true);
        updateQuality();
        if (video.readyState >= 3) ready();
      }
    }
    recheck = update;
    // A new rendition can change duration without recreating the video element.
    video.addEventListener("durationchange", () => {
      if (video.readyState >= 2 && !switching) update();
    });
    video.addEventListener("playing", () => {
      if (!switching) update();
    });
    const observer = new MutationObserver(() => {
      update();
      checkAvailability();
    });
    observer.observe(menu, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "disabled", "aria-disabled"],
    });
    video.addEventListener("loadedmetadata", () => {
      announced = false;
      switching = null;
      restorePosition(true);
      update();
    });
    function restorePosition(early = false) {
      // Some sources reset their playhead after metadata has loaded.
      if (switching || !restore) return;
      const position = restore;
      if (!early) restore = 0;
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
    video.addEventListener("canplay", () => {
      update();
      ready();
    });
    window.addEventListener("message", (event) => {
      if (
        event.source !== parent ||
        event.origin !== location.origin ||
        event.data?.type !== "wee:tv-select"
      )
        return;
      const { id, audio, quality } = event.data;
      if (quality !== undefined) {
        const { selected, sources } = sourceMenu(menu);
        if (
          selected?.audio !== audio ||
          !sources.get(id)?.has(audio) ||
          !(
            quality === "auto" ||
            quality === "2k" ||
            (Number.isInteger(quality) && quality >= 100 && quality <= 8640)
          )
        )
          return notify({ type: "wee:tv-unavailable" });
        requested = quality;
        return choose(id, audio, true);
      }
      choose(id, audio, false, event.data.restart === true);
    });
    update();
    checkAvailability();
    return { setQuality, updateQuality, connectHls, allowPlay, unavailable,
      whenReady(fn) {
        onReady = fn;
        if (video.readyState >= 3) ready();
      }
    };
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
    let strip;
    video.addEventListener("timeupdate",()=>{if(strip&&video.slot)strip.sample(video)});
    function time(force = false) {
      if (!custom() || !chrome || !video.slot || stopped) return;
      const now = performance.now();
      if (!force && now - lastTime < 950) return;
      lastTime = now;
      notify({
        type: "wee:time",
        ...playerPlus.inspect(video),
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
      "GoBack",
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
          const back = ["BrowserBack","Back","Backspace","XF86Back","Esc"].includes(e.key) ||
            [4,8,27,166,461,10009].includes(e.keyCode || e.which);
          const key = back ? "GoBack" : aliases.get(e.key) || e.key;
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
      preferences,
      sound,
      fit;
    function audioState() {
      notify({
        type: "wee:media",
        volume: Math.round(video.volume * 100),
        muted: video.muted,
        locked,
        rate: video.playbackRate,
      });
    }
    function restoreSound() {
      if (!sound) return;
      if (!locked && Math.round(video.volume * 100) !== sound.volume) {
        try {
          video.volume = sound.volume / 100;
        } catch {}
        locked = Math.round(video.volume * 100) !== sound.volume;
      }
      if (video.muted !== sound.muted) video.muted = sound.muted;
    }
    function mix(data) {
      if (
        ["mix", "sound"].includes(data.command) &&
        Number.isInteger(data.volume) &&
        data.volume >= 0 &&
        data.volume <= 100 &&
        typeof data.muted === "boolean"
      ) {
        sound = { volume: data.volume, muted: data.muted };
        restoreSound();
        audioState();
      }
      if (
        ["mix", "fit"].includes(data.command) &&
        ["cover", "contain"].includes(data.fit)
      ) {
        fit = data.fit;
        video.style.setProperty("object-fit", fit, "important");
      }
      if (
        data.command === "mix" &&
        data.resync === true &&
        video.readyState >= 2 &&
        !video.ended &&
        !video.seeking
      ) {
        // Explicit recovery only. Reposition the audio and video decoders
        // together, without a frame reload or a separate audio clock.
        video.currentTime = video.currentTime;
      }
      if (["mix", "quality"].includes(data.command))
        sources.setQuality(data.quality);
    }
    video.addEventListener("volumechange", audioState);
    video.addEventListener("ratechange", audioState);
    const report = (extra = {}) => {
      if (!video.slot) return;
      notify({
        type: "wee:state",
        ...playerPlus.inspect(video),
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
      sources.unavailable();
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
    sources.whenReady(() => {
      notify({ type: "wee:tv-ready", path });
      report();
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
      if ([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].includes(data.rate)) {
        if ("preservesPitch" in video) video.preservesPitch = true;
        if (video.defaultPlaybackRate !== data.rate)
          video.defaultPlaybackRate = data.rate;
        if (video.playbackRate !== data.rate) video.playbackRate = data.rate;
      }
      const tracks = Array.from(video.textTracks).filter((t) =>
        ["subtitles", "captions"].includes(t.kind),
      );
      const match = tracks.find(
        (t) => t.language && t.language.split("-")[0] === data.language,
      );
      if (match || data.language === "off")
        for (const t of tracks) t.mode = t === match ? "showing" : "disabled";
    }
    // A replacement file uses the same element. Restore the viewer's mix
    // before it starts, including providers that reset it during metadata.
    video.addEventListener("loadedmetadata", () => {
      restoreSound();
      applyPreferences();
      if (fit) video.style.setProperty("object-fit", fit, "important");
    });
    video.addEventListener("loadeddata", () => {
      restoreSound();
      applyPreferences();
    });
    video.textTracks.addEventListener("addtrack", applyPreferences);
    window.addEventListener("message", (e) => {
      if (e.source !== parent || e.origin !== location.origin) return;
      const data = e.data;
      if (data?.type !== "wee:control" && data?.type !== "wee:resume") return;
      if(data.type==="wee:control"&&data.command==="filmstrip"&&overlay){
        strip=data.enabled?playerPlus.filmstrip():null;
        return;
      }
      if(data.type==="wee:control"&&data.command==="preview"){
        projection.thumbnail(custom()&&chrome&&data.visible&&Number.isFinite(data.at)?strip?.at(data.at):null,data.x,data.bottom);
        return;
      }
      if (data.type==="wee:control" && data.command==="effects") {
        playerPlus.apply(video,data).then(effect=>report({effect}));
        return;
      }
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
      } else if (data.command === "pause" || (data.command === "pauseHidden" &&
          !document.pictureInPictureElement && video.webkitPresentationMode !== "picture-in-picture")) {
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
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    const destination = new URL(response.url);
    if (destination.origin !== host) return failed();
    if ([204,404,410].includes(response.status)) return failed("empty");
    if (!response.ok) return failed(response.status >= 500 || response.status === 408 ? "network" : "blocked");
    if (!response.headers.get("content-type")?.includes("text/html")) return failed();
    if (destination.pathname.replace(/\/$/, "") !== "/embed/" + path) {
      if (/^\/embed\/(?:movie|tv)\//.test(destination.pathname))
        return notify({ type:"wee:tv-wrong-path", path });
      return failed();
    }
    const template = document.createElement("template");
    template.innerHTML = await response.text();
    const tree = template.content;
    if (visibleError(tree)) return failed("empty");
    if (
      !tree.querySelector('script[src="/js/main.js"]') ||
      tree.querySelectorAll("video").length !== 1 ||
      !tree.querySelector("#ap-server-options")
    )
      return failed();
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
    await Promise.all([identity, script("https://cdn.jsdelivr.net/npm/hls.js@1.5.17/dist/hls.min.js")]);
    sources.connectHls();
    if (!stopped) await script(host + "/js/main.js", true);
  } catch {
    failed("network");
  }
})();
