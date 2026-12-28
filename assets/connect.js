// Invite-only sessions. Fragments are removed before the UI opens. Only room
// identifiers go to Realtime. The independent key stays on paired devices.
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
    r.approved=false;
    clearInterval(r.pulse);
    Promise.race([r.send({type:"bye",token:r.token}),new Promise(done=>setTimeout(done,1200))])
      .finally(()=>{if(active===r)disconnect()});
  }
  function disconnect(){
    if(!active)return;
    const r=active;active=null;
    clearInterval(r.pulse); clearTimeout(r.timeout);
    r.closed=true;r.cleanup?.();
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
    const room=r.channel=db.channel("wee-screen-"+id,{config:{broadcast:{self:false,ack:true}}});
    const received=new Set();
    r.send=async packet=>{
      if(active!==r||!r.ready)return false;
      try{
        const nonce=crypto.getRandomValues(new Uint8Array(12));
        const data=new TextEncoder().encode(JSON.stringify({...packet,time:Date.now()}));
        const cipher=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce},key,data));
        if(active!==r)return false;
        return await room.send({type:"broadcast",event:"packet",payload:{n:encode(nonce),d:encode(cipher)}})==="ok";
      }catch{return false}
    };
    room.on("broadcast",{event:"packet"},async ({payload})=>{
      if(active!==r||typeof payload?.d!=="string"||payload.d.length>32000||typeof payload.n!=="string"||payload.n.length!==16||received.has(payload.n))return;
      try{
        const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:decode(payload.n)},key,decode(payload.d));
        const packet=JSON.parse(new TextDecoder().decode(plain));
        if(active!==r||received.has(payload.n)||!Number.isFinite(packet.time)||Math.abs(packet.time-Date.now())>90000)return;
        received.add(payload.n);if(received.size>300)received.delete(received.values().next().value);
        await receive(packet,r);
      }catch{/* Ignore invalid packets and expired invites. */}
    }).subscribe(state=>{
      if(active!==r)return;
      r.ready=state==="SUBSCRIBED";
      if(r.ready){
        tag(label);status.textContent="Connected";
        ready?.(r);
      }else status.textContent="Connection interrupted. Reopen the invitation to retry.";
    });
    r.timeout=setTimeout(()=>{if(active===r){status.textContent="Session expired.";disconnect()}},lifetime);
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

  function remote(asScreen=false){
    if(viewer.kids)return;
    if(active?.controller)return companion.controller(active);
    if(active?.approved){
      const box=panel("WeeRemote","Your phone is paired with this screen.",'<button class="secondary" id="unpair">Disconnect phone</button>');
      box.querySelector("#unpair").onclick=()=>{unpair();frontDialog()?.close()};
      return;
    }
    if(!asScreen&&!television()&&(matchMedia("(pointer:coarse)").matches||innerWidth<640)){
      const instructions=panel("WeeRemote","Open Pair phone on the TV, then scan the QR code using your phone camera. Check the matching number on the TV.",
        '<form class="stForm"><label>Or paste the private pairing link<input type="url" required placeholder="https://weemovies.online/#join/…" autocomplete="off"></label><button class="primary">Connect to TV</button><p role="status"></p></form><button class="secondary wrDisplay">Use this device as the screen</button>');
      instructions.querySelector(".wrDisplay").onclick=()=>remote(true);
      instructions.querySelector("form").onsubmit=e=>{
        e.preventDefault();
        const url=instructions.querySelector("input").value.trim();
        const prefix=base()+"#join/control/";
        if(!url.startsWith(prefix)||!/^[a-f0-9-]{36}\.[\w-]{43}$/.test(url.slice(prefix.length))){
          instructions.querySelector("[role=status]").textContent="Use the full link displayed by your TV.";return;
        }
        phone(url.slice(prefix.length));
      };
      return;
    }
    const box=panel("WeeRemote", "Scan this code with your phone camera, then approve the matching number here. Only pair devices you control.",
      '<p role="status">Connecting…</p><div class="buttons"><button class="secondary" id="pairEnd">Cancel</button></div>');
    const code=invite(),url=joinURL("control",code);
    qr(box,url);
    const more=document.createElement("details");
    more.innerHTML="<summary>Pair using a private link</summary>";
    box.append(more);copy(more,url);
    box.querySelector("#pairEnd").onclick=()=>{disconnect();frontDialog()?.close()};
    connect(code,"Pairing",box,(msg,r)=>{
      if(msg.type==="hello"&&/^[\w-]{43}$/.test(msg.token)&&box.closest("dialog[open]")&&!r.approved&&/^[0-9]{4}$/.test(msg.pin)){
        let b=box.querySelector(".approve");
        if(!b){b=document.createElement("button");b.className="primary approve";box.querySelector(".buttons").prepend(b)}
        b.textContent="Allow phone "+msg.pin;
        b.onclick=()=>{
          r.approved=true;
          r.token=msg.token;r.send({type:"allow",pin:msg.pin,token:r.token});
          companion.attachTV(r);
          clearTimeout(r.timeout);r.timeout=setTimeout(disconnect,7200000);
          tag("Phone paired");frontDialog()?.close();
        };
        b.focus();
      }
      if(!r.approved||viewer.kids||msg.type!=="remote"||msg.token!==r.token)return;
      if(["play","pause","toggle","back10","forward10"].includes(msg.action))current()?.command?.(msg.action);
      if(msg.action==="send"&&receiveTitle(msg.value,true))receiveTitle(msg.value);
      if(msg.action==="end")disconnect();
      else companion.receive(r,msg);
    },r=>{box.querySelector("[role=status]").textContent="Waiting for a phone · 5 minutes"},300000);
  }
  function phone(code){
    const pin=String(1000+crypto.getRandomValues(new Uint16Array(1))[0]%9000),token=secret();
    const area=panel("WeeRemote","Approve phone "+pin+" on the TV to start.",'<p role="status">Connecting…</p>');
    connect(code,"Phone",area,(packet,r)=>{
      if(packet.token!==token)return;
      if(packet.type==="bye"){disconnect();return}
      if(r.controller){
        if(packet.type==="screen")companion.status(r,packet);
        return;
      }
      if(packet.type!=="allow"||packet.pin!==pin)return;
      clearInterval(r.pulse);
      r.controller=true;r.token=token;tag("TV paired");companion.controller(r);
    },r=>{
      if(r.controller){r.send({type:"remote",token,action:"refresh"});return}
      const hello=()=>r.send({type:"hello",pin,token});
      hello();clearInterval(r.pulse);r.pulse=setInterval(hello,5500);
    },7200000);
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
      if(send&&active?.controller)active.send({type:"remote",action:"send",value:send.dataset.tvsend,token:active.token}).then(ok=>{send.textContent=ok?"Check your TV":"Unable to send"});
      if(e.target.closest("[data-tvlogin]"))login();
    });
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
    if(!active || !(active.party||active.approved))return;
    const b=document.createElement("button");b.className="endSharing";
    b.textContent=active.party?"End party":"Disconnect phone";b.onclick=unpair;
    screen.querySelector(".settingsBody")?.append(b);
  }
  return {recommend,shareList,together,remote,init,party,disconnect,startInvite,player,session:()=>active};
})();
