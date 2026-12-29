# Phase one

Working name: [Product name]

This document defines everything we build in phase one. It replaces the phase one plan in `feature.md` and `prd.md`, which included a store and creator payouts. Phase one now has no flow of money to creators. Details of what changes in other documents are in section 15.

## 1. What phase one is

Phase one is a link-in-bio platform with five parts.

1. Link-in-bio pages.
2. Full page customization.
3. A newsletter.
4. Booking, in the style of Calendly.
5. Quizzes.

Creators use these on a paid plan. There is no free plan in phase one. The only payments in phase one are creators paying us for their plan, through Dodo Payments.

I read "LinkedIn bio" as "link in bio". Tell me if you meant something else.

### 1.1 Why the scope is this narrow

Dodo Payments gives us no way to split a payment or to pay creators, and we have no Stripe account. Anything that moves buyer money to a creator is therefore out of phase one. That removes the store, paid products, paid bookings, paid newsletters, tips, memberships, programs sold for money, and creator payouts. Everything left is free to the visitor and works without paying anyone.

### 1.2 How the five parts work together

A visitor lands on a creator's page, takes a quiz, and gets a result. The result asks for their email, which adds them to the creator's newsletter and tags them by quiz outcome. The welcome email links to the creator's booking page. The creator sees the whole path in analytics. This loop is the product in phase one.

## 2. Scope at a glance

### 2.1 In phase one

| Area | Included |
|---|---|
| Link-in-bio | Pages, blocks, links, social icons, QR codes, link scheduling, SEO, share images, analytics |
| Marketing site | Landing page, features, and a blog built from MDX content collections |
| Customization | Themes, scenes, fonts, layouts, per-block styling, custom CSS, drafts, version history, scheduled publishing |
| Newsletter | Signup forms, subscriber management, double opt-in, broadcasts, welcome email, segments, unsubscribe, deliverability controls |
| Booking | Availability, event types, Google Calendar sync, Meet links, reminders, reschedule and cancel, free sessions only |
| Quizzes | Builder, answer-to-outcome mapping, result pages, email capture, tags, analytics |
| Accounts | Sign-up and sign-in with email and password or Google, onboarding, data export and deletion |
| Billing | Creator plans through Dodo Payments, entitlements, customer portal |
| Trust | Link safety, abuse reports, admin tools, audit log |

### 2.2 Not in phase one

| Feature | Reason | Returns |
|---|---|---|
| Store, digital products, checkout for creators | Needs payouts to creators | When a payout method exists |
| Paid bookings and paid sessions | Needs payouts | Same |
| Paid newsletters and memberships | Needs payouts | Same |
| Tips and donations | Needs payouts | Same |
| Order bumps, upsells, discount codes for creator products | Part of the store | Same |
| Creator payouts, split payments, co-created products, ledger of creator balances | No payout method | Same |
| Payout verification and identity checks for payouts | No payouts | Same |
| GST and tax invoices for creator sales | No creator sales | Same |
| Regional pricing for creator products | No creator products | Same |
| Affiliates and referral payouts | Needs payouts | Same |
| Programs, check-ins, streaks, and WhatsApp delivery | Not requested for phase one | Phase 2 |
| Instagram comment-to-DM automation | Not requested for phase one | Phase 2 or 3 |
| Unified inbox | Not requested | Later |
| Public API and webhooks for creators | Not requested | Later |
| AI features | Not requested | Later |
| Creator directory | Not requested | Later |

Free lead magnets, meaning a free file sent after signing up, are included as a newsletter feature. They need no payment.

### 2.3 Extra candidates from `feature.md` that also fit phase one

I checked every feature in `feature.md` against two limits: no money flows to creators, and no WhatsApp, Instagram, or program engine. These features pass both limits and are not yet in the requirements. Nothing here is approved. Tell me which to add and I will give each one an ID, priority, and acceptance criteria.

Size is relative. Small is a contained change inside one service. Medium touches two or more services.

| # | Feature | Source in `feature.md` | Service | Size | My recommendation |
|---|---|---|---|---|---|
| 1 | Starter page templates for many creator types, so a page is live in about 10 minutes | 5.13 | Pages, Customization | Medium | Add. It speeds up onboarding more than any other item here. |
| 2 | More blocks: FAQ, image gallery, announcement bar, countdown, map or location, collapsible link groups | 4.5 | Pages | Small each | Add the FAQ, gallery, and link groups. The rest can wait. |
| 3 | Click-to-chat and click-to-call links, and a save-contact button | 4.5 | Pages | Small | Add. These are plain links and need no WhatsApp API. |
| 4 | Testimonials block, where the creator adds quotes or sends visitors a request link | 5.11, adapted | Pages, Newsletter | Small | Add. The program-based version waits for programs. |
| 5 | Tracked campaign links per post or reel, with a UTM builder and signups per link | 4.5 and 5.17, adapted | Pages, Analytics | Small | Add. It answers "which post brought subscribers" without any revenue data. |
| 6 | Quiz result share cards for Instagram stories, made as an image with the result and the creator's link | 5.20, adapted | Quiz | Small | Add. It is a free growth loop and uses Satori. |
| 7 | Email automation sequences, which are drip emails after signup or after a quiz outcome | 3.3 and 4.3 | Newsletter | Medium | Add. Creators expect more than one welcome email. |
| 8 | Media kit page template for brand deals, with stats, a rate card as text, and a contact form | 3.3 | Pages | Small | Add as a template, not a new service. |
| 9 | Waitlist and launch pages, with a countdown and an email form | 5.13 | Pages, Newsletter | Small | Add. It reuses the signup form. |
| 10 | Free event and webinar registration, with capacity, reminders, and a replay link | 4.7, with group sessions from BKG-12 | Booking | Medium | Add later in phase one if time allows. |
| 11 | Password-protected links and age-gated links | 4.5 | Pages | Small | Optional. |
| 12 | Newsletter recommendations, where creators recommend each other's newsletters at signup | 5.12 cross-promotion | Newsletter | Medium | Strong growth loop, but needs enough creators to work. Better after launch. |
| 13 | Outbound webhooks for new subscriber, quiz completion, and booking | 4.9 | Platform | Small | Add. It lets creators connect their own tools without a full public API. |
| 14 | Meta pixel, Google Analytics, and TikTok pixel IDs on pages | 3.3 | Pages | Small to medium | Optional. Pixels need client scripts, which conflict with zero-JavaScript profile pages, and a cookie consent banner in some regions. |
| 15 | Team members with roles (owner, editor, support) | 4.9 and ACC-08 | Identity | Medium | Optional. Useful for agencies. |
| 16 | Latest-content blocks showing the newest newsletter issue or the newest YouTube video from its public feed | 5.13 idea | Pages | Small | Optional. |
| 17 | Form builder with custom fields, beyond the contact form | PGE-09 | Pages | Medium | Optional. Quizzes and the contact form cover most needs. |
| 18 | Multi-language pages with a visitor language switch, and right-to-left layouts | 4.6 and LOC-05 | Pages, Platform | Medium | Add if you ship a second language. |
| 19 | Creator referral credits, where a creator who invites another gets a discount on their plan through Dodo | 5.12 | Billing | Small to medium | Optional. It is a credit, not a payout. Check that Dodo discount codes can do it. |
| 20 | Source-aware page variants, which change the page by traffic source, country, or new versus returning visitor | 5.16 | Pages | Medium | Leave for phase two. It complicates page caching. |
| 21 | Newsletter subject line A/B tests and sending at each subscriber's local time | 3.3 | Newsletter | Medium | Leave for phase two. |
| 22 | A/B tests for link titles and order | 4.5 | Pages, Analytics | Medium | Leave for later. |

#### Still not possible in phase one

| Feature | Why |
|---|---|
| Store, digital products, order bumps, upsells, discount codes for creator products, bundles, license keys | Money would flow to creators |
| Paid bookings, session packages, paid newsletters, memberships, tips, gifting | Same |
| Payment plans and EMI for creator products, regional pricing | Same |
| Co-created products with revenue splits, affiliate payouts | Needs split payments |
| Revenue attribution per post, revenue analytics, GST and tax invoices for creator sales | No creator revenue exists |
| Programs, check-ins, streaks, voice-note steps, restart offers, completion dashboard, commitment refunds, program progress cards and certificates | Not requested for phase one, and refunds need payments |
| WhatsApp delivery and reminders | Needs Meta business verification and template approval, and was not requested |
| Instagram comment-to-DM flows and the unified inbox | Needs Meta app review, and was not requested |
| Ask-my-page assistant and archive-to-program AI | Not requested, and they add ongoing model costs |
| Creator directory | Needs enough creators to be useful |

## 3. Payments in phase one

### 3.1 What Dodo Payments does for us

Dodo Payments is a merchant of record. It sells to our customers, then calculates and remits tax. Its documentation lists one-time payments, subscriptions, usage-based billing, credit-based billing, and add-ons. It provides hosted, overlay, and inline checkout, a customer portal, webhooks that follow the Standard Webhooks format, official SDKs for TypeScript and other languages, and a plugin for Better Auth that creates a customer at sign-up and adds checkout, the portal, and webhook handling.

In phase one we use it only for creator plans.

| Use | Included |
|---|---|
| Creators subscribe to a paid plan | Yes |
| Creators upgrade, downgrade, pause, or cancel | Yes, through the customer portal and the plan change API |
| Dodo handles tax on our subscriptions | Yes, as merchant of record |
| Refunds on creator plans | Yes, from the Dodo dashboard and the admin tool |
| Any payment from a creator's visitors to a creator | No |

### 3.2 Checks before we commit

Dodo's documentation says a product must meet its Merchant Acceptance Policy, and the account holder's identity document must come from an eligible country. Check both before building billing. Also confirm these points with Dodo.

1. Which payment methods are available for Indian customers, including UPI.
2. What invoices look like for business customers in India and elsewhere.
3. How failed renewals are retried and which webhook events fire.
4. Whether a test mode matches live behavior, so we can test with real flows and no mocks.

### 3.3 How billing fits the architecture

- Plans, prices, and limits live in `packages/config/lib/plans.ts`, mapped to Dodo product IDs from the environment. Nothing is hard-coded.
- There is exactly one paid plan and no free tier for now. Entitlements come from an active subscription. A creator needs one to publish.
- Webhooks are verified, stored by event ID, and processed once, as for every provider in `architecture.md`.
- A creator's access never depends on a live call to Dodo. We store the subscription state from webhooks and reconcile it on a schedule.

## 4. Services in phase one

Each service is a module in the monorepo, with the layers and boundaries from `architecture.md`.

| Service | What it does | Main data | External dependencies |
|---|---|---|---|
| Identity | Sign-up, sign-in with email and password or Google, onboarding, sessions, data export and deletion | Users, sessions, accounts | Better Auth |
| Pages | Page content, blocks, publishing, rendering, QR codes, link safety | Pages, page versions, assets | Object storage, safe-browsing service |
| Customization | Themes, scenes, fonts, layouts, per-block styles, custom CSS, version history | Themes, fonts, style settings | Font sources |
| Newsletter | Forms, subscribers, consent, issues, broadcasts, segments, archive | Subscribers, tags, consents, issues, sends | Email provider |
| Messaging | The only path for outbound email. Applies consent, suppression, limits, and templates | Messages, suppressions | Email provider |
| Quiz | Builder, runtime, outcomes, results, tags | Quizzes, versions, responses | None |
| Booking | Availability, event types, slots, bookings, reminders | Event types, availability, bookings, calendar connections | Google Calendar API |
| Analytics | Event intake, funnels, per-link and per-source reports, export | Events | None |
| Billing | Plans, checkout, customer portal, webhook handling, entitlements | Billing customers, subscriptions, billing events | Dodo Payments |
| Admin and trust | Support tools, abuse reports, takedowns, plan overrides, audit log | Reports, audit log, settings | None |
| Platform | Configuration, environment, translations, background jobs, rate limits, observability | Settings, job state | Inngest, Upstash Redis, Sentry |

## 5. Requirements by service

Priority uses MoSCoW. Must is needed to ship phase one. Should is expected but can slip. Could is a stretch. IDs in this document are the phase one IDs. They do not match the numbering in `prd.md`, which covers the whole product. Tickets use the IDs in this document.

Every value described as "configured" lives in the config package (`@saas/config`), the environment, or database settings.

### 5.1 Identity and accounts

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| ACC-01 | Creators sign up and sign in with email and password, or with Google. | Must | Passwords are hashed by Better Auth. Google sign-in works for new and returning creators. Magic links and passkeys are not part of the launch. |
| ACC-02 | Each page has a unique slug that forms its address, `domain.com/{slug}`. | Must | Availability shows while typing. Reserved words such as login, pricing, blog, l, and api, listed in configuration, are refused, and slugs are validated. |
| ACC-03 | A guided onboarding takes the creator from sign-in to a published page, with visible progress. | Must | A creator can leave and resume. The steps are page slug, theme, first links, and publish. |
| ACC-04 | Creators can turn on two-factor authentication. | Should | Setup works with an authenticator app. Recovery codes are shown once. |
| ACC-05 | Creators and subscribers can export their data and delete their accounts. | Must | Export finishes within the configured time. Deletion removes or anonymizes personal data. |
| ACC-06 | Creators can import links from a Linktree page by URL. | Should | Links, titles, and order import. Unsupported items are listed. |

### 5.2 Pages (link-in-bio)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| PGE-01 | Each page has a public address, rendered on the server by the Astro app and cached until the creator publishes. | Must | The page meets the performance budget in section 10 on a mid-range phone. It ships no JavaScript unless a block needs it. |
| PGE-02 | Block types are link, social icons, text, image, divider, video embed, music embed, newsletter signup, quiz, and booking. | Must | Each block validates its input and renders on phone and desktop. |
| PGE-03 | Creators add, reorder, hide, pin, and schedule blocks. | Must | A scheduled block appears and disappears at the set time in the visitor's time zone. |
| PGE-04 | Links can have a title, an icon or thumbnail, and an optional highlight. | Must | Thumbnails are resized and stored by the platform. |
| PGE-05 | A QR code exists for the page and for each link. | Must | The QR image downloads and opens the right address. |
| PGE-06 | A small "Made with" badge on pages, removable by plan, if a free tier is added later. | Could | Deferred while there is no free tier. |
| PGE-07 | Every link is checked against a blocklist and a safe-browsing service. Visitors can report a page. | Must | A flagged link is blocked and the creator is told why. Reports reach the admin queue. |
| PGE-08 | SEO settings, including title, description, social preview image, and a no-index option. | Should | Settings apply to the public page and its preview cards. |
| PGE-09 | A contact form block that sends the message to the creator by email. | Should | Messages are rate limited and checked for spam. |
| PGE-10 | A user can own any number of pages. | Must | Each page has its own slug and settings. The plan does not limit the number of pages for now. |
| PGE-11 | Custom domains with automatic secure certificates. | Could | The final design uses one origin with path-based slugs, so custom domains need a separate design before they are built. |
| PGE-12 | Link clicks are recorded from the first click, through the short link redirect. | Must | Clicks and sources appear in analytics. Counting page views with cached pages needs a method that is still open. |
| PGE-13 | Each link gets a short public code, such as `/l/k9X2mQ8z`, that redirects to the target and records the click. | Must | Codes are unique and URL-safe. The redirect goes through the API on every click and is never cached, so a changed link takes effect at once. |
| PGE-14 | When a creator pastes a link, the platform reads its title and preview image. | Should | The fetch allows only HTTPS, rejects private and internal addresses after DNS resolution and on every redirect, follows at most 3 redirects, caps the response size, and times out. |
| PGE-15 | Each published page gets a share image made at publish time. | Should | The image is stored and served cached, and regenerates when the creator publishes again. |
| PGE-16 | Published pages appear in a sitemap that updates when a creator publishes. | Should | The sitemap lists marketing pages, blog posts, and creator pages. |

### 5.3 Customization

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| CUS-01 | Creators choose a theme from a set of presets and change any value. | Must | The preset names and looks are set by the visual design, which is not written yet. Edits show live. |
| CUS-02 | Scenes, colors, gradients, image backgrounds, and light and dark settings. | Must | Scenes can follow the visitor's local time or be locked. |
| CUS-03 | Fonts from a library, and uploaded fonts on paid plans. | Must | Uploaded fonts pass a file check and load fast. |
| CUS-04 | Layouts for blocks, including list, grid, carousel, cards, and full-width banner. | Must | Layouts adapt to phone and desktop. |
| CUS-05 | Block-level styling, including color, border, corner radius, shadow, spacing, and animation. | Must | Animation respects reduced-motion settings. |
| CUS-06 | Longer pages built from sections, such as hero, links, newsletter, quiz, FAQ, and booking. | Should | A page can act as a small website. |
| CUS-07 | Custom CSS on paid plans, scoped to the creator's page. | Should | Custom CSS cannot affect anything outside the page or the dashboard. |
| CUS-08 | A custom embed block that runs inside a sandboxed frame. | Should | Embedded code cannot read the page or the creator's session. |
| CUS-09 | Live preview in phone and desktop frames, with undo and redo. | Must | Undo and redo work for every edit in a session. |
| CUS-10 | Drafts, scheduled publishing, and version history with one-click restore. | Must | Editing never changes the live page, only Publish does. Publish saves the full state and clears the cached copy. Restoring a version recreates the page exactly as it was. Unsaved edits survive a browser reload. |
| CUS-11 | Contrast warnings when text and surface fall below the accessibility threshold. | Must | A warning appears for any pair under 4.5 to 1. |
| CUS-12 | Option to switch off paper, tape, and hard-shadow styling for a flat look. | Should | The same theme renders with flat surfaces and a plain border. |

### 5.4 Newsletter

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| NWS-01 | A signup block, and a standalone signup page, collect an email and an optional name. | Must | Consent wording shows next to the form and is stored with the signup. |
| NWS-02 | Double opt-in by default, which a creator can switch off where the law allows. | Must | A subscriber becomes active only after confirming, unless double opt-in is off. The default is set in configuration. |
| NWS-03 | A subscriber list with status, tags, source, and signup date. | Must | Statuses are pending, active, unsubscribed, bounced, and complained. |
| NWS-04 | A welcome email sent after confirmation. | Must | The creator edits the text. It sends once per subscriber. |
| NWS-05 | A rich text editor for issues, with a live preview and a test send. | Must | Issues use the creator's theme and render correctly in major email clients. |
| NWS-06 | Send an issue to everyone, to a tag, or to a segment, immediately or scheduled. | Must | Scheduled sends use the creator's time zone and survive restarts. |
| NWS-07 | One-click unsubscribe in every issue and in the message headers. | Must | Unsubscribe takes effect immediately and cannot be reversed by the creator. |
| NWS-08 | Bounces and spam complaints are processed automatically into a suppression list. | Must | Suppressed addresses are never sent to again. |
| NWS-09 | Per-issue statistics for delivered, bounced, unsubscribed, and link clicks. Open tracking is optional. | Should | Open tracking is off by default and states its privacy effect. |
| NWS-10 | Segments by tag, source, signup date, and quiz outcome. | Should | A segment can be used as the audience for an issue. |
| NWS-11 | Import subscribers from CSV, with a consent confirmation from the creator, and export to CSV. | Should | Import rejects addresses that are invalid or already suppressed. |
| NWS-12 | A free file after signup, known as a lead magnet. | Should | Files pass a malware scan. Download links expire. |
| NWS-13 | A public archive page of past issues. | Could | Archive pages are crawlable unless the creator hides them. |
| NWS-14 | Custom sending domain for a creator, with SPF and DKIM set up. | Could | The creator sees the required records and the verification status. |
| NWS-15 | Sending limits for new accounts and automatic pausing when complaint or bounce rates pass a configured threshold. | Must | A paused creator is told why and can appeal. |

### 5.5 Messaging (email)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| MSG-01 | All outbound email goes through one service that checks consent, suppression, limits, and quiet hours for automated sends. | Must | No other code path sends email. |
| MSG-02 | Transactional email for sign-in, confirmations, booking messages, and billing notices. | Must | Templates come from message catalogs. |
| MSG-03 | Sender domain authentication with SPF, DKIM, and DMARC. | Must | Test messages pass all three checks. |
| MSG-04 | Delivery, bounce, and complaint events update the message record and the suppression list. | Must | Events are processed once and in a safe order. |
| MSG-05 | Every marketing message carries the creator's postal or contact details where the law requires them. | Must | Creators supply the details during setup. |

### 5.6 Quizzes

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| QZ-01 | Creators build a quiz with questions, answers, and outcomes. | Must | Each answer awards points to one or more outcomes. The highest-scoring outcome is the result. |
| QZ-02 | Each outcome has a result page with a title, description, image, and a call to action. | Must | The call to action can link to a URL, the newsletter, or a booking event. |
| QZ-03 | An optional email gate before the result shows. | Must | The creator chooses whether the gate is on. Consent wording shows with it. |
| QZ-04 | Answers apply tags to the subscriber, and the outcome is saved as a tag. | Must | Tags appear on the subscriber and can drive segments. |
| QZ-05 | A quiz can be placed as a block on a page or opened at its own address. | Must | Both views share one quiz definition. |
| QZ-06 | The quiz remembers a visitor's result and shows it again on return. | Should | The visitor can retake the quiz. |
| QZ-07 | Editing a published quiz creates a new version and keeps old responses intact. | Must | Responses always refer to the version they answered. |
| QZ-08 | Quiz analytics show starts, completions, drop-off by question, answers, outcomes, and conversions to signup or booking. | Must | Numbers match raw events. |
| QZ-09 | Image answers and branching questions. | Could | Branching follows rules set in the builder. |

### 5.7 Booking

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| BKG-01 | Creators set weekly availability and date overrides in their time zone. | Must | Slots appear to visitors in the visitor's time zone. |
| BKG-02 | Creators create event types with name, duration, description, location, buffers, minimum notice, booking window, and daily limit. | Must | Slots follow every rule. |
| BKG-03 | Google Calendar sync checks free and busy times and creates events with Meet links. | Must | A booked slot appears on the creator's calendar. Busy times block slots. |
| BKG-04 | Booking works without a connected calendar, using only the availability rules. | Must | The creator receives an email for each booking. |
| BKG-05 | Visitors book from a block on the page or from a standalone booking page. | Must | Both use the same event type. |
| BKG-06 | Intake questions before booking. | Should | Answers appear in the booking email and the creator's view. |
| BKG-07 | Confirmation, reminder, and cancellation emails, with a calendar file attached. | Must | Reminder times come from configuration. Reminders change or cancel when the booking changes. |
| BKG-08 | Visitors reschedule or cancel with a signed link. | Must | The link works once per action and expires after the booking. |
| BKG-09 | Two visitors can never book the same slot. | Must | A concurrency test with simultaneous requests produces exactly one booking. |
| BKG-10 | All sessions are free in phase one. | Must | No price or payment field appears on event types. |
| BKG-11 | Bookings link to the subscriber record, with a tag added on booking. | Should | The creator sees the booking on the subscriber's profile. |
| BKG-12 | Group sessions, round-robin, and calendars other than Google. | Could | Not required for phase one. |

### 5.8 Analytics

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| ANL-01 | Every significant action is logged as an event. | Must | The events in section 11 are recorded with creator, source, and time. |
| ANL-02 | A funnel view from click to signup, quiz completion, and booking. Page views join the funnel once a counting method is chosen. | Must | Numbers match raw events within the documented tolerance. |
| ANL-03 | Per-link click reports. | Must | Bots are filtered out. Click counts are buffered and written to the database every six hours, so reports can lag by up to six hours. |
| ANL-04 | Source detection from tracking parameters, referrer, and in-app browser signals. | Must | Instagram, TikTok, YouTube, email, and QR sources are distinguished. |
| ANL-05 | Newsletter and booking summaries. | Must | Subscribers gained, issues sent, bookings made, and no-shows if marked. |
| ANL-06 | Export reports to CSV. | Must | The export has the same fields as the screen. |

### 5.9 Billing (creator plans)

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| BIL-01 | There is exactly one paid plan and no free tier for now. | Must | The plan is defined in configuration. A creator needs an active subscription to publish. |
| BIL-02 | The plan is defined in configuration and mapped to a Dodo product. | Must | Changing the plan needs no code change. |
| BIL-03 | Creators subscribe through the Dodo checkout from the dashboard. | Must | A successful payment activates the account within seconds. |
| BIL-04 | A customer is created in Dodo when a creator signs up. | Should | The customer ID is stored with the account. |
| BIL-05 | Creators manage their subscription in the Dodo customer portal. | Must | Plan changes, payment method updates, and cancellation work from the portal. |
| BIL-06 | Webhooks are verified, stored by event ID, and processed once. | Must | Replaying an event changes nothing. |
| BIL-07 | Entitlements come from the active plan and cover limits and features. | Must | Features and limits change when the plan changes. |
| BIL-08 | When a subscription ends or fails, pages are unpublished after a grace period. Content is kept and never deleted, and editing is locked until the creator subscribes again. This is a proposed policy. | Must | The creator sees what is locked and how to restore it. |
| BIL-09 | A scheduled job reconciles stored subscription states with Dodo. | Must | Differences are corrected and logged. |
| BIL-10 | Admins can override a creator's plan, limits, or features. | Must | Overrides are audited and take effect without a deploy. |
| BIL-11 | Discount codes for creator plans. | Could | Created in Dodo and shown at checkout. |

### 5.10 Admin and trust

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| ADM-01 | Admin tools to search a creator, view their pages and subscribers, suspend a page, and pause sending. | Must | Each action is written to the audit log. |
| ADM-02 | A review queue for abuse reports, with outcomes recorded. | Must | Reports show status and resolution time. |
| ADM-03 | A content policy covering spam, phishing, adult content, and misleading claims, accepted at sign-up. | Must | The acceptance is recorded with a date. |
| ADM-04 | Plans, limits, and feature flags are set in configuration, with per-creator overrides. | Must | See BIL-10. |
| ADM-05 | Creators can see failed sends and bounce reasons. | Should | Failures show with plain-language reasons. |

### 5.11 Platform and localization

| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| LOC-01 | All user-facing text comes from message files, not from components, and the product name comes from `packages/config/lib/site.ts`. | Must | Changing the name updates the interface, emails, and metadata with no code change. |
| LOC-02 | Numbers, dates, and plurals follow the visitor's locale. | Must | Formatting uses `Intl`, never manual formatting. |
| LOC-03 | Adding a language needs only configuration and translations. | Must | No code changes. |
| LOC-04 | Ship the default language. Add a second language, such as Hindi, if translation is ready. | Should | Every key exists in each shipped language or has a configured fallback. |
| PLT-01 | An installable web app for creators. | Should | The dashboard can be added to a phone home screen. |
| PLT-02 | Background jobs for scheduled sends, reminders, bounce handling, and reconciliation. | Must | Jobs survive restarts, retry safely, and alert on failure. |
| PLT-03 | Rate limiting and bot protection on sign-up, signup forms, booking, quiz, and contact forms. | Must | Abuse tests show limits working. |

## 6. Creator plan and limits

There is one paid plan for now, and its name, price, and limits are decided later and live in configuration. Pages per plan is no longer a question, because the plan does not limit the number of pages. These are the dimensions the entitlement system must support from day one.

| Dimension | Why it matters |
|---|---|
| Number of subscribers | The main cost and abuse driver |
| Emails sent per month | Controls sending cost and reputation |
| Number of quizzes | Limits builder use |
| Number of event types | Limits booking use |
| Custom CSS and custom embeds | Features with higher abuse risk |
| Uploaded fonts | Plan feature |
| Version history length | Plan feature |
| Team seats | Later |

## 7. Key journeys

### 7.1 Creator

1. Sign up with email and password, or with Google.
2. Create a page, choose its slug, and pick a theme.
3. Add links, a newsletter signup, and a booking block.
4. Customize the page and publish it.
5. Build a quiz and place it on the page.
6. Connect Google Calendar and set availability.
7. Send a first newsletter issue.
8. Subscribe to the paid plan through Dodo to publish.

### 7.2 Visitor

1. Open the page from Instagram.
2. Take the quiz and enter an email to see the result.
3. Receive a confirmation email and confirm.
4. Receive the welcome email with a link to book a call.
5. Book a free session, receive a calendar invite, and a reminder.
6. Receive the next newsletter issue.

## 8. Data for phase one

An outline of the main tables. The final schema follows the rules in `architecture.md`.

| Table | Purpose |
|---|---|
| user, session, account | Identity tables from Better Auth. A user has many pages, and there is no creator table |
| page, page_version | Page JSON, theme, slug, publish state, version history |
| short_link, click_count | Public codes for share links, and flushed click totals |
| assets | Images, fonts, and files with scan status |
| subscribers, subscriber_tags | Subscribers, status, source, tags |
| consents | Wording, time, source, and proof for each consent |
| signup_forms | Form settings and consent text |
| issues, issue_sends | Newsletter issues and per-recipient delivery status |
| email_events, suppressions | Delivery events and suppressed addresses |
| quizzes, quiz_versions, quiz_responses | Definitions, versions, and answers |
| event_types, availability_rules, availability_overrides | Booking setup |
| calendar_connections | Encrypted Google tokens and selected calendars |
| bookings, booking_answers | Bookings and intake answers |
| billing_customers, billing_subscriptions | Dodo customer and subscription state |
| webhook_events | Verified provider events, stored once |
| events | The append-only analytics log |
| abuse_reports, audit_log | Trust and admin records |

## 9. Technology for phase one

The choices follow `techstack.md` and `opensource.md`.

| Need | Choice |
|---|---|
| Marketing site, blog, and creator profiles | Astro on Cloudflare Workers, with `prerender = false` on the profile route and edge caching |
| Creator dashboard | Vite and React with React Router and TanStack Query, on Cloudflare Workers, never indexed |
| API | Fastify on Node.js, hosted on Render, with an oRPC contract and Zod validation |
| Database | Neon Postgres 18 with Drizzle ORM and `pg`, reached only by the API |
| Ids | Postgres `uuidv7()` defaults for internal ids, `nanoid` for public short links |
| Auth | Better Auth, with email and password and Google, and cross-subdomain cookies |
| Billing | Dodo Payments for the creator plan, with HMAC-verified webhooks |
| Background jobs | Inngest, mounted on Fastify |
| Email | Brevo, with Amazon SES added at scale |
| Email templates | React Email |
| Editor for issues | Tiptap |
| Page editor | dnd-kit with our own block schema, and XState for multi-step flows |
| Booking calendar | Google Calendar API through the official client |
| Storage, images, and share images | Cloudflare R2, `sharp`, and Satori with resvg |
| Link previews | `cheerio` behind a hardened fetcher |
| Cache and rate limits | Upstash Redis |
| Product analytics | PostHog |
| Errors | Sentry |
| Config | `@saas/config` (`site.ts`, `plans.ts`, `routes.ts`, `limits.ts`) |

## 10. Non-functional requirements for phase one

| Area | Requirement |
|---|---|
| Page speed | Largest contentful paint within 2.5 seconds for 75% of visits on a mid-range Android phone (proposed). JavaScript budget set in configuration. |
| Availability | 99.9% monthly for public pages and booking (proposed). |
| Email deliverability | SPF, DKIM, and DMARC pass. One-click unsubscribe in every issue. Complaint and bounce rates monitored with automatic pausing. |
| Booking correctness | No double bookings. Time zones and daylight saving changes handled correctly. |
| Security | Creators' Google tokens encrypted. Custom CSS and embeds contained. Rate limits and bot checks on public forms. External security review before public launch. |
| Privacy | Consent stored for every subscriber. Data export and deletion work. Compliance with India's data protection law and the GDPR for subscribers abroad. |
| Accessibility | WCAG 2.2 level AA on our own screens. Contrast warnings in the editor. |
| Compatibility | Latest two versions of major browsers, plus the Instagram, TikTok, and YouTube in-app browsers. |
| Configurability | Product name, languages, plans, limits, and defaults change in configuration. No stubs, mocks, or placeholder data in production code. |

## 11. Events to record

Every event carries a creator, an actor where known, a source, a time, and properties.

| Group | Events |
|---|---|
| Page | page_viewed, link_clicked, block_viewed |
| Newsletter | signup_started, subscriber_pending, subscriber_confirmed, welcome_sent, issue_sent, email_delivered, email_bounced, email_complained, email_clicked, unsubscribed |
| Quiz | quiz_started, question_answered, quiz_completed, email_gate_passed, result_viewed, result_cta_clicked |
| Booking | slot_viewed, booking_created, booking_rescheduled, booking_cancelled, reminder_sent |
| Billing | checkout_started, subscription_activated, subscription_changed, subscription_cancelled, payment_failed |
| Creator | account_created, onboarding_step_completed, page_published, calendar_connected, plan_limit_reached |

## 12. Build order

No dates are set. Each milestone ends with its checks passing.

| Milestone | Contents | Done when |
|---|---|---|
| M0 Foundation | Monorepo, `@saas/config`, environment, translations, Better Auth, database, CI with all quality checks, entitlements from the single plan | `pnpm verify` passes and a creator can sign in |
| M1 Pages | Page builder, blocks, links, public rendering, QR codes, link safety, event logging | A creator publishes a page that meets the speed budget |
| M2 Customization | Themes, scenes, fonts, layouts, block styling, drafts, versions, scheduled publishing, custom CSS and embeds | A creator restyles a page fully and restores an old version |
| M3 Newsletter basics | Messaging service, signup block, double opt-in, welcome email, suppression, bounce handling, unsubscribe | A visitor subscribes, confirms, and unsubscribes correctly |
| M4 Newsletter issues | Editor, templates, broadcasts, scheduling, segments, statistics, import and export | A creator sends an issue to a segment and sees results |
| M5 Quizzes | Builder, versions, results, email gate, tags, analytics | A quiz turns a visitor into a tagged subscriber |
| M6 Booking | Availability, event types, Google Calendar, reminders, reschedule and cancel, concurrency tests | Visitors book without double bookings |
| M7 Billing | Dodo plans, checkout, customer portal, webhooks, entitlements, reconciliation, grace period handling | A creator upgrades, downgrades, and cancels and the account follows |
| M8 Trust and launch | Admin tools, abuse queue, email abuse controls, analytics reports, security review, accessibility checks, load tests, legal pages | Exit criteria below are met |

## 13. Exit criteria for phase one

1. A new creator goes from sign-up to a published, customized page in one sitting.
2. A visitor can take a quiz, subscribe, confirm, and receive a welcome email, with consent recorded.
3. A creator sends a newsletter issue that passes SPF, DKIM, and DMARC, and every unsubscribe takes effect at once.
4. Booking works with and without Google Calendar and produces no double bookings under a concurrency test.
5. Creators subscribe and cancel through Dodo, and access always matches the subscription, including after replayed webhooks.
6. Public pages meet the speed budget on a mid-range phone.
7. The admin can suspend a page, pause sending, and review abuse reports.
8. Security review and accessibility checks pass.
9. Terms, privacy policy, and content policy are published.
10. `pnpm verify` passes with no stubs, mocks, or hard-coded values.

## 14. Risks specific to phase one

| Risk | Effect | Response |
|---|---|---|
| Spam and abuse through newsletters | Poor deliverability for everyone, account suspension at the email provider | New-account limits, double opt-in by default, automatic pausing on complaints, abuse review |
| Email provider approval | Sending blocked until production access is granted | Apply early and complete domain authentication before beta |
| Google OAuth verification for calendar access | An unverified app is limited in how many users can connect and shows a warning screen | Start verification during M5, prepare the privacy policy and a demo video |
| Dodo acceptance policy and eligibility | Billing could be blocked | Check the policy and eligibility now, before building M7 |
| Custom CSS and embeds | Phishing or tracking through creator pages | Scoped CSS, sandboxed frames, link checks, takedown tools |
| Booking time zone and daylight saving bugs | Missed or wrong bookings | Property tests over time zones, clear display of the time zone on every booking message |
| Neon free plan compute cap | A hard outage when the monthly compute hours run out | Nothing polls the database, aggressive edge caching, six-hourly click flushes, and a watch on compute hours with the pay-as-you-go plan as the exit |
| Render free instance sleeps | Every link click and webhook could wait about a minute | A cron Worker pings a no-query health route every 13 minutes, and an always-on instance before beta |
| Cloudflare Workers free request cap | Dynamic profile requests share 100,000 requests a day | Long cache TTL with purge on publish, and static assets cost nothing |
| Page view counting with cached pages | Views cannot be seen by the origin | Choose a counting method before the analytics requirements are final |
| Scope creep toward the store | Delays and payout problems | Section 2.2 is the boundary. Anything on that list waits for phase two or later. |
| No revenue from creators' sales | Income depends on plans alone | Price paid plans on limits and features, and measure upgrade rates in the beta |

## 15. Changes to other documents

| Document | Status |
|---|---|
| `feature.md` | Updated. Phase 1 is now pages, customization, newsletter, quizzes, booking, and creator plan billing. Store, creator payments, GST, and regional pricing moved to phase 3, and programs, WhatsApp, and Instagram to phase 2. |
| `techstack.md` | Rewritten to the final specification and the stack reconciliation decision log: Astro and Vite on Cloudflare Workers, Fastify on Render, Neon Postgres 18, oRPC, Inngest, Brevo, Upstash, one paid plan, and path-based page addresses. |
| `architecture.md` | Rewritten around the final standards: deep-module packages with `exports` maps, TypeScript 7 with type-aware oxlint, executable guardrails, database invariants, and the `@saas/config` package. |
| `prd.md` | Updated. Release plan, requirement phases, sign-in methods, the single plan, and path-based slugs match this document. |
| `opensource.md` | Rewritten to the final specification, with the projects below the 5,000-star line marked as your choices. |
| `design.md` | Removed at your request. See question Q11. |

## 16. Open questions

| ID | Question |
|---|---|
| Q1 | Did you mean "link in bio" when you wrote "LinkedIn bio"? |
| Q2 | When do we add Amazon SES beside Brevo for newsletter volume? |
| Q3 | Do creators send from our domain with their name, or can they connect their own sending domain from day one? |
| Q4 | What are the plan name and price, and is there a trial? |
| Q5 | Is the product launched globally in phase one, or in selected countries first? |
| Q6 | Which languages ship in phase one? |
| Q7 | Does Dodo accept our product and our account holder's country? |
| Q8 | When a subscription ends, do we unpublish pages after a grace period and keep content locked, and for how long do we keep it? |
| Q9 | Is the quiz email gate on by default, or off? |
| Q10 | What is the product name and domain? |
| Q12 | Can a creator build and preview a page before paying, with payment required only to publish? |
| Q13 | How do we count page views with long-lived cached pages and no client script? |
| Q14 | How do we handle translated user-facing text, since the final stack has no translation library? |
| Q11 | The visual design document was removed. Several requirements mention scenes, theme presets, and paper-style surfaces. Do we define these elsewhere, or drop them? |
