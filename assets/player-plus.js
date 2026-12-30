// Shared by the watch screen and the isolated, video-only player.
const playerPlus=(()=>{
  const sounds=new WeakMap(), offsets=new WeakMap();
  function inspect(v){
    let buffer=0;
    try {
      for(let i=0;i<v.buffered.length;i++){
        if(v.buffered.start(i)<=v.currentTime && v.buffered.end(i)>v.currentTime)
          buffer=Math.floor(v.buffered.end(i)-v.currentTime);
      }
    }catch{}
    return {buffer, height:v.videoHeight, captions:Array.from(v.textTracks).some(t=>t.mode==="showing"&&t.cues?.length),
      effects:!!(window.AudioContext && (v.crossOrigin || /^(blob|data):/.test(v.currentSrc) ||
      (v.currentSrc && location.origin!=="null" && new URL(v.currentSrc).origin===location.origin)))};
  }
  function align(v,offset){
    if(!Number.isFinite(offset)||Math.abs(offset)>5)return;
    let state=offsets.get(v);
    if(!state&&!offset)return;
    if(!state){
      state={cues:new WeakMap(),tracks:new WeakMap()};offsets.set(v,state);
      state.refresh=()=>{
        for(const t of v.textTracks){
          if(!t.cues||t.mode==="disabled")continue;
          const old=state.tracks.get(t);
          if(old?.length===t.cues.length&&old.delay===state.delay&&old.first===t.cues[0])continue;
          const cues=Array.from(t.cues);
          for(const c of cues){
            if(!state.cues.has(c))state.cues.set(c,[c.startTime,c.endTime]);
            const [start,end]=state.cues.get(c);
            try{c.startTime=Math.max(0,start+state.delay);c.endTime=Math.max(.001,end+state.delay)}catch{}
          }
          state.tracks.set(t,{length:cues.length,delay:state.delay,first:t.cues[0]});
        }
      };
      v.textTracks.addEventListener("change",state.refresh);
      v.addEventListener("timeupdate",state.refresh);
    }
    state.delay=offset;
    state.refresh();
  }
  async function apply(v,{mode,offset}){
    align(v,offset);
    if(!["original","dialogue","night"].includes(mode))return;
    let chain=sounds.get(v);
    if(!chain&&mode==="original")return "original";
    if(!inspect(v).effects)return "unavailable";
    try{
      if(!chain){
        const ctx=new AudioContext();
        // Never route audio to a suspended context or a CORS-silent source.
        if(ctx.state!=="running"){
          await Promise.race([ctx.resume(),new Promise(r=>setTimeout(r,450))]);
          if(ctx.state!=="running"){ctx.close();return "unavailable"}
        }
        if(!v.isConnected||!inspect(v).effects){ctx.close();return "unavailable"}
        const eq=ctx.createBiquadFilter(),comp=ctx.createDynamicsCompressor();
        eq.type="peaking";eq.frequency.value=2300;eq.Q.value=.85;eq.gain.value=3;
        comp.threshold.value=-26;comp.ratio.value=5;comp.attack.value=.008;comp.release.value=.22;
        const gain=ctx.createGain();gain.gain.value=.8;
        const src=ctx.createMediaElementSource(v);
        src.connect(ctx.destination);
        eq.connect(gain);gain.connect(ctx.destination);comp.connect(ctx.destination);
        chain={src,ctx,eq,comp};sounds.set(v,chain);
      }
      const {src,ctx,eq,comp}=chain;
      src.disconnect();src.connect(mode==="night"?comp:mode==="dialogue"?eq:ctx.destination);
      return mode;
    }catch{return "unavailable"}
  }
  function dispose(v){
    const chain=sounds.get(v);
    if(chain){chain.ctx.close().catch(()=>{});sounds.delete(v)}
  }
  // Reuse already decoded frames. There is no second player or stream request.
  function filmstrip(){
    let last=-Infinity;
    const frames=[];
    return {
      sample(v){
        if(v.readyState<2||!v.videoWidth||Math.abs(last-v.currentTime)<30||document.hidden)return;
        last=v.currentTime;
        const canvas=document.createElement("canvas");canvas.width=144;canvas.height=81;
        try{
          canvas.getContext("2d").drawImage(v,0,0,144,81);
          frames.push({canvas,at:last});if(frames.length>20)frames.shift();
        }catch{}
      },
      at(value){
        let best,distance=31;
        for(const frame of frames){
          const delta=Math.abs(frame.at-value);
          if(delta<distance){best=frame.canvas;distance=delta}
        }
        return best;
      }
    };
  }
  function mount(screen,seek,command,send){
    let el,controls,timer,deadline=0,mode="original",offset=0,strip,attached=false,projected=false,lastMove=0;
    const tip=document.createElement("div");
    tip.className="weeThumb";tip.hidden=true;
    screen.append(tip);
    const off=()=>{tip.hidden=true;if(projected)send("preview",{visible:false})};
    const small=liteMode()||document.documentElement.classList.contains("lite");
    function show(value){
      const point=strip?.at(value);
      const label=document.createElement("span");
      label.textContent=Math.floor(value/60)+":"+String(Math.floor(value%60)).padStart(2,"0");
      const r=seek.getBoundingClientRect(),box=screen.getBoundingClientRect();
      tip.style.left=Math.max(82,Math.min(box.width-82,r.left-box.left+r.width*value/+seek.max))+"px";
      tip.style.bottom=box.bottom-r.top+10+"px";
      tip.replaceChildren(...(point?[point]:[]),label);tip.hidden=false;
      if(projected)send("preview",{visible:true,at:value,x:parseFloat(tip.style.left),bottom:parseFloat(tip.style.bottom)+30});
    }
    seek.addEventListener("pointermove",e=>{
      if(performance.now()-lastMove<50)return;
      lastMove=performance.now();
      const rect=seek.getBoundingClientRect();
      if(rect.width&&+seek.max>0)show(Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))*+seek.max);
    });
    seek.addEventListener("input",()=>show(+seek.value));
    for(const key of ["pointerleave","pointerup","blur","change"])seek.addEventListener(key,off);
    const options=rows=>rows.map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join("");
    function field(cls,label,rows){
      return '<label>'+label+'<select class="'+cls+'">'+options(rows)+'</select></label>';
    }
    function install(body){
      controls=document.createElement("div");
      controls.className="weeTools";
      controls.innerHTML='<small class="weeBuffer" role="status">Waiting for playback</small>'+
        field("weeSound","Sound",[["original","Original"],["dialogue","Clear dialogue"],["night","Night mode"]])+
        field("weeOffset","Subtitle timing",Array.from({length:21},(_,i)=>[(i-10)/2,i===10?"In sync":(i>10?"+":"")+(i-10)/2+" s"]))+
        field("weeSleep","Sleep timer",[0,15,30,45,60,90].map(n=>[n,n?n+" minutes":"Off"]))+
        (television()?field("weeCorner","Mini player",[["auto","Automatic"],["tl","Top left"],["tr","Top right"],["bl","Bottom left"],["br","Bottom right"]]):"")+
        '<small class="weeEffect" role="status"></small>';
      body.append(controls);
      const corner=controls.querySelector(".weeCorner");
      if(corner){
        corner.value=studio.get("corner","auto");
        corner.onchange=()=>studio.put("corner",corner.value,true);
      }
      const sleep=controls.querySelector(".weeSleep");
      sleep.onchange=()=>{
        clearTimeout(timer);
        deadline=+sleep.value?Date.now()+60000*+sleep.value:0;
        if(deadline)timer=setTimeout(()=>{
          deadline=0;sleep.value="0";command("pause");status("Sleep timer ended");
        },60000*+sleep.value);
      };
      controls.querySelector(".weeSound").onchange=e=>{mode=e.target.value;change()};
      controls.querySelector(".weeOffset").onchange=e=>{offset=+e.target.value;change()};
      links.player(screen);
      update({});
    }
    function status(s){if(controls)controls.querySelector(".weeEffect").textContent=s}
    function change(){
      if(el)apply(el,{mode,offset}).then(effect=>update({effect}));
      else if(attached)send("effects",{mode,offset});
    }
    function bind(v,peer=false,overlay=false){
      if(el&&el!==v)dispose(el);
      off();
      el=v;attached=peer;
      strip=!small&&v?filmstrip():null;
      projected=overlay&&!small;
      if(projected)send("filmstrip",{enabled:true});
      if(controls){
        controls.querySelector(".weeSound").value=mode="original";
        controls.querySelector(".weeOffset").value=offset=0;
        status("");update({});
      }
    }
    function update(data){
      if(!controls)return;
      if(el&&data.currentTime!==undefined){
        data=Object.assign({},data,inspect(el));
        strip?.sample(el);
      }
      if(data.effect){
        if(data.effect==="unavailable"){
          controls.querySelector(".weeSound").value=mode="original";status("Audio effects unavailable for this source");
        }else status("");
        if(!("buffer" in data))return;
      }
      if(!("buffer" in data)&&data.playing!==undefined)return;
      const sound=controls.querySelector(".weeSound"),captions=controls.querySelector(".weeOffset");
      sound.disabled=!data.effects;
      captions.disabled=!data.captions;
      const label=[Number.isInteger(data.height)&&data.height>0?data.height+"p":"",
        Number.isInteger(data.buffer)?data.buffer+" s buffered":"",
        deadline?"Sleep in "+Math.ceil((deadline-Date.now())/60000)+" min":""].filter(Boolean).join(" · ");
      const note=controls.querySelector(".weeBuffer");
      if(note.textContent!==label)note.textContent=label||"Source controls vary";
    }
    return {install,update,bind,off,destroy(){clearTimeout(timer);dispose(el);strip=null;tip.remove()}};
  }
  const health=()=>studio.get("health",{});
  function note(s,e){
    const record=health();
    const row=record[s]||{started:0,failed:0,stalled:0};
    row[e]++;row.last=Date.now();
    row.penalty=e==="started"?0:Math.min(8,(row.penalty||0)+(e==="failed"?3:1));
    record[s]=row;studio.put("health",record,true);
    if(user&&studio.get("metrics",false)&&db?.rpc){
      const p=television()?"tv":matchMedia("(pointer:coarse)").matches?"phone":"desktop";
      db.rpc("wee_report",{p,s,e}).then(()=>{},()=>{});
    }
  }
  function rank(id){
    const row=health()[id];
    return row&&Date.now()-row.last<1800000?row.penalty||0:0;
  }
  async function dashboard(){
    const stats=rows=>rows.map(x=>'<div class="stEntry"><b>'+esc(x.platform||"This device")+' · '+(x.source>=10?"Video "+(x.source-9):"Source "+x.source)+'</b><small>'+Number(x.started)+' starts · '+Number(x.failed)+' failed · '+Number(x.stalled)+' stalls</small></div>').join("")||"<p>No playback samples yet.</p>";
    const box=studio.panel("Playback health","Counts for this profile on this device.",
      stats(Object.entries(health()).map(([source,x])=>({...x,source:+source})))+
      (user?'<label class="stOpt"><input type="checkbox" '+(studio.get("metrics",false)?"checked":"")+'> Share aggregate playback counts</label><p>Public totals include only device category, source number and event. No viewing titles are included.</p>':"")+
      '<h3>All devices · last 7 days</h3><div class="stHealth" role="status">Checking shared counts…</div><div class="stCatalogue"></div>');
    if(user)box.querySelector("input").onchange=e=>studio.put("metrics",e.target.checked,true);
    const seen=new Set();let duplicate=0,incomplete=0;
    for(const t of catalog){
      if(seen.has(t.id))duplicate++;
      seen.add(t.id);
      if(!t.id||!t.title||!t.poster||!t.year||!t.genres?.length)incomplete++;
    }
    box.querySelector(".stCatalogue").innerHTML="<h3>Saved catalogue</h3><p>"+duplicate+" duplicate IDs · "+incomplete+" incomplete entries</p>";
    const result=await db?.rpc?.("wee_dashboard");
    if(box.isConnected)box.querySelector(".stHealth").innerHTML=Array.isArray(result?.data)?stats(result.data):"Shared counts unavailable.";
  }
  // All runtimes here are in seconds. Ignore unknown/live durations, and
  // allow for credits, broadcast speed and small differences between cuts.
  function wrongLength(seconds, duration) {
    if (!Number.isFinite(seconds) || seconds <= 0 ||
        !Number.isFinite(duration) || duration <= 0) return false;
    return Math.abs(seconds - duration) > Math.max(90, Math.min(900, seconds * .13));
  }
  // The numeric part of a TMDB ID alone is ambiguous. Only check fields that
  // identify the active media, never a provider's account or playback history.
  function wrongMedia(path, data, expected = {}) {
    if (!data || typeof data !== "object") return false;
    const [kind, id, season, episode] = path.split("/");
    const mediaType = data.mediaType ?? data.media_type ?? data.videoType ?? data.type;
    const type = typeof mediaType === "string" ? mediaType.toLowerCase() : "";
    if (["movie", "film"].includes(type) && kind !== "movie") return true;
    if (["tv", "series", "tvshow", "episode"].includes(type) && kind !== "tv") return true;
    const tmdb = data.tmdbId ?? data.tmdb_id;
    const number = n => (typeof n === "number" || typeof n === "string") && /^\d{1,10}$/.test(n) ? Number(n) : 0;
    if (number(tmdb) && number(tmdb) !== +id) return true;
    const title = typeof data.title === "string" ? data.title.slice(0,250) : "";
    if (kind === "movie") {
      const imdb = data.imdbId ?? data.imdb_id;
      if (expected.imdb && typeof imdb === "string" && /^tt\d{7,12}$/.test(imdb) &&
          imdb !== expected.imdb) return true;
      // Accept adjacent premiere and local release years. Only explicit
      // dates count, since a number such as 1917 can be the actual name.
      const year = number(data.releaseYear ?? data.year) ||
        number(/\(((?:18|19|20)\d{2})\)(?:\s|$)/.exec(title)?.[1]);
      if (year >= 1880 && year < 2100 && number(expected.year) &&
          Math.abs(year - number(expected.year)) > 1) return true;
    }
    const s = data.seasonNumber ?? data.season_number ?? data.season;
    const e = data.episodeNumber ?? data.episode_number ?? data.episode;
    if (kind === "tv" && ((number(s) && number(s) !== +season) || (number(e) && number(e) !== +episode))) return true;
    // Some film APIs supply s=1 and e=1 as defaults even for a film.
    // A labelled episode, unlike those two fields, is an explicit conflict.
    if (!title) return false;
    const tag = /\bS(?:eason)?\s*(\d{1,5})\s*[·.:–-]?\s*E(?:p(?:isode)?)?\s*(\d{1,5})\b/i.exec(title.replace(/_/g," "));
    return !!tag && (kind !== "tv" || +tag[1] !== +season || +tag[2] !== +episode);
  }
  return {apply,inspect,mount,note,rank,dashboard,filmstrip,wrongLength,wrongMedia};
})();
