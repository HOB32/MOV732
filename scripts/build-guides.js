// Regenerate the public, script-free guides with node scripts/build-guides.js.
// Only the titles with an editorial note below receive a permanent guide URL.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.join(__dirname, "..");
const origin = "https://weemovies.online/";
const catalog = vm.runInNewContext(
  fs.readFileSync(path.join(root, "catalog.js"), "utf8") + "\ncatalog",
);
const sections = [
  {
    path: "movies",
    label: "Movies",
    title: "Movie guides by mood and running time",
    description:
      "Find a film for tonight, from a tense music drama to an animated family adventure. Compare runtimes, storylines and related picks.",
    groups: [
      [
        "Time and memory",
        [
          "157336",
          "interstellar",
          "A voyage through a wormhole puts the distance between a father and his children into years.",
          "Keep an eye on the clocks whenever the crew leaves the ship. The cost of a delay feels very different when you think about the people still waiting back on Earth.",
        ],
        [
          "27205",
          "inception",
          "A professional thief faces a reversal of his usual job. This time he has to leave an idea behind.",
          "Treat the opening stretch as a briefing for a heist. Once the team starts moving between dreams, the easiest way to keep your bearings is to remember who is awake in each place.",
        ],
        [
          "335984",
          "blade-runner-2049",
          "A police investigation turns into a search for a missing man and the truth about a memory.",
          "Watch the original Blade Runner first if you want to know why Deckard matters to Officer K. This sequel leaves plenty of time between discoveries to study the city and its inhabitants.",
        ],
      ],
      [
        "Under pressure",
        [
          "244786",
          "whiplash",
          "A jazz drummer measures his progress in fractions of a beat under a demanding teacher.",
          "Listen for the difference between playing in a group and practising alone. The same few bars of music can sound like a celebration in one scene and a threat in another.",
        ],
        [
          "496243",
          "parasite",
          "Two households with very different incomes become intertwined through a series of job offers.",
          "Go in knowing as little about the second half as you can. Early on, pay attention to the layout of the Parks’ house and how often the route between the two families takes someone up or down stairs.",
        ],
        [
          "872585",
          "oppenheimer",
          "A wartime project follows its leader into the political battles that come after the bomb.",
          "Set aside a little over three hours. The hearings provide a useful point of reference when the story moves across decades. Watch how the same decision sounds different depending on who is asking the questions.",
        ],
      ],
      [
        "Across the desert",
        [
          "438631",
          "dune",
          "A change in who governs a desert planet puts a young heir and his family in danger.",
          "Start here before Dune: Part Two. Keep track of who controls the spice trade and who knows how to survive in the desert. Those two kinds of power rarely belong to the same people.",
        ],
        [
          "693134",
          "dune-part-two",
          "Paul’s growing place among the Fremen changes his relationship with Chani and the course of a war.",
          "The story picks up after Dune. If you are watching both films together, allow five hours and 22 minutes before breaks. In this chapter, watch how Chani and the crowds around Paul react to the same events.",
        ],
        [
          "76341",
          "mad-max-fury-road",
          "An escape across the wasteland becomes a running battle over fuel, water and freedom.",
          "Pick this for an evening when you want the action to do most of the storytelling. The positions of the vehicles tell you who has the advantage, even in the busiest stretches of the chase.",
        ],
      ],
      [
        "Animated worlds",
        [
          "129",
          "spirited-away",
          "A girl learning the rules of a spirit bathhouse has to find a way to bring her parents home.",
          "Watch how Chihiro’s tasks change as she learns to work in the bathhouse. Small acts of courtesy matter as much as bravery, especially when it is hard to tell which visitors she can trust.",
        ],
        [
          "354912",
          "coco",
          "A young musician enters the Land of the Dead to find out why his family has banned music.",
          "Listen for the way a familiar melody changes meaning as different people sing it. At an hour and 45 minutes, Coco is the shortest of these three animated picks.",
        ],
        [
          "569094",
          "spider-man-across-the-spider-verse",
          "Miles Morales meets other Spider-People who disagree with him about what a hero owes the world.",
          "Start with Into the Spider-Verse for Miles and Gwen’s first meeting. In this follow-up, look for the changes in colour and drawing style as the story travels between their worlds.",
        ],
      ],
    ],
  },
  {
    path: "tv-shows",
    label: "TV shows",
    title: "TV show guides and where to start",
    description:
      "Choose a new series by story and setting. Explore mysteries, workplace comedies and fantasy dramas with spoiler-light guides and viewing order tips.",
    groups: [
      [
        "Strange places",
        [
          "t66732",
          "stranger-things",
          "A disappearance brings a group of school friends, their families and a secret experiment together.",
          "Start with the missing boy’s story in the first episode. Several groups investigate the same events from different angles. Notice which clues are obvious to the children and which ones only the adults can follow.",
        ],
        [
          "t95396",
          "severance",
          "A team of office workers can remember nothing of their lives outside the building while on the job.",
          "This mystery rewards watching in order. Keep separate accounts of what Mark knows at home and what he knows at work. Even a routine journey in the lift can change which information he has.",
        ],
        [
          "t119051",
          "wednesday",
          "Wednesday Addams takes her dry sense of humour and a talent for investigation to Nevermore Academy.",
          "Start at Wednesday’s arrival at school. The rivalries and friendships she makes in the first episodes are useful clues as the mystery develops. This is the most comic of the three mysteries here.",
        ],
      ],
      [
        "Complicated loyalties",
        [
          "t1396",
          "breaking-bad",
          "A chemistry teacher’s plan to provide for his family pulls him into the New Mexico drug trade.",
          "For a first visit to this world, begin with Breaking Bad before Better Call Saul. Watch how Walter explains his choices to his family and compare that with the reasons he gives his partners.",
        ],
        [
          "t60059",
          "better-call-saul",
          "Struggling lawyer Jimmy McGill tries to earn a living in the years before he meets Walter White.",
          "The opening story takes place six years before Jimmy meets Walter. If you already know Breaking Bad, keep an eye out for the first signs of Saul Goodman in the way Jimmy handles an ordinary legal problem.",
        ],
        [
          "t100088",
          "the-last-of-us",
          "Two travellers reluctantly learn to rely on each other while crossing a devastated United States.",
          "The journey starts with a job for Joel, but the places he and Ellie pass through are worth as much attention as the destination. Some episodes spend time with people whose choices echo the pair’s own.",
        ],
      ],
      [
        "Life at work and play",
        [
          "t136315",
          "the-bear",
          "A fine-dining chef comes home to Chicago to take over a family sandwich shop.",
          "Start with the first service and listen for how the cooks call out instructions. The way they address each other charts the changes in the kitchen long before the menu catches up.",
        ],
        [
          "t2316",
          "the-office-us",
          "The Scranton branch of a paper company turns everyday office routines into awkward comedy.",
          "This is the US series set at Dunder Mifflin. Start at the beginning to see the relationships develop. During a meeting, try watching the people at the edge of the frame as closely as the person speaking.",
        ],
        [
          "t87739",
          "the-queens-gambit",
          "A young chess player follows her talent from a 1950s orphanage to the world of competitive chess.",
          "You can follow the matches with a beginner’s knowledge of chess. The clock, the players’ expressions and the way each one leaves the board often tell you more about the stakes than the moves alone.",
        ],
      ],
      [
        "Power and succession",
        [
          "t1399",
          "game-of-thrones",
          "Rival houses compete for the throne while a danger in the far north gathers strength.",
          "If you are new to Westeros, begin here for the original television story. Learning where each family lives makes the first episodes easier to follow. Return to House of the Dragon for the history of the Targaryens.",
        ],
        [
          "t94997",
          "house-of-the-dragon",
          "A king’s choice of heir creates a lasting division inside the Targaryen family.",
          "Choose this series first for the earlier period of Westeros. Pay attention to who publicly supports Rhaenyra’s claim and whose interests change when her father has a son.",
        ],
        [
          "t94605",
          "arcane",
          "Sisters caught on opposite sides of a conflict link the fortunes of Piltover and Zaun.",
          "Follow the sisters from the first episode. The route between the two cities explains much of the conflict, from the technology people can get their hands on to the power they have over their own lives.",
        ],
      ],
    ],
  },
];

// One spoiler-light viewing question per guide. Keep answers visible with the story.
const viewingQuestions = {
  interstellar: [
    "Do I need to understand the science in Interstellar?",
    "You can follow the story through Cooper and his daughter Murph. The key idea is that time can pass at different rates for the people on Earth and the crew in space.",
  ],
  inception: [
    "Is Inception a good pick for a group movie night?",
    "Yes, especially if you enjoy comparing theories afterwards. The story gives the team a clear goal, but it rewards close attention to the different places where the action happens at the same time.",
  ],
  "blade-runner-2049": [
    "How does Blade Runner 2049 compare with a fast-paced action film?",
    "Expect a slow detective story with bursts of violence. Long stretches follow K as he studies a place or a piece of evidence, giving you time to form your own theory.",
  ],
  whiplash: [
    "Do you need to be a jazz fan to enjoy Whiplash?",
    "No. Andrew wants a place in an elite band, and his teacher can take it away in an instant. That competition gives rehearsals much of the tension of a sports final.",
  ],
  parasite: [
    "Is Parasite a comedy or a thriller?",
    "It combines both. The early comedy follows a family trying to get ahead through an elaborate plan. The suspense builds as the consequences reach people the family never thought to consider.",
  ],
  oppenheimer: [
    "What should I know before watching Oppenheimer?",
    "It helps to know that the film follows two related questions. How did a team of scientists build the first atomic weapons, and why did the government later question its scientific director’s loyalty?",
  ],
  dune: [
    "Can I watch Dune without reading the book?",
    "Yes. The film introduces the main families through Paul’s move to Arrakis. The most useful thing to remember is why so many people want control of the same inhospitable planet.",
  ],
  "dune-part-two": [
    "Which Dune film should I watch before Part Two?",
    "Watch Dune from 2021 first. It introduces Paul, his family and the struggle for Arrakis. The earlier film adaptation from 1984 tells its own version of the story and is optional.",
  ],
  "mad-max-fury-road": [
    "Can I start the Mad Max films with Fury Road?",
    "Yes. Max meets Furiosa in the middle of a crisis, and their immediate goals explain the chase. You can follow their escape without knowing what happened in the earlier films.",
  ],
  "spirited-away": [
    "What kind of fantasy is Spirited Away?",
    "It starts with a family taking a wrong turn. The adventure that follows has frightening moments, but much of the pleasure comes from watching Chihiro make friends and learn the routines of an extraordinary workplace.",
  ],
  coco: [
    "What part does music play in Coco?",
    "Miguel’s ambition to perform puts him at odds with his family. As he learns more about their history, the songs offer clues to why his relatives feel so strongly about his dream.",
  ],
  "spider-man-across-the-spider-verse": [
    "Do the live-action Spider-Man films come first?",
    "You can follow Miles’s animated story on its own. The live-action films add context to a few references, but the important relationships here begin in Spider-Man: Into the Spider-Verse.",
  ],
  "stranger-things": [
    "Is Stranger Things more of a mystery or a horror series?",
    "The opening episodes revolve around a missing child and the search for clues. The friendships give the story warmth, but the supernatural threat brings real scares and increasingly intense scenes.",
  ],
  severance: [
    "What does severance mean in the show?",
    "A procedure separates an employee’s memories of work from their memories of home. Each version of the same person has to make decisions without knowing what the other has agreed to.",
  ],
  wednesday: [
    "Do I need to watch The Addams Family before Wednesday?",
    "You can start with Wednesday. Her arrival at Nevermore Academy introduces a new group of classmates and a mystery of its own. Familiarity with her family adds a few extra jokes.",
  ],
  "breaking-bad": [
    "Does Breaking Bad follow one continuous story?",
    "Yes. A decision that seems to solve an immediate problem often leads to trouble several episodes later. Watch in order to follow the changing balance between Walter and Jesse.",
  ],
  "better-call-saul": [
    "How does Better Call Saul differ from Breaking Bad?",
    "Jimmy’s story spends more time on the daily work of a lawyer and his relationships with colleagues and family. Small ethical compromises can take a long time to reveal their consequences.",
  ],
  "the-last-of-us": [
    "Do I need to play the game before watching The Last of Us?",
    "No. The television series introduces the outbreak, the survivors and the reason for Joel and Ellie’s journey. You can follow their relationship from the first episode without any experience of the game.",
  ],
  "the-bear": [
    "Is The Bear a relaxing cooking show?",
    "Expect a drama about the people who keep a restaurant running. There are quiet scenes of careful cooking, but the pace of a busy service and the family conflicts can be intense.",
  ],
  "the-office-us": [
    "Do I need to see the British version of The Office first?",
    "No. The US series introduces its own workplace and characters in Scranton. You can start with the first episode and follow the staff’s friendships, rivalries and romances from there.",
  ],
  "the-queens-gambit": [
    "Is The Queen’s Gambit a good choice for a short series?",
    "Yes. It is a limited series with a complete story across seven episodes. Each stage of Beth’s chess career brings a different challenge, both at the board and away from it.",
  ],
  "game-of-thrones": [
    "Is Game of Thrones mostly about battles?",
    "Much of the early tension comes from private conversations, political bargains and family loyalties. It is a good choice if you like following several connected stories across a large cast.",
  ],
  "house-of-the-dragon": [
    "Can I follow House of the Dragon without seeing Game of Thrones?",
    "Yes. The struggle over the succession begins generations before the events of Game of Thrones. The opening episodes introduce the family relationships that matter to this conflict.",
  ],
  arcane: [
    "Do I need to know League of Legends to watch Arcane?",
    "No. The first episode introduces the sisters and their city through a risky expedition. The series explains the rivalries between the two communities as the sisters experience them.",
  ],
};

const questions = [
  [
    "What is WeeMovies?",
    "WeeMovies is a movie and TV catalogue with an in-page player. You can compare films, browse shows by season and episode, and save titles for later. The titles and playback options you see depend on your viewing region, profile and available sources.",
  ],
  [
    "How can I find a film or TV show if I only remember an actor?",
    "Open Actors in WeeMovies. Search for the actor by name or select their portrait to see their film and TV credits. Pick a title to read its synopsis and check viewing options. For a search by year or genre, open Filters on the home screen.",
  ],
  [
    "How do I open a movie or choose a TV episode?",
    "Select Open in WeeMovies on a title guide. Choose Watch here for a film, or Choose episode for a series. Select a season and then an episode. The guide opens the title details so you can check your choice before playback.",
  ],
  [
    "How do I bring the controls back in fullscreen?",
    "Move the mouse, tap the picture or press an arrow on your remote. During playback the controls fade after three seconds of inactivity. Use the fullscreen button inside WeeMovies to keep the controls with the video. A device’s own video player may show different controls.",
  ],
  [
    "Can I switch episodes or servers without leaving the player?",
    "Bring up the controls and choose a server or backup. On smaller screens, the stacked layers icon opens Servers and the list icon opens Episodes. Choose a season and episode, or select Next episode when available. The choices depend on the title and source.",
  ],
  [
    "Why can’t I choose a higher resolution?",
    "Auto adjusts to your connection. Best selects the highest resolution the current source offers. If there is only one resolution, try another server or audio track. Some embedded players manage quality themselves.",
  ],
  [
    "How do I change the volume or subtitles?",
    "Use the speaker to mute or unmute and the volume slider to adjust sound. On phones with device-controlled volume, use the hardware buttons. Open Playback settings for subtitle language, size and style. These settings apply when the player provides a compatible track.",
  ],
  [
    "What should I try if a video does not start?",
    "Press Play once. If the picture remains blank, reload the player or choose another available server. A title can have a guide even if no working stream is available. Ignore requests inside a video to install software.",
  ],
  [
    "How do I save a title or change my region?",
    "Select My List on the title details to save it for later. Open your profile and change Viewing region to adjust the catalogue you see. A region choice does not guarantee playback for every listing.",
  ],
  [
    "How do I install WeeMovies?",
    "Open Get the app in WeeMovies to see the options for your device. In Safari on iPhone or iPad, choose Share and then Add to Home Screen. On other devices, a supported browser may offer an install button.",
  ],
];

const pages = [];
const language = { en: "English", ja: "Japanese", ko: "Korean" };
const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const url = (page) => origin + page;
const brand =
  '<span class="brand"><img src="ROOTassets/wee.svg" width="32" height="28" alt="">WeeMovies</span>';
function write(name, text) {
  const file = path.join(root, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text.trim() + "\n");
}
function page(
  route,
  title,
  description,
  body,
  schema,
  crumbs,
  image = "assets/icon-512.png",
  type = "website",
) {
  if (pages.includes(route)) throw new Error("Duplicate guide " + route);
  pages.push(route);
  const rel = "../".repeat(route.split("/").length - 1);
  const links = [["Home", ""], ...crumbs];
  const breadcrumb = {
    "@type": "BreadcrumbList",
    itemListElement: links.map(([name, link], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: url(link),
    })),
  };
  const json = JSON.stringify(
    { "@context": "https://schema.org", "@graph": [schema, breadcrumb] },
    null,
    2,
  ).replaceAll("<", "\\u003c");
  const nav = [...sections, { label: "Help", path: "help" }]
    .map(
      (s) =>
        `<a href="${rel}${s.path}/"${route === s.path + "/" ? ' aria-current="page"' : ""}>${s.label}</a>`,
    )
    .join("\n      ");
  const name = esc(title + " | WeeMovies");
  write(
    route + "index.html",
    `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${name}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="theme-color" content="#09090b">
  <link rel="canonical" href="${url(route)}">
  <meta property="og:site_name" content="WeeMovies">
  <meta property="og:type" content="${type}">
  <meta property="og:title" content="${name}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${url(route)}">
  <meta property="og:image" content="${url(image)}">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:title" content="${name}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${url(image)}">
  <link rel="icon" href="${rel}assets/wee.svg">
  <link rel="stylesheet" href="${rel}assets/guides.css">
  <script type="application/ld+json">
${json}
  </script>
</head>
<body>
  <header>
    <a href="${rel}">${brand.replace("ROOT", rel)}</a>
    <nav aria-label="Guides">
      ${nav}
    </nav>
  </header>
  <main>
    <nav class="trail" aria-label="Breadcrumb">${links.map(([name, link]) => (link === route ? `<span aria-current="page">${esc(name)}</span>` : `<a href="${rel}${link}">${esc(name)}</a>`)).join("")}</nav>
${body}
  </main>
  <footer><a href="${rel}">Open WeeMovies</a><a href="${rel}help/">Player help</a><a href="${rel}#install">Get the app</a></footer>
</body>
</html>`,
  );
}

function card(entry, rel = "") {
  const { title, year, poster, duration } = entry.item;
  return `<a class="pick" href="${rel}${entry.slug}/">
  <img src="${rel}../${poster}" alt="" width="240" height="360" loading="lazy">
  <div><h3>${esc(title)}</h3><span>${year} · ${duration || esc(entry.item.genres[0])}</span><p>${esc(entry.hook)}</p></div>
</a>`;
}
for (const section of sections) {
  const folder = section.path + "/",
    series = section.path === "tv-shows";
  const groups = section.groups.map(([topic, ...list]) => ({
    topic,
    items: list.map(([id, slug, hook, note]) => {
      const item = catalog.find((t) => t.id === id);
      if (
        !item ||
        id.startsWith("t") !== series ||
        !item.summary ||
        !language[item.language] ||
        !/^[a-z0-9-]+$/.test(slug) ||
        !fs.existsSync(path.join(root, item.poster))
      )
        throw new Error("Check catalogue record for " + id);
      return { item, slug, hook, note, route: folder + slug + "/" };
    }),
  }));
  const picks = groups.flatMap((g) => g.items);
  const intro = `<h1>${section.label}</h1>
<p class="lede">${section.description}</p>
<nav class="topics" aria-label="Jump to a collection">${groups.map((g, i) => `<a href="#set-${i + 1}">${g.topic}</a>`).join("")}</nav>`;
  page(
    folder,
    section.title,
    section.description,
    intro +
      groups
        .map(
          ({ topic, items }, i) => `
<section id="set-${i + 1}">
  <h2>${topic}</h2>
  <div class="picks">${items.map((e) => card(e)).join("\n")}</div>
</section>`,
        )
        .join(""),
    {
      "@type": "ItemList",
      name: section.title,
      url: url(folder),
      description: section.description,
      itemListElement: picks.map((e, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: e.item.title,
        url: url(e.route),
      })),
    },
    [[section.label, folder]],
    picks[0].item.poster,
  );
  for (const { topic, items } of groups)
    for (const entry of items) {
      const { item, route, hook, note } = entry;
      const { title, year, genres, duration, id, summary, poster } = item;
      const fullTitle = title + " (" + year + ")";
      const [question, answer] = viewingQuestions[entry.slug];
      const pageTitle = fullTitle + (series ? " TV series guide" : " movie guide");
      const data = {
        "@type": series ? "TVSeries" : "Movie",
        name: title,
        url: url(route),
        image: url(poster),
        datePublished: year,
        genre: genres,
        description: summary,
        inLanguage: item.language,
      };
      if (duration)
        data.duration = "PT" + duration.replaceAll(" ", "").toUpperCase();
      const meta = [year, duration, language[item.language], genres.join(" · ")]
        .filter(Boolean)
        .join(" · ");
      page(
        route,
        pageTitle.length > 48 ? fullTitle + " guide" : pageTitle,
        hook,
        `
<article>
  <img class="poster" src="../../${poster}" alt="${esc(title)} poster" width="380" height="570" fetchpriority="high">
  <div class="story">
    <p class="eyebrow">${series ? "Series" : "Film"} guide</p>
    <h1>${esc(title)}</h1>
    <p class="meta">${esc(meta)}</p>
    <p class="synopsis">${esc(summary)}</p>
    <a class="open" href="../../#title/${id}">Open in WeeMovies <span aria-hidden="true">→</span></a>
    <aside>
      <h2>${series ? "Where to start" : "Before you watch"}</h2>
      <p>${esc(note)}</p>
      <h2>${esc(question)}</h2>
      <p>${esc(answer)}</p>
    </aside>
  </div>
</article>
<section>
  <h2>More from “${topic}”</h2>
  <div class="picks pair">${items
    .filter((e) => e !== entry)
    .map((e) => card(e, "../"))
    .join("\n")}</div>
</section>`,
        data,
        [
          [section.label, folder],
          [title, route],
        ],
        poster,
        series ? "video.tv_show" : "video.movie",
      );
    }
}
page(
  "help/",
  "Player help and fullscreen controls",
  "Get help with fullscreen controls, TV remotes, server selection, picture quality, subtitles and installing WeeMovies.",
  `
<h1>Player help</h1>
<p class="lede">Find your controls, switch sources and pick up the next episode.</p>
<div class="faq">
${questions.map(([q, a]) => `<section><h2>${q}</h2><p>${a}</p></section>`).join("\n")}
</div>
<a class="open" href="../#install">Get the app <span aria-hidden="true">→</span></a>`,
  {
    "@type": "FAQPage",
    url: url("help/"),
    mainEntity: questions.map(([name, text]) => ({
      "@type": "Question",
      name,
      acceptedAnswer: { "@type": "Answer", text },
    })),
  },
  [["Help", "help/"]],
);
write(
  "robots.txt",
  `User-agent: *
Allow: /

Sitemap: ${url("sitemap.xml")}`,
);
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["", ...pages].map((route) => `  <url><loc>${url(route)}</loc></url>`).join("\n")}
</urlset>`,
);
console.log("Built " + pages.length + " guides and the WeeMovies sitemap.");
