// Discovery and profile tools. All personal entries use the current profile's namespace.
const studio = (() => {
  const glyphs = {
    moon:"M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12ZM17 3v6m-3-3h6",
    calendar:"M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 15h2m4 0h2",
    group:"M2 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M9 3a4 4 0 1 0 .01 8A4 4 0 0 0 9 3m7 1a4 4 0 0 1 0 7m1 3q5 0 5 6",
    list:"M3 7h18v13H3ZM5 4h14m-7 7v5m-2.5-2.5h5",
    hide:"M3 3l18 18M9 6q7-3 13 6l-3 4M5 8l-3 4q6 9 14 5M9 10a3 3 0 0 0 4 5",
    tv:"M3 4h18v13H3zM7 21h10m-5-4v4",
    remote:"M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Zm3 15.5h2M10 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
    stats:"M4 19V9m8 10V4m8 15v-6",
    heart:"M12 20 3 11A5.5 5.5 0 0 1 12 5a5.5 5.5 0 0 1 9 6Z"
  };
  const mark = key => '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+glyphs[key]+'"/></svg>';
  function get(k, fallback = []) {
    try {
      const val = JSON.parse(readPref("studio:"+k));
      return val != null && typeof val === typeof fallback && Array.isArray(val) === Array.isArray(fallback) ? val : fallback;
    } catch { return fallback; }
  }
  function put(k,v,local = false) {
    const raw = JSON.stringify(v);
    if (new Blob([JSON.stringify({data:raw})]).size > 31500) return false;
    try { writePref("studio:"+k,raw,local); return true; } catch { return false; }
  }
  const dateKey = (d=new Date()) => [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
  const dateLabel = value => /^\d{4}-\d\d-\d\d$/.test(value) ? new Date(value+"T12:00").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"}) : "";
  const button = (action,label,glyph,attrs="") => '<button class="stAction" data-st="'+action+'" '+attrs+'>'+(glyph?mark(glyph):"")+esc(label)+'</button>';
  const heading = (title,lead="") => '<h2>'+esc(title)+'</h2>'+(lead?'<p class="stLead">'+esc(lead)+'</p>':"");
  function panel(title,lead,body,cls="") {
    const dialog=openDialog('<div class="body studio '+cls+'">'+heading(title,lead)+body+'</div>',true);
    return dialog.querySelector(".studio");
  }
  const itemsOf = values => values.map(x=>titles.get(x.id)||safeTitle(x)).filter(t=>t&&allowed(t));
  function grid(items) {
    const good=unique(items.filter(t=>t&&allowed(t)));
    remember(good);
    return '<div class="stGrid">'+cards(good)+'</div>';
  }
  const params = (data={})=>new URLSearchParams({region,lang:preferredLanguage,kids:viewer.kids?"1":"0",...data});
  const matchLanguage = t => !preferredLanguage || t.language===preferredLanguage;
  const rating = id => Number(get("note:"+id,{}).stars)||0;
  const hidden = () => get("hide",false);
  function visible(items) {
    if (!hidden()) return items;
    const seen=new Set(watched().map(t=>t.id));
    return items.filter(t=>!seen.has(t.id));
  }
  function featured(items) {
    const {genres,seen}=taste();
    const top=visible(items);
    const score=t=> (seen.has(t.id)?-4:0) + t.genres.reduce((n,g)=>n+(genres.slice(0,3).includes(g)?1:0),0);
    if (genres.length) top.sort((a,b)=>score(b)-score(a));
    return top.slice(0,5);
  }
  function bar() {
    const follow=get("following");
    const alerts=follow.filter(x=>x.new).length;
    const shortcut=(key,label,short,glyph)=>'<button class="stAction" data-st="'+key+'" aria-label="'+label+'">'+mark(glyph)+'<span>'+label+'</span><span class="shortLabel">'+short+'</span></button>';
    return '<div class="stStrip" role="group" aria-label="Viewing tools">'+
      '<button class="stAction" id="genreSwitch" aria-expanded="false" aria-controls="homeGenres">'+icon("Home",17)+' Genres '+icon("down",14)+'</button>'+
      button("tonight","Tonight","moon")+shortcut("channels","WeeMovies Live","Live TV","tv")+
      (!viewer.kids?shortcut("remote",television()?"Pair phone":"WeeRemote","Remote","remote"):"")+
      '<button class="stAction" id="moreShortcuts" aria-expanded="false">'+icon("down",15)+' More</button>'+
      button("calendar","Coming soon"+(alerts?" · "+alerts:""),"calendar")+
      button("collections","Collections","list")+
      (!viewer.kids?button("together","Watch together","group"):"")+
      button("hide",hidden()?"Show watched":"Hide watched","hide",'aria-pressed="'+hidden()+'"')+'</div>';
  }
  function rails(ongoing) {
    const history=watched(),seen=new Set(history.map(t=>t.id)), all=regionalTitles().filter(t=>allowed(t)&&!seen.has(t.id));
    const unfinished=ongoing.filter(t=>{
      const v=progress(t);
      return !series(t)&&v&&v.position>0&&v.duration>v.position&&v.duration-v.position<=5400;
    });
    let html=unfinished.length?specialRail("Finish tonight","finish",unfinished.map(resumeCard).join("")):"";
    const seed=history.find(t=>t.genres.length && rating(t.id)!==1);
    if(seed) {
      const affinity=t=>t.genres.filter(g=>seed.genres.includes(g)).length;
      const picks=all.filter(affinity).sort((a,b)=>affinity(b)-affinity(a)||b.rating-a.rating).slice(0,9);
      if(picks.length) html+=specialRail("Because you watched "+seed.title,"because",cards(picks));
    }
    const now=new Date(), m=now.getMonth(), d=now.getDate();
    const occasion=m===11?["Festive favourites",["Family","Comedy","Fantasy"]]:
      m===9&&d>=18&&!viewer.kids?["Halloween nights",["Horror","Mystery"]]:
      m===1&&d>=8&&d<=15&&!viewer.kids?["Valentine’s week",["Romance"]]:
      [0,5,6].includes(now.getDay())?["Weekend watchlist",["Adventure","Comedy","Animation","Action"]]:null;
    if(occasion){
      const picks=all.filter(t=>t.genres.some(g=>occasion[1].includes(g))).slice(0,10);
      if(picks.length)html+=specialRail(occasion[0],"weekend",cards(picks));
    }
    const fresh=get("following").filter(x=>x.new).map(x=>x.title);
    if(fresh.length)html=specialRail("New episodes","newEpisodes",cards(remember(itemsOf(fresh))))+html;
    return html;
  }
  const moodChoices = {any:"Surprise me",laugh:"Make me laugh",escape:"Adventure",gentle:"Relaxing",intense:"Suspense",love:"Romantic",real:"True to life"};
  const favours={laugh:["Comedy"],escape:["Adventure","Fantasy","Science Fiction","Action","Action & Adventure"],gentle:["Family","Animation","Music","Comedy"],intense:["Thriller","Crime","Action","Mystery"],love:["Romance","Drama"],real:["History","Documentary"]};
  function minutes(t) {
    const seconds=progress(t)?.duration;
    if (seconds>0) return Math.ceil(seconds/60);
    const value=String(t.duration||"");
    return (+value.match(/(\d+)\s*h/)?.[1]||0)*60+(+value.match(/(\d+)\s*m/)?.[1]||0);
  }
  function rank(items,settings) {
    const seen=new Set(watched().map(t=>t.id)), {genres}=taste();
    const family=viewer.kids || settings.who==="family";
    const genresForMood=favours[settings.mood]||[];
    const pref=settings.who==="friends"?["Comedy","Horror","Action"]:settings.who==="two"?["Romance","Drama","Mystery"]:[];
    const weight=t=>t.genres.reduce((v,g)=>v+(genresForMood.includes(g)?6:0)+(genres.slice(0,4).includes(g)?2:0)+(pref.includes(g)?2:0),0)
      +(has(t)?4:0)+(rating(t.id)-2)+(+t.rating||0)-(seen.has(t.id)?12:0);
    return visible(unique(items)).filter(t=>allowed(t)&&matchLanguage(t)&&(!family||familyTitle(t))&&
      (!minutes(t)||minutes(t)<=settings.minutes)&&(!t.date||t.date<=dateKey())&&rating(t.id)!==1)
      .sort((a,b)=>weight(b)-weight(a));
  }
  function tonight() {
    const s=get("tonight",{minutes:120,who:"solo",mood:"any"});
    const option=(name,label,values)=>'<label>'+label+'<select name="'+name+'">'+choices(values,String(s[name]))+'</select></label>';
    const box=panel("Tonight","Three picks for the time you have.",'<form class="tonightForm">'+
      option("minutes","Time available",{30:"30 minutes",45:"45 minutes",60:"1 hour",90:"90 minutes",120:"2 hours",150:"2½ hours",180:"3 hours",240:"4 hours"})+
      (viewer.kids?"":option("who","Watching with",{solo:"Just me",two:"A partner",friends:"Friends",family:"Family"}))+
      option("mood","Mood",viewer.kids?{any:"Surprise me",laugh:"Funny",escape:"Adventure",gentle:"Relaxing"}:moodChoices)+
      '<button class="primary">Find my three</button></form><div class="tonightList" aria-live="polite"></div>',"tonight");
    const form=box.querySelector("form"), out=box.querySelector(".tonightList");
    let request=0;
    form.onsubmit=async e=>{
      e.preventDefault();
      const rev=++request, settings=Object.fromEntries(new FormData(form));
      if(viewer.kids)settings.who="family";
      put("tonight",settings);
      out.innerHTML='<div class="stLoading">Finding titles in '+esc(countryOptions[region])+'…</div>';
      const data=await api("tonight?"+params({minutes:settings.minutes,mood:settings.mood,family:settings.who==="family"?"1":"0"}));
      if(!out.isConnected||request!==rev)return;
      const known=regionalTitles().filter(t=>minutes(t)>0);
      const picks=rank([...(data?.items||[]),...known],settings);
      remember(picks);
      let n=0;
      function draw(){
        const three=picks.slice(n,n+3);
        out.innerHTML=three.length?'<div class="stPicks">'+three.map(t=>{
          const reason= t.genres.find(g=>favours[settings.mood]?.includes(g))||t.genres[0]||"";
          return '<button class="stPick" data-quickplay="'+t.id+'"><div><img alt="" src="'+esc(t.back||t.poster)+'"><i>'+icon("play",20)+'</i></div><b>'+esc(t.title)+'</b><small>'+esc([reason,t.year,series(t)?"Episode":"Film"].filter(Boolean).join(" · "))+'</small></button>';
        }).join("")+'</div><div class="stBottom"><small>Films or individual episodes up to '+Number(settings.minutes)+' min. Episode lengths vary.</small>'+(picks.length>3?'<button class="secondary stMore">Shuffle</button>':"")+'</div>':
          '<p>No confirmed matches. Try a longer slot or another mood.</p>';
        const shuffle=out.querySelector(".stMore");
        if(shuffle)shuffle.onclick=()=>{n=n+3>=picks.length?0:Math.min(n+3,picks.length-3);draw()};
        if(television())out.querySelector(".stPick")?.focus();
      }
      draw();
    };
  }
  async function refreshShows(force=false) {
    const list=get("following");
    if(!list.length || (!force && +readPref("showCheck")>Date.now()-21600000))return;
    const prefix=scope();
    localWrite("showCheck",String(Date.now()));
    const updates=new Map();
    for(let i=0;i<list.length;i+=3){
      if(scope()!==prefix)return;
      await Promise.all(list.slice(i,i+3).map(async x=>{
        const data=await api("airing/"+x.title.id.slice(1));
        if(data?.latest)updates.set(x.title.id,data);
      }));
    }
    if(scope()!==prefix || !updates.size)return;
    const updated=get("following").map(x=>{
      const data=updates.get(x.title.id);
      if(!data)return x;
      const fresh=x.latest && x.latest.code!==data.latest.code;
      return {...x,...data,new:!!(fresh||x.new)};
    });
    put("following",updated);
    if(page==="Home"&&updated.some(x=>x.new))homeRows();
  }
  async function calendar(){
    const area=panel("Coming soon","Premiere dates and shows you follow.",'<div class="stFollowing"></div><div class="calendarList stLoading">Checking dates…</div>');
    const slot=area.querySelector(".stFollowing");
    const draw=()=>{
      const follow=get("following").filter(x=>itemsOf([x.title]).length);
      slot.innerHTML=follow.map(x=>{
        const ep=x.new?x.latest:x.next;
        titles.set(x.title.id,safeTitle(x.title));
        return '<button class="stEntry" data-detail="'+x.title.id+'">'+esc(x.title.title)+'<small>'+esc(ep?(x.new?"New · ":"")+"S"+ep.code.replace(":"," E")+" · "+dateLabel(ep.date):"Following")+'</small></button>';
      }).join("");
    };
    draw();
    refreshShows(true).then(()=>{if(slot.isConnected)draw()});
    const data=await catalogPage({kind:"all",sort:"upcoming",page:1});
    if(!area.isConnected)return;
    const dated=remember(data.items.filter(t=>t.date>=dateKey())).map(t=>({...t,date:data.items.find(x=>x.id===t.id).date})).sort((a,b)=>a.date.localeCompare(b.date));
    const out=area.querySelector(".calendarList");
    out.classList.remove("stLoading");
    out.innerHTML=dated.map(t=>'<button class="stEntry" data-detail="'+t.id+'"><b>'+esc(dateLabel(t.date))+'</b>'+esc(t.title)+'<small>'+(series(t)?"TV":"Film")+'</small></button>').join("")||"<p>No upcoming dates are currently listed for this region.</p>";
  }
  function suggestions(input,results,load) {
    const tools=document.createElement("div");
    tools.className="findTools";
    tools.innerHTML=(viewer.kids?"":'<select aria-label="Search by" id="findBy">'+choices({title:"Titles",director:"Director",studio:"Studio",franchise:"Franchise"},"title")+'</select>')+'<div class="stSuggestions"></div>';
    input.closest(".query").after(tools);
    const by=tools.querySelector("select");
    const show=()=>{
      const prior=get("search"),trends=regionalTitles().slice(0,4).map(t=>t.title);
      const extras=tools.querySelector(".stSuggestions");
      extras.innerHTML=input.value.trim()?"":'<small>'+(prior.length?"Recent":"Trending")+'</small>'+[...new Set([...prior,...trends])].slice(0,5).map(t=>'<button data-term="'+esc(t)+'">'+esc(t)+'</button>').join("")+(prior.length?'<button data-wipe>Clear</button>':"");
    };
    tools.onclick=e=>{
      if(e.target.hasAttribute("data-term")){input.value=e.target.dataset.term;load();input.focus()}
      if(e.target.hasAttribute("data-wipe"))put("search",[],true);
      show();
    };
    const titleHint=input.placeholder;
    if(by)by.onchange=()=>{input.placeholder=by.value==="title"?titleHint:"Enter a "+by.selectedOptions[0].text.toLowerCase()+" name";load()};
    input.addEventListener("input",show);show();
  }
  async function search(f,by){
    if(by==="title"||!by||!f.q)return catalogPage(f);
    const data=await api("find?"+params({q:f.q,by,lang:f.lang??preferredLanguage}));
    const items=(data?.items||[]).filter(t=>allowed(t)&&(!f.year||String(t.year)===String(f.year))&&(f.kind==="all"||series(t)===(f.kind==="tv")));
    return {items,page:1,pages:1,total:items.length,label:data?.label,offline:!data};
  }
  function searchHelp(f,data,results) {
    if(!f.q || f.q.length<3)return;
    if(data.items.length) {
      if(document.activeElement?.closest(".query") && f.q.length<5)return;
      const recent=get("search").filter(x=>x!==f.q&&!f.q.startsWith(x));
      put("search",[f.q,...recent].slice(0,5),true);
      if(data.label)results.querySelector(".resultLine span")?.prepend(data.label+" · ");
      return;
    }
    if($("#findBy")?.value!=="title")return;
    const norm=s=>s.toLowerCase().replace(/[^a-z0-9]/g,"").slice(0,48);
    const q=norm(f.q);
    if(q.length<3)return;
    function distance(s) {
      if(Math.abs(q.length-s.length)>2)return 99;
      let row=Array.from({length:s.length+1},(_,i)=>i);
      for(const c of q){
        const next=[row[0]+1];
        for(let j=1;j<=s.length;j++)next.push(Math.min(row[j]+1,next[j-1]+1,row[j-1]+Number(c!==s[j-1])));
        row=next;
      }
      return row[s.length];
    }
    const list=unique([...regionalTitles(),...otherTitles,...catalog]).filter(t=>allowed(t)&&matchLanguage(t))
      .map(t=>[distance(norm(t.title)),t]).filter(([d])=>d<=Math.min(2,Math.floor(q.length/3))).sort((a,b)=>a[0]-b[0]);
    if(list.length){
      const b=document.createElement("button");
      b.className="secondary";
      b.textContent="Did you mean "+list[0][1].title+"?";
      b.onclick=()=>{const input=$(".query input");input.value=list[0][1].title;input.dispatchEvent(new Event("input"))};
      results.querySelector(".noMatches")?.prepend(b);
    }
  }

  const compact=t=>({id:t.id,title:t.title.slice(0,120),genres:t.genres.slice(0,5),year:t.year,poster:t.poster,language:t.language,rating:t.rating});
  function detailTools(t,box){
    const area=box.querySelector(".actions");
    area.insertAdjacentHTML("afterend",'<div class="stExtras">'+button("saveTo","Collect","list")+
      button("review",rating(t.id)?rating(t.id)+" / 5":"Rate","heart")+(series(t)?button("follow","Follow","calendar"):"")+
      (!viewer.kids?button("recommend","Share","group")+button("host","Watch party","tv"):"")+'</div>');
    const row=area.nextElementSibling;
    const follow=row.querySelector('[data-st="follow"]');
    const list=get("following");
    const x=list.find(x=>x.title.id===t.id);
    if(follow && x){
      follow.innerHTML=mark("calendar")+"Following";
      follow.setAttribute("aria-pressed","true");
      if(x.new){x.new=false;put("following",list)}
    }
    row.onclick=e=>{
      const b=e.target.closest("[data-st]");
      if(!b)return;
      e.stopPropagation();
      switch(b.dataset.st){
        case "follow":{
          const entries=get("following"), exists=entries.some(x=>x.title.id===t.id);
          if(!exists&&entries.length>=30){b.textContent="30 shows followed";return}
          if(!put("following",exists?entries.filter(x=>x.title.id!==t.id):[{title:compact(t)},...entries]))return;
          b.innerHTML=mark("calendar")+(exists?"Follow":"Following");
          b.setAttribute("aria-pressed",String(!exists));
          if(!exists)refreshShows(true);
          break;
        }
        case "saveTo": collectionsPanel(t);break;
        case "review": review(t);break;
        case "recommend": links.recommend(t);break;
        case "host": links.party(t);break;
      }
    };
    const similar=box.querySelector(".detailTabs button:last-child");
    if(similar)similar.textContent="Find similar";
  }
  function review(t){
    const note=get("note:"+t.id,{});
    const body=panel(t.title,"Only this profile can see your review.",'<form class="stForm"><fieldset><legend>Your rating</legend>'+
      [1,2,3,4,5].map(n=>'<label><input name="stars" type="radio" value="'+n+'" '+(n===note.stars?"checked":"")+'>'+n+' ★</label>').join("")+
      '</fieldset><textarea name="note" maxlength="800" placeholder="What stayed with you?" aria-label="Private review">'+esc(note.review||"")+'</textarea><div class="buttons"><button class="primary">Save review</button><button type="reset" class="secondary">Remove</button></div></form>');
    const form=body.querySelector("form");
    form.onreset=()=>{put("note:"+t.id,{});details(t)};
    form.onsubmit=e=>{
      e.preventDefault();
      put("note:"+t.id,{stars:+form.elements.stars.value,review:form.elements.note.value.trim()});
      details(t);
    };
  }
  function collectionsPanel(t) {
    const lists=get("lists");
    const box=panel(t?"Save to collection":"Collections",t?t.title:"Your own shelves, in any order.",'<form class="stInline"><input required maxlength="36" placeholder="New collection" aria-label="Collection name"><button class="primary">Create</button></form><p role="status"></p><div class="stLists"></div>');
    const note=box.querySelector("[role=status]");
    const draw=()=>{
      const root=box.querySelector(".stLists");
      root.innerHTML=lists.map((l,i)=>'<button class="stEntry" data-index="'+i+'">'+mark("list")+esc(l.name)+'<small>'+(t?(get("list:"+l.id).some(m=>m.id===t.id)?"✓ Saved":"Add"):get("list:"+l.id).length+" titles")+'</small></button>').join("")||"<p>Make your first collection above.</p>";
      root.onclick=e=>{
        const b=e.target.closest("[data-index]");
        if(!b)return;
        const item=lists[b.dataset.index],key="list:"+item.id;
        let entries=get(key);
        if(t){
          const saved=entries.some(m=>m.id===t.id);
          if(!put(key,saved?entries.filter(m=>m.id!==t.id):[compact(t),...entries])){note.textContent="Collection full. Start a new one.";return}
          draw();note.textContent=saved?"Removed":"Saved to "+item.name;return;
        }
        const section=panel(item.name,"",'<div class="buttons">'+button("collections","All collections","list")+(!viewer.kids?'<button class="secondary stShare">Share list</button>':"")+'<button class="secondary stDelete">Delete</button></div>'+grid(itemsOf(entries)));
        section.querySelector(".stDelete").onclick=function(){
          if(!this.dataset.confirm){this.dataset.confirm="yes";this.textContent="Confirm deletion";return}
          put(key,[]);put("lists",lists.filter(l=>l.id!==item.id));collectionsPanel();
        };
        const share=section.querySelector(".stShare");
        if(share)share.onclick=()=>links.shareList(item,entries);
      };
    };
    box.querySelector("form").onsubmit=e=>{
      e.preventDefault();const input=box.querySelector("input"),name=input.value.trim();
      if(!name||lists.some(l=>l.name.toLowerCase()===name.toLowerCase())){note.textContent="Choose another name.";return}
      if(lists.length>=40){note.textContent="Up to 40 collections per profile.";return}
      const id=crypto.randomUUID();
      lists.unshift({id,name});put("lists",lists);
      if(t)put("list:"+id,[compact(t)]);
      input.value="";note.textContent=t?"Saved to "+name:"Created "+name;draw();
    };
    draw();
  }
  function record(t,seconds){
    if(!seconds)return;
    const day=dateKey(),key="days:"+day.slice(0,7)+":"+deviceID(),data=get(key,{});
    const item=data[day]||{seconds:0,films:[],tv:[],genres:{}};
    item.seconds+=seconds;
    const list=series(t)?item.tv:item.films;
    if(!list.includes(t.id)&&list.length<60)list.push(t.id);
    for(const g of (t.genres||[]).slice(0,4))item.genres[g]=(item.genres[g]||0)+seconds;
    data[day]=item;put(key,data);
  }
  function diary(month=dateKey().slice(0,7)){
    const prefix=scope()+"studio:days:",dates={},year=month.slice(0,4);
    for(const key of Object.keys(localStorage)){
      if(!key.startsWith(prefix))continue;
      const values=get("days:"+key.slice(prefix.length),{});
      for(const [day,item] of Object.entries(values)){
        const d=dates[day]||={seconds:0,ids:new Set(),genres:{}};
        d.seconds+=Number(item.seconds)||0;
        for(const id of [...item.films,...item.tv])d.ids.add(id);
        for(const [k,n] of Object.entries(item.genres))d.genres[k]=(d.genres[k]||0)+n;
      }
    }
    const now=new Date();now.setDate(now.getDate()-6);
    const genres={},unique=new Set();
    let weekly=0,total=0;
    for(const [date,day] of Object.entries(dates)){
      if(date>=dateKey(now))weekly+=day.seconds;
      if(!date.startsWith(year))continue;
      total+=day.seconds;
      for(const id of day.ids)unique.add(id);
      for(const [g,n] of Object.entries(day.genres))genres[g]=(genres[g]||0)+n;
    }
    const top=Object.keys(genres).sort((a,b)=>genres[b]-genres[a])[0];
    const start=new Date(month+"-01T12:00"),days=new Date(+year,start.getMonth()+1,0).getDate();
    const box=panel("WeeMovies Wrapped · "+year,"Viewing recorded since this update.",'<div class="stStats"><div><strong>'+viewingTime(total)+'</strong> This year</div><div><strong>'+unique.size+'</strong> Titles</div><div><strong>'+viewingTime(weekly)+'</strong> Last 7 days</div></div>'+
      (top?'<p>Your most watched genre is <b>'+esc(top)+'</b>.</p>':"")+
      '<div class="stMonth"><button aria-label="Previous month">'+icon("left",22)+'</button><b>'+start.toLocaleDateString("en-GB",{month:"long",year:"numeric"})+'</b><button aria-label="Next month" '+(month>=dateKey().slice(0,7)?"disabled":"")+'>'+icon("right",22)+'</button></div>'+
      '<div class="stDays">'+["Mo","Tu","We","Th","Fr","Sa","Su"].map(d=>"<span>"+d+"</span>").join("")+"<i></i>".repeat((start.getDay()+6)%7)+Array.from({length:days},(_,i)=>{
        const day=month+"-"+String(i+1).padStart(2,"0");
        return '<button data-day="'+day+'" '+(dates[day]?"":"disabled")+'>'+(i+1)+'</button>';
      }).join("")+'</div><div class="dayItems"></div>');
    box.querySelectorAll(".stMonth button").forEach((b,i)=>b.onclick=()=>{start.setMonth(start.getMonth()+(i?1:-1));diary(dateKey(start).slice(0,7))});
    box.querySelector(".stDays").onclick=e=>{
      const day=dates[e.target.dataset.day];if(!day)return;
      const items=recentTitles().filter(t=>day.ids.has(t.id));
      box.querySelector(".dayItems").innerHTML='<h3>'+esc(dateLabel(e.target.dataset.day))+' · '+viewingTime(day.seconds)+'</h3>'+grid(items);
    };
  }
  const pinKey=p=>accountScope()+"lock:"+p.id;
  async function pinHash(pin,salt){
    const bytes=new TextEncoder(), key=await crypto.subtle.importKey("raw",bytes.encode(pin),"PBKDF2",false,["deriveBits"]);
    const buf=await crypto.subtle.deriveBits({name:"PBKDF2",salt:bytes.encode(salt),iterations:600000,hash:"SHA-256"},key,256);
    return btoa(String.fromCharCode(...new Uint8Array(buf)));
  }
  function unlock(p,run,change=false){
    if(!p)return run();
    const k=pinKey(p),lock=JSON.parse(localStorage.getItem(k)||"null");
    if(!lock&&!change)return run();
    const box=panel(change?"Profile PIN":"Unlock "+p.name,"This PIN protects switching and editing on this device.",'<form class="stForm">'+
      (lock?'<label>Current PIN<input name="old" type="password" autocomplete="off" inputmode="numeric" required pattern="[0-9]{4,8}" maxlength="8"></label>':"")+
      (change?'<label>New PIN · 4 to 8 digits<input name="pin" type="password" autocomplete="off" inputmode="numeric" '+(lock?'placeholder="Leave blank to remove"':"required")+' pattern="[0-9]{4,8}" maxlength="8"></label>':"")+
      '<button class="primary">'+(change?"Save":"Unlock")+'</button><p role="status"></p></form>');
    box.querySelector("input").focus();
    box.querySelector("form").onsubmit=async e=>{
      e.preventDefault();
      const f=e.target, status=f.querySelector("p"),btn=f.querySelector("button");
      if(btn.disabled)return;
      btn.disabled=true;
      try{
        if(lock&&lock.retry>Date.now()){status.textContent="Try again in a minute.";return}
        if(lock&&await pinHash(f.elements.old.value,lock.salt)!==lock.hash){
          lock.attempts=(lock.attempts||0)+1;
          if(lock.attempts>=5){lock.attempts=0;lock.retry=Date.now()+60000}
          localStorage.setItem(k,JSON.stringify(lock));
          status.textContent="Incorrect PIN.";return;
        }
        if(!box.isConnected||pinKey(p)!==k)return;
        if(change){
          const salt=crypto.randomUUID(),value=f.elements.pin.value;
          if(value)localStorage.setItem(k,JSON.stringify({salt,hash:await pinHash(value,salt)}));
          else localStorage.removeItem(k);
        }else localStorage.setItem(k,JSON.stringify({salt:lock.salt,hash:lock.hash}));
        if(box.isConnected)run();
      }catch{status.textContent="PIN storage is unavailable on this device."}
      finally{btn.disabled=false}
    };
  }
  function profileTools(area){
    const box=document.createElement("div");box.className="stProfile";
    box.innerHTML=button("diary","Calendar & Wrapped","stats")+button("collections","Collections","list")+
      button("pin","Profile PIN","hide")+(!viewer.kids?button("together","Watch together","group")+button("remote",television()?"Pair your phone":"TV remote","tv")+
      (user?button("devices","Signed-in devices","tv"):"")+button("health","Playback health","stats"):"")+
      '<label><input type="checkbox" data-previews '+(get("previews",false)?"checked":"")+'> Muted previews on Home</label><label><input type="checkbox" data-lite '+(localStorage.weeLite==="yes"?"checked":"")+'> Reduce motion and effects</label>';
    area.before(box);
    box.querySelector("[data-lite]").onchange=e=>{localStorage.weeLite=e.target.checked?"yes":"no";setMotion();if(page==="Home")feature()};
    box.querySelector("[data-previews]").onchange=e=>{put("previews",e.target.checked);if(page==="Home")feature()};
  }
  async function devices(){
    const box=panel("Signed-in devices","Sign out other devices to stop them renewing access. Existing access can last until the session token expires.",'<div class="sessions stLoading">Loading sessions…</div><button class="secondary">Sign out other devices</button><p role="status"></p>');
    const note=box.querySelector("[role=status]");
    box.querySelector("button").onclick=async function(){
      if(!this.dataset.confirm){this.textContent="Confirm sign out on other devices";this.dataset.confirm="1";return}
      const {error}=await db.auth.signOut({scope:"others"});
      note.textContent=error?error.message:"Other sessions signed out.";
      if(!error)box.querySelectorAll("[data-other]").forEach(el=>el.remove());
    };
    const {data}=await db.rpc("wee_sessions");
    const slot=box.querySelector(".sessions");slot.classList.remove("stLoading");
    slot.innerHTML=data?.length?data.map(x=>'<div class="stEntry" '+(x.current_device?"":"data-other")+'>'+esc(x.device)+'<small>'+esc(x.current_device?"This device":new Date(x.last_seen).toLocaleDateString())+'</small></div>').join(""):"Device list unavailable.";
  }

  let previewTimer, stopPreview;
  function backdrop(t){
    clearTimeout(previewTimer);
    stopPreview?.();
    const scene=hero.querySelector(".scene");
    if(!scene)return;
    const colour=({"Animation":"#735f9c","Drama":"#77483f","Adventure":"#84552e","Action":"#61404d","Science Fiction":"#3e668d","Comedy":"#a66740","Crime":"#52677b","Horror":"#8d2029"})[t.genres[0]]||"#29495d";
    hero.style.setProperty("--glow",colour);
    if(document.documentElement.classList.contains("lite")||!get("previews",false)||viewer.kids)return;
    previewTimer=setTimeout(async()=>{
      if(!scene.isConnected||modal.open||document.hidden||scrollY>100)return;
      const data=await api("video/"+path(t));
      if(!scene.isConnected||modal.open||document.hidden||!data?.video||!/^[a-zA-Z0-9_-]{11}$/.test(data.video))return;
      const frame=document.createElement("iframe");
      frame.className="stTrailer";frame.title="Muted preview";frame.tabIndex=-1;
      frame.sandbox="allow-scripts allow-same-origin";frame.allow="autoplay";
      frame.src="https://www.youtube-nocookie.com/embed/"+data.video+"?autoplay=1&mute=1&controls=0&playsinline=1&rel=0&end=25";
      scene.after(frame);
      const end=setTimeout(stop,25000);
      function stop(){frame.remove();clearTimeout(end);window.removeEventListener("scroll",stop);document.removeEventListener("visibilitychange",stop)}
      stopPreview=stop;window.addEventListener("scroll",stop,{passive:true});document.addEventListener("visibilitychange",stop);
    },3200);
  }
  function stopTeaser(){clearTimeout(previewTimer);stopPreview?.()}
  let lastCard;
  function tvMenu(){
    if(!television())return;
    let menu=$("#sideSwitch");
    if(menu)return;
    menu=document.createElement("button");menu.id="sideSwitch";menu.setAttribute("aria-label","Open TV menu");
    menu.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M3 6h18M3 12h18M3 18h18"/></svg>';
    document.body.append(menu);
    menu.onclick=()=>{
      const box=panel("WeeMovies","",'<div class="sideItems">'+$("nav").innerHTML+'<button data-page="Search">'+icon("search",19)+' Search</button>'+button("tonight","Tonight","moon")+
        button("channels","WeeMovies Live","tv")+(!viewer.kids?button("remote","Pair phone","tv"):"")+'<button class="stAction" data-st="account">Account</button></div>',"sideNav");
      (box.querySelector("button.active")||box.querySelector("button")).focus();
    };
  }
  function init(){
    tvMenu();window.addEventListener("weeclient",tvMenu);
    document.addEventListener("focusin",e=>{
      if(television()&&e.target.matches(".card[data-detail],.card[data-quickplay]")&&browse.contains(e.target))
        lastCard={page,id:e.target.dataset.detail||e.target.dataset.quickplay,scope:scope(),
          row:e.target.closest("[data-row]")?.dataset.row,element:e.target};
      else if(!frontDialog()&&e.target.matches("button,input,select")&&!e.target.closest("dialog"))
        lastCard=null;
    });
    document.addEventListener("keydown",e=>{
      if(!television()||frontDialog()||e.defaultPrevented||e.target.closest("input,textarea,select"))return;
      if(e.key==="Menu"||e.key==="ContextMenu"||e.key==="ArrowLeft"&&e.target.matches("nav button:first-child,.brand")){
        e.preventDefault();$("#sideSwitch")?.click();
      }
    },true);
    document.addEventListener("click",e=>{
      const b=e.target.closest("[data-st]");if(!b)return;
      const action=b.dataset.st;
      if(action==="hide"){
        put("hide",!hidden());features=featured(regionalTitles().filter(t=>t.back&&t.poster));slide=0;
        feature();homeRows();browse.querySelector('[data-st="hide"]')?.focus({preventScroll:true});
      }else if(action==="pin")unlock(viewer,profile,true);
      else if(action==="diary")diary();
      else if(action==="collections")collectionsPanel();
      else if(action==="remote")links.remote();
      else if(action==="channels")companion.guide();
      else if(action==="together")links.together();
      else if(action==="health")playerPlus.dashboard();
      else if(action==="account")profile();
      else if(action==="devices")devices();
      else if(action==="tonight")tonight();
      else if(action==="calendar")calendar();
    });
    links.init();
  }
  function refocus(){
    if(!television()||!lastCard||lastCard.scope!==scope()||lastCard.page!==page||frontDialog())return;
    const card=lastCard.element?.isConnected?lastCard.element:Array.from(browse.querySelectorAll(".card")).find(b=>
      (b.dataset.detail||b.dataset.quickplay)===lastCard.id&&b.closest("[data-row]")?.dataset.row===lastCard.row);
    card?.focus({preventScroll:true});
  }
  return {get,put,mark,button,panel,grid,compact,bar,visible,featured,rails,search,suggestions,searchHelp,refreshShows,detailTools,profileTools,unlock,record,backdrop,stopTeaser,init,refocus};
})();
