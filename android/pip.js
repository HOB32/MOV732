// Top-level Android playback signals. Only capable handhelds show PiP tools.
function miniPlayer(hosts, miniEnabled = true) {
  if (self !== top || !location.href.startsWith("https://hob32.github.io/MOV732/") ||
      !window.WeeMini || window.weeMiniInstalled) return;
  window.weeMiniInstalled = true;
  const allowed = new Set(hosts.map((host) => "https://" + host));
  const send = (value) => window.WeeMini.postMessage(value);
  let auto = true;
  try { auto = localStorage.getItem("weeAutoMini") !== "off"; } catch {}

  function install() {
    const dialog = document.querySelector("dialog");
    if (!dialog) return;
    const style = document.createElement("style");
    style.textContent = `
      .miniTools {display:flex;align-items:center;justify-content:space-between;
        flex-wrap:wrap;gap:6px;margin:10px 0;font-size:14px;font-weight:600}
      .miniTools button,.miniTools label {display:flex;align-items:center;
        min-height:44px;gap:8px;cursor:pointer}
      .miniTools button {background:#ffffff12;border:1px solid #ffffff24;
        border-radius:10px;padding:0 12px}
      .miniTools input {width:18px;height:18px;accent-color:#e50925;margin:0}
      .miniTools label {color:#dedee4;padding:0 4px}
      .cinema .playTools .pip {display:none}
      html.weeMini dialog[open],html.weeMini dialog[open] .cinema,
      html.weeMini dialog[open] .cinema #screen {
        display:block!important;position:fixed!important;inset:0!important;
        margin:0!important;padding:0!important;border:none!important;
        transform:none!important;border-radius:0!important;background:#000!important;
        width:100vw!important;height:100vh!important;overflow:hidden!important;
        max-width:none!important;max-height:none!important;animation:none!important}
      html.weeMini dialog > :not(.cinema),html.weeMini .cinema > :not(#screen),
      html.weeMini #screen > :not(video,iframe) {display:none!important}
      html.weeMini #screen :is(video,iframe) {display:block;width:100%!important;
        height:100%!important;max-height:none!important;margin:0;border-radius:0;
        object-fit:contain}
    `;
    if (miniEnabled) document.head.append(style);
    const bar = document.createElement("div");
    bar.className = "miniTools";
    bar.innerHTML = `<button type="button" title="Open picture-in-picture">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="4" width="20" height="16" rx="2"/><rect x="12" y="11" width="7" height="6" rx="1" fill="currentColor"/></svg>
      Mini player</button><label><input type="checkbox">Auto on Home</label>`;
    const button = bar.querySelector("button"), toggle = bar.querySelector("input");
    let screen, media, peer, playing = false, mini = false, suspended = false, last = "off", pending;
    function sync() {
      if (!miniEnabled) return;
      let state = "off";
      if (auto && playing && media?.isConnected && dialog.open) {
        if (mini) return;
        const r = screen.getBoundingClientRect();
        const bounds = [r.left/innerWidth, r.top/innerHeight, r.right/innerWidth, r.bottom/innerHeight];
        state = "on:" + (bounds.every(n => n >= 0 && n <= 1)
          ? bounds.map(n => Math.round(n * 10000)).join(",") : "");
      }
      if (last !== state) send(last = state);
    }
    function pauseMedia() {
      if (media instanceof HTMLVideoElement) media.pause();
      else peer?.source.postMessage({type:"wee:control", command:"pause"}, peer.origin);
    }
    function setPlaying(value) {
      // A late canplay or source change can restart audio after Android
      // stopped the activity without opening a floating window.
      if (suspended && value) return pauseMedia();
      if (value === playing) return;
      playing = value;
      send(value ? "screen:on" : "screen:off");
      sync();
    }
    toggle.checked = auto;
    toggle.onchange = () => {
      auto = toggle.checked;
      try { localStorage.setItem("weeAutoMini", auto ? "on" : "off"); } catch {}
      sync();
    };
    button.onclick = e => {
      if (e.isTrusted && media?.isConnected && dialog.open) send("open");
    };
    function refresh() {
      const next = dialog.open ? dialog.querySelector(".cinema #screen") : null;
      const target = next?.querySelector("video,iframe");
      if (screen === next && media === target) return;
      screen = next;
      media = target;
      peer = null;
      setPlaying(false);
      if (!screen) return bar.remove();
      const footer=screen.parentElement.querySelector(".playerFooter");
      const transport = footer?.querySelector(".transport");
      if (miniEnabled && transport) transport.before(bar);
      else if (miniEnabled && bar.previousElementSibling !== screen) screen.after(bar);
      button.disabled = !media;
      if (media instanceof HTMLVideoElement && !media.paused && media.readyState >= 3)
        setPlaying(true);
    }
    const observer = new MutationObserver(refresh);
    observer.observe(dialog, {childList:true, subtree:true, attributes:true, attributeFilter:["open","src"]});
    refresh();
    for (const type of ["playing","pause","ended","error","emptied"]) {
      dialog.addEventListener(type, e => {
        if (e.target === media && media instanceof HTMLVideoElement) setPlaying(type === "playing");
      }, true);
    }
    // Only the currently mounted player or one of its approved descendants
    // can report playback. No frame receives the native interface.
    window.addEventListener("message", e => {
      if (!(media instanceof HTMLIFrameElement) || !media.isConnected ||
          !dialog.open) return;
      // Only the mounted video-only page may send opaque-origin playback signals.
      const shield = media.getAttribute("sandbox") === "allow-scripts" &&
        media.src.split("?")[0] === "https://hob32.github.io/MOV732/assets/tv-player.html";
      if (shield ? (e.origin !== "null" || e.source !== media.contentWindow)
                 : !allowed.has(e.origin)) return;
      // Some backup players report their own events before the video bridge
      // can see a duration. Accept them only from the mounted direct source.
      if (!shield && e.source === media.contentWindow && e.origin === new URL(media.src).origin) {
        let event = e.data;
        if (typeof event === "string" && event.length < 4096) {
          try { event = JSON.parse(event); } catch { return; }
        }
        let action;
        if (e.origin === "https://cinesrc.st" && typeof event?.type === "string" &&
            event.type.startsWith("cinesrc:")) action = event.type.slice(8);
        else if (["https://playapi.cyou", "https://videasy.xyz"].includes(e.origin) &&
            event?.type === "PLAYER_EVENT") action = event.data?.event;
        if (["play","pause","ended","error"].includes(action)) {
          if (peer && peer.source !== e.source) return;
          peer = {source:e.source, origin:e.origin};
          setPlaying(action === "play");
          return;
        }
      }
      if (e.data?.type !== "wee:state" || e.data.controls !== true ||
          typeof e.data.playing !== "boolean") return;
      try {
        let source = e.source;
        for (let i = 0; i < 5 && source && source !== window; i++, source = source.parent) {
          if (source !== media.contentWindow) continue;
          if (e.data.playing) peer = {source:e.source, origin:shield ? "*" : e.origin};
          else if (peer && peer.source !== e.source) return;
          setPlaying((e.data.playing || (playing && e.data.buffering === true)) &&
            !e.data.ended && !e.data.failed);
          return;
        }
      } catch {}
    });
    function boundsChanged() {
      if (!auto || !playing || mini || pending) return;
      pending = requestAnimationFrame(() => { pending = 0; sync(); });
    }
    dialog.addEventListener("scroll", boundsChanged, {passive:true});
    window.addEventListener("resize", boundsChanged);
    function mode(active) {
      mini = active;
      document.documentElement.classList.toggle("weeMini", active);
      if (!active) boundsChanged();
    }
    window.addEventListener("wee:mini-enter", () => {
      suspended = false;
      mode(true);
    });
    window.addEventListener("wee:mini-exit", () => {
      suspended = false;
      mode(false);
      // A stopped Activity discards incoming messages. Replay even unchanged
      // bounds on resume so a second Home gesture still has a live PiP request.
      if (playing) {
        last = "off";
        send("screen:on");
        sync();
      }
    });
    window.addEventListener("wee:mini-stop", () => {
      suspended = true;
      pauseMedia();
      setPlaying(false);
      mode(false);
    });
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", install, {once:true});
  else install();
}
