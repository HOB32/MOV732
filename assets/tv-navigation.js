// Some TVs send a key, some traverse browser history, and some cancel a
// native dialog. All three paths should unwind the same stack, once.
const tvNavigation = (() => {
  const base = location.pathname + location.search;
  const stack = [];
  let index = -1,
    token,
    owner,
    writing = true,
    pending = null;
  let restoring = false,
    clicked,
    observer,
    expiry,
    fallback;
  const active = () => index >= 0;
  const current = () => stack[index];
  const isPage = (entry) => entry?.kind === "page";
  const route = (entry) => entry.hash || "";
  const state = () => ({ weeTV: token, step: index });
  function write(replace) {
    if (!writing) return;
    try {
      history[replace ? "replaceState" : "pushState"](state(), "", base + route(current()));
    } catch {
      // Restricted webviews can still use Back key events.
      writing = false;
    }
  }
  function push(entry, replace = false) {
    // A slow TV may still be processing the previous dialog's history.go().
    // Record the new view on its destination instead of closing it on popstate.
    if (pending) {
      pending.next = entry;
      return;
    }
    if (!replace) index++;
    stack.length = index + 1;
    stack[index] = entry;
    // Keep only lightweight route summaries for distant history.
    if (index >= 40) delete stack[index - 40].view;
    write(replace);
  }
  function root(keepLink = false) {
    pending = null;
    clearTimeout(fallback);
    token = Date.now() + "-" + Math.random();
    owner = scope();
    index = 0;
    stack.length = 1;
    stack[0] = { kind: "page", name: "Home", hash: "" };
    // Leave invitation and sign-in fragments for their owners to consume,
    // without storing them in any new entry.
    if (keepLink) {
      try {
        history.replaceState(state(), "");
      } catch {
        writing = false;
      }
    } else write(true);
  }
  function cancelRestore() {
    observer?.disconnect();
    observer = null;
    clearTimeout(expiry);
  }
  const focusKeys = [
    "pick",
    "person",
    "channel",
    "tune",
    "quickplay",
    "detail",
    "choose",
    "embed",
    "play",
    "trailer",
    "page",
    "kind",
    "filter",
    "st",
    "pg",
    "return",
  ];
  function locator(el) {
    if (!el || el === document.body || el === document.documentElement) return;
    if (el.id) return "#" + CSS.escape(el.id);
    if (el.matches(".query input")) return ".query input";
    if (el.matches(".brand")) return ".brand";
    if (el.closest("#homeGenres") && el.dataset.page)
      return '#homeGenres [data-page="' + CSS.escape(el.dataset.page) + '"]';
    const event = el.closest("#eventList article[data-key]");
    if (event) return '#eventList article[data-key="' + CSS.escape(event.dataset.key) + '"] button';
    if (el.matches(".sportsFilters input")) return ".sportsFilters input";
    if (el.matches(".sportsFilters select")) return ".sportsFilters select";
    if (el.hasAttribute("aria-controls"))
      return '[aria-controls="' + CSS.escape(el.getAttribute("aria-controls")) + '"]';
    for (const key of focusKeys) {
      if (!el.hasAttribute("data-" + key)) continue;
      const row = el.closest("[data-row]")?.dataset.row;
      return (
        (row ? '[data-row="' + CSS.escape(row) + '"] ' : "") +
        (el.matches(".card") ? ".card" : "") +
        "[data-" +
        key +
        '="' +
        CSS.escape(el.getAttribute("data-" + key)) +
        '"]'
      );
    }
  }
  function save() {
    const entry = current();
    if (!entry || restoring) return;
    const pageView = isPage(entry);
    const root = pageView ? document : frontDialog();
    if (!root) return;
    const focus = clicked?.isConnected ? clicked : document.activeElement;
    const view = (entry.view = {
      focus: root.contains(focus) ? locator(focus) : null,
      top: pageView ? scrollY : root.scrollTop,
    });
    if (pageView) {
      view.rails = Array.from(browse.querySelectorAll(".rail"), (el) => el.scrollLeft);
      view.catalog = $(".catalogPanel")?.tvSnapshot?.();
      view.genre = browse.querySelector(".heading > select")?.value;
      if (entry.name === "Actors") {
        view.actors = { ...actorList };
        view.credits = $("#actorScreen")?.tvCredits?.();
      }
      if (entry.name === "Sports")
        view.sports = {
          query: $(".sportsFilters input")?.value,
          tab: $('.sportsFilters [aria-pressed="true"]')?.textContent,
          sport: $(".sportsFilters select")?.value,
        };
      if (entry.name === "Home") view.slide = slide;
    } else {
      const tabs = root.querySelector(".detailTabs");
      if (tabs)
        view.tab = Array.from(tabs.children).findIndex(
          (el) => el.getAttribute("aria-pressed") === "true",
        );
      view.season = root.querySelector(".seasonHead select")?.value;
      view.rows = root.querySelectorAll(".episodeRow").length;
      view.channel = root.querySelector("[data-channel][aria-pressed=true]")?.dataset.channel;
    }
  }
  // Focus only after the relevant async grid or episode list is available.
  // Stop the moment the viewer starts navigating again.
  function restore(entry, rebuilt) {
    cancelRestore();
    const view = entry.view;
    if (!view) return;
    const pageView = isPage(entry);
    const root = pageView ? document : frontDialog();
    if (!root) return;
    if (rebuilt && view.tab > 0) root.querySelector(".detailTabs")?.children[view.tab]?.click();
    if (rebuilt && view.channel != null)
      root
        .querySelector('[data-channel="' + CSS.escape(view.channel) + '"]')
        ?.focus({ preventScroll: true });
    if (rebuilt && view.genre) {
      const select = browse.querySelector(".heading > select");
      if (select) {
        select.value = view.genre;
        select.onchange?.({ target: select });
      }
    }
    const focus = () => {
      if (current() !== entry || (pageView && frontDialog())) return true;
      if (rebuilt && pageView && browse.querySelector('#results[aria-busy="true"]')) return false;
      const el = view.focus && root.querySelector(view.focus);
      if (pageView) {
        if (rebuilt)
          browse.querySelectorAll(".rail").forEach((rail, i) => {
            if (view.rails[i]) rail.scrollLeft = view.rails[i];
          });
        window.scrollTo(0, view.top);
      } else root.scrollTop = view.top;
      if (view.focus && !el) return false;
      el?.focus({ preventScroll: true });
      return true;
    };
    if (focus()) return;
    observer = new MutationObserver(() => {
      if (focus()) cancelRestore();
    });
    observer.observe(pageView ? browse : root, { childList: true, subtree: true });
    expiry = setTimeout(cancelRestore, 10000);
  }

  function visit(name, initial, pagination = false) {
    if (!active() || restoring) return;
    if (owner !== scope()) root();
    let hash = "";
    if (name === "Actors") {
      const id = initial.actor ?? actorRoute()?.[1];
      hash = id ? "#actors/" + id : "#actors";
    } else if (name === "Sports") hash = "#sports";
    else if (name === recentPage) hash = "#recent";
    const last = current();
    // Account sync, charts and library changes also call render().
    if (
      !pagination &&
      (name === page || name === last.name) &&
      (name !== "Actors" || route(last) === hash)
    )
      return;
    cancelRestore();
    if (isPage(last)) save();
    push({ kind: "page", name, hash }, !isPage(last));
  }
  function tools() {
    if (!active() || restoring || page !== "Home") return;
    // One menu can replace another during the same click.
    queueMicrotask(() => {
      if (restoring || page !== "Home" || !isPage(current())) return;
      const menu = $(".stStrip [aria-expanded=true]")?.id;
      if (menu === current().menu) return;
      if (!menu) return back();
      save();
      if (!current().menu) current().view.focus = "#" + menu;
      push({ kind: "page", name: "Home", hash: "", menu }, !!current().menu);
    });
  }
  function panel(title) {
    if (!active() || restoring) return;
    if (owner !== scope()) root();
    cancelRestore();
    const last = current();
    const showing = frontDialog();
    if (!pending && showing && last.kind === "title" && title?.id === last.id) return;
    if (showing?.querySelector(".weeLive") && last.kind === "panel") last.kind = "live";
    const replace = last.kind === "panel" || (!showing && !isPage(last));
    if (!replace) save();
    push({ kind: title ? "title" : "panel", id: title?.id, hash: route(last) }, replace);
  }
  function returnToTitle(id) {
    if (pending) return false;
    const last = stack[index - 1];
    if (current()?.kind !== "panel" || last?.kind !== "title" || last.id !== id) return false;
    return back();
  }
  function baseIndex(i) {
    while (i > 0 && !isPage(stack[i])) i--;
    return i;
  }
  function show(i) {
    if (i === index || !stack[i]) return;
    cancelRestore();
    const old = baseIndex(index);
    if (isPage(current())) save();
    const dest = stack[i];
    const underlying = baseIndex(i);
    index = i;
    restoring = true;
    try {
      const target = stack[underlying];
      const menuOnly =
        page === "Home" &&
        target.name === "Home" &&
        (target.menu || stack[old].menu) &&
        Math.abs(old - underlying) === 1;
      const rebuild = !menuOnly && (old !== underlying || page !== target.name);
      if (isPage(dest) || rebuild) frontDialog()?.close();
      if (rebuild) {
        if (target.view?.actors) Object.assign(actorList, target.view.actors);
        if (target.view?.slide != null && features[target.view.slide]) slide = target.view.slide;
        render(target.name, false, { tvView: target.view });
      }
      if (target.name === "Home" && (rebuild || menuOnly)) {
        const expanded = $(".stStrip [aria-expanded=true]");
        if (target.menu && expanded?.id !== target.menu)
          document.getElementById(target.menu)?.click();
        if (!target.menu && expanded) expanded.click();
      }
      if (dest.kind === "title" && titles.has(dest.id) && allowed(titles.get(dest.id))) {
        details(titles.get(dest.id));
      } else if (dest.kind === "live") {
        companion.guide();
      } else if (!isPage(dest)) {
        // Forward must not autoplay a video or recreate an account/pairing form.
        frontDialog()?.close();
        stack[i] = { ...target };
        write(true);
      }
      restore(current(), rebuild || !isPage(dest));
    } finally {
      restoring = false;
    }
  }
  function finish(step, requested) {
    if (requested?.next && (isPage(requested.next) || frontDialog())) {
      index = step;
      push(requested.next);
    } else show(step);
  }
  function onPop(e) {
    if (!active()) return;
    const requested = pending;
    pending = null;
    clearTimeout(fallback);
    if (owner !== scope() || e.state?.weeTV !== token || !stack[e.state.step]) {
      if (location.hash.startsWith("#watch/") || location.hash.startsWith("#title/")) return;
      frontDialog()?.close();
      root();
      render("Home");
      return;
    }
    if (!requested && !isPage(current()) && e.state.step < index && consumeOverlay()) {
      // A browser Back was used to close a menu, fullscreen or pairing panel.
      // Keep the still-visible player above its original page.
      if (index > 0) write(false);
      return;
    }
    finish(e.state.step, requested);
  }
  function go(step) {
    if (pending) return true;
    if (!active() || step < 0 || step >= index || owner !== scope()) return false;
    if (writing && history.state?.weeTV === token && history.state.step === index) {
      pending = {};
      try {
        history.go(step - index);
        fallback = setTimeout(() => {
          if (!pending) return;
          const requested = pending;
          pending = null;
          finish(step, requested);
          write(true);
        }, 900);
        return true;
      } catch {
        pending = null;
      }
    }
    show(step);
    write(true);
    return true;
  }
  function back() {
    return go(index - 1);
  }
  function closed() {
    if (active() && !restoring && !frontDialog() && !isPage(current())) go(baseIndex(index));
  }

  function onKey(event) {
    if (!event.repeat) cancelRestore();
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey
    )
      return;
    const key = event.key;
    const number = event.keyCode || event.which;
    const remove = key === "Backspace" || number === 8;
    if (remove && (event.target?.isContentEditable || event.target?.matches?.("input,textarea")))
      return;
    if (
      !remove &&
      !["GoBack", "BrowserBack", "Back", "Escape", "Esc", "XF86Back"].includes(key) &&
      ![4, 27, 166, 461, 10009].includes(number)
    )
      return;
    if (!event.repeat && !weeBack()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function start() {
    if (active() || !television() || window.weeProtected) return;
    const deep = actorRoute();
    const initialHash = location.hash;
    try {
      history.scrollRestoration = "manual";
    } catch {}
    root(!deep && !["#sports", "#recent"].includes(initialHash));
    if (deep?.[1]) push({ kind: "page", name: "Actors", hash: "#actors" });
    if (deep || ["#sports", "#recent"].includes(initialHash))
      push({
        kind: "page",
        name: deep ? "Actors" : initialHash === "#sports" ? "Sports" : recentPage,
        hash: initialHash,
      });
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", cancelRestore, true);
    window.addEventListener(
      "click",
      (e) => {
        // WebKit doesn't automatically focus a clicked button, and can run
        // microtasks between this capture listener and the click handler.
        const button = (clicked = e.target.closest?.("button"));
        setTimeout(() => {
          if (clicked === button) clicked = null;
        }, 0);
      },
      true,
    );
    document.addEventListener(
      "cancel",
      (e) => {
        if (e.target === frontDialog() && weeBack()) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      true,
    );
    document.addEventListener(
      "close",
      (e) => {
        if (e.target.matches?.("dialog") && !e.target.open) closed();
      },
      true,
    );
  }
  return {
    start,
    active,
    visit,
    tools,
    panel,
    returnToTitle,
    back,
    closed,
    episodeView: () => (restoring ? current()?.view : null),
  };
})();
