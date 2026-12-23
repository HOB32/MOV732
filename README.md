# WeeMovies

Open index.html for the portable catalog. The built-in video player works in this mode. YouTube links open externally.

For embedded players and optional live TMDB data, run `node server.js` in this folder using Node.js 22 or later and open http://127.0.0.1:3030. No package install is needed. PORT overrides the default port.

## Live data

Create a file named `.env` beside server.js with a single line such as `TMDB_READ_TOKEN=your_token_here`. Use your API Read Access Token from https://www.themoviedb.org/settings/api or use TMDB_API_KEY with a v3 key. Restart the server. Keep this file private and out of shared archives.

Live mode requests weekly trends, the first page of TMDB search results, trailers and watch providers. Without credentials or when TMDB is unavailable, the home page uses curated picks, including a static Trending Now row. The 45 starter titles and featured picks are stored locally. My List and the selected region are saved per browser and origin.

Select a poster or the information button for watch options. Commercial titles require your own playable copy or access through an external provider. Availability comes from JustWatch via TMDB. Select Free to Watch for complete Blender shorts via YouTube. Embedding depends on the video owner, network and region. Use Play on YouTube if embedding is blocked.

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB. Catalog metadata and artwork are from TMDB. Rights remain with their owners. Check TMDB terms and applicable licenses before public or commercial deployment. The Manrope font license is in assets/font-license.txt.

Free films from Blender include [Big Buck Bunny](https://www.youtube.com/watch?v=aqz-KE-bpKQ), [Sintel](https://www.youtube.com/watch?v=eRsGyueVLvQ), [Elephants Dream](https://www.youtube.com/watch?v=TLkA0RELQ1g) and [Cosmos Laundromat](https://www.youtube.com/watch?v=wgcfwWw7Mj4).



## Full playback

Choose Free to Watch, open a title marked Watch free and select Play Movie or Play Series. The HTML video player supports seeking, fullscreen, volume and resume. Bonanza includes season 1 episodes 19–32 and season 2 episodes 2–17. Use the season and episode menus or Next episode. The next available episode starts automatically when the current one ends. Playback position is stored locally.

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
## 2Embed playback

Select Watch Movie or Watch Series to load the third-party player. The standard cross-origin iframe is created only on request. It may show ads or open pop-ups. Use Details for trailers, local files and provider listings. Archive and Blender titles retain their original players, with Try 2Embed as an alternative.

WeeMovies uses numeric TMDB IDs with the 2Embed movie, TV episode and full-series embeds. The Node server requests TV and season metadata from the 2Embed JSON API, falling back to TMDB when configured. Only the public title ID and season are sent to the 2Embed API. Without season metadata, use the full-series player. The regular catalog, search and trends remain powered by TMDB.

The season and episode menus remember your last selection. Exact playback time and automatic episode changes inside the third-party player are controlled by the provider. Source availability varies by title, browser and region.
