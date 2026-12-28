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
    const v=document.createElement("div");v.id="screen";document.body.append(v);
    v.playbackUI={command(action){v.dataset.last=action}};
  });
  await phone.click("[data-cmd=toggle]");
  await tv.waitForSelector('[data-last="toggle"]',{state:"attached"});
  await phone.click("[data-cmd=end]");
  await tv.waitForSelector("#sessionTag",{state:"detached"});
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
