const {test}=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path");
const {chromium,webkit}=require("playwright-core");
const url="https://hob32.github.io/MOV732/";
test("Tonight limits film and episode runtimes and filters mature family results",async t=>{
  const {api}=await import("../backend/catalog-api.mjs");
  const calls=[];
  t.mock.method(global,"fetch",async href=>{
    calls.push(new URL(href));
    const family={id:12,name:"Family",title:"Family",original_language:"en",genre_ids:[10751],poster_path:"/kids.jpg"};
    return Response.json({results:[family,{...family,id:13,genre_ids:[10751,27]}]});
  });
  const run=query=>api(new URL("https://test/api/tonight?region=GB&lang=en&family=1&"+query),"mock",null);
  assert.equal(await run("minutes=777"),null);
  assert.equal(await run("minutes=45&mood=wrong"),null);
  const data=await run("minutes=45&mood=laugh");
  assert.deepEqual(data.items.map(t=>t.id).sort(),["12","t12"]);
  assert.equal(calls.length,2);
  for(const u of calls)assert.equal(u.searchParams.get("with_runtime.lte"),"45");
});
const titles=["Paper Planes","Moonrise","Night Train","Good Morning","Holiday","First Light"].map((title,i)=>({
  id:String(99000001+i),title,language:"en",genres:["Comedy","Family"],rating:8,poster:"assets/icon-192.png",back:"assets/icon-192.png",year:"2025",date:"2025-01-05"
}));
async function run(t){
  const browser=process.env.WM_WEBKIT==="1"?await webkit.launch():
    await chromium.launch({channel:"chrome",chromiumSandbox:true}).catch(()=>chromium.launch({channel:"msedge",chromiumSandbox:true}));
  t.after(()=>browser.close());
  const context=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:720}});
  const errors=[];
  t.after(()=>assert.deepEqual(errors,[]));
  await context.route("**/*",async route=>{
    const u=new URL(route.request().url());
    if(u.href.startsWith(url)&&route.request().resourceType()!=="image"){
      const file=u.pathname.slice(new URL(url).pathname.length)||"index.html";
      return route.fulfill({path:path.resolve(__dirname,"..",file)});
    }
    const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"apikey"};
    if(route.request().method()==="OPTIONS")return route.fulfill({headers,body:""});
    if(u.pathname.endsWith("/tonight"))return route.fulfill({headers,json:{items:[...titles,{...titles[0],language:"de",id:"99102",rating:100},{...titles[0],genres:["Horror"],id:"99103",rating:100}]}});
    if(u.pathname.endsWith("/find"))return route.fulfill({headers,json:{label:"Studio",items:titles}});
    if(u.pathname.includes("/cast/"))return route.fulfill({headers,json:[{id:15,name:"Test Performer",role:"Captain"}]});
    if(u.pathname.includes("/show/"))return route.fulfill({headers,json:[{number:1,count:2,name:"First"},{number:2,count:2,name:"Second"}]});
    if(u.pathname.endsWith("/browse")&&u.searchParams.get("sort")==="upcoming")return route.fulfill({headers,json:{items:[{...titles[0],date:"2099-09-09"}]}});
    return route.abort();
  });
  return async(tv=false)=>{
    const p=await context.newPage();
    p.setDefaultTimeout(6500);
    p.on("pageerror",e=>{errors.push(e.message);console.warn(e.stack)});
    await p.goto(url+(tv?"?tv=1":""));
    await p.waitForFunction(()=>profileReady && !!charts);
    await p.evaluate(()=>{
      // Two real browser pages exchange encrypted packets over a local transport.
      db.channel=name=>{
        const c=new BroadcastChannel(name);
        return {on(type,options,fn){c.onmessage=e=>fn(e.data);return this},
          subscribe(fn){setTimeout(()=>fn("SUBSCRIBED"));return this},
          async send(value){c.postMessage(value);return "ok"},close(){c.close()}};
      };
      db.removeChannel=room=>room.close();
    });
    return p;
  };
}
test("Tonight respects family and language, shuffles three, and opens the player on a phone",async t=>{
  const open=await run(t),p=await open();
  await p.setViewportSize({width:360,height:780});
  await p.click('[data-st="tonight"]');
  await p.selectOption('[name="who"]',"family");
  await p.selectOption('[name="minutes"]',"45");
  await p.click(".tonightForm button");
  await p.waitForSelector(".stPick");
  const ids=await p.locator(".stPick").evaluateAll(els=>els.map(x=>x.dataset.quickplay));
  assert.equal(ids.length,3);
  assert.ok(ids.every(id=>!["99102","99103"].includes(id)));
  assert.equal(await p.locator(".tonight").evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
  await p.click(".stMore");
  assert.notEqual(await p.locator(".stPick").first().getAttribute("data-quickplay"),ids[0]);
  await p.locator(".stPick").first().click();
  await p.waitForSelector(".cinema");
});
test("Private ratings, lists, monthly viewing data and the device PIN persist separately",async t=>{
  const open=await run(t),p=await open();
  await p.evaluate(()=>details(catalog[0]));
  await p.click('[data-st="review"]');
  await p.check('input[name=stars][value="4"]');
  await p.fill("textarea","Worth a second watch");
  await p.click(".stForm .primary");
  await p.waitForSelector('[data-st="review"]:has-text("4 / 5")');
  await p.click('[data-st="saveTo"]');
  await p.fill(".stInline input","Rewatch");
  await p.click(".stInline button");
  await p.waitForSelector(".stEntry:has-text('Saved')");
  await p.evaluate(()=>{studio.record(catalog[0],600);profile()});
  await p.click('[data-st="diary"]');
  await p.waitForSelector(".stDays button:enabled");
  await p.evaluate(()=>profile());
  await p.click('[data-st="pin"]');
  await p.fill('input[name="pin"]',"1234");
  await p.click(".stForm .primary");
  await p.click("#switchViewer");
  await p.click('[data-edit-viewer="0"]');
  await p.fill('input[name="old"]',"4321");
  await p.click(".stForm .primary");
  await p.waitForSelector(".stForm p:has-text('Incorrect')");
  await p.fill('input[name="old"]',"1234");
  await p.click(".stForm .primary");
  await p.waitForSelector(".editViewer");
});
test("TV menu, future releases and director search are available from the remote",async t=>{
  const open=await run(t),p=await open(true);
  await p.focus("#sideSwitch");
  await p.keyboard.press("Enter");
  await p.waitForSelector(".sideItems");
  await p.click('.sideItems [data-st="tonight"]');
  await p.press(".tonightForm button","Enter");
  await p.waitForSelector(".stPick:focus");
  await p.keyboard.press("Escape");
  await p.click('.stStrip [data-st="calendar"]');
  await p.waitForSelector(".calendarList .stEntry");
  await p.keyboard.press("Escape");
  await p.click("#search");
  await p.selectOption("#findBy","director");
  await p.fill(".query input","Smith");
  await p.waitForSelector('.grid [data-detail="99000001"]');
  await p.click("#profile");
  await p.click("[data-tvlogin]");
  await p.waitForSelector(".stQR");
  assert.equal(await p.evaluate(()=>Boolean(db.supabaseUrl&&db.supabaseKey)),true);
});
test("Movie Match compares votes from two clients and only displays mutual likes",async t=>{
  const open=await run(t),host=await open(),guest=await open();
  await host.evaluate(t=>{live=t;charts.cinema=[];charts.tv=[]},titles);
  await host.click('.stStrip [data-st="together"]');
  await host.click('[data-st="match"]');
  await host.waitForSelector("text=Waiting for the other viewer…");
  const link=await host.inputValue(".stInline input");
  await guest.evaluate(hash=>location.hash=hash,new URL(link).hash);
  await Promise.all([host,guest].map(async(page,k)=>{
    await page.waitForSelector(".matchPick");
    for(let i=0;i<titles.length;i++){
      await page.waitForSelector('.matchPick small:has-text("'+(i+1)+' of '+titles.length+'")');
      await page.click(".matchPick "+(i<=k?".primary":".secondary"));
    }
    await page.waitForSelector(".matchPick",{state:"detached"});
  }));
  await Promise.all([host,guest].map(async page=>{
    await page.waitForSelector(".matchStage .stGrid .card",{timeout:12500});
    assert.equal(await page.locator(".matchStage .stGrid .card").count(),1);
  }));
});
test("TV pairing requires approval, then remote transport can be disconnected",async t=>{
  const open=await run(t),tv=await open(true),phone=await open();
  await tv.click('.stStrip [data-st="remote"]');
  await tv.waitForSelector(".stQR");
  const link=await tv.inputValue(".stInline input");
  assert.ok(link);
  await phone.evaluate(hash=>location.hash=hash,new URL(link).hash);
  await tv.waitForSelector(".approve");
  assert.equal(await phone.locator("[data-cmd]").count(),0);
  await tv.click(".approve");
  await tv.evaluate(()=>{
    openDialog('<div id="screen"><input type="range" value="30" class="soundLevel"><select data-tv-choice="audio"><option>English</option><option>Tamil</option></select></div>');
    const v=document.getElementById("screen");
    v.playbackUI={state:()=>({id:catalog[0].id,playing:true,ready:true,episode:"",position:38,duration:100}),command(action){v.dataset.last=action}};
    links.session().push(true);
  });
  await phone.click("[data-cmd=toggle]");
  await tv.waitForSelector('[data-last="toggle"]',{state:"attached"});
  await phone.locator(".wrVolume input").evaluate(el=>{el.value=56;el.dispatchEvent(new Event("change",{bubbles:true}))});
  await tv.waitForFunction(()=>document.querySelector(".soundLevel").value==="56");
  await phone.selectOption("[data-choose=audio]","Tamil");
  await tv.waitForFunction(()=>document.querySelector("select[data-tv-choice]").value==="Tamil");
  await phone.click("[data-tab='3']");
  await phone.waitForSelector(".wrPeople:has-text('Test Performer')");
  await phone.click("[data-tab='1']");
  await phone.waitForSelector("[data-pick='1']");
  await phone.click("[data-pick='1']");
  await phone.click("[data-cmd=enqueue]");
  await phone.waitForSelector(".wrQueued");
  assert.equal(await tv.evaluate(()=>links.session().queue.length),1);
  await phone.click("[data-cmd=remove]");
  await tv.waitForFunction(()=>links.session().queue.length===0);
  assert.equal(await tv.locator("#screen").count(),1);
  await phone.click("[data-cmd=end]");
  await tv.waitForSelector("#sessionTag",{state:"detached"});
});


test("WeeRemote accepts only a WeeMovies link or six digits and requires TV approval",async t=>{
  const open=await run(t),tv=await open(true),phone=await open();
  await phone.setViewportSize({width:360,height:740});
  await tv.click('.stStrip [data-st=remote]');
  await tv.waitForSelector(".wrPair .stQR");
  const number=(await tv.innerText(".wrDigits")).replace(" ","");
  const link=await tv.inputValue(".wrPair input");
  assert.match(number,/^\d{6}$/);
  assert.equal(link,"https://weemovies.online/#"+number);
  assert.equal(link.length,32);
  await phone.evaluate(()=>location.hash="#remote");
  for(const invalid of ["12345","1234567","https://other.example/#"+number]){
    await phone.fill(".wrJoin input",invalid);
    await phone.click(".wrJoin button");
    assert.match(await phone.innerText(".wrJoin [role=status]"),/six digits/);
    assert.equal(await phone.evaluate(()=>!!links.session()),false);
  }
  await phone.fill(".wrJoin input",await tv.innerText(".wrDigits"));
  await phone.click(".wrJoin button");
  await tv.waitForSelector(".approve");
  assert.equal(await tv.innerText(".approve"),"Allow phone "+await phone.innerText(".wrPin"));
  assert.equal(await phone.evaluate(()=>!!links.session()?.code),false);
  assert.equal(await phone.locator(".wrStatus.online").count(),0);
  await tv.click(".approve");
  await phone.waitForSelector(".wrStatus.online");
  assert(await tv.evaluate(()=>!links.session().closeLobby));
  await phone.click("[data-cmd=end]");
  await tv.waitForFunction(()=>!links.session());
});

test("WeeRemote keeps direct QR invitations and long pasted links compatible",async t=>{
  const open=await run(t),tv=await open(true),phone=await open();
  await phone.setViewportSize({width:360,height:740});
  await tv.click('.stStrip [data-st=remote]');
  await tv.waitForSelector(".wrPair .stQR");
  const invite=await tv.evaluate(()=>links.session().code);
  await phone.evaluate(()=>location.hash="#remote");
  await phone.fill(".wrJoin input","https://weemovies.online/#join/control/"+invite);
  await phone.click(".wrJoin button");
  await tv.click(".approve");
  await phone.waitForSelector(".wrStatus.online");
  await phone.click("[data-cmd=end]");
  await tv.waitForFunction(()=>!links.session());
});

async function pairedTest(t){
  const open=await run(t),tv=await open(true),phone=await open();
  await phone.setViewportSize({width:360,height:740});
  await tv.click('.stStrip [data-st=remote]');
  await tv.waitForSelector(".stQR");
  const hash=new URL(await tv.inputValue(".wrPair input")).hash;
  await phone.evaluate(hash=>location.hash=hash,hash);
  await tv.waitForSelector(".approve");
  assert.equal(new URL(phone.url()).hash,"");
  return {open,tv,phone,hash};
}
test("WeeRemote keeps one approval in focus, recovers a lost approval and retires expired codes",async t=>{
  const {tv,phone,open,hash}=await pairedTest(t);
  const pin=await phone.innerText(".wrPin");
  assert.equal(await tv.innerText(".approve"),"Allow phone "+pin);
  await tv.focus("#pairEnd");
  const other=await open();
  await other.evaluate(hash=>location.hash=hash,hash);
  await other.waitForSelector("text=Another phone is pairing.",{timeout:8000});
  assert.equal(await tv.innerText(".approve"),"Allow phone "+pin);
  assert.equal(await tv.evaluate(()=>document.activeElement.id),"pairEnd");
  await tv.evaluate(()=>{
    const r=links.session(),send=r.send;
    let lost=false;
    r.send=p=>{if(p.type==="allow"&&!lost){lost=true;return Promise.resolve(true)}return send(p)};
  });
  await tv.click(".approve");
  await phone.waitForSelector(".wrStatus.online",{timeout:8500});
  await tv.click("#sessionTag");
  await phone.waitForSelector("text=Pairing ended");
  assert.equal(await phone.locator(".wrStatus.online").count(),0);
  assert.equal(await phone.locator("[data-tab]:visible").count(),0);
  await tv.click('.stStrip [data-st=remote]');
  await tv.waitForSelector(".stQR");
  const old=await tv.inputValue(".wrPair input");
  await tv.evaluate(()=>links.session().expire());
  await tv.waitForSelector("text=Pairing code expired.");
  assert.equal(await tv.locator(".stQR").count(),0);
  await tv.click("text=New code");
  await tv.waitForSelector(".stQR");
  assert.notEqual(await tv.inputValue(".wrPair input"),old);
  await tv.click("#pairEnd");
  await tv.waitForFunction(()=>!links.session());
});
test("WeeRemote recovers lost receipts, ignores old snapshots and resyncs after phone sleep",async t=>{
  const {tv,phone}=await pairedTest(t);
  await tv.click(".approve");
  await phone.waitForSelector(".wrStatus.online");
  await tv.evaluate(()=>{
    openDialog('<div id="screen"><input class="soundLevel" type="range" value="40"></div>');
    const s=document.querySelector("#screen");
    let position=100;
    window.taps=0;
    s.playbackUI={state:()=>({id:catalog[0].id,episode:"",playing:false,ready:true,position,duration:300}),
      command(action){if(action==="forward10"){position+=10;window.taps++}}};
    const room=links.session(),send=room.send;
    let lost=false;
    room.send=p=>{if(p.ack&&!lost){lost=true;return Promise.resolve(true)}return send(p)};
    room.push(true);
  });
  await phone.waitForSelector("[data-cmd=forward10]");
  await phone.click("[data-cmd=forward10]");
  await phone.waitForFunction(()=>links.session().info.now.at===110&&!links.session().pending.size);
  assert.equal(await tv.evaluate(()=>window.taps),1);
  await phone.evaluate(()=>{
    const r=links.session();
    companion.status(r,{seq:r.sequence-1,v:null,queue:[]});
    window.dispatchEvent(new Event("offline"));
  });
  await phone.waitForSelector("text=Checking the TV");
  assert.equal(await phone.locator(".wrStatus.online").count(),0);
  await tv.evaluate(()=>{document.querySelector(".soundLevel").value=73});
  await phone.evaluate(()=>window.dispatchEvent(new Event("online")));
  await phone.waitForFunction(()=>document.querySelector(".wrVolume input")?.value==="73");
  const beforeWake=await phone.evaluate(()=>{
    const seq=links.session().sequence;
    window.dispatchEvent(new Event("pageshow"));
    return seq;
  });
  // Let the response to the wake probe arrive before simulating a silent TV.
  await phone.waitForFunction(seq=>links.session().sequence>seq,beforeWake);
  await phone.waitForSelector(".wrStatus.online");
  assert.equal(await phone.inputValue(".wrScrub input"),"110");
  await tv.evaluate(()=>links.disconnect());
  await phone.evaluate(()=>{links.session().last-=18000});
  await phone.waitForSelector(".wrStatus:not(.online)");
  assert.equal(await phone.locator("[data-cmd=forward10]").count(),0);
  await phone.click("[data-cmd=end]");
  await phone.waitForFunction(()=>!links.session());
});
test("WeeRemote pairs from the player without closing playback and Back dismisses just the code",async t=>{
  const open=await run(t),tv=await open(true),phone=await open();
  await tv.evaluate(()=>{
    openDialog('<article class="cinema"><div class="filmhead"><h2>Show</h2></div><div id="screen"></div><div class="playerDeck"><div class="playerFooter"><div class="transport"></div></div></div></article>');
    const s=document.getElementById("screen"),v=document.createElement("video");
    Object.defineProperties(v,{currentTime:{value:245,writable:true},duration:{value:5200},paused:{value:false}});
    v.play=()=>Promise.resolve();v.pause=()=>{};
    s.playbackUI.replace(v);mountPlayback(catalog[0],v,{}).start("");
    v.dispatchEvent(new Event("play"));window.initialScreen=s;
  });
  await tv.click(".screenFullscreen");
  const fullscreen=()=>document.fullscreenElement===window.initialScreen||document.webkitFullscreenElement===window.initialScreen||window.initialScreen.classList.contains("screenExpanded");
  await tv.waitForFunction(fullscreen);
  await tv.click(".playbackSettings summary");
  await tv.click(".wrPairAction");
  await tv.waitForSelector(".wrPairDialog .stQR");
  await tv.keyboard.press("Escape");
  await tv.waitForFunction(()=>!links.session()&&!document.querySelector(".wrPairDialog"));
  assert.equal(await tv.evaluate(()=>modal.open&&window.initialScreen.isConnected),true);
  // Some browsers reserve Escape to leave native fullscreen. Re-enter for the TV Back test.
  if(!await tv.evaluate(fullscreen)){
    await tv.click(".screenFullscreen");
    await tv.waitForFunction(fullscreen);
    await tv.click(".playbackSettings summary");
  }
  await tv.click(".wrPairAction");
  await tv.waitForSelector(".wrPairDialog .stQR");
  assert.equal(await tv.evaluate(()=>weeBack()),true);
  await tv.waitForFunction(()=>!links.session()&&!document.querySelector(".wrPairDialog"));
  assert.equal(await tv.evaluate(fullscreen),true);
  await tv.click(".wrPairAction");
  await tv.waitForSelector(".wrPairDialog .stQR");
  const hash=new URL(await tv.inputValue(".wrPair input")).hash;
  await phone.evaluate(h=>location.hash=h,hash);
  await tv.waitForSelector(".approve:focus");
  await tv.keyboard.press("Enter");
  await phone.waitForSelector(".wrStatus.online");
  await phone.waitForSelector(".wrScrub input");
  assert.equal(await phone.inputValue(".wrScrub input"),"245");
  assert.equal(await tv.evaluate(()=>modal.open&&window.initialScreen.isConnected),true);
  assert.equal(await tv.evaluate(fullscreen),true);
  await phone.click("[data-cmd=end]");
  await tv.waitForFunction(()=>!links.session());
  assert.equal(await tv.innerText(".wrPairAction"),"Pair phone");
});

test("Live keeps all 16 programmes unique across channel boundaries and skips demo shorts",async t=>{
  const open=await run(t),p=await open();
  const result=await p.evaluate(()=>{
    const start=Date.UTC(2026,11,28,18,59);
    const movies=new Set(),shows=new Set(),episodes=new Set();
    const titlesByStation=new Map(),owners=new Map();
    for(const language of ["en",""]){
      preferredLanguage=language;
      let time=start;
      while(time<start+7*86400000){
        const rows=companion.lineup(time);
        if(rows.length!==8)throw Error("Missing Live station");
        const names=rows.flatMap(r=>[r.t.title,r.next.title]).map(s=>s.toLowerCase());
        if(new Set(names).size!==16)throw Error("Duplicate in Now or Next");
        const boundary=Math.min(...rows.map(r=>r.end));
        if(!(boundary>time))throw Error("Clock stalled");
        const after=companion.lineup(boundary);
        for(const r of rows){
          if(["10378","45745","9761","358332"].includes(r.t.id))throw Error("Demo film on Live");
          if(language && r.t.language!==language)throw Error("Language mismatch");
          if(owners.has(r.t.id)&&owners.get(r.t.id)!==r.id)throw Error("Shared title");
          owners.set(r.t.id,r.id);
          if(!titlesByStation.has(r.id))titlesByStation.set(r.id,new Set());
          titlesByStation.get(r.id).add(r.t.id);
          if(r.end===boundary){
            const next=after.find(x=>x.id===r.id);
            if(next.t.id!==r.next.id||next.episode!==r.nextEpisode||next.offset!==0)
              throw Error("Next programme did not start on schedule");
          }
          if(series(r.t)){shows.add(r.t.id);episodes.add(r.t.id+"/"+r.episode)}
          else{
            if(r.end-r.start<3600000)throw Error("Short film in rotation");
            movies.add(r.t.id);
          }
        }
        time=boundary;
      }
    }
    viewer.kids=true;
    const kids=companion.lineup(start);
    if(!kids.length||kids.some(r=>!familyTitle(r.t)||!familyTitle(r.next)))throw Error("Kids filter failed");
    return [movies.size,shows.size,episodes.size,Math.min(...[...titlesByStation.values()].map(s=>s.size))];
  });
  assert.equal(result.length,4);
  assert.ok(result[0]>=175 && result[1]>=12 && result[2]>=96 && result[3]>=12);
});

test("Live TV Hits tunes the listed episode, starts over and advances to the advertised show",async t=>{
  const open=await run(t),p=await open();
  await p.setViewportSize({width:360,height:780});
  const channel=await p.evaluate(()=>{
    const row=companion.lineup().find(c=>c.name==="TV Hits");
    writePref(episodeKey(row.t),"9:99");
    companion.guide();
    return row;
  });
  const row=p.locator('.wlGuide [data-channel="'+channel.id+'"]');
  assert.match(await row.innerText(),/S1 · E[1-8]/);
  await row.click();
  assert.equal(await p.innerText(".wlHero h3"),channel.t.title);
  assert.ok(await p.locator(".wlGuide").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  await p.click('[data-tune="start"]');
  await p.waitForSelector(".wlOn");
  const current=()=>p.evaluate(()=>document.querySelector("#screen").transfer);
  assert.deepEqual(await current(),{id:channel.t.id,episode:channel.episode,at:0});
  await p.evaluate(()=>companion.ended(document.querySelector("#screen")));
  assert.deepEqual(await current(),{id:channel.next.id,episode:channel.nextEpisode,at:0});
});

test("Live shows a clock-based Now and Next guide and tunes one channel at a time",async t=>{
  const open=await run(t),p=await open(true);
  await p.click('.stStrip [data-st="channels"]');
  await p.waitForSelector(".wlHero [data-tune=now]:focus");
  assert.equal(await p.locator(".wlGuide button").count(),8);
  await p.focus('.wlGuide [data-channel="7"]');
  assert.equal(await p.innerText(".wlHero h3"),await p.evaluate(()=>companion.lineup()[7].t.title));
  await p.focus('.wlGuide [data-channel="0"]');
  assert.equal(await p.locator("video,iframe").count(),0);
  const r=await p.evaluate(()=>{
    const a=companion.lineup()[0],b=companion.lineup(a.end+1000)[0];
    return [a.next.id,b.t.id,b.offset];
  });
  assert.deepEqual(r,[r[0],r[0],1]);
  await p.keyboard.press("Enter");
  await p.waitForSelector(".wlOn");
  assert.equal(await p.locator("#screen iframe,#screen video").count(),1);
  assert.ok(await p.evaluate(()=>document.querySelector("#screen").transfer.at>=0));
});

test("WeeRemote hands off position in both directions and advances the queue",async t=>{
  const open=await run(t),tv=await open(true),phone=await open();
  await tv.click('.stStrip [data-st="remote"]');
  await tv.waitForSelector(".stQR");
  const link=await tv.inputValue(".stInline input");
  await phone.evaluate(h=>location.hash=h,new URL(link).hash);
  await tv.click(".approve");
  for(const page of [tv,phone])await page.evaluate(()=>{
    // Exercise real overlays, checkpoints and session transport with a local clock.
    startEmbed=t=>{
      openDialog('<article class="cinema"><div class="filmhead"><h2>Programme</h2></div><div id="screen"></div><div class="playerDeck"><div class="playerFooter"><div class="transport"></div></div></div></article>');
      const screen=document.getElementById("screen"),v=document.createElement("video");
      let playing=false;
      Object.defineProperties(v,{currentTime:{value:0,writable:true},duration:{value:4200},paused:{get:()=>!playing}});
      v.play=()=>{playing=true;v.dispatchEvent(new Event("play"));return Promise.resolve()};
      v.pause=()=>{playing=false;v.dispatchEvent(new Event("pause"))};
      screen.playbackUI.replace(v);mountPlayback(t,v,{}).start("");
      setTimeout(()=>v.play(),100);
    };
  });
  await tv.evaluate(()=>startEmbed(catalog[0]));
  await tv.waitForFunction(()=>companion.current()?.playing);
  await tv.evaluate(()=>{document.querySelector("#screen").playbackUI.command("seek",92);links.session().push(true)});
  await phone.waitForFunction(()=>links.session()?.info?.now?.at===92);
  await phone.click("[data-cmd=take]");
  await phone.waitForFunction(()=>companion.current()?.at===92);
  await tv.waitForFunction(()=>companion.current()?.playing===false);
  await phone.evaluate(()=>document.querySelector("#screen").playbackUI.command("seek",155));
  await phone.click(".playbackSettings summary");
  await phone.click(".endSharing");
  await tv.waitForFunction(()=>companion.current()?.at===155);
  await phone.waitForFunction(()=>companion.current()?.playing===false);
  await tv.evaluate(()=>{
    const room=links.session();room.queue.push({...catalog[1],episode:""});
    companion.ended(document.querySelector("#screen"));
  });
  await tv.waitForFunction(()=>companion.current()?.id===catalog[1].id&&companion.current()?.playing);
  assert.equal(await tv.evaluate(()=>links.session().queue.length),0);
});

test("Playback health can be read by a guest without enabling reporting",async t=>{
  const open=await run(t),p=await open();
  await p.evaluate(()=>{
    db.rpc=async (name)=>{window.qaCalls=(window.qaCalls||[]).concat(name);return {data:[{platform:"tv",source:10,started:5,failed:1,stalled:0}]}};
    playerPlus.note(10,"failed");
    profile();
  });
  await p.click('[data-st="health"]');
  await p.waitForSelector('.stHealth:has-text("5 starts")');
  assert.deepEqual(await p.evaluate(()=>window.qaCalls),["wee_dashboard"]);
  assert.equal(await p.locator(".stOpt input").count(),0);
});

test("QR sign-in verifies the TV code before requesting a separate TV session",async t=>{
  const open=await run(t),tv=await open(true),phone=await open();
  await tv.route("**/assets/qr.js",r=>r.fulfill({contentType:"text/javascript",body:
    'export function create(url){window.fixtureHash=new URL(url).hash;return {modules:{size:1,get:()=>true}}}'}));
  await tv.evaluate(()=>{db.auth.setSession=async session=>{window.approved=session.access_token==="fixture";return {error:null}}});
  await phone.evaluate(()=>{
    window.attempts=0;
    window.supabase={createClient:(url,key,o)=>({auth:{signInWithPassword:async()=>{
      if(o.auth.persistSession!==false)throw Error("Use a fresh TV session");
      window.attempts++;
      return {data:{session:{access_token:"fixture",refresh_token:"fixture2"}}};
    }}})};
  });
  await tv.click("#profile");await tv.click("[data-tvlogin]");
  await tv.waitForSelector(".stQR");
  const pin=(await tv.innerText(".stLead")).match(/[0-9]{6}/)[0];
  await phone.evaluate(h=>location.hash=h,await tv.evaluate(()=>window.fixtureHash));
  await phone.fill("[name=code]","000000");
  await phone.fill(".stForm [name=email]","test@example.invalid");
  await phone.fill(".stForm [name=password]","fixture");
  await phone.click(".stForm .primary");
  await phone.waitForSelector("text=Code did not match.");
  assert.equal(await phone.evaluate(()=>window.attempts),0);
  await phone.fill("[name=code]",pin);
  await phone.click(".stForm .primary");
  await tv.waitForFunction(()=>window.approved===true);
  assert.equal(await phone.evaluate(()=>window.attempts),1);
});

test("Watch parties correct drift only after both participants start",async t=>{
  const open=await run(t),host=await open(),guest=await open();
  for(const p of [host,guest])await p.evaluate(()=>{
    quickPlay=t=>{
      const screen=document.createElement("div");
      screen.id="screen";document.body.append(screen);
      window.syncTest={ready:true,id:t.id,playing:false,episode:"",position:0};
      screen.playbackUI={
        state:()=>window.syncTest,
        command:(action,at)=>{
          if(action==="seek")window.syncTest.position=at;
          else window.syncTest.playing=action==="play";
        }
      };
    };
  });
  await host.evaluate(()=>links.party(catalog.find(t=>!series(t))));
  const link=await host.inputValue(".stInline input");
  await guest.evaluate(hash=>location.hash=hash,new URL(link).hash);
  await host.click(".studio .primary");
  await host.evaluate(()=>Object.assign(window.syncTest,{position:40,playing:true}));
  assert.equal(await guest.locator("#screen").count(),0);
  await guest.click(".studio .primary");
  await guest.waitForFunction(()=>window.syncTest?.position===40&&window.syncTest.playing);
});
