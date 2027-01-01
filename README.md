# WeeMovies

[Open WeeMovies](https://hob32.github.io/MOV732/) · [Install the web app](https://hob32.github.io/MOV732/#install)

## WeeRemote and WeeMovies Live

Open [WeeRemote](https://weemovies.online/#remote) on a TV or select **Pair phone**. Scan the QR with your phone camera, open the short private link, or enter the six digits on your TV into WeeRemote on your phone. Approve the phone only if the four digits match on both screens. No account or separate installation is required. Pairing expires after five minutes. An approved session lasts up to two hours. Keep the invitation private. The phone can see the current title, playback state and queue until disconnected.

You can also choose **Pair phone** in the TV player settings while watching, including in WeeMovies fullscreen. If the code expires, select **New code**. Only one phone can be approved at a time. Use **Disconnect phone** on the TV or **Disconnect TV** on the phone to end the session.

Keep WeeMovies open on both devices. After a network interruption or phone sleep, the remote checks the current title, playhead and queue with the TV. It waits for the TV to confirm each action and retries a missed tap once. The TV recognises a repeat so that a skip or play button does not fire twice. Pairing stays in memory. Reloading or closing either page requires a fresh scan.

Search and cast lookups run on the phone. The TV receives your selections when you send a title, change playback or add to the queue. Each pair has a temporary queue of up to 12 titles. **Watch on phone** and **Continue on TV** start independent playback at the previous position where the source supports seeking. Volume controls adjust the player where supported. Use the device remote for hardware volume.

[WeeMovies Live](https://weemovies.online/#live) runs eight themed channels. Premiere, Action, Sci-Fi, After dark, Animation, Classics and Family each have their own selection of feature films. TV Hits rotates through 12 series, playing each first season in order. The schedule uses [film runtimes](https://developer.themoviedb.org/reference/movie-details) and [episode runtimes](https://developer.themoviedb.org/reference/tv-season-details) from TMDB. Each title belongs to one channel, keeping Now and Next distinct. The guide follows a common clock with local start times and respects profile and language filters.

Select Watch live to join the scheduled programme or Start over to play from the beginning. Live uses the scheduled episode even if you last watched a different episode on demand. Only the selected programme loads. Timing and availability depend on the source.

Quality controls distinguish the picture being decoded from available choices. A single reported height is labelled **Now**. Manual choices appear when the source provides switchable streams or quality controls. An unqualified 2K label is preserved without assuming a specific height. If a higher-labelled alternate file on the same audio track delivers a lower fixed resolution, the player tries to restore the better file.

## Tonight and personal viewing

Choose **Tonight** on Home, set the time available, who is watching and a mood. Choose a result to play or shuffle the shortlist. Time limits apply to individual TV episodes, whose actual lengths can vary. Recommendations use the active profile, market and language. A family request also filters the genres. Availability depends on the source.

Use **Coming soon** for release dates and in-app alerts for series you follow. Open a title to save it to a collection, write a private review or invite someone to watch. Use **Watch together** for Movie Match and shared collections. A shared collection is a separate copy. Signed-in viewers with the private invitation can contribute, and the owner can stop sharing. A watch party synchronises play, pause and position on controllable sources. Every viewer needs their own access to the title.

The account panel has the viewing calendar, weekly totals, annual Wrapped summary, and device sessions. Daily statistics begin with this version. Profile pictures and switching PINs are local to the device. A profile PIN is a convenience lock for switching or editing. Anyone with access to browser storage can reset it. Device sign-out stops session renewal, and an existing access token may remain valid until it expires.

## TV and playback

On TV, use the left menu or press Menu on a supported remote. Pair a phone with the QR code, then confirm the matching number on the TV. For phone-assisted sign-in, scan the code from **your own TV**, enter its six digits, and sign in on the phone. Only scan codes from screens you control. A separate session is created for the TV. Keep invitations private. WeeRemote’s six-digit code locates a temporary pairing channel. The TV sends the session invitation encrypted to the requesting phone only after approval. QR invitations still contain a private key in the link fragment.

Player settings include a sleep timer, buffer status and a TV mini-player corner. Sound defaults to original. Dialogue enhancement and night mode need compatible audio, and subtitle timing requires accessible text cues. Timeline previews use a small in-memory set of frames already played. Reduced-effects mode uses time-only scrubbing and suppresses Home video previews. Server fallback honours manual selection and temporarily deprioritises failing backups.

## Backend update

For another installation, apply `backend/studio.sql` followed by `backend/studio-public-health.sql` once, after the base schema. Deploy `backend/index.ts`, `backend/cors.mjs` and `backend/catalog-api.mjs` together. Both supported site origins must have access to the catalogue. Use Supabase Realtime for short-lived encrypted broadcasts. The QR encoder loads only when pairing or signing in.

**Playback health** is readable without signing in. The public summary groups seven days of counts by platform and source number. Reporting is opt-in for signed-in profiles on each device. The aggregate contains no account IDs, title IDs or session records. Local counts stay on the device. The session and shared-list RPCs require authentication.

**Player controls** • Move the mouse, tap the video or press a direction on the remote to reveal the controls. They fade after three seconds of inactivity during playback. Use the WeeMovies fullscreen button to keep all menus with the video when switching sources or episodes. Devices without element fullscreen use the full browser window. A third-party player's own fullscreen mode can only show its own controls.

On small screens, use the stacked layers icon for servers and audio, the episode list icon for seasons and episodes, and the sliders icon for extra controls. Use the resolution menu for Auto, Best or a specific resolution when the stream offers more than one. Auto follows your connection. Best chooses the highest available quality for that server and audio track. Some external players only allow changes through their own menus.

Use the speaker to mute, the slider for volume and the arrows inside the rectangle to switch between fitting the whole video and filling the frame. Filling can crop the edges. Use the sliders icon for subtitles, binge mode and other playback settings. Quality, volume and sizing are remembered on this device for the current profile. Some phones require the hardware volume buttons.

**TV mini player** • During playback, select **Mini player** to keep watching in the corner while browsing WeeMovies. Press **Back** to close any title details and **Back** again to return to the video. You can also select the picture to expand it. If your TV browser isn't recognised, bookmark [TV mode](https://weemovies.online/?tv=1). Leaving WeeMovies may pause the video. [Android TV limits system picture-in-picture to specific uses](https://developer.android.com/training/tv/get-started/multitasking) and excludes media playback.

**Android mini player** • Install the [latest APK](https://github.com/HOB32/MOV732/releases/latest/download/WeeMovies.apk) over the previous version. On supported Android 8+ phones and tablets, enable **Auto on Home** in the player settings, play a video and go Home. Tap **Mini player** to open the window manually. If Android has disabled picture-in-picture, this button opens settings so you can allow it for WeeMovies.

**Search and viewing guides** • Edit the curated picks and help answers in `scripts/build-guides.js`. Run `node scripts/build-guides.js` from the repository root to refresh the movie, TV and help pages, sitemap and robots file. Publish the generated directories and `assets/guides.css` with the app. Both hosts use weemovies.online as the canonical site. Guide links use catalogue IDs, and availability is checked against the active profile.

**TV navigation** • Click a poster to open it or drag the row sideways to browse. From the top menu press Up, then OK to search. Press Down or OK in the search box to move to results. Press Up from the first row to edit the search.

**Video Shield** • Movies and episodes start on Server 1 with the video-only player on the website, installed web app and version 1.9.4 or newer of the Android, TV and Windows apps. TVs call this setting **TV Shield**. Protected backups and audio options depend on the title. Update older native apps to use the isolated player. A previous choice to turn Shield off stays in effect. Change it in **Profile → Playback settings**. Turning it off restores regular servers, which can show ads.

**Backups · May show ads** opens a numbered list inside the player. The temporary list uses CineSrc and Videasy where the native frame policy permits them. Its numbering is local to that list. Selecting a third-party player keeps the film or episode and fullscreen session. Providers may insert their own ads. Never install software offered inside a player. Choose **Back to Server 1** to return to Shield. A temporary choice leaves profile preferences and the next title unchanged. Each third-party player needs an explicit selection.

For a previously unsupported Express episode, Shield requires a matching series title, season and episode label plus an independent runtime for the requested path. The decoded duration must be within 5% of that reference, with a minimum tolerance of one minute. Other eligible protected copies can still be used when this check fails. These metadata checks cannot identify every mislabelled file.

The sandboxed player requests a browser-readable player template without credentials, removes scripts and nested frames, then loads the approved player modules and HLS dependency. An isolated display slot shows only the original video with browser controls and WeeMovies device buttons. Shield stops extra media elements, including hidden audio players. Keep the sandbox set to scripts only, with an opaque origin and no access to app storage. When the template or source list fails validation, the app offers a retry. Ads encoded in the video itself cannot be filtered this way.

**Server checks** • The movie and episode checks used a Chromium TV profile with local silent media substituted at the media request. They check player behaviour and switching. Availability of a particular full title depends on the provider. The table describes the protected, video-only player. Regular third-party embeds run separately with their own controls when selected.

| Server | Video Shield decision |
| --- | --- |
| 1 | Enabled. Two alternate movie sources and one alternate episode source passed switching tests. The menu varies by title. |
| 2–4 | Excluded. Playback tests required request filtering outside the capabilities of the TV web page to keep advertising scripts out. |
| 5 | Excluded. Movie playback remained paused and the episode failed. |
| 6 | Excluded. Both players rejected sandboxing. |
| 7 | Excluded. The movie returned an HTTP error and the episode rejected sandboxing. |

Before enabling another source, test both media types with the production sandbox, no extension and no extra script filters. Confirm playback advances, retry and switching preserve the episode, and no extra windows or prompts appear on interaction. Run `node --test tests/tv-shield.test.js tests/devices.test.js` to check the local fixtures.

Install from your browser on Windows and Android phones. The web app runs in its own window and uses browser protections. This route requires no standalone executable. The optional Android and TV APK is distributed outside Google Play. The optional Windows EXE is unsigned. If a protection warning appears, cancel the download or launch and use browser installation. Never turn off device protections to install WeeMovies.

## Cinema and device sharing

Choose Cinema in the player to enlarge the existing video. Cast shows available device pickers. Shield may ask for a second click inside the video. On Android the native app can open system Cast settings. Embedded players, local files and some HLS sources can limit remote playback. Use screen mirroring to show the current screen, including notifications.

To open the same movie or episode on another WeeMovies device, choose Account → Receive a title on the receiving device. Enter its eight-digit code under Cast on the sender. The receiver confirms with Watch here. This opens the title using the receiving profile’s playback settings and progress. It does not synchronise two players. Share links contain only a catalogue ID and season and episode numbers.

A temporary Supabase Realtime broadcast channel carries the same identifiers, a request nonce and a receipt. Anyone who knows the code can join while it is open. Use it only with someone you trust. The receiver disconnects after one request, after five minutes, or when the panel closes. Local files and direct stream URLs cannot be sent with this feature.

## [Live sports](https://hob32.github.io/MOV732/#sports)

Choose **Watch now** for in-page video. The website plays direct HLS or MP4 feeds using the WeeMovies player. It never opens an external player tab. The two event aggregators reject sandboxed browser embeds, so their listings appear in **Live scores** and **Upcoming** without web playback buttons. Native Android, TV and Windows builds with frame protections retain their in-app partner players.

Open **Channels** for the sports directory. Soccer, NFL, basketball, baseball and Formula 1 have dedicated filters. **On air** identifies a direct feed that played on this device. **App only** marks a provider listing that requires a supported native app. **Try channel** offers an unverified partner player inside that app. The directory loads on demand. A listing does not guarantee a working broadcast or coverage of a specific match.

Direct feeds include selections from [IPTV-org](https://github.com/iptv-org/iptv) and NBA FAST from a [public channel index](https://gist.github.com/cmj/f3904eebc3346393eef0a8355a4d5ad8). Channels have their own schedules, including replays and commercials. Check territorial availability and distribution rights for your deployment.

WeeMovies checks direct feeds with brief muted playback on the viewer’s device. Video must decode and advance in time. Checks run one at a time and pause while a player is open or the page is hidden. Scrolling near the last verified channel checks the next eight. With Data Saver detected, use **Check more channels** to request another four. The same button works without automatic scrolling support. Results are held in memory for ten minutes on success and two minutes on failure. Playback errors remove failed choices from the guide. Refresh clears these results. Checks consume data and contact media hosts, which receive normal web requests including the device IP address.

The adult profile guide reads schedules from [EmbedSportex](https://api.esportex.site/api) and [Matchora](https://matchora.st/developers). Matching participants within 15 minutes of kickoff are grouped. Scheduled fixtures stay visible before a broadcaster is assigned. The visible guide refreshes live listings approximately once per minute and the larger schedule every five minutes. Times are local. Kids profiles do not include Sports.

When multiple sources are available, the player can switch to up to three alternatives on confirmed failure. The **Switch servers on failure** preference controls this. Native partner players may require the viewer to press play.

For an authorised direct stream choose Open stream link and enter an HTTPS .m3u8 or .mp4 URL. The player adds no advertising. No stream link is saved to viewing history. Your media host must support the viewing browser, including CORS for HLS.js. The lightweight [HLS.js 1.7.5](https://github.com/video-dev/hls.js) build and [licence](assets/hls-license.txt) are bundled. The script loads only when needed.

Public channels can be added as entries in [assets/sports-feeds.json](assets/sports-feeds.json). Each entry needs a title, sport and public HTTPS media URL under the field url. Set the channel field to true for a continuous channel. The optional backups field accepts an array of alternative HTTPS media URLs for the same event, in preferred order. Optional start and end fields use ISO 8601 timestamps with a timezone. Omit both for continuous channels. Never commit private access tokens or signing keys.

## [Browse actors](https://hob32.github.io/MOV732/#actors)

Select a name or portrait to see acting credits. Search by actor name from the directory or switch to Actors in search. Each profile has its own link, such as [Tom Hanks](https://hob32.github.io/MOV732/#actors/31). Filter by format or release year, search for a title or character, and select a poster to open its details. The 600-person directory includes a small set of saved credits. Live name search and additional credits use the catalog function.

## Devices

Android phones and Android TV share one signed WebView APK. See android/README.md for building. Use Safari’s Add to Home Screen on iOS or install the web app in Chrome or Edge on desktop. Web use on other TV platforms requires a compatible browser. Poster badges show original language and first release year. Arrow keys support browsing. Lite mode disables motion, blur and unnecessary transitions on limited hardware.

The gh-pages branch contains only the static site. Live requests use the Supabase catalog function, with a cached 326-title discovery catalog and saved category lists available as fallback. TMDB credentials are kept in Supabase Vault and in the local server environment. Service worker caching covers the app shell and local art. Streaming, accounts and external artwork require internet access. Bump the shell cache version when publishing shell changes.

## Desktop server

Open index.html for the portable catalog. The built-in video player works in this mode. YouTube links open externally.

For embedded players and optional live TMDB data, run `node server.js` in this folder using Node.js 22 or later and open http://127.0.0.1:3030. First run `npm ci --ignore-scripts` for the desktop playback filter. PORT overrides the default port.

## Live data

Create a file named `.env` beside server.js with a single line such as `TMDB_READ_TOKEN=your_token_here`. Use your API Read Access Token from https://www.themoviedb.org/settings/api or use TMDB_API_KEY with a v3 key. Restart the server. Keep this file private and out of shared archives.

Live mode requests weekly trends, paginated TMDB search and discovery results, trailers and watch providers. Without credentials or when TMDB is unavailable, the home page uses the saved snapshot when available. The 45 starter titles and featured picks are stored locally. My List and the selected region are saved per browser and origin.

Select a poster and choose Watch here for a movie or Choose episode for a series. Commercial titles require your own playable copy or access through an external provider. Search for a Blender short to play it via YouTube. Embedding depends on the video owner, network and region. Use Play on YouTube if embedding is blocked.

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB. Catalog metadata and artwork are from TMDB. Rights remain with their owners. Check TMDB terms and applicable licenses before public or commercial deployment. The Manrope font license is in assets/font-license.txt.

Free films from Blender include [Big Buck Bunny](https://www.youtube.com/watch?v=aqz-KE-bpKQ), [Sintel](https://www.youtube.com/watch?v=eRsGyueVLvQ), [Elephants Dream](https://www.youtube.com/watch?v=TLkA0RELQ1g) and [Cosmos Laundromat](https://www.youtube.com/watch?v=wgcfwWw7Mj4).



## Playback settings

Open Playback settings in Account or below the player. Preferences belong to the selected profile. Signed-in profiles sync them through the library. Guests keep them on the current device.

- Choose a playback speed from 0.5× to 2×, a subtitle language, text size and style. The built-in player can load a local WebVTT file up to 5 MB. The file stays on your device. An available subtitle track is required. Custom captions drawn by a provider may ignore styling.
- Use Picture-in-picture when supported by your device, browser and player. Some browsers require a second click inside the video.
- Skip intro and Skip recap appear during a known segment when the player supports timing and seeking. The catalogue looks up the series IMDb ID and sends it with season and episode numbers to [IntroDB](https://api.introdb.app/). It sends no account details, file names or viewing progress. Community timings can be missing or differ between cuts.
- Up next shows the following episode and any available artwork and synopsis. Binge mode is on by default. An end event starts an eight-second countdown. Cancel stops it and Play now advances immediately. Disable binge mode for manual playback. The timer waits while the tab is hidden.
- The inactivity check defaults to 90 minutes. Choose 30, 60, 90 or 120 minutes, or switch it off. Continue watching resumes a connected player. External frames without pause controls are unloaded and reopened and may restart from the beginning.
- Server 1 accepts video readiness and the source menu in either order. A confirmed missing title or an exhausted source list immediately offers an explanation, a retry and any supported third-party backups. With no answer, the backup shortcut appears after 3.2 seconds. An initial network failure or stalled start gets one fresh load of the same title. The entire automatic startup attempt has a 13.5-second budget. Closing, stopping or changing the video cancels the old timers. An active stream is never refreshed by this startup timer.
- **Try a protected backup on failure** applies to alternatives inside Shield. In regular mode, **Switch servers on failure** allows automatic switching within the standard server list. A third-party frame has 11 seconds to load. If progress is unconfirmed, an optional switch appears after 6.5 seconds. Some third-party players send no playback events, so silence after frame load leaves them running.

External players vary in the controls and events they expose. Updated Shield clients can control compatible HTML video elements in supported frames. Install the latest app or update the optional desktop extension to get those controls. Without a connection to the video, options are saved for compatible players.


## Full playback

Open a title marked Watch free and select Play Movie or Play Series. The HTML video player supports seeking, fullscreen, volume and resume. Bonanza includes season 1 episodes 19–32 and season 2 episodes 2–17. Use the season and episode menus or Next episode. With binge mode enabled, the next available episode starts after the countdown. Playback position is stored locally.

The following streams are hosted by Internet Archive and marked public domain there. Availability depends on the host and your connection.

- [His Girl Friday](https://archive.org/details/his_girl_friday)
- [Night of the Living Dead](https://archive.org/details/night_of_the_living_dead_dvd)
- [Bonanza](https://archive.org/details/Bonanza_pd)

Open any title and select Play my video file or Play my episode files for your own videos. For TV, select multiple files together, e.g. Show.S01E01.mp4 and Show.S02E03.mp4. Files without episode numbers are grouped into season 1 in filename order. Local files stay on your device and must be selected again after closing the player. MP4 with H.264 video and AAC audio is recommended. DRM-protected downloads require their original apps.

## Accounts and database

Open the avatar, choose Create account, confirm the email, then sign in. Guest data and signed-in libraries are separate. My List, region and built-in archive playback progress sync on sign-in and save as you watch. Files and local filenames stay on the device. If cloud sync fails, pending changes are retried on the next sign-in or reload. The most recent write to each entry wins.

The bundled Supabase JavaScript SDK is version 2.121.0. The public browser configuration is in app.js. The connected project already has the migration in supabase.sql. For a fresh project, apply the migration once and replace the project URL and publishable key. Configure the Site URL under Supabase Authentication to point to your deployed site for email confirmation redirects. Never use a secret or service-role key in the browser.

## Source control

The repository tracks source files, the local catalog, static assets and the SQL migration. The downloadable ZIP and local environment files are ignored. Use Git commits and pushes to save further edits. Running the preview locally does not publish a public website.
## Playback servers

Watch here and episode selection load one player at a time. In supported Android, Android TV and Windows apps, Vidzee v1 uses https://player.vidzee.wtf/embed/movie/{tmdb_id} and https://player.vidzee.wtf/embed/tv/{tmdb_id}/{season}/{episode}. The advertised v2 routes returned HTTP 404 during testing. Vidzee’s nested player rejects sandboxed frames. The updated WebViews use their own navigation, popup, download, permission and dialog restrictions for that provider. Other servers retain their iframe sandbox. Automatic playback starts movies and episodes on Server 1 ([PlayAPI](https://www.playapi.co/)). From 1.8, Servers 2–4 are [CineSrc](https://cinesrc.st/docs), [EmbedWave](https://embedwave.cc/docs) using its Multi HD option and [VidSrc.pk](https://vidsrc.pk/). Servers 5–6 are Videasy and MultiEmbed. Supported native apps also offer Vidzee as Server 7. Existing saved selections use stable identifiers, so the same provider may have a new number. The controls show numbers only. In regular mode a preferred server saved by the viewer takes priority. Older native clients keep their existing server options until updated. As with other embedded players, the selected provider receives the title ID, the viewer’s IP address and normal browser requests. The site restricts frame sources. No third-party frame can be reliably filtered from ordinary page JavaScript.

Choose a provider under the video. MultiEmbed uses IMDb IDs when present and TMDB IDs otherwise. It may redirect within the frame to streamingnow.mov. Videasy uses the path form for TV episodes. Only the chosen server loads. Switching servers restarts the same title and episode, and the time position may change. Stop player keeps the frame unloaded until restarted.

The fallback sequence loads one frame at a time and keeps the title, episode and preferred server. Automatic switching stays within the chosen playback mode. The protected player never opens a third-party backup on its own. The optional backups keep the browser sandbox. Older app versions keep their native frame restrictions. Third-party pages, ads, sandbox support and title availability can change. Tests use local fixtures and silent video in place of requested media.

TMDB supplies the season and episode menus. If unavailable, enter positive season and episode numbers manually. WeeMovies remembers the last selected episode. WeeMovies checks the message origin and active frame before accepting playback events. Exact resume timestamps depend on the provider. Provider availability may vary. Use Details for other viewing options.

## Local protected window

On localhost the player opens in a temporary Chrome or Edge session. The player uses the Ghostery network filter engine with EasyList and a targeted filter for misleading extension prompts. The first run needs network access to fetch the list. Rules are cached in node_modules and refreshed daily. Close the parent dialog to stop the window. Do not install software requested by a third-party player.
## WeeMovies Shield

Android and TV apps package the complete Shield bundle and AndroidX WebKit 1.12.1. On launch the WebView adapter reads the extension manifest, applies the network rules in the app and registers the player script. This keeps filtering inside WeeMovies. Update Android System WebView for document-start support. The app blocks known advertising hosts, new windows, downloads and scripted dialogs even when document-start is unavailable.

The optional portable Windows build requires x64 Windows 10 or 11 and Microsoft Edge WebView2 Runtime. The current EXE is unsigned. On first launch, WeeMovies installs its bundled Manifest V3 Shield extension into the dedicated WebView2 profile under LocalAppData/WeeMovies. Subsequent launches reuse that registration. If the extension cannot be loaded, the built-in player guard handles filtering. This process leaves the default browser alone. Build with .NET 10 SDK using `dotnet publish windows/WeeMovies.csproj -c Release` on Windows. The Android and Windows builds load local rules and send no filtering logs. They communicate protection status to the WeeMovies page without modifying the browser user agent. Providers still receive normal requests, including your IP address, and may observe that some resources did not load.

Only users who watch directly in an external desktop browser need a separate extension for in-frame filtering. For desktop Chrome or Edge, unzip WeeMovies-Shield.zip from the release, enable Developer mode on the extensions page, select Load unpacked and choose the folder containing manifest.json. Refresh the site. No store installation or automatic updates are provided. Never install software offered by a video frame.

The extension filters network requests initiated by CineSrc, EmbedWave, its nested Multi HD player, VidSrc.pk, PlayAPI, Vidzee, VAPlayer, MultiEmbed, StreamingNow, Videasy and Vidnest, including when embedded elsewhere. The prompt filter runs in those frames under the WeeMovies host. No browsing data is sent to a filtering service. To build the extension zip, include guard.js, manifest.json, rules.json and status.js at its root.

Live sports and the optional regular servers use separate playback paths. The native and extension filters check outbound links against the player size and remove misleading prompts. Browser video-only protection covers the Server 1 movie and episode player. Profile → App settings shows the current protection level. Stop player unloads the entire frame. Shield cannot guarantee removal of all ads, particularly those encoded in video. Host changes may require an update.

## Profiles and playback

Open the avatar and choose Switch or add profiles. The original profile uses the existing library. Additional profiles use their own key prefix. The active profile is remembered on this device. Profile names, avatars, lists, favourite actors, preferences, history and supported playback positions sync for signed-in viewers. Profiles share an account and anyone with account access can switch. Kids mode limits discovery to Family or Kids genres and excludes crime, thriller, horror and war. It cannot verify individual scenes or control external players.

Hover over a poster, use its three-dot action or press I with a card focused to see a still preview. Use Favourite actor on a person's page to add a movie shelf. The app uses recent genres and saved titles to rank recommendations. TV and Lite mode skip hover animation. More filters on the browse pages adds genre-based moods, decades, runtimes and regional providers.

Continue watching shows known remaining time and a progress bar for sources that supply timing data. Opening a player can add a local shortcut, but only playback signals add watch time. Compatible app and extension frames exchange playback position, duration and state with WeeMovies. The eight-second next episode prompt requires a completion event and a known next episode.

## Weekly discovery

The cinema chart uses the first two regional now-playing pages. The TV chart uses popular regional listings. Both prioritise matches in the weekly trending results. The service caches successful weekly results for up to an hour. Change your viewing region via the avatar.

Christian and True Story use TMDB keywords. Their classifications depend on TMDB contributors. Surprise me makes a weighted random selection from unseen titles using recent genres and avoids the previous six suggestions when possible. Playback signals or Mark watched add to the list. Open Recently Watched → Manage history to remove a title. Recommendations use the last 40 titles.

## Private viewing history

Apply backend/viewing.sql after supabase.sql when setting up a fresh project. Both are installed on the current project. The original profile keeps cumulative seconds by title and device. Additional profiles use separate library entries by profile and title, with the most recent write winning. The latest 12 titles appear on Home. Each genre counts once per distinct title. Removing an entry removes its time and genre contribution. Guests use local browser storage only.

The player saves reported playback at 30-second intervals and on pause or close. A manually marked title has no added time. Unsupported sources and embedded YouTube videos may not report playback. Older viewing records retain their titles without estimated times. Android 1.2 and the 1.1 extension also relay play and pause state from supported nested video frames.

The hosted client calls the catalog Edge Function in backend/index.ts. It reads the weemovies_tmdb_v3 secret using its server-side database connection. The function serves public catalog data only, checks the site origin and publishable key, limits request rates per worker and allows only predefined TMDB routes. Never publish the TMDB key or a database password. The local Node server uses the same backend/catalog-api.mjs module.

## Signing future Windows releases

Use a publicly trusted code-signing certificate and the Windows SDK SignTool on the build machine. Keep private keys outside this project. Run `./windows/Publish-Signed.ps1 -Thumbprint <publisher-certificate-thumbprint>` in PowerShell with the publisher’s certificate installed in CurrentUser/My. Use `-Store LocalMachine` for a machine certificate. The script builds a new binary, signs it with SHA-256, timestamps it, checks the signature and then exports it. Use `-VerifyOnly` with the same thumbprint to validate the exported EXE. Do not label a release as signed before successful verification. Windows may still show a [SmartScreen reputation warning](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation).

## Browsing and search

In Account, choose a viewing region and original language. English is the default. Choose Any language to remove that filter. Guests keep their selections on this device. Signed-in users sync them with their library. Home, discovery and search use regional listings. My List, viewing history and acting credits stay complete.

Discovery uses TMDB watch-provider coverage including subscription, free, ad-supported, rental and purchase offers. Search checks offers for each page, so some pages have fewer matches. Coming soon uses regional movie release dates and the country of origin for upcoming TV shows. Cinema listings are separate. The saved catalog is labeled when regional data is unavailable. These filters do not select an audio track or guarantee a stream.

Selecting Watch here or an episode requests autoplay. Embedded providers and browser policies may still require pressing Play. The built-in video player tries muted playback if sound is blocked and offers a Turn sound on button.

Choose Filters on Home to combine discovery filters. Movies use release year and shows use first air year. When searching for a title, enter the year separately or append it to the title. Use quotation marks for numeric titles. The combined view fetches one page of each type and alternates them. Results are limited to [500 pages per TMDB query](https://developer.themoviedb.org/docs/errors). Top rated requires 100 votes and rating filters require at least 10. The saved catalog is a fallback, with a smaller selection and approximate sorting.

The Discover and Back to rows fetch data as they approach the viewport. Each View all link opens the matching collection. The browser caches up to 16 recent catalog requests in memory for five minutes. Search queries stay out of the server-side results cache.

## Shield 1.6

Each supported player uses network and frame rules from blocker/rules.json. The browser extension and native script look for deceptive install dialogs, sponsored overlays and transparent outbound links that cover the player. Network filtering in standalone mobile browsers is limited. Video ads supplied as part of the actual stream are outside these filters.
