// WeeRemote and WeeMovies Live use the same playback controls as the local viewer.
// Only catalogue IDs, bounded metadata and control values travel between screens.
const companion=(()=>{
  const root=()=>document.querySelector("#screen");
  const state=()=>root()?.playbackUI?.state?.();
  const cap=(n,max)=>Number.isFinite(n)?Math.min(max,Math.max(0,n)):0;
  const pretty=n=>[Math.floor(n/3600)||null,Math.floor(n%3600/60),Math.floor(n%60)]
    .filter(x=>x!==null).map((x,i)=>i?String(x).padStart(2,"0"):x).join(":");
  const codeName=code=>code?"S"+code.replace(":"," · E"):"Movie";
  const same=(a,b)=>a?.id===b?.id&&a?.episode===b?.episode;
  const pick=(t,episode="")=>({id:t.id,title:t.title.slice(0,130),poster:t.poster,back:t.back,
    year:t.year,genres:(t.genres||[]).slice(0,4),episode:series(t)?episode||selectedEpisode(t)||"1:1":""});
  function validate(x){
    if(!x||typeof x.id!=="string"||!/^t?[1-9]\d{0,9}$/.test(x.id)||typeof x.title!=="string"||!Array.isArray(x.genres))return;
    const t=titles.get(x.id)||safeTitle(x);
    if(!t||!allowed(t)||(series(t)&&!(typeof x.episode==="string"&&/^[1-9]\d{0,4}:[1-9]\d{0,4}$/.test(x.episode))))return;
    return pick(t,x.episode);
  }
  const item=(v)=>titles.get(v.id)||safeTitle(v);
  function current(){
    const s=state(),t=titles.get(s?.id);
    if(!t || !allowed(t)||!s?.id||!root()?.isConnected||!modal.open)return;
    return {...pick(t,s.episode),playing:s.playing,ready:s.ready,at:Math.floor(cap(s.position,86400)),duration:Math.floor(cap(s.duration,86400))};
  }
  function play(v,position,run){
    const t=run?.t||item(v);
    if(!t||!allowed(t))return;
    remember([t]);
    if(series(t))playSelected(t,v.episode);
    else if(playable(t))playTitle(t);
    else startEmbed(t);
    const screen=root();
    if(!screen)return;
    if(run)screen.channelRun=run;
    if(Number.isFinite(position)){
      // Apply after the receiving source has loaded its duration and handled resume.
      screen.transfer={id:t.id,episode:v.episode,at:cap(position,86400)};
    }
    return screen;
  }
  function ready(screen,s){
    const transfer=screen.transfer;
    if(!transfer||!s.ready||!s.playing||!s.duration||!same(transfer,s))return;
    delete screen.transfer;
    setTimeout(()=>{
      if(!screen.isConnected||!same(s,state()))return;
      const target=transfer.at<s.duration-1?transfer.at:0;
      if(Math.abs(state().position-target)>1)screen.playbackUI.command("seek",target);
      transfer.done?.();
    },240);
  }
  const controls=()=>({
    volume:root()?.querySelector(".soundLevel"),mute:root()?.querySelector(".soundToggle"),
    audio:root()?.querySelector('select[data-tv-choice="audio"]'),quality:root()?.querySelector(".resolution select")
  });
  const options=s=>!s||s.disabled?[]:Array.from(s.options).filter(o=>!o.disabled).slice(0,32)
    .map(o=>[o.value.slice(0,48),((o.parentElement.label?o.parentElement.label+" · ":"")+o.text).slice(0,90)]);
  function attachTV(r){
    r.queue=[];
    let previous="",lastSent=0,seq=0,update;
    // Keep only recent receipts. Repeating a lost tap must not toggle twice.
    r.receipts=new Map();
    r.push=(force,ack,ok)=>{
      if(r.closed||r.ending||!r.ready||viewer.kids)return;
      const v=current()||null,ctrl=controls(),q=ctrl.quality,a=ctrl.audio;
      const snapshot={v,queue:r.queue,volume:ctrl.volume&&!ctrl.volume.hidden?+ctrl.volume.value:null,
        muted:ctrl.mute?.getAttribute("aria-pressed")==="true",audio:options(a),track:a?.value,
        levels:options(q),quality:q?.value};
      const sig=JSON.stringify(snapshot);
      if(!force&&sig===previous&&Date.now()-lastSent<8000)return;
      previous=sig;lastSent=Date.now();
      r.send({type:"screen",token:r.token,seq:++seq,ack,ok,...snapshot});
    };
    r.network=online=>{if(online)r.push(true)};
    r.change=()=>{
      if(!update)update=setTimeout(()=>{update=null;r.push(false)},90);
    };
    r.cleanup=()=>clearTimeout(update);
    r.pulse=setInterval(()=>r.push(false),2000);
  }
  function receive(r,msg){
    const id=Number.isSafeInteger(msg.request)&&msg.request>0?msg.request:null;
    if(id&&r.receipts.has(id))return r.push(true,id,r.receipts.get(id));
    // Ignore out-of-order commands after a newer gesture has taken effect.
    if(id&&id<=r.highest)return r.push(true,id,false);
    const c=controls(),x=validate(msg.entry),i=msg.index;
    let ok=true;
    const ui=root()?.playbackUI;
    const target=msg.target;
    if(target&&!same(target,current()))ok=false;
    else switch(msg.action){
      case "refresh":break;
      case "toggle":case "play":case "pause":case "back10":case "forward10":
        if(!ui?.state?.().ready)ok=false;
        else ui.command(msg.action);
        break;
      case "send":
        if(receiveTitle(msg.value,true))receiveTitle(msg.value);else ok=false;
        break;
      case "volume":
        if(c.volume&&!c.volume.hidden&&Number.isInteger(msg.value)){
          c.volume.value=String(cap(msg.value,100));c.volume.dispatchEvent(new Event("input"));
          c.volume.dispatchEvent(new Event("change"));
        }else ok=false;
        break;
      case "mute":if(c.mute)c.mute.click();else ok=false;break;
      case "audio":case "quality":{
        const selector=c[msg.action];
        if(options(selector).some(([key])=>key===msg.value)){
          selector.value=msg.value;selector.dispatchEvent(new Event("change",{bubbles:true}));
        }else ok=false;
        break;
      }
      case "seek":
        if(Number.isFinite(msg.value)&&ui?.state?.().duration)ui.command("seek",cap(msg.value,ui.state().duration));
        else ok=false;
        break;
      case "load":ok=!!(x&&play(x,cap(msg.at,86400)));break;
      case "enqueue":
        if(!x||r.queue.length>=12||r.queue.some(v=>same(x,v)))ok=false;
        else r.queue.push(x);
        break;
      case "remove":case "next":
        if(Number.isInteger(i)&&r.queue[i]&&same(x,r.queue[i])){
          if(msg.action==="next")ok=!!play(r.queue[i],0);
          if(ok)r.queue.splice(i,1);
        }else ok=false;
        break;
      case "take":
        if(x&&same(x,current()))ui.command("pause");else ok=false;
        break;
      case "tune":
        if(Number.isInteger(i)&&lineup().some(row=>row.id===i))tune(i,!!msg.start);
        else ok=false;
        break;
      default:ok=false;
    }
    if(id){
      r.highest=id;r.receipts.set(id,ok);
      if(r.receipts.size>64)r.receipts.delete(r.receipts.keys().next().value);
    }
    r.push(true,id,ok);
  }
  const linked=r=>!r.closed&&r.ready&&r.last&&Date.now()-r.last<16000;
  function watch(r){
    r.pending=new Map();r.serial=0;
    const fail=()=>{for(const done of r.pending.values())done(false)};
    let probe=0,rejoinAt=0;
    r.check=()=>{
      if(!r.ready||r.closed)return;
      probe=Date.now();r.send({type:"remote",action:"refresh",token:r.token});
    };
    r.network=online=>{
      // A brief app switch just needs a refresh. Only replace controls when stale.
      if(!online||!linked(r))r.last=0;
      r.waitSince=Date.now();r.draw?.();
      if(!online)fail();
      else r.check();
    };
    r.waitSince=Date.now();
    r.cleanup=()=>{fail();r.onEnd?.();r.draw=r.tick=r.handoff=null};
    r.pulse=setInterval(()=>{
      if(document.hidden||r.closed)return;
      const now=Date.now(),age=now-(r.last||r.waitSince);
      if(!linked(r)){
        r.draw?.();
        if(age>22000&&now-rejoinAt>30000&&navigator.onLine){rejoinAt=now;r.rejoin()}
        else if(now-probe>=4000)r.check();
      }else if(r.info?.now?.playing)r.tick?.();
    },1000);
  }
  function send(r,action,fields={}){
    if(r.closed||!r.ready)return Promise.resolve(false);
    const packet={type:"remote",token:r.token,action,...fields};
    if(action==="end"||action==="refresh")return r.send(packet);
    if(!linked(r)){r.check();return Promise.resolve(false)}
    if(r.protocol!==2)return r.send(packet); // TVs running the previous release
    const request=++r.serial;
    const v=r.info?.now;
    if(v&&["toggle","play","pause","back10","forward10","volume","mute","seek","audio","quality"].includes(action))
      packet.target={id:v.id,episode:v.episode};
    packet.request=request;
    return new Promise(resolve=>{
      let timer,attempt=0;
      const finish=ok=>{
        clearTimeout(timer);
        r.pending.delete(request);resolve(ok);
      };
      const deliver=()=>{
        if(!linked(r)||attempt>=2){
          finish(false);
          if(!r.closed){r.last=0;r.waitSince=Date.now();r.draw?.();r.check()}
          return;
        }
        timer=setTimeout(deliver,++attempt===1?1250:2250);
        r.send(packet);
      };
      r.pending.set(request,finish);deliver();
    });
  }
  function status(r,p){
    r.pending?.get(p.ack)?.(p.ok===true);
    if(Number.isSafeInteger(p.seq)){
      if(p.seq<=r.sequence)return;
      r.sequence=p.seq;
    }
    const v=validate(p.v);
    const pairs=x=>Array.isArray(x)?x.filter(a=>Array.isArray(a)&&a.length===2&&a.every(y=>typeof y==="string"&&y.length<=100)).slice(0,32):[];
    r.info={now:v?{...v,at:cap(p.v.at,86400),duration:cap(p.v.duration,86400),playing:p.v.playing===true,ready:p.v.ready===true}:null,
      queue:Array.isArray(p.queue)?p.queue.slice(0,12).map(validate).filter(Boolean):[],
      audio:pairs(p.audio),track:p.track,levels:pairs(p.levels),quality:p.quality,
      volume:p.volume===null?null:cap(p.volume,100),muted:p.muted===true};
    r.last=Date.now();r.draw?.();
    if(r.handoff&&r.info.now?.playing&&same(r.handoff.entry,r.info.now)&&Math.abs(r.info.now.at-r.handoff.entry.at)<8){
      if(r.handoff.screen.isConnected&&same(current(),r.handoff.entry)){
        r.handoff.screen.playbackUI.command("pause");
        r.handoff.button.textContent="Playing on TV";
      }
      r.handoff=null;
    }
  }
  async function transfer(r,screen,button){
    const entry=current();if(!entry||!entry.ready||r.closed){button.textContent="Playback unavailable";return}
    r.handoff={screen,entry,button};button.textContent="Connecting to TV…";
    const sent=await send(r,"load",{entry,at:entry.at});
    if(!sent)button.textContent="TV unavailable";
    setTimeout(()=>{
      if(r.handoff?.entry===entry){r.handoff=null;button.textContent="Retry on TV"}
    },30000);
  }
  function controller(r){
    if(r.closed||viewer.kids)return;
    const box=studio.panel("WeeRemote","",'<div class="wrStatus" aria-live="polite"><i></i><span>Checking TV…</span><button type="button" data-cmd="retry">Retry</button></div>'+
      '<div class="wrTabs">'+["Remote","Search","Queue","Cast"].map((name,i)=>'<button data-tab="'+i+'">'+name+'</button>').join("")+'</div>'+
      '<div class="wrMain"></div><p role="status"></p><button data-cmd="end" class="wrLeave">Disconnect TV</button>',"weeRemote");
    const main=box.querySelector(".wrMain"),note=box.querySelector("[role=status]");
    let tab,revision=0,timer,last="",focusEntry,busy=false,feedback;
    const isOpen=()=>box.isConnected&&!!box.closest("dialog[open]");
    const tell=s=>{
      clearTimeout(feedback);note.textContent=s;
      if(s)feedback=setTimeout(()=>{note.textContent=""},3600);
    };
    const goto=n=>{
      clearTimeout(timer);revision++;tab=n;last="";focusEntry=null;tell("");
      box.querySelectorAll("[data-tab]").forEach(b=>b.setAttribute("aria-pressed",String(+b.dataset.tab===n)));
      main.replaceChildren();
      if(n===1)search();
      else draw();
    };
    const action=(name,text,cls="")=>'<button type="button" data-cmd="'+name+'" class="'+cls+'">'+text+'</button>';
    const tile=v=>'<div class="wrCard">'+(v.poster?'<img alt="" src="'+esc(v.poster)+'">':"")+
      '<div><small>'+esc(codeName(v.episode))+(v.year?" · "+esc(v.year):"")+'</small><h3>'+esc(v.title)+'</h3></div></div>';
    const command=async(name,fields={})=>{
      const ok=await send(r,name,fields);
      if(!ok&&!r.closed&&isOpen()&&(linked(r)||tab!==0||focusEntry))
        tell(linked(r)?"The TV couldn’t do that. Check the current title and try again.":"No confirmation from the TV. Check the connection.");
      return ok;
    };
    const select=(label,name,rows,value)=>!rows.length?"":'<label>'+label+'<select data-choose="'+name+'">'+rows.map(([id,text])=>
      '<option value="'+esc(id)+'" '+(value===id?"selected":"")+'>'+esc(text)+'</option>').join("")+'</select></label>';
    const connection=box.querySelector(".wrStatus");
    const retry=connection.querySelector("button");
    function tick(){
      if(!isOpen()||tab!==0||focusEntry)return;
      const v=r.info?.now,seek=main.querySelector(".wrScrub input");
      if(!seek||!v||!v.duration||seek.matches(":active")||!linked(r))return;
      const at=Math.min(v.duration,v.at+(v.playing?Math.min(2,Math.floor((Date.now()-r.last)/1000)):0));
      seek.value=at;
      main.querySelector(".wrScrub span").textContent=pretty(at);
    }
    r.tick=tick;
    function draw(){
      if(!isOpen())return;
      const data=r.info||{queue:[]},v=data.now;
      const tabs=box.querySelectorAll("[data-tab]");
      tabs[2].textContent="Queue"+(data.queue.length?" · "+data.queue.length:"");
      const online=!!linked(r);
      const label=online?"Connected to TV":!navigator.onLine?"Phone offline":!r.info&&Date.now()-r.waitSince<3500?"Checking TV…":"Waiting for TV…";
      if(connection.querySelector("span").textContent!==label)connection.querySelector("span").textContent=label;
      connection.classList.toggle("online",online);
      retry.hidden=online||label==="Checking TV…";
      box.classList.toggle("wrOffline",!online);
      const tag=$("#sessionTag");
      const tagText=online?"Open WeeRemote":"WeeRemote · Reconnecting";
      if(tag&&tag.textContent!==tagText)tag.textContent=tagText;
      if(!online&&tab===0&&!focusEntry){
        if(last!=="waiting"){
          last="waiting";tell("");main.innerHTML='<div class="wrIdle">'+studio.mark("tv")+'<h3>Checking the TV</h3><p>Keep WeeMovies open on the TV. Controls will return as soon as it responds.</p><p>If the TV was restarted, disconnect and scan a new code.</p></div>';
        }
        return;
      }
      if(tab===1||focusEntry)return;
      const key=JSON.stringify([tab,v?.id,v?.episode,tab===2?data.queue:null]);
      if(key!==last){
        last=key;revision++;
        if(tab===2){
          main.innerHTML=data.queue.map((entry,i)=>'<div class="wrQueued" data-i="'+i+'">'+tile(entry)+
            '<div>'+action("next","Play now")+action("remove","Remove")+'</div></div>').join("")||
            '<p>Search for a title and choose Add to queue. It plays after the current programme.</p>';
        }else if(!v){
          main.innerHTML='<div class="wrIdle">'+studio.mark("tv")+'<h3>Ready to watch</h3><p>Browse on your phone. Only what you play appears on the TV.</p>'+action("browse","Find something to watch","wrPrimary")+'</div>';
        }else if(tab===3){
          const rev=revision;
          main.innerHTML=tile(v)+'<p>Finding cast…</p>';
          api("cast/"+path(v)).then(people=>{
            if(rev!==revision||!isOpen())return;
            main.innerHTML=tile(v)+(people?.length?'<div class="wrPeople">'+people.map(person=>'<div>'+(person.photo?'<img alt="" loading="lazy" src="'+esc(person.photo)+'">':"")+'<b>'+esc(person.name)+'</b><small>'+esc(person.role)+'</small></div>').join("")+'</div>':"<p>Cast details unavailable.</p>");
          });
        }else{
          main.innerHTML=tile(v)+'<div class="wrScrub"><input aria-label="TV playback position" type="range" min="0" step="1"><div><span></span><span></span></div></div>'+
            '<div class="wrTransport">'+action("back10","−10 s")+action("toggle","Play","wrPrimary")+action("forward10","+10 s")+'</div>'+
            '<div class="wrVolume">'+action("mute","Mute")+'<input type="range" min="0" max="100" aria-label="TV volume"><small></small></div>'+
            '<div class="wrOptions"></div><div class="wrMore">'+(series(v)?action("episodes","Episodes"):"")+action("take","Watch on phone")+'</div>';
        }
      }
      if(tab!==0||!v)return;
      const btn=main.querySelector("[data-cmd=toggle]");
      if(btn.dataset.playing!==String(v.playing)){
        btn.innerHTML=icon(v.playing?"pause":"play",27);
        btn.dataset.playing=String(v.playing);
      }
      for(const button of main.querySelectorAll(".wrTransport button"))button.disabled=!v.ready;
      main.querySelector("[data-cmd=take]").disabled=!v.ready;
      main.querySelector(".wrTransport").setAttribute("aria-busy",String(!v.ready));
      btn.setAttribute("aria-label",v.playing?"Pause":"Play");
      const seek=main.querySelector(".wrScrub input");
      seek.disabled=!v.ready||!v.duration;
      if(!seek.matches(":active")){
        seek.max=v.duration;seek.value=v.at;
        main.querySelector(".wrScrub span").textContent=pretty(v.at);
      }
      main.querySelector(".wrScrub span:last-child").textContent=pretty(v.duration);
      main.querySelector("[data-cmd=mute]").textContent=data.muted?"Unmute":"Mute";
      const vol=main.querySelector(".wrVolume input");
      vol.disabled=data.volume===null;
      if(!vol.matches(":active")){
        vol.value=data.volume||0;
        main.querySelector(".wrVolume small").textContent=data.volume===null?"Device":data.volume+"%";
      }
      const opt=main.querySelector(".wrOptions"),html=select("Audio","audio",data.audio,data.track)+select("Quality","quality",data.levels,data.quality);
      if(opt.dataset.key!==html&&!opt.contains(document.activeElement)){opt.innerHTML=html;opt.dataset.key=html}
    }
    function search(){
      main.innerHTML='<input aria-label="Search on phone" type="search" placeholder="Search movies and TV shows" maxlength="90" autocomplete="off">'+action("live","WeeMovies Live · Now & Next")+'<div class="wrResults"></div>';
      const input=main.querySelector("input"),results=main.lastElementChild;
      input.value=r.term||"";
      let found=[];
      async function find(){
        const rev=++revision,q=input.value.trim();
        r.term=q;
        results.textContent="Searching…";
        const list=q?(await catalogPage({q,kind:"all",page:1})).items:regionalTitles();
        if(rev!==revision||!results.isConnected)return;
        const exact=x=>Number(x.title.toLowerCase()===q.toLowerCase());
        found=remember(list.filter(allowed).sort((a,b)=>exact(b)-exact(a)).slice(0,24));
        results.innerHTML=found.map((x,i)=>'<button data-pick="'+i+'">'+tile(pick(x))+'</button>').join("")||"<p>No results. Try another title.</p>";
      }
      input.oninput=()=>{clearTimeout(timer);revision++;timer=setTimeout(find,300)};
      results.onclick=e=>{const b=e.target.closest("[data-pick]");if(b)choose(pick(found[b.dataset.pick]))};
      find();input.focus({preventScroll:true});
    }
    async function choose(v){
      const rev=++revision;
      focusEntry={...v};
      const saved=progress(v);
      const resume=!!saved&&!saved.done&&saved.position>5&&saved.episode===v.episode;
      main.innerHTML=action("back","‹ Back")+tile(v)+'<div class="wrEpisodes"></div><div class="wrMore">'+action("load","Play on TV","wrPrimary")+action("enqueue","Add to queue")+(resume?action("resume","Resume on TV · "+pretty(saved.position)):"")+'</div>';
      if(!series(v))return;
      const slot=main.querySelector(".wrEpisodes"),[s,e]=v.episode.split(":").map(Number);
      slot.textContent="Finding episodes…";
      const seasons=await api("show/"+v.id.slice(1));
      if(rev!==revision||!slot.isConnected)return;
      if(!seasons?.length){slot.textContent="Episode list unavailable. "+codeName(v.episode);return}
      slot.innerHTML=select("Season","season",seasons.map(x=>[String(x.number),"Season "+x.number]),String(s))+'<div></div>';
      const season=slot.querySelector("select"),episode=slot.lastElementChild;
      const show=async()=>{
        const number=+season.value;
        const buttons=main.querySelectorAll(".wrMore button");buttons.forEach(btn=>btn.disabled=true);
        const items=await api("show/"+v.id.slice(1)+"/"+number);
        if(rev!==revision||!slot.isConnected||+season.value!==number)return;
        if(!items?.length){episode.textContent="Episode list unavailable.";return}
        episode.innerHTML=select("Episode","episode",items.map(x=>[String(x.number),"E"+x.number+(x.name?" · "+x.name:"")]),String(number===s?e:1));
        const ep=episode.querySelector("select");
        ep.onchange=()=>{
          focusEntry.episode=season.value+":"+ep.value;
          const resumeButton=main.querySelector("[data-cmd=resume]");
          if(resumeButton)resumeButton.hidden=focusEntry.episode!==v.episode;
        };
        ep.onchange();buttons.forEach(btn=>btn.disabled=false);
      };
      season.onchange=show;show();
    }
    box.onclick=async e=>{
      const b=e.target.closest("button");if(!b)return;
      if(b.dataset.tab!==undefined)return goto(+b.dataset.tab);
      const a=b.dataset.cmd,v=r.info?.now;if(!a)return;
      if(a==="retry"){
        if(!r.ready)r.rejoin();else r.check();
        tell("Checking the TV connection…");return;
      }
      if(a==="end"){
        b.disabled=true;
        await Promise.race([send(r,"end"),new Promise(done=>setTimeout(done,950))]);
        if(links.session()===r){links.disconnect();if(isOpen())box.closest("dialog").close()}
        return;
      }
      if(a==="browse")return goto(1);
      if(a==="live")return guide();
      if(a==="back")return goto(tab);
      if(a==="episodes"&&v)return choose(v);
      if(!linked(r)){r.check();tell("Waiting for the TV to reconnect.");return}
      if(a==="take"&&v){
        const target=play(v,v.at);
        if(target?.transfer)target.transfer.done=()=>send(r,"take",{entry:v});
        return;
      }
      if(a==="load"||a==="resume"||a==="enqueue"){
        if(!focusEntry||busy)return;
        if(a==="enqueue"&&r.info?.queue.some(v=>same(v,focusEntry)))return tell("Already in the queue.");
        if(a==="enqueue"&&r.info?.queue.length>=12)return tell("Queue full. Remove a title first.");
        const entry={...focusEntry},rev=revision;
        busy=true;b.disabled=true;
        const ok=await command(a==="resume"?"load":a,{entry,at:a==="resume"?progress(entry)?.position:0});
        busy=false;b.disabled=false;
        if(ok&&rev===revision&&isOpen()){
          goto(a==="enqueue"?2:0);tell(a==="enqueue"?"Queued on TV":"Sent to TV");
        }
        return;
      }
      if(a==="next"||a==="remove"){
        const index=+b.closest("[data-i]").dataset.i;
        return command(a,{index,entry:r.info.queue[index]});
      }
      if(a==="toggle"){
        if(b.dataset.sending)return;
        b.dataset.sending="1";await command(a);delete b.dataset.sending;
      }else command(a);
    };
    main.oninput=e=>{
      if(e.target.closest(".wrVolume"))main.querySelector(".wrVolume small").textContent=e.target.value+"%";
      if(e.target.closest(".wrScrub"))main.querySelector(".wrScrub span").textContent=pretty(+e.target.value);
    };
    main.onchange=e=>{
      const el=e.target;
      if(el.closest(".wrVolume"))command("volume",{value:+el.value});
      if(el.closest(".wrScrub"))command("seek",{value:+el.value});
      if(["quality","audio"].includes(el.dataset.choose))command(el.dataset.choose,{value:el.value});
    };
    r.draw=draw;
    r.onEnd=()=>{
      clearTimeout(timer);clearTimeout(feedback);revision++;
      if(!isOpen())return;
      box.querySelector(".wrTabs").hidden=true;box.querySelector(".wrLeave").hidden=true;note.textContent="";
      connection.classList.remove("online");connection.querySelector("span").textContent="Disconnected";
      retry.hidden=true;
      main.innerHTML='<div class="wrIdle">'+studio.mark("tv")+'<h3>Pairing ended</h3><p>Scan a fresh code from the TV to reconnect.</p>'+action("again","Pair again","wrPrimary")+'</div>';
      box.onclick=e=>{if(e.target.closest("[data-cmd=again]"))links.remote()};
    };
    goto(0);r.check();
  }

  // Deterministic UTC schedule, local clock labels. Joining opens one title.
  // Each title belongs to one station for the entire rotation. Deduplicating
  // just the visible rows would change the schedule as other channels advance.
  let schedule;
  function rotations(){
    const key=JSON.stringify([viewer.kids,preferredLanguage]);
    if(schedule?.key===key)return schedule.stations;
    const ids=new Set(),names=new Set(),stations=[];
    const art=(path,width)=>"https://image.tmdb.org/t/p/w"+width+path;
    for(const [id,[name,entries]] of liveProgrammes.entries()){
      const programmes=[];
      for(const [key,title,year,language,genres,minutes,poster,back,rating] of entries){
        const normal=title.trim().toLowerCase();
        if(ids.has(key)||names.has(normal)||(preferredLanguage&&language!==preferredLanguage))continue;
        const t={id:key,title,year,language,genres,rating,poster:art(poster,342),back:art(back,780)};
        if(!allowed(t))continue;
        if(series(t)){
          if(!Array.isArray(minutes)||!minutes.length||!minutes.every(m=>Number.isInteger(m)&&m>0))continue;
        }else{
          if(!Number.isInteger(minutes)||minutes<60)continue;
          t.duration=Math.floor(minutes/60)+"h "+minutes%60+"m";
        }
        ids.add(key);names.add(normal);
        programmes.push({t,runs:series(t)?minutes:[minutes]});
      }
      if(programmes.length<2)continue;
      // Rotate through the series in episode order. The guide never uses a
      // viewer's last episode as the episode being broadcast.
      const slots=[];
      let total=0;
      for(let n=0;n<Math.max(...programmes.map(p=>p.runs.length));n++){
        for(const {t,runs} of programmes){
          if(n>=runs.length)continue;
          const ms=runs[n]*60000;
          slots.push({t,ms,episode:series(t)?"1:"+(n+1):""});
          total+=ms;
        }
      }
      stations.push({id,name,slots,total});
    }
    schedule={key,stations};
    return stations;
  }
  const clock=ms=>new Date(ms).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"});
  function lineup(at=Date.now()){
    return rotations().map(({id,name,slots,total})=>{
      let elapsed=((at+id*37*60000)%total+total)%total;
      let n=0;
      while(n<slots.length-1&&elapsed>=slots[n].ms){elapsed-=slots[n].ms;n++}
      const current=slots[n],next=slots[(n+1)%slots.length];
      return {id,name,t:current.t,episode:current.episode,next:next.t,nextEpisode:next.episode,
        start:at-elapsed,end:at+current.ms-elapsed,offset:Math.floor(elapsed/1000),
        percent:Math.floor(100*elapsed/current.ms)};
    });
  }
  const programmeLabel=(t,episode)=>esc(t.title)+(episode?' <small class="wlEpisode">'+esc(codeName(episode))+'</small>':"");
  function tune(id,restart=false){
    const channel=lineup().find(x=>x.id===id);if(!channel)return;
    playSlot(channel,restart);
  }
  function playSlot(channel,restart){
    const screen=play(pick(channel.t,channel.episode),restart?0:channel.offset,channel);
    if(!screen)return;
    const heading=screen.querySelector(".filmhead h2");
    if(heading){const tag=document.createElement("span");tag.className="wlOn";tag.textContent=channel.name+(channel.episode?" · "+codeName(channel.episode):"");heading.prepend(tag)}
    // When joining live, move to the next slot on the schedule. Start over
    // plays the full programme and rejoins at its actual end.
    if(!restart){
      screen.channelTimer=setTimeout(()=>{
        if(!screen.isConnected||!modal.open||!state()?.playing||screen.transfer)return;
        if(links.session()?.approved&&links.session()?.queue?.length)ended(screen);
        else tune(channel.id);
      },Math.max(1000,channel.end-Date.now()+500));
    }
  }
  function ended(screen){
    const r=links.session();
    if(r?.approved&&r.queue?.length){
      const next=r.queue.shift();play(next,0);r.push(true);return true;
    }
    const channel=screen?.channelRun;
    if(!channel||!screen.isConnected)return false;
    clearTimeout(screen.channelTimer);
    const now=lineup().find(x=>x.id===channel.id);
    if(!now)return false;
    if(now.start>=channel.end)tune(channel.id);
    else{
      // Encodes often finish shortly before their scheduled slot.
      const next=lineup(channel.end+500).find(x=>x.id===channel.id);
      if(!next)return false;
      playSlot(next,true);
    }
    return true;
  }
  function guide(){
    const box=studio.panel("WeeMovies Live","",'<div class="wlHero"></div><div class="wlGuide"></div><small class="wlCaption">Films and TV shows · Local times · Programme lengths and availability may vary.</small>',"weeLive");
    let rows=lineup(),active=rows[0]?.id;
    const hero=box.querySelector(".wlHero"),guide=box.querySelector(".wlGuide");
    if(!rows.length){
      hero.innerHTML='<p>No channels for this language yet. Choose English or Any language in your profile.</p><button class="secondary" data-st="account">Viewing preferences</button>';return;
    }
    const number=id=>String(id+1).padStart(2,"0");
    function feature(){
      const c=rows.find(x=>x.id===active);
      if(!c)return;
      hero.innerHTML='<img alt="" src="'+esc(c.t.back||c.t.poster)+'"><div><small><b>● LIVE</b> '+number(c.id)+' · '+esc(c.name)+'</small><h3>'+esc(c.t.title)+'</h3>'+
        '<span>'+(c.episode?codeName(c.episode):esc(c.t.year))+' · '+clock(c.start)+' – '+clock(c.end)+' · '+Math.max(1,Math.ceil((c.end-Date.now())/60000))+' min left</span>'+
        '<div class="wlActions"><button data-tune="now">'+icon("play",19)+' Watch live</button><button data-tune="start">Start over</button>'+
        (links.session()?.controller?'<button data-tune="tv">Play on TV</button>':"")+'</div></div>';
      for(const b of guide.querySelectorAll("[data-channel]"))b.setAttribute("aria-pressed",String(+b.dataset.channel===active));
    }
    function draw(){
      guide.innerHTML='<div><span>Channel</span><span>Now</span><span>Next</span></div>'+rows.map(c=>
        '<button data-channel="'+c.id+'"><b><i>'+number(c.id)+'</i> '+esc(c.name)+'</b><span>'+programmeLabel(c.t,c.episode)+'<progress max="100" value="'+c.percent+'"></progress></span><span><small>'+clock(c.end)+'</small>'+programmeLabel(c.next,c.nextEpisode)+'</span></button>').join("");
      feature();
    }
    draw();
    const highlight=b=>{if(b&&+b.dataset.channel!==active){active=+b.dataset.channel;feature()}};
    guide.addEventListener("focusin",e=>highlight(e.target.closest("[data-channel]")));
    guide.onclick=e=>{const b=e.target.closest("[data-channel]");if(!b)return;highlight(b);
      if(television())tune(active);else hero.querySelector("[data-tune]").focus()};
    hero.onclick=e=>{
      const mode=e.target.closest("[data-tune]")?.dataset.tune;
      if(!mode)return;
      if(mode==="tv"&&links.session()?.controller){
        const r=links.session();
        send(r,"tune",{index:active}).then(ok=>{if(ok&&!r.closed&&box.isConnected)controller(r)});
        return;
      }
      tune(active,mode==="start");
    };
    const timer=setInterval(()=>{
      if(!box.isConnected||!box.closest("dialog[open]")){clearInterval(timer);return}
      if(document.hidden)return;
      const focus=box.contains(document.activeElement)?document.activeElement.dataset:null;
      rows=lineup();draw();
      if(focus?.channel||focus?.tune)box.querySelector(focus.channel?'[data-channel="'+focus.channel+'"]':'[data-tune="'+focus.tune+'"]')?.focus({preventScroll:true});
    },30000);
    box.closest("dialog").addEventListener("close",()=>clearInterval(timer),{once:true});
    if(television())hero.querySelector("[data-tune]").focus({preventScroll:true});
  }
  return {controller,receive,attachTV,watch,send,ready,status,current,guide,lineup,tune,ended,transfer};
})();
