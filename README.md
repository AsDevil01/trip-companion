# Trip Companion

An India-first trip planner for groups. Plan a trip with AI, invite friends on WhatsApp, chat in one place, hand off bookings to partner sites, and split costs fairly.

This is the **test version** that runs on the web, so friends can use it on any phone without installing anything. The same code builds the Android and iPhone apps later.

## What's inside

| Part | Tool | Notes |
| --- | --- | --- |
| App | Expo SDK 58, Expo Router, React Native Web | Routes live in `src/app` |
| Data, sign-in, live updates | Supabase (Postgres, row-level security, Realtime, anonymous sign-in) | Schema in `supabase/migrations` |
| AI | Gemini API from Supabase Edge Functions | `plan-trip`, `trip-ai`, `read-ticket` in `supabase/functions` |
| Usage tracking | PostHog (events, funnels, session replays) | Starts only after the tester accepts the notice; typed text is masked |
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
- Later, for Google sign-in: a Google OAuth client, the Google provider in Supabase, **Allow manual linking** on, and the site URL plus redirect URLs set to the hosted address.

The Supabase URL, publishable key and PostHog project key in the code are public by design. No secret keys live in this repo.

## Tracked events

The main funnel: `guest_started` → `plan_form_submitted` → `plan_requested` → `plan_created` → `invite_shared` → `trip_joined` → `partner_opened` → `booking_marked_booked` → `expense_added` → `payment_marked`.

Other events: `discover_plan_tapped`, `idea_tapped`, `plan_ready`, `plan_failed`, `invite_opened`, `chat_sent`, `ai_asked`, `ai_flagged`, `proposal_applied`, `proposal_dismissed`, `proposal_undone`, `option_chosen`, `booking_added`, `booking_not_yet`, `booking_not_needed`, `ticket_read_started`, `ticket_read_done`, `timeline_item_opened`, `maps_opened`, `navigate_tapped`, `hungry_tapped`, `settle_reminder_shared`, `story_shared`, `expense_deleted`, `role_changed`, `member_removed`, `trip_deleted`, `name_set`, `home_city_set`, `appearance_changed`, `trip_themes_toggled`, `google_sign_in_started`, `signed_out`, `data_downloaded`, `data_deleted`, `feedback`.

Every screen also sends a `$pageview`, with trip and invite ids replaced by `:id` and `:token`.
