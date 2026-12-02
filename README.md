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
| Hosting | EAS Hosting via EAS Workflows | `.eas/workflows/deploy-web.yml` deploys on every push to `main` |

## Run it locally

```bash
npm install
npx expo start --web
```

## Deploy

Pushing to `main` runs `.eas/workflows/deploy-web.yml`, which exports the web build and deploys it to EAS Hosting. The Expo project must be connected to this GitHub repo, and `app.json` must have `extra.eas.projectId`.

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

Hotels: `stays_opened` → `hotels_searched` → `hotel_opened` → `hotel_room_chosen` → `hotel_prebooked` → `hotel_payment_shown` → `hotel_booked` (and `hotels_search_changed`, `hotel_prebook_failed`, `hotel_book_failed`).

Other events: `example_tapped`, `long_weekend_tapped`, `trip_words_changed`, `book_for_me_tapped`, `idea_tapped`, `plan_ready`, `plan_failed`, `invite_opened`, `chat_sent`, `ai_asked`, `ai_flagged`, `proposal_applied`, `proposal_dismissed`, `proposal_undone`, `option_chosen`, `booking_added`, `booking_not_yet`, `booking_not_needed`, `ticket_read_started`, `ticket_read_done`, `timeline_item_opened`, `maps_opened`, `navigate_tapped`, `hungry_tapped`, `settle_reminder_shared`, `story_shared`, `expense_deleted`, `role_changed`, `member_removed`, `trip_left`, `trip_deleted`, `name_set`, `home_city_set`, `appearance_changed`, `trip_themes_toggled`, `google_sign_in_started`, `signed_out`, `data_downloaded`, `data_deleted`, `feedback` (length only; the text goes to the `feedback` table), `app_error` (a screen failed to load or crashed).

Every screen also sends a `$pageview`, with trip and invite ids replaced by `:id` and `:token`.
