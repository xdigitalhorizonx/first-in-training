# First In Training (F.I.T.) redesign: open gaps

Everything on the preview comes from the client's current site, the client's own photos, or official
department pages (sourced in `src/data/hiring.js`). Nothing was invented. These are the gaps that need
real answers or files from F.I.T. before going live.

## Needed from F.I.T.
- **Phone / text number.** The current site's "Text us" widget shows no number. Contact page points
  people there for now. Set `phone` in `src/data/site.js` and the footer, contact page and schema update.
- **Address, hours, Google Business Profile.** None on the current site. Schema uses service area only.
- **Majestic Park address conflict.** The live store lists 9902 W Gowan Rd (ZIP 89147 on one event, 89129
  on another) and 3997 N Hualapai Way 89129 on a template. The new site shows park names only until confirmed.
- **Upcoming session dates.** Owners add them in /admin → Events; the events page shows them right away.
- **Crew bios, departments, ranks.** The current site gives names and photos only. It doesn't say the
  three team members are the three founders, so the new site doesn't either.
- **Original photos and Instagram media.** Instagram blocks automated access (login wall), so no
  Instagram images or videos are used yet. Current images are screen captures of the site (~706 px).
  Send originals or an Instagram export (Drive/Dropbox) for sharper imagery and video.
- **Testimonials / hired alumni.** None published. No reviews or "X hired" numbers are shown.
- **Waiver link.** The live site says the waiver is in the Instagram bio and attached to receipts.

## Decisions for go-live
- **Store + accounts are real now (branch `accounts-store`).** Supabase holds accounts, orders, seats,
  credits and certifications; Square takes payments and runs the monthly membership; Resend sends email.
  Still needed before launch: Square keys + a $25/month subscription plan in Square, a Square webhook,
  a Resend key with a verified sending domain, and the owners' emails (set `role = 'admin'`).
  All settings are listed in `.env.example`; the database is `supabase/schema.sql`.
- **Contact form** opens the visitor's email app (mailto). A form service (Formspree, Resend, Square)
  is needed for a true submit.
- **1:1 pricing copy.** The live store says "$1 per minute" and "1 hour" next to a $50 price. The new
  site uses $50/hour only. Confirm.
- **Promo code FITFREE2026** is printed publicly on the live site. The new checkout uses a "first
  session" checkbox instead.
- **Template products** ("FIT CLASS SESSION TEMPLATE", "FIT WORKOUT TEMPLATE") are publicly reachable
  on the live store. They're redirected to /shop in `vercel.json` and should be hidden in Square.
- **Hiring facts** were checked 2026-11-28 against each department's site. Re-check each hiring season.

## Not done in this pass
- Domain, DNS, and production promotion: waiting on the user's yes.
- Analytics, cookie banner (none needed until analytics are added).
