// Invite-only sessions. Fragments are removed before the UI opens.
// Private invitations are scanned locally or sealed to the approved phone.
const links=(()=>{
  const {panel,button,compact,grid}=studio;
  const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");
  const decode=s=>Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")),c=>c.charCodeAt(0));
  const secret=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
  const base=()=>location.origin==="https://hob32.github.io"||location.origin==="https://weemovies.online"?"https://weemovies.online/":location.origin+location.pathname;
  let active;
  const current=()=>$("#screen")?.playbackUI;
  function unpair(){
    const r=active;
    if(!r?.approved)return disconnect();
    r.ending=true;
    clearInterval(r.pulse);
    Promise.race([r.send({type:"bye",token:r.token}),new Promise(done=>setTimeout(done,1200))])
      .finally(()=>{if(active===r)disconnect()});
  }
  function disconnect(){
    if(!active)return;
    const r=active;active=null;
    clearInterval(r.pulse); clearTimeout(r.timeout);
    r.closed=true;r.closeLobby?.();r.detach?.();r.cleanup?.();updatePlayerButton();
    r.channel && db.removeChannel(r.channel);
    $("#sessionTag")?.remove();
    r.box?.querySelectorAll(".endSharing").forEach(n=>n.remove());
    document.querySelectorAll(".settingsBody .endSharing").forEach(n=>n.remove());
  }
  function tag(label) {
    let b=$("#sessionTag");
    if(!b) {b=document.createElement("button");b.id="sessionTag";document.body.append(b)}
    b.textContent=label+" · End";
    b.onclick=unpair;
    if(active?.controller){b.textContent="Open WeeRemote";b.onclick=()=>remote()}
  }
  async function connect(code,label,box,receive,ready,lifetime=7200000){
    disconnect();
    const status=box.querySelector("[role=status]");
    if(!db?.channel||!crypto.subtle){status.textContent="This device needs a secure connection and an updated browser.";return}
    const [id,raw]=code.split(".");
    const r=active={code,label,box,created:Date.now()};
    box.closest("dialog")?.addEventListener("close",()=>{
      if(active===r && !r.approved && !r.controller && !r.party)disconnect();
    },{once:true});
    const key=await crypto.subtle.importKey("raw",decode(raw),"AES-GCM",false,["encrypt","decrypt"]);
    if(active!==r)return;
    const name="wee-screen-"+id;
    const received=new Set();
    r.send=async packet=>{
      const room=r.channel;
      if(active!==r||!r.ready||!room)return false;
      try{
        const nonce=crypto.getRandomValues(new Uint8Array(12));
        const data=new TextEncoder().encode(JSON.stringify({...packet,time:Date.now()}));
        const cipher=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce},key,data));
        if(active!==r||!r.ready||r.channel!==room)return false;
        return await room.send({type:"broadcast",event:"packet",payload:{n:encode(nonce),d:encode(cipher)}})==="ok";
      }catch{return false}
    };
    async function read({payload}){
      if(active!==r||typeof payload?.d!=="string"||payload.d.length>32000||typeof payload.n!=="string"||payload.n.length!==16||received.has(payload.n))return;
      try{
        const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(payload.n)},key,decode(payload.d));
        const packet=JSON.parse(new TextDecoder().decode(plain));
        if(active!==r||received.has(payload.n)||!Number.isFinite(packet.time)||Math.abs(packet.time-Date.now())>90000)return;
        received.add(payload.n);if(received.size>300)received.delete(received.values().next().value);
        await receive(packet,r);
      }catch{/* Ignore invalid packets and expired invites. */}
    }
    const remoteRoom=label==="Phone"||label==="Pairing";
    function subscribe(){
      if(active!==r)return;
      const room=r.channel=db.channel(name,{config:{broadcast:{self:false,ack:true}}});
      room.on("broadcast",{event:"packet"},packet=>{if(room===r.channel)return read(packet)}).subscribe(state=>{
        if(active!==r||room!==r.channel)return;
        r.ready=state==="SUBSCRIBED";
        if(r.ready){
          clearTimeout(r.retry);r.failures=0;
          if(!remoteRoom||r.controller||r.approved)tag(r.approved?"Phone paired":label);
          if(!remoteRoom)status.textContent="Connected";
          ready?.(r);
        }else if(remoteRoom){
          r.network?.(false);
          if(!r.controller&&!r.approved)status.textContent="Reconnecting…";
          // Give the SDK a chance to resume before replacing a closed channel.
          clearTimeout(r.retry);
          r.retry=setTimeout(r.rejoin,Math.min(30000,4000*2**(r.failures||0)));
        }else status.textContent="Connection interrupted. Reopen the invitation to retry.";
      });
    }
    if(remoteRoom){
      r.rejoin=async()=>{
        if(active!==r||r.rejoining||!navigator.onLine)return;
        r.rejoining=true;clearTimeout(r.retry);
        r.failures=(r.failures||0)+1;
        const old=r.channel;r.channel=null;r.ready=false;
        r.network?.(false);
        try{if(old)await db.removeChannel(old)}catch{/* This socket may have gone away during sleep. */}
        r.rejoining=false;
        subscribe();
      };
      const wake=()=>{
        if(active!==r||document.hidden)return;
        if(Date.now()>=r.expires)return r.expire();
        if(!r.ready)r.rejoin();
        else r.network?.(true);
      };
      const offline=()=>{
        r.ready=false;r.network?.(false);
        if(!r.approved&&!r.controller)status.textContent="Offline. Waiting for the network…";
      };
      document.addEventListener("visibilitychange",wake);
      window.addEventListener("pageshow",wake);
      window.addEventListener("online",wake);
      window.addEventListener("offline",offline);
      r.detach=()=>{
        clearTimeout(r.retry);clearInterval(r.countdown);
        document.removeEventListener("visibilitychange",wake);
        window.removeEventListener("pageshow",wake);
        window.removeEventListener("online",wake);
        window.removeEventListener("offline",offline);
      };
    }
    r.expire=()=>{
      if(active!==r)return;
      status.textContent="Session expired.";
      r.onExpire?.();
      disconnect();
    };
    r.extend=ms=>{
      clearTimeout(r.timeout);
      r.expires=Date.now()+ms;r.timeout=setTimeout(r.expire,ms);
    };
    r.extend(lifetime);
    subscribe();
    return r;
  }
  const invite=()=>crypto.randomUUID()+"."+secret();
  function copy(box,url){
    box.insertAdjacentHTML("beforeend",'<div class="stInline"><input aria-label="Private invite link" readonly><button class="secondary">Copy link</button></div>');
    const row=box.lastElementChild,input=row.querySelector("input");
    input.value=url;
    row.querySelector("button").onclick=async function(){
      try{await navigator.clipboard.writeText(url);this.textContent="Copied"}catch{input.focus();input.select();this.textContent="Select and copy"}
    };
  }
  async function qr(box,url){
    try{
      const {create}=await import("./qr.js");
      const {modules:m}=create(url);
      const c=document.createElement("canvas"),s=6;c.width=c.height=(m.size+8)*s;
      c.setAttribute("aria-label","Scan using your phone camera");c.className="stQR";
      const ctx=c.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle="#111";for(let y=0;y<m.size;y++)for(let x=0;x<m.size;x++)if(m.get(y,x))ctx.fillRect((x+4)*s,(y+4)*s,s,s);
      box.prepend(c);
    }catch{box.prepend("QR unavailable. Use the link instead.")}
  }
  const joinURL=(kind,code)=>base()+"#join/"+kind+"/"+code;
  function recommend(t){
    const box=panel("Recommend a title",t.title,"");
    if(active?.controller)box.insertAdjacentHTML("beforeend",'<button class="primary" data-tvsend="'+watchId(t,selectedEpisode(t)||"1:1")+'">Send to TV</button>');
    copy(box,base()+"#watch/"+watchId(t,selectedEpisode(t)||"1:1"));
  }
  function together(){
    const lists=studio.get("shared");
    const box=panel("Watch together","Start a party from a title, or compare picks with a friend.",'<div class="stLists">'+button("match","Movie Match","heart")+button("collections","Share a collection","list")+button("remote","Pair devices","tv")+'</div><div class="stMatches"></div>');
    box.querySelector('[data-st="match"]').onclick=()=>match();
    for(const item of lists){
      const b=document.createElement("button");b.className="stEntry";b.textContent=item.name+" · Shared";
      b.onclick=()=>shared(item.id);box.querySelector(".stMatches").append(b);
    }
  }
  async function shareList(list,entries){
    if(!user)return panel("Share a collection","Sign in to create a shared list.",button("account","Sign in"));
    const box=panel("Share "+list.name,"Create a separate shared copy. Signed-in people with the invitation can see the titles and add more.",'<button class="primary">Create shared list</button><p role="status"></p>');
    box.querySelector("button").onclick=async function(){
      this.disabled=true;
      const {data,error}=await db.rpc("wee_shared",{action:"create",code:null,payload:{name:list.name,titles:entries.slice(0,100)}});
      if(!box.isConnected)return;
      if(error||!data){box.querySelector("p[role]").textContent="Unable to share. Check your sign-in and list size.";this.disabled=false;return}
      shared(data.id,data);
    };
  }
  async function shared(id,first){
    if(!user){panel("Shared collection","Sign in, then open the invitation again.",button("account","Sign in"));return}
    const area=panel("Shared collection","",'<p role="status">Loading…</p><div class="sharedItems"></div>');
    const note=area.querySelector("[role=status]"),root=area.lastElementChild;
    async function refresh(action="read",payload={}){
      const data=first|| (await db.rpc("wee_shared",{action,code:id,payload})).data;
      first=null;
      if(!area.isConnected)return;
      const other=studio.get("shared").filter(x=>x.id!==id);
      if(!data||data.revoked){note.textContent="This invitation is no longer available.";studio.put("shared",other);root.replaceChildren();return}
      area.querySelector("h2").textContent=data.name;
      studio.put("shared",[{id,name:data.name},...other].slice(0,40));
      const list=data.titles.map(t=>safeTitle(t)).filter(t=>t&&allowed(t));
      note.textContent=list.length+" titles · Anyone with the link can contribute.";
      root.innerHTML='<div class="buttons"><button class="secondary reloadList">Refresh</button>'+(data.owner?'<button class="secondary revoke">Stop sharing</button>':"")+'</div>'+
        '<form class="stInline"><select aria-label="Add from My List"><option value="">Add from My List</option>'+saved.filter(t=>allowed(t)&&!list.some(x=>x.id===t.id)).map(t=>'<option value="'+t.id+'">'+esc(t.title)+'</option>').join("")+'</select><button class="primary">Add</button></form>'+grid(list);
      copy(root,base()+"#join/list/"+id);
      root.querySelector(".reloadList").onclick=()=>refresh();
      root.querySelector("form").onsubmit=e=>{e.preventDefault();const t=titles.get(e.target.querySelector("select").value);if(t&&allowed(t))refresh("add",compact(t))};
      if(data.owner)root.querySelector(".revoke").onclick=function(){if(!this.dataset.ok){this.dataset.ok=1;this.textContent="Confirm stop";return}refresh("revoke")};
    }
    refresh();
  }
  function party(t,code=invite(),guest=false,episode=""){
    const ep=series(t)?episode||selectedEpisode(t)||"1:1":"";
    const room=panel(guest?"Join watch party":"Watch party",t.title+" · "+(guest?"Follow the host’s playhead.":"Invite viewers to follow your playback.")+" Each person needs a playable source.",
      '<button class="primary" disabled>Start watching</button><p role="status">Connecting…</p><button class="secondary endSharing">Leave party</button>');
    if(!guest)copy(room,joinURL("party",code)+"/"+watchId(t,ep));
    room.querySelector(".endSharing").onclick=()=>{disconnect();frontDialog()?.close()};
    const start=room.querySelector(".primary");
    const publish=r=>{
      const ui=current(),state=ui?.state?.();
      if(active!==r||!r.started||!state?.ready||state.id!==t.id||state.episode!==ep)return;
      r.send({type:"sync",playing:state.playing,at:state.position,episode:ep});
    };
    connect(code,"Party",room,(data,r)=>{
      if(!guest){if(data.type==="hello")publish(r);return}
      const ui=current(),state=ui?.state?.();
      if(!r.started||!state?.ready||state.id!==t.id||state.episode!==ep||data.episode!==ep||
          data.type!=="sync"||typeof data.playing!=="boolean"||!Number.isFinite(data.at)||data.at<0||data.at>86400)return;
      if(Math.abs(state.position-data.at)>2.5)ui.command("seek",data.at);
      if(data.playing!==state.playing)ui.command(data.playing?"play":"pause");
    },r=>{
      start.disabled=false;
      start.onclick=()=>{
        r.started=true;r.party=t.id;
        if(ep)playSelected(t,ep);else quickPlay(t);
        clearInterval(r.pulse);
        if(guest)r.send({type:"hello"});
        else r.pulse=setInterval(()=>publish(r),2500);
      };
    });
  }
  function match(code=invite(),guest=false){
    const box=panel("Movie Match","Join at the same time. Your devices compare picks and display mutual likes.",'<p role="status">Connecting…</p><div class="matchStage"></div><button class="secondary endSharing">End match</button>');
    box.querySelector(".endSharing").onclick=()=>{disconnect();frontDialog()?.close()};
    if(!guest)copy(box,joinURL("match",code));
    let deck=guest?[]:unique([...regionalTitles(),...saved]).filter(t=>!series(t)&&allowed(t)&&matchLanguageForRoom(t)).slice(0,12).map(compact);
    const stage=box.querySelector(".matchStage");
    let index=0,ready=false;
    const picks=new Set(),matches=new Set();
    function sendPicks(r){
      if(r.confirmed||index!==deck.length||!ready)return;
      r.send({type:"done",choices:[...picks]});
    }
    function draw(r){
      const t=deck[index];
      stage.innerHTML=(t?'<div class="matchPick"><img src="'+esc(t.poster)+'" alt=""><div><small>'+(index+1)+' of '+deck.length+'</small><h3>'+esc(t.title)+'</h3><div class="buttons"><button class="secondary">Pass</button><button class="primary">Like</button></div></div></div>':"<p>All picks made. Keep this open for your matches.</p>")+
        (matches.size?'<h3>You both liked</h3>'+grid(deck.filter(t=>matches.has(t.id))):"");
      stage.querySelectorAll(".matchPick button").forEach((b,i)=>b.onclick=()=>{
        if(i)picks.add(t.id);
        index++;draw(r);
        if(index===deck.length){
          sendPicks(r);
          clearInterval(r.pulse);
          r.pulse=setInterval(()=>sendPicks(r),4000);
        }
        if(r.other)finish(r);
        if(television())stage.querySelector(".matchPick button")?.focus();
      });
    }
    function finish(r){
      if(index<deck.length||!r.other)return;
      for(const id of r.other)if(picks.has(id))matches.add(id);
      box.querySelector("[role=status]").textContent=matches.size?"Your matches":"No matches this time.";
      draw(r);
    }
    connect(code,"Movie Match",box,(packet,r)=>{
      if(packet.type==="received"&&index===deck.length){r.confirmed=true;clearInterval(r.pulse)}
      if(!guest&&packet.type==="join"){r.send({type:"deck",deck});if(!ready){ready=true;draw(r)}}
      if(guest&&!ready&&packet.type==="deck"&&Array.isArray(packet.deck)){
        clearInterval(r.pulse);
        deck=packet.deck.slice(0,12).map(t=>safeTitle(t)).filter(t=>t&&allowed(t));ready=true;draw(r);
      }
      if(ready&&packet.type==="done"&&Array.isArray(packet.choices)){
        r.send({type:"received"});
        if(r.other)return;
        r.other=packet.choices.slice(0,12);finish(r);
      }
    },r=>{
      if(ready)return;
      box.querySelector("[role=status]").textContent="Waiting for the other viewer…";
      if(guest){
        clearInterval(r.pulse);
        const join=()=>r.send({type:"join"});
        join();r.pulse=setInterval(join,4000);
      }
    },1800000);
  }
  function matchLanguageForRoom(t){return !preferredLanguage || t.language===preferredLanguage}

  const digits=n=>String(crypto.getRandomValues(new Uint32Array(1))[0]%10**n).padStart(n,"0");
  const inviteFormat=/^[a-f0-9-]{36}\.[\w-]{43}$/;
  // The six digits locate a temporary lobby. They never become a key.
  // A manual request has its own non-exportable phone key. Only after TV
  // approval can that phone open the invitation used by the normal QR flow.
  const wrapping={name:"RSA-OAEP",hash:"SHA-256"};
  function lobby(r,number,receive,ready){
    const room=db.channel("wee-pair-"+number,{config:{broadcast:{self:false,ack:true}}});
    let online=false,closed=false;
    const live=()=>!closed && active===r && Date.now()<r.expires;
    const send=payload=>{
      if(online && live())room.send({type:"broadcast",event:"pair",payload}).catch(()=>{});
    };
    r.closeLobby=()=>{
      closed=true;clearTimeout(r.grace);
      r.closeLobby=null;
      db.removeChannel(room);
    };
    room.on("broadcast",{event:"pair"},({payload})=>{
      if(live() && payload && typeof payload==="object")receive(payload,send).catch(()=>{});
    }).subscribe(state=>{
      online=state==="SUBSCRIBED";
      if(online && live())ready?.(send);
    });
    return send;
  }
  function offerCode(r,number,request){
    let pending;
    lobby(r,number,async (msg,send)=>{
      if(viewer.kids || r.ending || typeof msg.ask!=="string" || !/^[\w-]{392}$/.test(msg.ask))return;
      const busy=()=>send({to:msg.ask,busy:true});
      if(r.approved || r.candidate){
        if(pending?.key!==msg.ask || pending.token!==(r.token||r.candidate.token))return busy();
      }else if(pending && pending.key!==msg.ask && Date.now()-pending.seen<6000)return busy();
      if(!pending || pending.key!==msg.ask){
        const p=pending={key:msg.ask,pin:digits(4),proof:secret(),token:secret(),seen:Date.now()};
        try{
          const key=await crypto.subtle.importKey("spki",decode(p.key),wrapping,false,["encrypt"]);
          if(key.algorithm.modulusLength!==2048)throw Error();
          p.seal=async data=>encode(new Uint8Array(await crypto.subtle.encrypt(
            {name:wrapping.name},key,new TextEncoder().encode(JSON.stringify(data)))));
          p.challenge=await p.seal({pin:p.pin,proof:p.proof});
        }catch{if(pending===p)pending=null;return}
        if(pending!==p)return;
      }
      const p=pending;
      if(!p.challenge)return;
      if(msg.proof!==p.proof){
        if(!r.approved)send({to:p.key,box:p.challenge});
        return;
      }
      p.seen=Date.now();
      const grant=async()=>{
        if(!r.approved || r.token!==p.token)return;
        const box=await p.seal({pin:p.pin,code:r.code,token:p.token});
        send({to:p.key,box});
      };
      if(r.approved)return grant();
      if(r.ready)request({type:"hello",token:p.token,pin:p.pin},r,grant);
    });
  }
  async function findScreen(number){
    if(viewer.kids || active?.controller || active?.approved)return;
    disconnect();
    const area=panel("WeeRemote","Check the four digits match before approving on your TV.",
      '<div class="wrPin" hidden></div><p role="status">Finding your TV…</p><button class="secondary wrCancel">Cancel</button>',"wrPending");
    const note=area.querySelector("[role=status]"),cancel=area.querySelector(".wrCancel"),pin=area.querySelector(".wrPin");
    const r=active={box:area,expires:Date.now()+300000};
    const dialog=area.closest("dialog");
    dialog.addEventListener("close",()=>{if(active===r)disconnect()},{once:true});
    cancel.onclick=()=>{disconnect();dialog.close()};
    function fail(message){
      if(active!==r)return;
      disconnect();pin.hidden=true;note.textContent=message;
      cancel.textContent="Try again";cancel.onclick=()=>remote();
    }
    r.timeout=setTimeout(()=>fail("No TV found. Check the six digits or get a new code."),18000);
    if(!db?.channel||!crypto.subtle)return fail("Use the camera to scan the QR code on your TV.");
    try{
      const keys=await crypto.subtle.generateKey({...wrapping,modulusLength:2048,
        publicExponent:new Uint8Array([1,0,1])},false,["encrypt","decrypt"]);
      const ask=encode(new Uint8Array(await crypto.subtle.exportKey("spki",keys.publicKey)));
      if(active!==r)return;
      let proof;
      const hello=send=>send(proof?{ask,proof}:{ask});
      const send=lobby(r,number,async (msg,reply)=>{
        if(msg.to!==ask || viewer.kids)return;
        if(msg.busy)return fail("Another phone is pairing. Ask the TV to start a new pairing.");
        if(typeof msg.box!=="string" || !/^[\w-]{342}$/.test(msg.box))return;
        const payload=await crypto.subtle.decrypt({name:wrapping.name},keys.privateKey,decode(msg.box));
        const data=JSON.parse(new TextDecoder().decode(payload));
        if(active!==r || !dialog.open || !area.isConnected || !/^\d{4}$/.test(data?.pin))return;
        if(!proof && /^[\w-]{43}$/.test(data.proof)){
          proof=data.proof;pin.textContent=data.pin;pin.hidden=false;
          note.textContent="Waiting for approval on the TV…";
          clearTimeout(r.timeout);
          r.timeout=setTimeout(()=>fail("Pairing expired. Get a new code from your TV."),r.expires-Date.now());
          hello(reply);
        }else if(proof && data.pin===pin.textContent && inviteFormat.test(data.code) && /^[\w-]{43}$/.test(data.token)){
          phone(data.code,data.pin,data.token);
        }
      },hello);
      r.pulse=setInterval(()=>hello(send),2500);
    }catch{fail("Couldn’t connect. Try scanning the TV’s QR code.")}
  }

  function remote(asScreen=false){
    if(viewer.kids)return;
    if(active?.controller)return companion.controller(active);
    if(active?.approved){
      const box=panel("WeeRemote","Your phone is paired with this screen.",'<button class="secondary" id="unpair">Disconnect phone</button>');
      box.querySelector("#unpair").onclick=()=>{unpair();frontDialog()?.close()};
      return;
    }
    if(!asScreen&&!television()&&(matchMedia("(pointer:coarse)").matches||innerWidth<640)){
      const instructions=panel("WeeRemote","Choose Pair phone on your TV. Scan the QR code or enter the six digits below.",
        '<form class="stForm wrJoin"><label>TV code<input type="text" inputmode="numeric" required placeholder="123 456" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="160" enterkeyhint="go"></label><small>Already have a private link? Paste it here.</small><button class="primary">Connect to TV</button><p role="status"></p></form><button class="secondary wrDisplay">Use this device as the screen</button>');
      instructions.querySelector(".wrDisplay").onclick=()=>remote(true);
      instructions.querySelector("form").onsubmit=e=>{
        e.preventDefault();
        const url=instructions.querySelector("input").value.trim();
        const short=url.replace(/^weemovies\.online\/#/i,"").replace(/^#/,"");
        if(/^\d{3}[\s-]?\d{3}$/.test(short))return findScreen(short.replace(/\D/g,""));
        const prefix=base()+"#join/control/";
        if(url.startsWith(base()+"#") && /^\d{6}$/.test(url.slice(base().length+1)))
          return findScreen(url.slice(-6));
        if(url.startsWith(prefix) && inviteFormat.test(url.slice(prefix.length)))return phone(url.slice(prefix.length));
        instructions.querySelector("[role=status]").textContent="Enter the six digits on your TV or paste its WeeMovies link.";
      };
      return;
    }
    pairScreen();
  }
  // In the player, use a separate top-layer dialog so playback and fullscreen survive pairing.
  function pairScreen(){
    if(viewer.kids||active?.approved||active?.controller)return;
    const number=digits(6);
    const html='<div class="wrPairBody"><div class="wrQR"></div><div class="wrInstructions">'+
      '<h2>Pair your phone</h2><p class="stLead">Scan the QR code or enter these six digits in WeeRemote.</p>'+
      '<div class="wrDigits">'+number.slice(0,3)+' '+number.slice(3)+'</div>'+
      '<p role="status">Connecting…</p><div class="buttons"><button class="secondary" id="pairEnd">Cancel</button></div>'+
      '<details><summary>Pair using a private link</summary></details></div></div>';
    let box,dialog;
    if(current()&&modal.open&&!modal.classList.contains("tvDock")){
      dialog=document.querySelector("dialog.wrPairDialog")||document.createElement("dialog");
      dialog.className="wrPairDialog";
      dialog.setAttribute("aria-label","WeeRemote");
      dialog.innerHTML='<div class="studio body wrPair">'+html+'</div>';
      box=dialog.firstElementChild;
      if(!dialog.open){
        document.body.append(dialog);dialog.onclick=closeOutside;
        dialog.onkeydown=e=>{
          if(["Escape","GoBack","BrowserBack"].includes(e.key)){
            e.preventDefault();e.stopPropagation();
            if(!e.repeat)dialog.close();
          }else if(["Select","OK"].includes(e.key)&&e.target.matches("button,summary")){
            e.preventDefault();e.stopPropagation();
            if(!e.repeat)e.target.click();
          }
        };
        dialog.addEventListener("close",()=>dialog.remove(),{once:true});
        dialog.showModal();
      }
    }else{
      box=panel("WeeRemote","",html,"wrPair");
      dialog=box.closest("dialog");
    }
    const code=invite(),url=joinURL("control",code);
    const status=box.querySelector("[role=status]"),cancel=box.querySelector("#pairEnd");
    const slot=box.querySelector(".wrQR");
    copy(box.querySelector("details"),base()+"#"+number);
    cancel.onclick=()=>{disconnect();dialog.close()};
    cancel.focus({preventScroll:true});
    const expires=()=>{
      slot.replaceChildren();box.querySelector("details").remove();
      box.querySelector(".wrDigits").remove();box.querySelector(".stLead").textContent="Start again to connect your phone.";
      box.querySelector(".approve")?.remove();
      status.textContent="Pairing code expired.";
      const retry=document.createElement("button");retry.className="primary";
      retry.textContent="New code";retry.onclick=pairScreen;
      cancel.before(retry);if(dialog.open)retry.focus({preventScroll:true});
    };
    function waiting(r){
      if(r.approved||r.closed||!r.ready)return;
      const seconds=Math.ceil((r.expires-Date.now())/1000);
      if(seconds<=0)return r.expire();
      if(r.candidate&&Date.now()-r.candidate.seen>18000){
        r.candidate=null;box.querySelector(".approve")?.remove();
      }
      box.querySelector(".wrDigits").hidden=!!r.candidate;
      box.querySelector("details").hidden=!!r.candidate;
      box.querySelector(".stLead").textContent=r.candidate?"Only allow control if these four digits match your phone.":"Scan the QR code or enter these six digits in WeeRemote.";
      status.textContent=r.candidate?"Check the number on your phone":"Waiting for a phone · "+Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    }
    function allow(r){
      return r.send({type:"allow",pin:r.pin,token:r.token,protocol:2});
    }
    function receive(msg,r,grant){
      if(viewer.kids||r.ending)return;
      if(msg.type==="hello"&&/^[\w-]{43}$/.test(msg.token)&&/^[0-9]{4}$/.test(msg.pin)){
        // A phone will repeat its hello if the approval was lost in transit.
        if(r.approved){
          if(msg.token===r.token&&msg.pin===r.pin){r.closeLobby?.();allow(r)}
          else r.send({type:"busy",token:msg.token});
          return;
        }
        if(!dialog.open||!box.isConnected||Date.now()>=r.expires)return;
        if(r.candidate){
          if(r.candidate.token===msg.token&&r.candidate.pin===msg.pin)r.candidate.seen=Date.now();
          else r.send({type:"busy",token:msg.token});
          return;
        }
        r.candidate={token:msg.token,pin:msg.pin,seen:Date.now()};
        waiting(r);
        const b=document.createElement("button");b.className="primary approve";cancel.before(b);
        b.textContent="Allow phone "+msg.pin;
        b.onclick=()=>{
          if(active!==r||r.approved||!r.ready||r.candidate?.token!==msg.token||Date.now()>=r.expires)return;
          r.approved=true;r.pin=msg.pin;r.token=msg.token;
          clearInterval(r.countdown);r.onExpire=null;r.extend(7200000);
          companion.attachTV(r);
          if(grant){
            r.grace=setTimeout(()=>{if(active===r && r.closeLobby)disconnect()},30000);
            grant().catch(()=>{if(active===r)disconnect()});
          }else{r.closeLobby?.();allow(r)}
          tag("Phone paired");updatePlayerButton();dialog.close();
          // The session no longer needs a scannable link in the closed dialog.
          box.replaceChildren();
        };
        b.focus({preventScroll:true});
        return;
      }
      if(!r.approved||msg.type!=="remote"||msg.token!==r.token)return;
      if(msg.action==="end"){disconnect();return}
      companion.receive(r,msg);
    }
    connect(code,"Pairing",box,receive,r=>{
      if(r.approved){r.push(true);return}
      if(!r.countdown){
        offerCode(r,number,receive);
        qr(slot,url);r.countdown=setInterval(()=>waiting(r),1000);
        r.onExpire=expires;
      }
      waiting(r);
    },300000);
  }
  function phone(code,pin=digits(4),token=secret()){
    const area=panel("WeeRemote","Check this number on your TV before you approve.",'<div class="wrPin">'+pin+'</div><p role="status">Connecting…</p><button class="secondary wrCancel">Cancel</button>',"wrPending");
    const cancel=area.querySelector(".wrCancel"),note=area.querySelector("[role=status]");
    const again=message=>{
      note.textContent=message;area.querySelector(".wrPin").hidden=true;
      cancel.textContent="Pair again";cancel.onclick=()=>remote();
    };
    cancel.onclick=()=>{disconnect();area.closest("dialog")?.close()};
    connect(code,"Phone",area,(packet,r)=>{
      if(packet.token!==token||viewer.kids)return;
      if(packet.type==="bye"){disconnect();return}
      if(r.controller){
        if(packet.type==="screen")companion.status(r,packet);
        return;
      }
      if(packet.type==="busy"){again("Another phone is pairing. Ask the TV to start a new pairing.");disconnect();return}
      if(packet.type!=="allow"||packet.pin!==pin||!area.closest("dialog[open]")||Date.now()>=r.expires)return;
      clearInterval(r.pulse);
      r.controller=true;r.token=token;r.protocol=packet.protocol;r.onExpire=null;r.extend(7200000);
      tag("TV paired");companion.watch(r);companion.controller(r);
    },r=>{
      if(r.controller){r.network(true);return}
      const hello=()=>{
        if(!r.ready||r.closed)return;
        note.textContent=Date.now()-r.created>15000?"Still waiting. Check that your TV shows the same code, or scan a new one.":"Waiting for approval on the TV…";
        r.send({type:"hello",pin,token});
      };
      r.onExpire=()=>again("No reply from the TV. Scan a fresh code.");
      hello();clearInterval(r.pulse);r.pulse=setInterval(hello,4500);
    },300000);
  }
  // Fresh, separate sign-in for the television. The password goes only to
  // Supabase Auth. Never copy the phone's existing session to the TV.
  function login(code){
    const tv=!code;
    if(user&&tv)return;
    code||=invite();
    const pin=tv?String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000):"";
    const area=panel(tv?"Sign in on your TV":"Sign in to your television",
      tv?"Scan this code directly from your TV. Enter "+pin+" on your phone. Expires in 3 minutes.":
      "This signs another device into your account. Only continue if you scanned the code from your own TV and can see the six digits.",
      (tv?"":'<form class="stForm"><label>Code on your TV<input name="code" inputmode="numeric" pattern="[0-9]{6}" required maxlength="6"></label><label>Email<input type="email" name="email" autocomplete="username" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="primary" disabled>Sign in my TV</button></form>')+
      '<p role="status">Connecting…</p><button class="secondary endSharing">Cancel</button>');
    if(tv)qr(area,joinURL("signin",code));
    const note=area.querySelector("[role=status]");
    area.querySelector(".endSharing").onclick=()=>{disconnect();frontDialog()?.close()};
    connect(code,"TV sign-in",area,async(m,r)=>{
      if(!area.isConnected||!area.closest("dialog[open]")||r.used)return;
      if(tv&&m.type==="check"){
        if(m.pin!==pin){r.send({type:"invalid"});if((r.fails=(r.fails||0)+1)>=5)disconnect();return}
        r.checked=true;r.send({type:"approved"});
      }
      if(tv&&r.checked&&!user&&m.type==="session"&&typeof m.access==="string"&&typeof m.refresh==="string"){
        r.used=true;
        const {error}=await db.auth.setSession({access_token:m.access,refresh_token:m.refresh});
        await r.send({type:error?"error":"complete"});
        if(error)note.textContent="Unable to sign in. Generate a new code.";
        disconnect();
      }
      if(!tv){
        const f=area.querySelector("form");
        if(m.type==="invalid"){note.textContent="Code did not match.";f.querySelector("button").disabled=false;r.requested=false}
        if(m.type==="approved"&&r.requested){
          r.requested=false;
          const client=window.supabase.createClient(db.supabaseUrl,db.supabaseKey,{auth:{autoRefreshToken:false,persistSession:false,detectSessionInUrl:false,storageKey:"wee-screen-"+crypto.randomUUID()}});
          const {data,error}=await client.auth.signInWithPassword({email:f.elements.email.value.trim(),password:f.elements.password.value});
          f.elements.password.value="";
          if(error||!data.session){note.textContent="Check your email and password.";f.querySelector("button").disabled=false;return}
          if(!area.isConnected || !area.closest("dialog[open]") || active!==r){await client.auth.signOut({scope:"local"});return}
          const ok=await r.send({type:"session",access:data.session.access_token,refresh:data.session.refresh_token});
          if(!ok)await client.auth.signOut({scope:"local"});
          f.remove();note.textContent=ok?"Check your TV to confirm sign-in.":"The connection expired.";
        }
        if(["complete","error"].includes(m.type)){note.textContent=m.type==="complete"?"TV signed in.":"Please retry on your TV.";disconnect()}
      }
    },r=>{
      note.textContent="Ready · 3 minutes";
      if(!tv){
        const f=area.querySelector("form");
        f.querySelector("button").disabled=false;
        f.onsubmit=e=>{e.preventDefault();f.querySelector("button").disabled=true;r.requested=true;note.textContent="Checking TV…";r.send({type:"check",pin:f.elements.code.value})};
      }
    },180000);
  }
  function startInvite(){
    const hash=location.hash;
    if(hash==="#remote"||hash==="#live"){
      history.replaceState(null,"",location.pathname+location.search);
      if(hash==="#live")return companion.guide();
      if(!viewer.kids)remote();
      return;
    }
    if(/^#\d{6}$/.test(hash)){
      history.replaceState(null,"",location.pathname+location.search);
      return findScreen(hash.slice(1));
    }
    if(!hash.startsWith("#join/"))return;
    history.replaceState(null,"",location.pathname+location.search);
    if(viewer.kids)return;
    const [,kind,code,...rest]=hash.split("/");
    if(kind==="list"&&/^[a-f0-9-]{36}$/.test(code))return shared(code);
    if(!/^[a-f0-9-]{36}\.[\w-]{43}$/.test(code))return;
    if(kind==="control")phone(code);
    if(kind==="signin")login(code);
    if(kind==="match")match(code,true);
    if(kind==="party"&&receiveTitle(rest.join("/"),true)){
      const t=titles.get(rest[0])||safeTitle({id:rest[0],title:"Shared title "+rest[0],genres:[]});
      if(!t||!allowed(t))return;
      party(t,code,true,rest.slice(1).join(":"));
    }
  }
  function init(){
    if(profileReady)startInvite();
    window.addEventListener("hashchange",startInvite);
    document.addEventListener("click",e=>{
      const send=e.target.closest("[data-tvsend]");
      if(send&&active?.controller)companion.send(active,"send",{value:send.dataset.tvsend}).then(ok=>{send.textContent=ok?"Check your TV":"Unable to send"});
      if(e.target.closest("[data-tvlogin]"))login();
    });
  }
  function updatePlayerButton(){
    const button=document.querySelector(".settingsBody .wrPairAction");
    if(button)button.textContent=active?.approved?"Disconnect phone":"Pair phone";
  }
  function player(screen){
    if(active?.controller){
      const r=active;
      const button=document.createElement("button");button.className="endSharing";
      button.textContent="Continue on TV";
      button.onclick=()=>companion.transfer(r,screen,button);
      screen.querySelector(".settingsBody")?.append(button);
      return;
    }
    if(!viewer.kids&&!active?.party&&(television()||!matchMedia("(pointer:coarse)").matches)){
      const button=document.createElement("button");button.className="wrPairAction";
      button.onclick=()=>active?.approved?unpair():pairScreen();
      screen.querySelector(".settingsBody")?.append(button);
      updatePlayerButton();return;
    }
    if(!active || !(active.party||active.approved))return;
    const b=document.createElement("button");b.className="endSharing";
    b.textContent=active.party?"End party":"Disconnect phone";b.onclick=unpair;
    screen.querySelector(".settingsBody")?.append(b);
  }
  return {recommend,shareList,together,remote,init,party,disconnect,startInvite,player,session:()=>active};
})();
