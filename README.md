# Claude-music-app

Map your music taste, compare it with friends, and build personalized group playlists across any music service.

## What's in v1

- **Sign in with Spotify.** Apple Music and SoundCloud are designed in (each service is a plug-in in `lib/providers/`) but not built yet. Songs are matched across services by artist + title, so mixed-service groups will work once those plug-ins exist.
- **Taste chart.** A six-sided chart of your top specific genres, built from your top artists, top songs and recent plays. It refreshes from Spotify every 15 minutes while you use the app, or on demand. You can pause tracking.
- **Groups.** Create a group, drop the invite link in your group chat, and overlay everyone's charts.
- **Playlist builder.** Pick one genre or blend up to six. Songs come from friends whose taste is closest to yours, skipping songs you already play. If friends don't have enough songs yet, it fills the gap with new picks from Spotify's catalog.
- **Group playlist.** One shared pool from everyone, re-ranked for each person. You can mute a member, or just one genre of theirs, and it only changes your own version. Save your version to Spotify.

## Setup (one time, about 10 minutes)

You need: a Spotify **Premium** account (Spotify requires it for developer apps) and **Node.js 24 LTS** ([nodejs.org](https://nodejs.org)). Newer versions like Node 26 won't work yet because the database library doesn't support them.

1. **Create a Spotify developer app**
   1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard) and log in with your Spotify account.
   2. Click **Create app**. Name and description can be anything (e.g. "Taste Map").
   3. Under **Redirect URIs**, paste exactly: `http://127.0.0.1:3000/api/auth/spotify/callback` and click **Add**.
   4. Under "Which API/SDKs are you planning to use?", tick **Web API**. Agree to the terms and click **Save**.
   5. Open the app's **Settings**. Copy the **Client ID**, then click **View client secret** and copy that too.
2. **Add your keys**
   1. In this project folder, make a copy of `.env.example` and name it `.env.local`.
   2. Paste the Client ID and Client secret after the `=` signs. Leave `APP_URL` as is.
   3. Recommended: get a free Last.fm API key so your chart fills in fast. Go to [last.fm/api/account/create](https://www.last.fm/api/account/create), sign up or log in, fill in any app name (e.g. "Taste Map"), leave the callback blank, and submit. Paste the **API key** after `LASTFM_API_KEY=`.
3. **Run it**
   ```
   npm install
   npm run dev
   ```
   Open **http://127.0.0.1:3000** (use that address, not "localhost", or Spotify sign-in will fail).
4. **Let friends in.** Spotify only lets a personal developer app have **5 users**, and each one must be added by hand: in the dashboard open your app, go to **User Management**, and add each friend's name and the email on their Spotify account.

## Good to know

- **5-user limit.** Spotify's free "Personal" tier caps an app at 5 users. Going public needs Spotify's "Business" tier, which requires a registered business and their approval.
- **Running it for friends.** v1 runs on your computer. For friends to use it from their own phones, it needs to be hosted online (a later step).
- **Genres** come from Last.fm (or MusicBrainz if no Last.fm key), because Spotify no longer gives genres to personal apps. Each artist is looked up once and saved. Without a Last.fm key, the first chart takes a few minutes to fill in.

## For developers

- Next.js (App Router) + SQLite (`better-sqlite3`), data in `data/app.db`.
- `lib/providers/` service adapters, `lib/taste.ts` chart math, `lib/matching.ts` playlist logic, `lib/data.ts` database.
- `npm test` runs the matching tests.
