# Scene Treasure Valley

Scene is an independent community resource for Treasure Valley music, built by Treasure Valley Tech Tavern. The [Artist Directory](https://scene.treasurevalleytechtavern.com/artists/) runs on GitHub Pages. TVTT Core supplies the directory cards, artist profile refreshes and shows. The Control Room reserves profile URLs, generates HTML and records upload confirmations.

## One-time setup

1. Apply the TVTT Core migrations from `tvtt-control-room/supabase/migrations` in order. The Artist Directory starts with `20261201000600_tvtt_artist_directory.sql`. The Scene publication queue (`20261204000400_control_room_scene_publication_queue.sql`) must be in place before applying `20261205000000_tvtt_artist_directory_archive.sql`, which enables the **Inactive bands** section.
2. Start the updated Control Room. For a hosted Control Room, deploy its updated static build. The directory uses the TVTT Core browser publishable key in `assets/config.mjs`.
3. GitHub Pages deploys from **main / (root)** in `treasurevalleytechtavern/tvtt-scene`. The root `CNAME` specifies `scene.treasurevalleytechtavern.com`. The directory entry point is `artists/index.html`, and shared files are served from `/assets/`.

## Scene homepage

Serve the Scene repository root from a static HTTP server. The homepage uses the public TVTT Core feeds and the same artist and venue destinations as their directories.

- **Dig Through the Crates** rotates active artists classified as local in TVTT Core. The high-level genre tiles filter the crate. Shuffle draws a new set from that genre. Browse the entire crate opens the Artist Directory with the same filters.
- **The Listening Station** features one Spotify track each from five local artists across different genres. Edit the five weekly lineups in `assets/local-mixtape.mjs`. The rotation changes on Mondays in Boise and uses the Spotify track URL on each chosen artist’s public TVTT Core profile. The cassette scan is by Ubcule. [Wikimedia Commons, CC0](https://commons.wikimedia.org/wiki/File:Unlabelled_audio_cassette.jpg)
- **Catch Them Live** previews three upcoming shows, giving preference to bills with a confirmed local artist. **Shows** carries the full eligible calendar in Boise time and the existing On the Wall artwork carousel. Scene still joins lineups and tickets by publication ID, includes the TVTT and mapped venue publications for Treasure Valley venues, and keeps original artwork colors. Event descriptions support Markdown bold.
- **Notes from The Zine** links to the latest two published stories. The Zine archive offers filters for primary types and topic tags present in published stories. Homepage search includes published articles and their topic tags alongside artists, venues and shows.
- **Help Us Document the Scene** keeps the original mission statement and links to the Community page for submissions, story ideas, photos and credits.

### Venue directory

`/venues/` combines confirmed venue profiles, local rows from `published_venues`, and venues hosting eligible upcoming shows. The Shredder’s uploaded profile is linked by venue ID while its Control Room confirmation is pending. Its upcoming shows come from the TVTT and Shredder website publications, matched by venue ID. Scene lists each event once and uses the TVTT publication when both websites publish it. A public registry photo takes precedence over the credited fallback in `assets/listing-sources.mjs`.

The Control Room venue generator exports the same Scene layout used on The Shredder profile. It loads `assets/venue.css` and the shared `/assets/venue-profile.mjs` calendar renderer. Photo position 1 is the main photo. Position 2 appears beside the first editorial section when that section exists. The remaining photos follow in position order in the gallery. Editorial sections two and three share a row when space allows. The Home, Venues, and Artists menu and the clickable street address are included in every export.

## Publish a Zine article

1. After the existing Control Room migrations, apply the Scene Zine migrations in order. `supabase/migrations/20261209000000_scene_zine.sql` sets up the editor, private image storage, and two text-only starter stories. `supabase/migrations/20261209000100_scene_zine_metadata.sql` adds Music Discovery, Artist Resources, topic tags, and TVTT Core relationships. Apply only the follow-up migration if the first is already installed.
2. Deploy the Scene files through the existing GitHub Pages workflow. Open **Zine Editor** at `/zine/editor/` and sign in with an existing TVTT Core platform administrator account.
3. Choose an existing story or **New article**. Enter the title, URL slug, byline, summary, and body. Choose one primary type and enter any topic tags separated by commas.
4. Use **Related records** to find and add artists, venues, events, and genres from TVTT Core. Published articles display related records as they become publicly available. Use the byline and image credit fields for contributor credit.
5. Use Markdown for headings, emphasis, lists, blockquotes, code and links. **Preview formatting** renders the article text. Add up to eight optional JPG, PNG, WebP or AVIF images of up to 10 MB each. Give each one alt text and add photo credit where available. The first available photo appears above the article text. Additional photos appear below it in upload order.
6. **Upload an audio version** accepts an MP3 or M4A up to 50 MB. The recording appears above the story text when published. TVTT Core keeps draft audio private and serves the published recording through a temporary playback link. Apply the audio migration before uploading recordings.
7. **Save draft** stores changes privately. **Publish** makes the current draft and its images visible at `/zine/?article=<slug>`. Changes to an already published story stay private until published again. **Unpublish** removes the public snapshot and retains the saved draft. The URL stays fixed after the first save.

The editor uses the same vendored Supabase browser client as Control Room. The public site reads the published snapshot. Keep the homepage, Shows, Venues, and Zine URLs in `sitemap.xml` when updating artist entries.

## Review a community submission

1. Apply `supabase/migrations/20261209000200_scene_community_intake.sql` after the Zine metadata migration, followed by `supabase/migrations/20261209000300_scene_tasks_and_zine_relationship_access.sql`.
2. Open **Tasks** in Control Room as a TVTT Core platform administrator. Each account-free request creates one private task under Treasure Valley Tech Tavern. Look for titles beginning with **Scene ·**. Related listings, reference links, and the submitter’s email are in the task details.
3. Review the task and make any approved changes in the existing artist, venue, or event editor. Use the usual task statuses to track progress.

Replace the portrait placeholder in `community/index.html` with Cambria’s approved photograph when available.

## Publish an artist

1. In Control Room, open **Artists**, select the artist, and expand **TVTT Artist Directory**. Set the registry status to **Active**, **Hiatus**, **Inactive**, or **Disbanded**, as appropriate. Review the public biography, short description, photo and links. Set the region to **Treasure Valley** for a local artist and use the artist’s actual home region when known.
2. Check **Include in TVTT Artist Directory**, review the slug and choose **Save inclusion**. The first save reserves that path for the artist.
3. For eligible directly linked managed artist organizations, approve **Part of the Tavern** if authorized for public display. Enter the actual client relationship start date if known.
4. Choose **Generate artist HTML**, then **Download index.html**. In this repository, commit it as the path shown in Control Room, such as `artists/oathbound/index.html`.
5. After GitHub Pages deploys, open the public URL and verify the page. Choose **Confirm page is published** in Control Room. Choose **Download sitemap.xml** and replace the file at this repository’s root.

The generated page contains a searchable static profile. The deployed page refreshes public artist fields and shows by artist ID. The show list stays empty until TVTT Core has an approved, announced event and website publication with the artist confirmed on the lineup. Past events need existing website publication history. The Control Room content preview shows the profile fields and links before upload.

Set **Spotify URL** to the artist’s Spotify profile to display the Spotify player. When Spotify is blank, keep the artist’s channel in **YouTube URL** and add a video or playlist in **YouTube video URL**. The channel appears with the artist’s other links. The player loads as the visitor approaches it.

## Publish a ticket link

In **Control Room → Events → Tickets and admission**, enter the ticket URL, set its availability, and enable **Show on approved websites** for that link. Set ticket on-sale dates, presale type, and sale windows as applicable. The site uses the first available public URL, prioritizing the primary ticket link. It shows **Get Tickets** on the artist's next-show card and in the profile's upcoming shows. Explicit free, sold-out, and door-only states come from the same event data.

Set the event's **Event information URL** or **Facebook event URL** to add **View Show** on the profile. The site uses those recorded URLs for public event details. Existing artist pages load the shared renderer and pick up these changes on refresh after deployment and migration.

## Update or unpublish an artist

- **Update.** Edit the artist in Control Room, generate a fresh `index.html`, and replace the file in the same folder. This refreshes the static profile, search metadata, and social preview. Live fields and events update on page load.
- **Archive.** Set the artist’s registry status to **Hiatus**, **Inactive**, or **Disbanded**. Keep the page included and published. The directory moves it to the collapsed **Inactive bands** section and retains its existing URL, music and show history. Set the artist back to **Active** when they return. If a previous status change cleared publication confirmation, verify the existing profile URL and confirm publication again.
- **Unpublish.** Clear the inclusion checkbox and save. Delete the artist’s `index.html`, replace the root sitemap with the fresh Control Room export, and let GitHub Pages redeploy. Setting the registry status to **Unknown** also clears publication confirmation. Previously published data can persist in Git history or external caches.

## Shared code and future publishing

`assets/artist-sort-v1.mjs` pins the shared TVTT artist-name comparator alongside the GitHub Pages assets. It ignores case, decorative punctuation, and a leading standalone A, An, or The. The default **Local artists first** sort uses the public feed’s locality classification in this order: local, touring, unclassified. Each group uses the shared name comparator. **Part of the Tavern** remains a designation and a filter. The sort works with either version of the public feed.

`assets/profile-template.mjs` exports the profile HTML and sitemap generators as pure JavaScript functions and also provides the browser rendering helpers. The repository’s generator now emits the Scene shell. Sync the Control Room copy of `profile-template.mjs` before regenerating live profiles from that app.

### Scene design and generator handoff

[Far From Giants](artists/far-from-giants/index.html) remains the reference for generated profile styling. The directory and artist profiles load the same shared resources directly from the site root:

- `/assets/site.css` provides the existing grid, accessibility utilities, and artist and show components. Load `/assets/scene.css` after it and add `class="scene"` to the body to opt into black surfaces, white and gray text, and the shared typography, masthead and component styles. New directory and venue pages can reuse this shell.
- Use `<link rel="icon" href="/assets/scene.favicon.png" type="image/png">` on Scene pages. `/assets/scene-social.png` is the directory’s social preview and can serve as the fallback preview for Scene pages without a photo. Keep artist images as the profile preview when available.
- Generated profiles use the same navigation as the homepage. The wordmark links home and the navigation marks the current section.
- Emit `main#main.profile` with `tabindex="-1"`, `data-artist-id` and `data-artist-slug`. Keep the static artist markup inside `#artist-profile`, with `.profile-hero`, optional biography and optional lazy Spotify section as direct children. Emit `#artist-shows.profile-section` as a sibling of `#artist-profile` inside main. The shared `/assets/profile.mjs` module refreshes public data and arranges the show listings after fetching.
- Keep the profile’s description, canonical URL, Open Graph fields and JSON-LD in the head. Use `Artist Name | Scene Treasure Valley` for the page and Open Graph titles. Preserve the asset paths rooted at `/assets/` and the generated paths at `artists/<slug>/index.html`. Serve the repo root when previewing locally so the paths match GitHub Pages.

`assets/show-card.mjs` exports the show card and its ticket controls separately. Other TVTT sites can reuse them with their public show feed. Pass a publication-filtered `ticket_url`, public `status`, `admission_type`, and `ticket_status`, and set `past: true` for archived listings.

Artist profiles use its `showListings(upcoming, past)` renderer. Future venue profiles can pass their own public show lists to the same renderer after a successful fetch. Include the **Upcoming shows** heading only when the upcoming list has entries. An archive on its own appears under **Show history**. Omit the entire section when the renderer returns an empty string and keep a separate message for network errors.

A future GitHub Actions workflow can use the same generators. Fetch approved records through a publisher-scoped credential kept in GitHub Actions secrets, write each profile to the repository-relative path returned by `artistPagePath(slug)`, write `sitemap.xml` at the repository root, and remove obsolete pages using a manifest of previously generated paths. Confirm newly deployed pages after Pages succeeds. Start with `workflow_dispatch` and add a Sunday night schedule using `America/Boise` when ready. [GitHub Actions schedule syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onschedule)

Platform icons are from [Simple Icons](https://simpleicons.org/). The license is included in `assets/simple-icons-LICENSE.md`.
