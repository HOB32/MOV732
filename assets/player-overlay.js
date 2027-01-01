// Keep the original dialog and video mounted. Reparenting an iframe would
// navigate it again, losing the selected episode, audio track and playhead.
function frontDialog() {
  const pairing = document.querySelector("dialog.wrPairDialog[open]");
  if (pairing) return pairing;
  if (modal.classList.contains("tvDock")) return document.querySelector("dialog.tvDetails[open]");
  return modal.open ? modal : null;
}
function closeTVDetails() {
  const details = document.querySelector("dialog.tvDetails");
  if (details) {
    details.close();
    details.remove();
  }
}

// One fullscreen surface survives changes of episode, server and media element.
// Only the active player's validated message channel can drive its controls.
function playerOverlay(screen) {
  const cinema = screen.closest(".cinema");
  const head = cinema.querySelector(".filmhead");
  const deck = cinema.querySelector(".playerDeck");
  if (!head || !deck) return;
  const live = cinema.classList.contains("livePlayer");
  const footer = deck.querySelector(".playerFooter");
  const transport = footer.querySelector(".transport");
  const find = (selector) => screen.querySelector(selector);
  const btn = (cls, name, symbol) =>
    '<button type="button" class="' +
    cls +
    '" aria-label="' +
    name +
    '" title="' +
    name +
    '">' +
    icon(symbol, 22) +
    "</button>";
  screen.classList.add("watchScreen");
  screen.tabIndex = -1;
  screen.setAttribute("role", "region");
  screen.setAttribute("aria-label", "Player");
  screen.append(head, deck);
  const close = modal.querySelector(".close");
  if (close) head.append(close);
  const menus = [];
  function menu(selector, cls, name, symbol) {
    const panel = find(selector);
    if (!panel) return;
    const button = document.createElement("button");
    button.className = cls;
    button.title = name;
    button.setAttribute("aria-label", name);
    button.setAttribute("aria-expanded", "false");
    button.innerHTML = icon(symbol, 21) + "<span>" + name + "</span>";
    head.insertBefore(button, head.querySelector(".theatreToggle,.close"));
    const item = { button, panel };
    menus.push(item);
    button.onclick = () => {
      const open = !panel.classList.contains("sheetOpen");
      closeMenus();
      if (open) {
        panel.classList.add("sheetOpen");
        button.setAttribute("aria-expanded", "true");
        if (button.matches(":focus-visible"))
          panel
            .querySelector(
              "[aria-pressed=true],button:enabled,select:enabled,input:enabled",
            )
            ?.focus({ preventScroll: true });
      }
      wake();
    };
  }
  menu(".serverLine", "screenSources", "Servers", "layers");
  menu(".episodeControls", "screenEpisodes", "Episodes", "preview");
  const warning = find(".serverWarning");
  if (warning) find(".serverLine").append(warning);
  const timeline = document.createElement("div");
  timeline.className = "screenTimeline";
  timeline.innerHTML =
    '<span class="elapsed"></span><input type="range" class="screenSeek" aria-label="Seek" min="0" max="0" step="1" value="0"><span class="duration"></span>';
  footer.before(timeline);
  const seek = find(".screenSeek"),
    elapsed = find(".elapsed"),
    length = find(".duration");
  const actions = document.createElement("div");
  actions.className = "screenActions";
  actions.innerHTML =
    btn("screenPlay", "Play", "play") +
    (live
      ? '<span class="liveMark">LIVE</span>'
      : [-10, 10]
          .map(
            (n) =>
              '<button type="button" class="screenJump" data-skip="' +
              n +
              '" title="' +
              (n < 0 ? "Back" : "Forward") +
              ' 10 seconds" aria-label="' +
              (n < 0 ? "Back" : "Forward") +
              ' 10 seconds">' +
              icon("retry", 24) +
              "<span>10</span></button>",
          )
          .join(""));
  footer.prepend(actions);
  footer.insertAdjacentHTML(
    "beforeend",
    btn("screenFullscreen fullPlayer", "Enter fullscreen", "expand"),
  );
  const full = find(".screenFullscreen"),
    play = find(".screenPlay");
  const tv = television() && !window.weeProtected;
  let dockButton, dockBar, dockPlay;
  const docked = () => modal.classList.contains("tvDock");
  if (tv) {
    const anchor = head.querySelector(".theatreToggle,.close");
    anchor.insertAdjacentHTML("beforebegin", btn("tvMinimise", "Mini player", "mini"));
    dockButton = find(".tvMinimise");
    dockButton.insertAdjacentHTML("beforeend", "<span>Mini player</span>");
    dockButton.onclick = minimise;
    dockBar = document.createElement("div");
    dockBar.className = "tvDockBar";
    dockBar.innerHTML =
      btn("tvRestore", "Return to player", "expand") +
      btn("tvToggle", "Pause", "pause") +
      btn("tvStop", "Close mini player", "close");
    const restore = dockBar.querySelector(".tvRestore");
    const title = document.createElement("span");
    title.textContent = head.querySelector("h2")?.textContent || "Return to player";
    restore.append(title);
    restore.onclick = restorePlayer;
    dockPlay = dockBar.querySelector(".tvToggle");
    dockPlay.onclick = toggle;
    dockBar.querySelector(".tvStop").onclick = () => modal.close();
    modal.append(dockBar);
  }
  const reveal = document.createElement("button");
  reveal.className = "screenReveal";
  reveal.setAttribute("aria-label", "Show player controls");
  reveal.innerHTML = icon("adjust", 19);
  screen.append(reveal);
  const cleanup = new AbortController();
  const on = (node, type, fn, options = {}) =>
    node.addEventListener(type, fn, { signal: cleanup.signal, ...options });
  let video,
    peer,
    playing = false,
    position = 0,
    duration = 0,
    dragging = false,
    pressed = false,
    timer,
    sourceEvents,
    settings,
    extras,
    keyboardAdjust = false,
    disposed = false;
  const send = (command, fields = {}) =>
    peer?.source.postMessage(
      { type: "wee:control", command, ...fields },
      peer.target,
    );
  const plus=playerPlus.mount(screen,seek,command,send);
  function command(action,at) {
    if(disposed || !(video||peer))return;
    if(action==="toggle")return toggle();
    if(action==="seek")return jump(at);
    if(action==="back10"||action==="forward10")return jump(position+(action==="back10"?-10:10));
    if(action!=="pause"&&action!=="play")return;
    if(!video)send(action);
    else if(action==="pause")video.pause();
    else video.play().catch(wake);
  }
  function closeMenus(keep) {
    let changed = false;
    for (const { button, panel } of menus) {
      if (panel !== keep && panel.classList.contains("sheetOpen")) {
        changed = true;
        panel.classList.remove("sheetOpen");
        button.setAttribute("aria-expanded", "false");
        if (panel.contains(document.activeElement))
          button.focus({ preventScroll: true });
      }
    }
    if (settings?.open && settings !== keep) {
      settings.open = false;
      if (settings.contains(document.activeElement))
        settings.querySelector("summary").focus({ preventScroll: true });
      changed = true;
    }
    if (find("#castPanel") && !keep?.matches("#castPanel")) {
      closeCast();
      changed = true;
    }
    return changed;
  }
  function menuOpen() {
    return (
      settings?.open ||
      find(".sheetOpen,.backupPicker,#castPanel,#upNext,.idleCheck") ||
      (!screen.classList.contains("adBackup") && find("#loadHelp:not([hidden])"))
    );
  }
  function visible(show) {
    if(!show)plus.off();
    if (screen.classList.contains("controlsHidden") === !show) return;
    if (
      !show &&
      (head.contains(document.activeElement) ||
        deck.contains(document.activeElement))
    )
      screen.focus({ preventScroll: true });
    screen.classList.toggle("controlsHidden", !show);
    if (peer?.overlay) send("chrome", { visible: show });
  }
  function canFade() {
    // Some third-party frames never send playback events. Let the viewer
    // reach their own transport bar. The reveal button stays available.
    return playing || (!peer && screen.matches(".adBackup.externalFrame"));
  }
  function schedule() {
    clearTimeout(timer);
    if (!canFade() || disposed) return;
    timer = setTimeout(() => {
      if (!canFade() || menuOpen() || dragging || pressed || keyboardAdjust)
        return;
      if (
        window.CSS?.supports?.("selector(select:open)") &&
        find("select:open")
      )
        return;
      visible(false);
    }, 3000);
  }
  function wake() {
    if (disposed || docked()) return;
    visible(true);
    schedule();
  }
  function updatePlaying(next) {
    if (next && tv && document.hidden) pauseHiddenTV();
    const ready = !!(video || peer);
    actions.hidden = !ready;
    if (dockPlay) dockPlay.hidden = !ready;
    if (playing === next && play.hasAttribute("data-ready")) return;
    playing = next;
    links.session()?.change?.();
    play.dataset.ready = "true";
    play.title = playing ? "Pause" : "Play";
    play.setAttribute("aria-label", play.title);
    play.innerHTML = icon(playing ? "pause" : "play", 24);
    if (dockPlay) {
      dockPlay.title = play.title;
      dockPlay.setAttribute("aria-label", play.title);
      dockPlay.innerHTML = play.innerHTML;
    }
    wake();
  }
  function timeText(time) {
    const n = Math.max(0, Math.floor(time)),
      hours = Math.floor(n / 3600);
    return (
      (hours ? hours + ":" : "") +
      String(Math.floor(n / 60) % 60).padStart(hours ? 2 : 1, "0") +
      ":" +
      String(n % 60).padStart(2, "0")
    );
  }
  function paintTime(value) {
    const label = timeText(value),
      total = timeText(duration);
    elapsed.textContent = label;
    length.textContent = total;
    seek.style.setProperty(
      "--played",
      (duration ? (100 * value) / duration : 0) + "%",
    );
    seek.setAttribute("aria-valuetext", label + " of " + total);
  }
  function sync(data) {
    plus.update(data);
    if (typeof data.playing === "boolean")
      updatePlaying(data.playing && !data.ended);
    if (
      live ||
      !Number.isFinite(data.duration) ||
      data.duration <= 0 ||
      !Number.isFinite(data.currentTime)
    )
      return;
    duration = data.duration;
    position = Math.min(duration, Math.max(0, data.currentTime));
    if(screen.transfer)companion.ready(screen,screen.playbackUI.state());
    timeline.hidden = false;
    seek.max = String(Math.floor(duration));
    if (!dragging) {
      seek.value = String(Math.floor(position));
      paintTime(position);
    }
  }
  function jump(value) {
    if (!duration || !Number.isFinite(value)) return;
    position = Math.max(0, Math.min(value, duration - 0.01));
    if (video) video.currentTime = position;
    else send("seek", { position });
    paintTime(position);
    seek.value = String(Math.floor(position));
    wake();
  }
  seek.oninput = () => paintTime(Number(seek.value));
  seek.onchange = () => jump(Number(seek.value));
  actions
    .querySelectorAll("[data-skip]")
    .forEach(
      (b) => (b.onclick = () => jump(position + Number(b.dataset.skip))),
    );
  function toggle() {
    if (video) {
      if (video.paused) video.play().catch(wake);
      else video.pause();
    } else send(playing ? "pause" : "play");
    wake();
  }
  play.onclick = toggle;
  const nativeFull = () =>
    document.fullscreenElement === screen ||
    document.webkitFullscreenElement === screen;
  const expanded = () =>
    nativeFull() || screen.classList.contains("screenExpanded");
  function fullChanged() {
    const active = expanded();
    // WebKit can consume Escape before the pairing dialog gets a key event.
    if (!active && full.getAttribute("aria-pressed") === "true")
      document.querySelector("dialog.wrPairDialog[open]")?.close();
    full.title = active ? "Exit fullscreen" : "Enter fullscreen";
    full.setAttribute("aria-label", full.title);
    full.setAttribute("aria-pressed", String(active));
    full.innerHTML = icon(active ? "shrink" : "expand", 22);
    modal.classList.toggle(
      "screenMax",
      screen.classList.contains("screenExpanded"),
    );
    if (!disposed) {
      layout();
      wake();
    }
  }
  async function toggleFull() {
    closeMenus();
    if (nativeFull()) {
      await (document.exitFullscreen || document.webkitExitFullscreen)
        .call(document)
        ?.catch(() => {});
    } else if (screen.classList.contains("screenExpanded")) {
      screen.classList.remove("screenExpanded");
    } else {
      try {
        // Expand the container, never the video by itself. Browsers that
        // only support native movie fullscreen use the full viewport.
        const request =
          screen.requestFullscreen || screen.webkitRequestFullscreen;
        if (!request) throw new Error("No element fullscreen");
        await request.call(screen);
      } catch {
        if (!disposed) screen.classList.add("screenExpanded");
      }
    }
    if (!disposed) fullChanged();
  }
  full.onclick = toggleFull;
  async function minimise() {
    if (disposed || docked() || !find(":scope > :is(video,iframe)")) return;
    closeMenus();
    const wasFull = expanded();
    if (wasFull) await toggleFull();
    if (disposed || !modal.open || nativeFull() || docked()) return;
    // Switch from modal to modeless without removing the media from the DOM.
    if (wasFull && !modal.classList.contains("theatre"))
      head.querySelector(".theatreToggle")?.click();
    visible(false);
    clearTimeout(timer);
    modal.close();
    modal.classList.add("tvDock");
    modal.dataset.corner=studio.get("corner","auto");
    screen.inert = true;
    modal.show();
    tvNavigation.closed();
    ($("nav .active") || $("#search"))?.focus({preventScroll:true});
  }
  function restorePlayer() {
    if (disposed || !docked() || !modal.open) return;
    closeTVDetails();
    tvNavigation.panel();
    modal.close();
    modal.classList.remove("tvDock", "dockLeft");
    screen.inert = false;
    modal.showModal();
    layout();
    wake();
    dockButton.focus({preventScroll:true});
  }
  on(document, "fullscreenchange", fullChanged);
  on(document, "webkitfullscreenchange", fullChanged);
  function back() {
    const backupBack = find(".backupBack");
    if (backupBack) {
      backupBack.click();
      return true;
    }
    if (closeMenus()) {
      wake();
      return true;
    }
    if (expanded()) {
      toggleFull();
      return true;
    }
    return false;
  }

  // Secondary buttons move into the settings sheet on a phone. Moving the
  // original elements preserves the active media, handlers and saved preferences.
  function layout() {
    const width = screen.clientWidth,
      height = screen.clientHeight;
    const small = width < 740 || (width < 890 && !!find(".miniTools"));
    screen.classList.toggle("compactControls", width < 900 || height < 465);
    screen.classList.toggle("narrowControls", small);
    screen.style.setProperty("--screenHeight", height + "px");
    screen.style.setProperty("--deckHeight", deck.offsetHeight + "px");
    screen.style.setProperty(
      "--sheetHeight",
      Math.max(
        60,
        footer.getBoundingClientRect().top -
          screen.getBoundingClientRect().top -
          20,
      ) + "px",
    );
    const bar = find(".mediaBar");
    if (live && find(".miniTools")) {
      const placement = small ? find(".serverLine") : footer;
      if (find(".miniTools").parentElement !== placement)
        placement.append(find(".miniTools"));
    }
    if (!settings || !extras || !bar) return;
    const target = small ? extras : footer;
    if (transport.parentElement !== target) {
      const tail = [find(".playTools"), find(".miniTools"), transport].filter(
        Boolean,
      );
      const details = [find(".quickSpeed"), find(".screenFit")].filter(Boolean);
      if (small) extras.append(...details, ...tail);
      else {
        bar.append(...details);
        settings.before(...tail);
      }
    }
  }
  const resize =
    typeof ResizeObserver === "function" ? new ResizeObserver(layout) : null;
  resize?.observe(screen);
  resize?.observe(deck);
  on(window, "resize", layout);
  function configure() {
    const next = find(".playbackSettings");
    if (!next || next === settings) return;
    settings = next;
    const body = document.createElement("div");
    body.className = "settingsBody";
    extras = document.createElement("div");
    extras.className = "screenExtras";
    body.append(
      extras,
      ...Array.from(settings.children).filter((el) => !el.matches("summary")),
    );
    settings.append(body);
    plus.install(body);
    full.before(settings);
    settings.ontoggle = () => {
      if (next.open) closeMenus(next);
      wake();
    };
  }
  function release() {
    if (!settings) return;
    settings.ontoggle = null;
    if (extras.contains(transport)) footer.insertBefore(transport, settings);
    settings = extras = null;
  }
  function reset(el) {
    sourceEvents?.abort();
    peer = null;
    video = el;
    dragging = pressed = keyboardAdjust = false;
    duration = position = 0;
    timeline.hidden = true;
    screen.classList.toggle("customPlayback", !!el);
    screen.classList.remove("externalFrame");
    updatePlaying(false);
    configure();
    plus.bind(el);
    footer.prepend(actions);
    layout();
    wake();
    if (!el) return;
    el.controls = false;
    sourceEvents = new AbortController();
    const refresh = () =>
      sync({
        playing: !el.paused,
        ended: el.ended,
        duration: el.duration,
        currentTime: el.currentTime,
      });
    for (const event of [
      "loadedmetadata",
      "play",
      "playing",
      "pause",
      "ended",
      "seeked",
      "timeupdate",
    ])
      el.addEventListener(event, refresh, { signal: sourceEvents.signal });
    refresh();
  }
  function replace(node) {
    find(":scope > :is(video,iframe,.playSurface,p)")?.remove();
    if (!node) return;
    const isMedia = node.matches("video,iframe");
    if (dockButton) dockButton.hidden = !isMedia;
    if (!isMedia) {
      restorePlayer();
      node.classList.add("playSurface");
    }
    screen.prepend(node);
    screen.classList.toggle(
      "externalFrame",
      node.matches("iframe") &&
        node.getAttribute("sandbox") !== "allow-scripts",
    );
    wake();
  }
  function attach(e) {
    // Caller has already checked the current frame, its origin and ancestry.
    if (e.data.controls !== true) return;
    if (peer?.source !== e.source || peer.target !== e.origin) {
      peer = {
        source: e.source,
        target: e.origin,
        origin: e.origin === "*" ? "null" : e.origin,
        overlay: e.origin === "*" && e.data.overlay === true,
      };
      if (peer.overlay) {
        screen.classList.add("customPlayback");
        send("overlay", { enabled: true });
      }
      plus.bind(null,true,peer.overlay);
      wake();
    }
    sync(e.data);
  }
  function tap(pointerType) {
    const wasHidden = screen.classList.contains("controlsHidden");
    const closed = closeMenus();
    keyboardAdjust = false;
    wake();
    if (!wasHidden && !closed && pointerType === "mouse") toggle();
    if (
      !wasHidden &&
      !closed &&
      pointerType === "touch" &&
      playing &&
      !menuOpen()
    )
      visible(false);
  }
  function remote(key) {
    const hidden = screen.classList.contains("controlsHidden");
    wake();
    if (key === "Escape" || key === "GoBack") return back();
    if (key === "MediaPlayPause" || key === " ") {
      toggle();
      return true;
    }
    if (key === "Enter" || key.startsWith("Arrow")) {
      if (!hidden && key === "Enter") toggle();
      const focus = key === "ArrowUp" && dockButton && !dockButton.hidden
        ? dockButton : actions.hidden ? full : play;
      focus.focus({ preventScroll: true });
      return true;
    }
    return false;
  }
  on(window, "message", (e) => {
    if (!peer || e.source !== peer.source || e.origin !== peer.origin) return;
    const data = e.data;
    if (data?.type === "wee:time" && peer.overlay) {
      sync(data);
      return;
    }
    if (data?.type !== "wee:interaction") return;
    if (docked()) return;
    if (data.action === "move") {
      wake();
      return;
    }
    if (!peer.overlay) return;
    if (data.action === "tap" || data.action === "key")
      cinema.lastInput = Date.now();
    if (data.action === "tap") tap(data.pointerType);
    if (data.action === "key" && typeof data.key === "string") {
      if (tvNavigation.active() && (data.key === "GoBack" || data.key === "Escape")) weeBack();
      else remote(data.key);
    }
  });
  on(
    document,
    "keydown",
    (e) => {
      if (e.target.closest?.(".wrPairDialog")) return;
      if (
        disposed ||
        !modal.open ||
        e.defaultPrevented ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return;
      if (docked()) {
        if (e.key === "MediaPlayPause") {
          e.preventDefault();
          toggle();
        } else if (["Select", "OK"].includes(e.key) && dockBar.contains(e.target)) {
          e.preventDefault();
          e.target.click();
        }
        return;
      }
      if (e.key === "Escape" || e.key === "GoBack") {
        if (back()) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      const key = ["OK", "Select"].includes(e.key) ? "Enter" : e.key;
      const hidden = screen.classList.contains("controlsHidden");
      const el = document.activeElement;
      if (
        hidden ||
        el === screen ||
        el === video ||
        el === document.body ||
        el === modal
      ) {
        if (remote(key)) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      wake();
      if (!screen.contains(el)) return;
      keyboardAdjust =
        el.matches("input[type=range],select") && key.startsWith("Arrow");
      if (
        key === "MediaPlayPause" ||
        (key === " " && !el.matches("button,summary,select,input"))
      ) {
        e.preventDefault();
        toggle();
      }
      if (
        key === "Enter" &&
        e.key !== "Enter" &&
        el.matches("button,summary")
      ) {
        e.preventDefault();
        el.click();
      }
      if (!el.matches("input,select,textarea")) {
        if (key === "f" || key === "F") {
          e.preventDefault();
          toggleFull();
        }
        if (key === "m" || key === "M") {
          e.preventDefault();
          find(".soundToggle")?.click();
        }
      }
    },
    { capture: true },
  );
  on(
    screen,
    "pointermove",
    (e) => {
      if (reveal.contains(e.target)) return;
      if (
        e.pointerType !== "touch" &&
        (e.movementX ||
          e.movementY ||
          screen.classList.contains("controlsHidden"))
      )
        wake();
    },
    { passive: true },
  );
  on(screen, "pointerenter", (e) => {
    if (e.pointerType === "mouse" && screen.classList.contains("externalFrame") &&
        !reveal.contains(document.elementFromPoint(e.clientX, e.clientY))) wake();
  });
  on(
    screen,
    "pointerdown",
    (e) => {
      keyboardAdjust = false;
      pressed = true;
      dragging = e.target === seek;
      if (e.target !== video && !reveal.contains(e.target)) wake();
    },
    { passive: true },
  );
  const up = () => {
    if (pressed) {
      pressed = dragging = false;
      schedule();
    }
  };
  on(window, "pointerup", up, true);
  on(window, "pointercancel", up, true);
  on(screen, "focusin", (e) => {
    if (e.target !== screen && e.target !== reveal && !e.target.matches("iframe,video")) wake();
  });
  on(screen, "focusout", () => {
    keyboardAdjust = false;
    schedule();
  });
  on(screen, "change", wake);
  on(screen, "click", (e) => {
    if (e.target === video) {
      tap(e.pointerType || "mouse");
      return;
    }
    if (e.target === screen) {
      closeMenus();
      wake();
      return;
    }
    // Let menus close with the same button that opened them.
    const button = e.target.closest("button");
    if (button?.matches(".screenSources,.screenEpisodes,#castToggle")) return;
    if (
      button?.matches(
        "[data-tv-choice],[data-server],#next,.episodePreview,.nextLive,.retryLive",
      ) ||
      button?.closest(".serverBar")
    )
      closeMenus();
    wake();
  });
  on(screen, "change", (e) => {
    if (e.target.matches("#episode,[data-tv-choice=audio]")) closeMenus();
  });
  on(screen, "pointerdown", (e) => {
    if (e.target.closest("#castToggle")) closeMenus(find("#castPanel"));
  });
  on(screen, "pointerleave", schedule);
  // Keep this button under the finger until click. Revealing on touch-down
  // places the close button underneath the rest of the same tap on WebKit.
  reveal.onclick = wake;
  on(document, "visibilitychange", () => {
    if (!document.hidden) wake();
    else pauseHiddenTV();
  });
  if (tv) on(document, "focusin", (event) => {
    if (!docked() || modal.contains(event.target) || modal.dataset.corner!=="auto") return;
    if (frontDialog()) {
      modal.classList.remove("dockLeft");
      return;
    }
    // Keep the poster selected by the remote clear of the picture.
    const box = modal.getBoundingClientRect();
    const item = event.target.getBoundingClientRect();
    if (item.right > box.left && item.left < box.right &&
        item.bottom > box.top && item.top < box.bottom)
      modal.classList.toggle("dockLeft", item.left + item.right > innerWidth);
  });
  // Home on a TV can background the WebView while audio is still running.
  // Don't interrupt a browser's own video PiP session.
  function pauseHiddenTV() {
    if (!tv || !document.hidden || document.pictureInPictureElement ||
        video?.webkitPresentationMode === "picture-in-picture") return;
    if (video) video.pause();
    else if (peer) send(peer.overlay ? "pauseHidden" : "pause");
  }
  const observer = new MutationObserver(() => {
    if (!screen.isConnected) return;
    if (!menuOpen() && canFade() && !screen.classList.contains("controlsHidden"))
      schedule();
  });
  observer.observe(screen, { childList: true });
  function dispose() {
    disposed = true;
    document.querySelector("dialog.wrPairDialog[open]")?.close();
    links.session()?.change?.();
    clearTimeout(screen.channelTimer);
    plus.destroy();
    if (dockBar) {
      closeTVDetails();
      modal.classList.remove("tvDock", "dockLeft");
      dockBar.remove();
    }
    clearTimeout(timer);
    cleanup.abort();
    sourceEvents?.abort();
    observer.disconnect();
    resize?.disconnect();
    modal.classList.remove("screenMax");
    if (nativeFull())
      (document.exitFullscreen || document.webkitExitFullscreen)
        ?.call(document)
        ?.catch(() => {});
    peer = video = null;
  }
  actions.hidden = timeline.hidden = true;
  layout();
  return {
    command,
    state:()=>({ready:!!(video||peer),playing,position,duration,id:screen.dataset.titleId,episode:screen.dataset.episode||""}),
    attach,
    reset,
    replace,
    release,
    dispose,
    back,
    restorePlayer,
    wake,
    updatePlaying,
  };
}
