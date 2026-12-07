# Scene Treasure Valley

Scene is an independent community resource for Treasure Valley music, built by Treasure Valley Tech Tavern. The [Artist Directory](https://scene.treasurevalleytechtavern.com/artists/) runs on GitHub Pages. TVTT Core supplies the directory cards, artist profile refreshes and shows. The Control Room reserves profile URLs, generates HTML and records upload confirmations.

## One-time setup

1. Apply the TVTT Core migrations from `tvtt-control-room/supabase/migrations` in order. The Artist Directory starts with `20261201000600_tvtt_artist_directory.sql`. The Scene publication queue (`20261204000400_control_room_scene_publication_queue.sql`) must be in place before applying `20261205000000_tvtt_artist_directory_archive.sql`, which enables the **Inactive bands** section.
2. Start the updated Control Room. For a hosted Control Room, deploy its updated static build. The directory uses the TVTT Core browser publishable key in `assets/config.mjs`.
3. GitHub Pages deploys from **main / (root)** in `treasurevalleytechtavern/tvtt-scene`. The root `CNAME` specifies `scene.treasurevalleytechtavern.com`. The directory entry point is `artists/index.html`, and shared files are served from `/assets/`.

## Scene homepage

`index.html` is the homepage. Serve the repository root to preview it on a static server. Use `assets/home.css` for homepage visuals and `assets/home-data.mjs` for the public feed integration. The homepage uses the same brand assets and artist profile destinations as the directory.

- **Search** matches names, genres, and keywords in the public listings. Each word can match a different field, such as `metal Boise`. The homepage searches artists, venues, and upcoming shows together, with an optional result type filter. The Artist Directory returns artists and puts name matches first in its default search order. The Venue Directory returns venues, including matches from their upcoming show names, artists, and genres. Venue results open a profile where available or the venue’s card in the directory. Show results open the corresponding homepage listing.
- **Happening Here** shows the next 10 upcoming shows by date and start time in Mountain time, with **View all shows** for additional listings. It includes active music events published to the `treasure-valley-tech-tavern` website or to a Scene venue’s mapped website for that venue, with no future date cutoff. Published lineups and ticket links are joined by publication ID. The location check uses venue city and state in `home-data.mjs`, or an explicit Treasure Valley venue region. Add new in-area municipality spellings there if the registry uses them. Shows without a supported venue location are omitted.
- **Show descriptions** in Happening Here support Markdown bold. Write `**All ages**` in the published event description to display **All ages**. Raw HTML is displayed as text.
- **On the Wall** opens on the earliest featured show with public artwork or a link. Without one, it starts with the earliest show that has both artwork and public tickets, or the earliest show with artwork or a link. It prefers published flyers and accepts other public images or attached URLs. `assets/listing-sources.mjs` supplies credited organizer links and images for specific published event slugs and dates. The live schedule still determines eligibility, so these entries expire with their events. The wall preserves proportions and pauses automatic rotation when offscreen, during interaction, or by default for visitors who prefer reduced motion.
- **Polaroid photos** are chosen at random on each load from published artist images, local venue photos and approved photos for upcoming local shows. The caption shows the name of the artist, venue or show attached to the image that loads. The Venues card uses the same photo sources as the directory. The Shows card can use credited organizer images and fits artwork in the frame without cropping. Each card keeps its placeholder if it has no usable images. An image placed directly in the card takes precedence over the rotation.
- **Footer** links About scene. to the homepage copy, Suggest an update to the contribution prompt, and Contact to the existing contact page. The contribution prompt uses the existing public issues email. Scene etiquette is marked as planned until it has a real destination.
- Keep the root homepage and venue URLs in `sitemap.xml` when replacing it with an artist sitemap export.

### Venue directory

`/venues/` combines confirmed venue profiles, local rows from `published_venues`, and venues hosting eligible upcoming shows. The Shredder’s uploaded profile is linked by venue ID while its Control Room confirmation is pending. Its upcoming shows come from the TVTT and Shredder website publications, matched by venue ID. Scene lists each event once and uses the TVTT publication when both websites publish it. A public registry photo takes precedence over the credited fallback in `assets/listing-sources.mjs`.

The Control Room venue generator exports the same Scene layout used on The Shredder profile. It loads `assets/venue.css` and the shared `/assets/venue-profile.mjs` calendar renderer. Photo position 1 is the main photo. Position 2 appears beside the first editorial section when that section exists. The remaining photos follow in position order in the gallery. Editorial sections two and three share a row when space allows. The Home, Venues, and Artists menu and the clickable street address are included in every export.

### Original assets to supply

| Asset | Suggested delivery |
| --- | --- |
| Artists photo | Square crop or a crop-friendly original, at least 1000 × 1000 px. Use an artist portrait or band photo. |
| Venues photo | Square crop or a crop-friendly original, at least 1000 × 1000 px. Use a recognizable local venue. |
| Shows photo | Square crop or a crop-friendly original, at least 1000 × 1000 px. Use a live performance or audience photo. |
| Torn white paper | Optional straight-on scan, about 2000 px wide. Supply a transparent PNG to preserve the actual torn edges or a seamless grayscale scan for the paper surface. |
| Transparent tape | Optional transparent PNG, roughly 1000 × 220 px, with real torn ends, wrinkles and fingerprints visible against transparency. |
| Event flyers | Publish the original full flyer on the event. Portrait, square and landscape formats all work. Supply accessible alt text with the asset when available. |

For each Polaroid, place a WebP or JPEG in `assets/home/` and replace the placeholder label inside the corresponding `.home-photo` with an `<img>` using that file. These images are decorative because each linked card already has a text label. A seamless paper scan can be assigned to `--home-paper-texture` in `home.css`; a full transparent cutout can replace the paper pseudo-element’s background and clip path. Assign a tape scan to `--home-tape-texture` and remove the CSS tape layers and clip path if the scan already includes its edges and transparency.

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
- Emit the skip link, then the static `.scene-masthead` using `artistMastheadMarkup()`. The compact modifier is for detail pages. The shared menu links Home to `/`, Artist to `/artists/`, and Venue to `/venues/`. The profile lockup and back link point to `/artists/`. The tagline and linked creator credit appear below the lockup.
- Emit `main#main.profile` with `tabindex="-1"`, `data-artist-id` and `data-artist-slug`. Keep the static artist markup inside `#artist-profile`, with `.profile-hero`, optional biography and optional lazy Spotify section as direct children. Emit `#artist-shows.profile-section` as a sibling of `#artist-profile` inside main. The shared `/assets/profile.mjs` module refreshes public data and arranges the show listings after fetching.
- Keep the profile’s description, canonical URL, Open Graph fields and JSON-LD in the head. Use `Artist Name | Scene Treasure Valley` for the page and Open Graph titles. Preserve the asset paths rooted at `/assets/` and the generated paths at `artists/<slug>/index.html`. Serve the repo root when previewing locally so the paths match GitHub Pages.

`assets/show-card.mjs` exports the show card and its ticket controls separately. Other TVTT sites can reuse them with their public show feed. Pass a publication-filtered `ticket_url`, public `status`, `admission_type`, and `ticket_status`, and set `past: true` for archived listings.

Artist profiles use its `showListings(upcoming, past)` renderer. Future venue profiles can pass their own public show lists to the same renderer after a successful fetch. Include the **Upcoming shows** heading only when the upcoming list has entries. An archive on its own appears under **Show history**. Omit the entire section when the renderer returns an empty string and keep a separate message for network errors.

A future GitHub Actions workflow can use the same generators. Fetch approved records through a publisher-scoped credential kept in GitHub Actions secrets, write each profile to the repository-relative path returned by `artistPagePath(slug)`, write `sitemap.xml` at the repository root, and remove obsolete pages using a manifest of previously generated paths. Confirm newly deployed pages after Pages succeeds. Start with `workflow_dispatch` and add a Sunday night schedule using `America/Boise` when ready. [GitHub Actions schedule syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#onschedule)

Platform icons are from [Simple Icons](https://simpleicons.org/). The license is included in `assets/simple-icons-LICENSE.md`.
