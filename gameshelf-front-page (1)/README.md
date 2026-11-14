# Gameshelf — front page

Plain HTML/CSS/JS, no build step. Data comes from the RAWG API (https://rawg.io/apidocs).

## Run it
Open `index.html` through any local server (fetch won't load `data/` from file://):

    npx serve .        # or: python3 -m http.server 8000

## Live data vs snapshot
- `config.js` empty → the page runs off `data/snapshot.json` (cached RAWG results, search filters the cache).
- Put a RAWG key in `config.js` → every row, genre and search hits RAWG live.
  Keep real keys out of public repos. Once the Express backend is up, swap the calls in
  `api` (top of `app.js`) to hit `/games/search` and `/games/:id` instead, so the key stays server side.

## What's on the page
- Featured hero (top 5 trending, click a thumbnail to swap)
- Search with debounce + platform chips + genre chips + sort (popular, A to Z, newest, oldest,
  user rating, Metacritic). Live mode maps straight to RAWG's `search`, `parent_platforms`,
  `genres` and `ordering` params
- Browse by platform (PC, PlayStation, Xbox, Nintendo, iOS, Android, Mac, Linux) and by genre
- Rows: Trending, New releases, All-time top rated, Coming soon
- Browse by genre tiles
- Game modal: screenshots, release, platforms, rating, Metacritic, ESRB, dev/publisher, description,
  and live gameplay from Twitch. With `TWITCH_CLIENT_ID` + `TWITCH_TOKEN` in `config.js` it embeds
  the top live stream for that game (Helix `/games` then `/streams`); without them it links out
- "Add to library" by genre + My Library (add, remove, delete a genre library), stored in
  localStorage for now; maps 1:1 to the library endpoints in the backend README
- Sign in button is a placeholder for the register/login endpoints

## Files
- `index.html` — layout
- `style.css` — styles (dark, responsive down to phones)
- `app.js` — `api` layer (live or snapshot), rendering, library
- `config.js` — RAWG key + optional Twitch credentials
