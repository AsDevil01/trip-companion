# Trip Companion

An India-first trip planner for groups. Plan a trip with AI, invite friends on WhatsApp, chat in one place, hand off bookings to partner sites, and split costs fairly.

This is the **test version** that runs on the web, so friends can use it on any phone without installing anything. The same code builds the Android and iPhone apps later.

## What's inside

| Part | Tool | Notes |
| --- | --- | --- |
| App | Expo SDK 58, Expo Router, React Native Web | Routes live in `src/app` |
| Data, sign-in, live updates | Supabase (Postgres, row-level security, Realtime, anonymous sign-in) | Schema in `supabase/migrations` |
| AI | Gemini API from Supabase Edge Functions | `parse-trip` (reads what people type), `plan-trip`, `trip-ai`, `read-ticket` in `supabase/functions` |
| Hotels | liteAPI (Nuitée) through the `hotels` Edge Function | Search with photos and live prices, room details, and in-app booking with liteAPI's payment form. A sandbox key (it starts with `sand_`) makes test bookings only |
| Place photos | Wikipedia / Wikimedia Commons | Looked up in the browser and cached on the device; credited on screen |
| Usage tracking | PostHog (events, funnels, session replays) | Starts only after the tester accepts the notice; typed text is masked |
| Feedback | Supabase `feedback` table | Notes from the You tab. They arrive even when someone turns analytics off; read them in Supabase → Table editor |
| Weather | Open-Meteo (free, no key, CC BY 4.0) | Forecast on the Plan tab, and what it's like right now in the pictures |
| Hosting | Vercel (https://trip-companion-five.vercel.app) | Builds every push to `main`. One project route sends paths without a file extension to `index.html` |

## How it looks

Every trip opens on a real photo of the place, cut into layers that stand one behind the other. The place's name stands in the sky behind them, the light is what it is there at that hour, and the weather is what it is there now. Pages turn from one place to the next.

- `src/lib/world/` shows the pictures (WebGL2, no libraries, about 30 KB, loaded on its own). `stage.ts` is the engine, `glsl.ts` its shaders, `light.ts` the sun, moon and colours for a place and time, `weather.ts` the clouds and rain, `pic.ts` reads a photo's file, and `match.ts` finds the picture for whatever someone typed. A photo is only used for the place it shows; other places get a photo of the same kind of country, and the picture then says where it was taken.
- `components/World` is a living picture, `components/Still` a still one. The lit windows are the share of things booked.
- `public/places/` holds the photos, one `.pic` file each (large and small): a header with where things are, the layers as WebP, and a map of how near things are, what is built and what is water. `credits.json` lists the photographers, shown on the "How this test works" page and on pictures that are shared.
- The photos come from Wikimedia Commons under free licences (CC BY, CC BY-SA, CC0). They are read and cut on GitHub's machine from the `qa` branch: `e2e/cut/conf.json` says which photo and where to cut it, and the "Photo layers" workflow does the rest. Then `src/lib/world/pics.ts` lists the files.
- `public/to/` holds the page and picture behind each invite link, so WhatsApp shows the place. After adding a picture there, run `node scripts/link-previews.mjs`.
- Type is Anek (Ek Type) in three widths; colours, radii and shadows are in `src/theme/tokens.ts`. `public/index.html` holds the splash (the same sky as Home) and the page transitions.

## Run it locally

```bash
npm install
npx expo start --web
```

## Deploy

Pushing to `main` makes Vercel build (`npx expo export -p web`) and publish the site in about three minutes.

An Android test APK can be built with `.eas/workflows/android-apk.yml` (the `preview` profile in `eas.json`).

## Backend setup checklist

- Supabase → Authentication → Sign In / Providers → **Allow anonymous sign-ins** on.
- Edge Function secret `GEMINI_API_KEY` set. Optional: `AI_DAILY_LIMIT` (default 40 AI calls per person per day).
- Edge Function secret `LITEAPI_KEY` set to a liteAPI key (`sandbox_…` for test bookings). Without it the stays screen falls back to the AI's picks and partner links.
- Optional, off for now: "Book for me" on WhatsApp appears only when `app_config` has `concierge_whatsapp` (number with country code, digits only) and `concierge_name` rows. Without them the button stays hidden.
- Later, for Google sign-in: a Google OAuth client, the Google provider in Supabase, **Allow manual linking** on, and the site URL plus redirect URLs set to the hosted address.

The Supabase URL, publishable key and PostHog project key in the code are public by design. No secret keys live in this repo.

## Tracked events

The main funnel: `guest_started` → `discover_plan_tapped` → `trip_text_parsed` → `plan_form_submitted` → `plan_requested` → `plan_created` → `invite_shared` → `trip_joined` → `partner_opened` → `booking_marked_booked` → `expense_added` → `payment_marked`.

Hotels: `stays_opened` → `hotels_searched` → `hotel_opened` → `hotel_room_chosen` → `hotel_prebooked` → `hotel_payment_shown` → `hotel_booked` (and `hotels_search_changed`, `hotel_prebook_failed`, `hotel_book_failed`). When the first answer names fewer than 6 places the app looks again: `hotels_searched` says how many came `first` and how many in all (`results`).

Other events: `example_tapped`, `long_weekend_tapped`, `trip_words_changed`, `book_for_me_tapped`, `idea_tapped`, `plan_ready`, `plan_failed`, `invite_opened`, `chat_sent`, `ai_asked`, `ai_flagged`, `proposal_applied`, `proposal_dismissed`, `proposal_undone`, `option_chosen`, `booking_added`, `booking_not_yet`, `booking_not_needed`, `ticket_read_started`, `ticket_read_done`, `timeline_item_opened`, `maps_opened`, `navigate_tapped`, `hungry_tapped`, `settle_reminder_shared`, `story_shared`, `expense_deleted`, `role_changed`, `member_removed`, `trip_left`, `trip_deleted`, `name_set`, `home_city_set`, `appearance_changed`, `trip_themes_toggled`, `google_sign_in_started`, `signed_out`, `data_downloaded`, `data_deleted`, `feedback` (length only; the text goes to the `feedback` table), `app_error` (a screen failed to load or crashed).

Every screen also sends a `$pageview`, with trip and invite ids replaced by `:id` and `:token`.
