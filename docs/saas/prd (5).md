# Product requirements document

Working name: [Product name]

| Field | Value |
|---|---|
| Status | Draft 0.1 |
| Last updated | 9 November 2026 |
| Owner | [Owner] |
| Related documents | `feature.md` (features and roadmap), `phase-one.md` (first release), `techstack.md` (technology), `opensource.md` (open-source picks), `architecture.md` (engineering rules) |

Numbers marked "proposed" are starting points, not commitments. Each needs a baseline from the private beta before it becomes a target.

## 1. Summary

[Product name] is a creator page and storefront, like Linktree, open to any creator, business, or professional anywhere in the world. Creators build a customizable page, sell digital products, courses, memberships, and bookings, and collect subscribers, all from one link.

It differs from Stan Store, Beacons, and Gumroad in what happens after checkout. A creator can turn any product into a program of small actions delivered over WhatsApp, email, or SMS, with check-ins, and see how many buyers finished and where the others stopped. Instagram comments and DMs lead straight into that flow.

The platform is global from day one. Creator selling arrives in phase three, once we can pay creators out, and then India gets local depth, with UPI, INR pricing, GST invoices, and WhatsApp-first delivery. Phase one has no creator sales, and its scope is in `phase-one.md`.

## 2. Problem

### 2.1 What creators face

1. Link pages send people to a page, but the creator then needs separate tools for payments, email, booking, and messaging.
2. All-in-one tools mostly serve US creators. Payments, tax, and messaging in India and many other markets are poorly handled or missing.
3. After a sale, the job ends. Creators who teach habits, skills, or routines never learn whether buyers used what they bought, so refunds, churn, and weak testimonials follow.
4. Instagram is where creators find buyers, but connecting a comment to a sale takes several tools, and creators cannot tell which post earned money.
5. Customization is rigid. Creators who care about brand leave template-based tools.

### 2.2 What buyers face

1. Digital products arrive as files and then get forgotten.
2. Checkout in many tools is card-heavy and shows prices in the wrong currency.
3. There is no single place to find what they bought, or to keep going with a program.

### 2.3 Evidence still to gather

Interviews with creators and buyers should confirm how often buyers fail to use what they buy, how much creators would pay for completion tracking, and how important WhatsApp delivery is outside India. See section 15.

## 3. Vision and positioning

Linktree sends people to a page. Stan Store and Beacons help creators sell from it. Gumroad sells a file. We help the buyer actually do the thing they bought, and we show the creator whether that happened.

Positioning statement. For creators and small businesses who sell knowledge, coaching, or digital goods, [Product name] is the page and storefront that turns a sale into a result. Unlike tools that stop at checkout, we deliver programs over the channels buyers already use and report completion, not only clicks and sales.

We are general-purpose. A musician selling a sample pack can ignore programs entirely. A coach or newsletter writer can build a business on them.

## 4. Goals and non-goals

### 4.1 Goals

1. Match the page and store features that creators expect from Linktree, Stan Store, and Beacons.
2. Make programs, with delivery and check-ins, a feature that any creator can adopt in under 30 minutes (proposed).
3. Support selling and getting paid across countries from the first release, with strong India support.
4. Give creators analytics that answer "what made money" and "who is stuck."
5. Let creators customize their page fully without writing code.
6. Run as a trusted, compliant, production SaaS, not a prototype.

### 4.2 Non-goals for the first year

1. A marketplace for physical goods, with inventory and shipping. Physical products are a later option.
2. A full email marketing suite with advanced design tools. We provide capture, broadcasts, and simple flows.
3. A learning management system with exams, certificates for accreditation, and cohort grading.
4. A social network or content feed inside the product. The creator directory is for discovery only.
5. Custom enterprise features such as single sign-on or on-premise hosting.
6. Native mobile apps. We ship a progressive web app first.

## 5. Users

### 5.1 Creator archetypes

| Archetype | Description | What they sell | What they need most |
|---|---|---|---|
| Newsletter coach | Writes a newsletter about habits, health, money, or skills. Has an audience on Instagram and email. | Programs, coaching calls, guides | Programs with check-ins, WhatsApp delivery, completion data, Instagram DM automation |
| Independent artist or musician | Sells digital goods and tickets to a fan base. | Presets, sample packs, prints, event tickets | Beautiful, customizable page, fast checkout in local currency, tip jar |
| Freelancer or small shop | Offers services or a small catalog. | Bookings, quotes, memberships | Booking, contact forms, invoices, simple email |
| Educator or trainer | Teaches courses or runs cohorts. | Courses, cohort programs, memberships | Course delivery, cohorts, waitlists, testimonials |

### 5.2 Buyer archetypes

| Archetype | Description | Needs |
|---|---|---|
| Motivated starter | Buys because they want a change. | Clear next step, reminders, visible progress |
| Drifter | Buys, then loses momentum. | Gentle nudges, easy restart, no shame |
| Casual buyer | Wants a file or a quick purchase. | Fast, trusted checkout and instant delivery |
| International buyer | Pays from another country. | Local currency, familiar payment methods, tax-correct invoice |

### 5.3 Internal users

| Role | Needs |
|---|---|
| Support agent | Find a user, see orders and messages, issue refunds, suspend pages |
| Trust and safety reviewer | Review abuse reports, block links and pages, record decisions |
| Finance operator | Reconcile payments, handle payouts, disputes, and tax reports |
| Product admin | Adjust plans, fees, flags, and limits without a deploy |

## 6. Key user journeys

### 6.1 Creator from sign-up to first sale

1. The creator signs up with email and password, or with Google.
2. They create a page, choose its slug, and pick a theme.
3. They add a first product, such as a PDF or a 21-day program, and set a price in their currency.
4. They set up payouts and complete verification.
5. They publish the page and copy the link or QR code.
6. A buyer purchases. The creator sees the order and the first analytics.

### 6.2 Buyer purchase and program

1. The buyer opens the page from Instagram and sees the price in their local currency.
2. They check out with their preferred method and agree to receive messages on WhatsApp.
3. They receive a receipt and step 1 within minutes.
4. Each day, at the time they chose, they receive the next step and mark it done.
5. If they miss two steps, they get a gentle reminder and an easy way to catch up.
6. When they finish, they can leave a testimonial and share a progress card.

### 6.3 Instagram comment to sale

1. The creator posts a reel and sets a keyword, such as "GUIDE."
2. A viewer comments the keyword.
3. They receive a private reply with a button that opens a short quiz or the product page.
4. They buy, and the creator sees that the reel produced the sale.

### 6.4 Creator checks how buyers are doing

1. The creator opens the dashboard and sees completion rate for each program.
2. A chart shows the step where most buyers stop.
3. A list shows buyers at risk.
4. The creator sends a nudge in one tap.

## 7. Scope and release plan

Phases match `feature.md`, and phase one is defined in detail in `phase-one.md`. For anything in phase one, the requirements, priorities, and acceptance criteria in `phase-one.md` win over this table, and its IDs differ from the IDs here. We cannot pay creators out yet, so everything that moves buyer money to creators sits in phase three. Each phase ends with exit criteria that must be met before the next one begins.

| Phase | Theme | Main contents | Exit criteria |
|---|---|---|---|
| P1 | Link-in-bio, newsletter, booking, and quizzes | Link-in-bio pages, full customization, newsletter, quizzes, free booking with Google Calendar, creator plan billing through Dodo Payments, accounts, analytics, admin and abuse tools | A creator goes from sign-up to a published page, collects subscribers with consent, sends a newsletter, and takes free bookings. Creators subscribe to paid plans and entitlements follow. All P1 requirements pass acceptance tests. |
| P2 | Programs, WhatsApp, and Instagram | Program builder and delivery engine, WhatsApp and email delivery, check-ins, completion dashboard, Instagram comment-to-DM flows, unified inbox, source-aware pages, public API | Programs run end to end for a pilot group with no missed or duplicate steps. Instagram flows are approved by Meta and running for pilot creators. |
| P3 | Creator commerce | Store, digital products, paid bookings, memberships, tips, global payments, tax, GST invoices, regional pricing, commitment refunds, outcome-based pricing, payouts and the ledger, buyer library | A creator can sell and receive a real payout. Checkout works in India and at least one other market. |
| P4 | Growth and AI | Creator directory, affiliates and referrals, co-created products, AI program drafting, page assistant, SMS and Telegram | Growth loops measured. AI features meet accuracy and cost limits. |

The order of P2 and P3 can swap once a payout method exists.

Rollout stages.

1. Internal alpha, with the team creating real pages and using Dodo's test mode.
2. Private beta with invited creators and close support. Group size to be decided, with 20 to 50 creators proposed.
3. Public beta with sign-up open and the paid plan.
4. General availability after the reliability and support targets in section 9 hold for a sustained period.

## 8. Functional requirements

Priority uses MoSCoW. Must is needed for the phase to ship. Should is expected but can slip within the phase. Could is a stretch for the phase.

Every value described as "configured" or "set by configuration" lives in the config package (`@saas/config`), the environment, or database settings, as described in `architecture.md`. Acceptance criteria never depend on a value written into code.

### 8.1 Accounts and onboarding

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| ACC-01 | Creators sign up and sign in with email and password, or with Google. | Must | P1 | Passwords are hashed by Better Auth. Google sign-in works for new and returning creators. Magic links and passkeys are not part of the launch. |
| ACC-02 | Each page has a unique slug that forms its address, `domain.com/{slug}`. | Must | P1 | Availability shows while typing. Reserved words such as login, pricing, blog, l, and api, set by configuration, are refused, and slugs are validated. |
| ACC-03 | A five-step onboarding guides the creator from sign-in to publishing, with visible progress. | Must | P1 | A creator can leave and resume at the step they left. Progress shows as "Step n of 5." |
| ACC-04 | Creators can turn on two-factor authentication. It becomes required before the first payout once payouts exist in P3. | Should | P1 | Setup works with an authenticator app. Recovery codes are shown once. |
| ACC-05 | Creators complete identity and bank verification before their first payout. | Must | P3 | Status is visible. Payouts stay blocked until verification passes. |
| ACC-06 | Creators and buyers can export their data and delete their accounts. | Must | P1 | Export completes within the configured time. Deletion removes or anonymizes personal data, subject to legal retention rules. |
| ACC-07 | Creators can import links from a Linktree page by URL. | Should | P1 | Links, titles, and order import. Anything unsupported is listed to the creator. |
| ACC-08 | Creators can invite team members with limited roles. | Should | P2 | Roles include owner, editor, and support. An editor cannot see payouts. |

### 8.2 Page builder and customization

Editing never changes the live page. Only Publish does. Publish saves the full state and clears the cached copy of the page. Link clicks are counted through a short link redirect that is never cached.

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| PGE-01 | Each creator has a public page at a unique address, rendered on the server. | Must | P1 | The page meets the performance budget in section 9.1 on a mid-range phone. |
| PGE-02 | Block types include link, product card, email signup, video embed, text, divider, and social icons. In P1 the blocks are link, social icons, text, image, divider, video embed, music embed, newsletter signup, quiz, and booking. The product card arrives with the store in P3. | Must | P1 | Each block validates its input and renders correctly on phone and desktop. |
| PGE-03 | Creators reorder blocks by drag and drop, hide them, pin them, and schedule when they show. | Must | P1 | A scheduled block appears and disappears at the set time in the visitor's time zone. |
| PGE-04 | Creators choose a theme and customize colors, fonts, backgrounds, button styles, and light or dark mode. | Must | P1 | Changes show in a live preview and apply after publishing. |
| PGE-05 | The editor warns when text contrast falls below the accessibility threshold. | Must | P1 | A warning appears for any text and surface pair below 4.5 to 1. |
| PGE-06 | A QR code is available for the page and for each link. | Must | P1 | The QR code downloads as an image and opens the right address. |
| PGE-07 | A small "Made with" badge on pages, removable by plan, if a free tier is added later. | Could | Later | Deferred while there is no free tier. |
| PGE-08 | Every link is checked against a blocklist and a safe-browsing service, and visitors can report a page. | Must | P1 | A flagged link is blocked and the creator is told why. Reports reach the review queue. |
| PGE-09 | Sections, custom CSS, uploaded fonts, drafts, scheduled publishing, and version history. | Should | P1 | A creator can restore any earlier version in one action. Custom CSS cannot affect anything outside the creator's page. |
| PGE-10 | SEO settings and a social preview image. A user can own any number of pages. | Must | P1 | A creator can hide a page from search engines and set its preview image. Each page has its own slug, and the plan does not limit the number of pages for now. |
| PGE-11 | Custom domains with automatic secure certificates. | Could | Later | The final design uses one origin with path-based slugs, so custom domains need a separate design before they are built. |
| PGE-12 | Block-level styling, including spacing, borders, shadow, and animation. | Could | P1 | Style settings apply per block and respect reduced-motion preferences. |
| PGE-13 | Source-aware and visitor-aware page variants. | Should | P2 | Rules such as "if the source is Instagram, show block X first" work, and caching stays effective. |

### 8.3 Store and checkout

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| STO-01 | Creators create digital products with a file, title, description, cover, and price, including free and pay-what-you-want. | Must | P3 | Uploaded files pass a malware scan before the product can be published. |
| STO-02 | Buyers check out inside the page and need only an email or phone number. | Must | P3 | Checkout completes without leaving the page and without creating a password. |
| STO-03 | After payment, products are delivered automatically with expiring download links and a receipt. | Must | P3 | A link expires after the configured time and is tied to the order. A repeated payment event does not deliver twice. |
| STO-04 | Creators add order bumps, one-click upsells, and discount codes with limits. | Must | P3 | Codes can be limited by date, uses, and product. Totals and taxes recalculate correctly. |
| STO-05 | A tip jar lets visitors send a payment with no product. | Must | P3 | The creator sees tips in their balance and orders. |
| STO-06 | Refunds can be issued by the creator within the creator's stated policy, and by an admin. | Must | P3 | The buyer sees the refund status. The ledger records it. |
| STO-07 | Buyers have a library page that lists everything they bought. | Should | P3 | The buyer sign-in method is decided when buyers arrive in P3. Downloads, programs, and bookings appear in one place. |
| STO-08 | Bundles, memberships with gated content, and payment plans. | Should | P3 | A membership renews, fails, retries, and cancels correctly. Payment plans collect each installment. |
| STO-09 | Abandoned checkout recovery by email or WhatsApp where the buyer has agreed. | Should | P3 | Recovery messages follow consent and quiet hours. |
| STO-10 | Community access invites, event and webinar tickets, license keys, and gifting. | Could | P3 | Access is granted and revoked automatically with the purchase. |
| STO-11 | Course video hosting with protected playback. | Could | P3 | Video streams adaptively and cannot be downloaded by a link copy. |

### 8.4 Payments, tax, and payouts

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| PAY-01 | Prices can be set in several currencies. Buyers see their local currency by default. | Must | P3 | The creator chooses automatic conversion or fixed prices per currency. Amounts are stored as whole minor units with a currency code. |
| PAY-02 | Indian buyers can pay with UPI, cards, net banking, and wallets. | Must | P3 | Payments succeed in the processor's live environment and settle in INR. |
| PAY-03 | International buyers can pay with cards, wallet payments, and supported local methods. | Must | P3 | Payment methods shown depend on the buyer's country and the creator's settings. |
| PAY-04 | The payment processor for a sale is chosen from a region table set by configuration. | Must | P3 | Changing the table changes routing with no code change. |
| PAY-05 | Indian sales produce GST-compliant invoices. | Must | P3 | Invoices include required fields, and the creator's GSTIN when registered. |
| PAY-06 | The platform collects and reports VAT, GST, and sales tax where required. | Should | P3 | Tax shows at checkout and on invoices. Reports can be exported. The approach follows the tax decision in section 15. |
| PAY-07 | Creators receive payouts in supported countries and currencies, with fees shown clearly. | Must | P3 | Payout status, amount, fees, and expected date are visible. Minimum thresholds are configured. |
| PAY-08 | A ledger records every money movement and is reconciled with processors daily. | Must | P3 | Differences are flagged to a finance operator within one day. |
| PAY-09 | Webhooks are verified, stored by event ID, and processed once. | Must | P3 | Replaying a webhook produces no duplicate order, delivery, or payout. |
| PAY-10 | Regional pricing adjusts a base price by country. | Should | P3 | The creator can accept, edit, or switch off each country. The original price shows crossed out. |
| PAY-11 | Fraud checks and a chargeback workflow collect evidence and track outcomes. | Must | P3 | A dispute shows its deadline, evidence, and result. |
| PAY-12 | Creators can block sales to chosen countries. | Should | P3 | A blocked buyer sees a clear message before paying. |
| PAY-13 | Creators can offer pay after week one or pay on completion. | Could | P3 | Charges follow the rule and the buyer sees it before agreeing. |

### 8.5 Programs and check-ins

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| PRG-01 | Creators build a program from ordered steps of type read, do, reflect, and check-in, with a schedule rule. | Must | P2 | A creator can create a 21-day program with one step a day and publish it as a product. |
| PRG-02 | A purchase creates an enrollment and schedules the first step. | Must | P2 | Step 1 reaches the buyer within minutes of payment on the chosen channel. |
| PRG-03 | Steps are delivered at the buyer's chosen time in their time zone. | Must | P2 | A buyer in any time zone gets each step at the right local time, including across daylight saving changes. |
| PRG-04 | Buyers mark a step done by replying or tapping a button. Check-in answers are stored. | Must | P2 | Completion updates the streak and the creator's dashboard. |
| PRG-05 | Missed steps trigger a reminder and then a catch-up option. Buyers can pause and resume. | Must | P2 | Reminder timing follows the program settings and quiet hours. |
| PRG-06 | Delivery survives deployments and outages. Each step is delivered at most once. | Must | P2 | After a forced restart during a send window, no step is lost or duplicated. |
| PRG-07 | Buyers see a progress page with their streak and next step. | Must | P2 | Progress matches the creator's data exactly. |
| PRG-08 | Program templates that a creator can copy and edit. | Should | P2 | A copied template is independent of the original. |
| PRG-09 | Voice-note steps delivered over WhatsApp. | Should | P2 | The creator records in the browser and the buyer receives a playable message. |
| PRG-10 | Cohorts with fixed start dates, waitlists, and launch pages. | Should | P2 | Buyers join a cohort and start together. Waitlist members are notified at launch. |
| PRG-11 | Restart offers for buyers who dropped off, and a finish-or-refund guarantee. | Could | P3 | Offers go only to eligible buyers and follow consent rules. |

### 8.6 Commitment features

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| CMT-01 | At checkout, a buyer can write an implementation intention, "When ___ happens, I will ___." | Should | P3 | The text appears in the buyer's program and in the first reminder. |
| CMT-02 | A creator can offer a partial refund for completion. The rule shows before payment. | Should | P3 | The refund triggers automatically when the rule is met. Legal review has approved the wording first. |
| CMT-03 | A buyer can invite a buddy at a discount. | Could | P3 | Both buyers see each other's streak status only if they agree. |

### 8.7 Quiz and adaptive pages

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| QZ-01 | Creators add a quiz block with a short question, where each answer maps to an offer. | Must | P1 | The visitor sees the offer for their answer. Answers are recorded. |
| QZ-02 | The page remembers the answer, and the answer is saved to the contact when they sign up. | Should | P1 | A returning visitor sees their next step. |
| QZ-03 | The quiz runs as a short chat in Instagram DMs. | Could | P2 | The result matches the page quiz for the same answers. |

### 8.8 Messaging

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| MSG-01 | All outbound messages go through one service that checks consent, quiet hours, and channel rules. | Must | P1 | No message can be sent by any other path. |
| MSG-02 | Creators capture emails with a signup block and optional lead magnet. | Must | P1 | The subscriber appears with tags and source. Confirmation follows the configured policy. |
| MSG-03 | Creators send email broadcasts and simple automated flows. In P1 this means broadcasts and a welcome email. Simple automated flows are a P1 candidate that is not yet approved (see `phase-one.md` section 2.3). | Should | P1 | Every marketing email includes unsubscribe, and unsubscribes apply immediately. |
| MSG-04 | WhatsApp opt-in is collected at checkout with clear wording, and stop requests are honored at once. | Must | P2 | The consent record stores wording, time, and source. |
| MSG-05 | WhatsApp templates can be created, submitted, and tracked, with approval status shown. | Must | P2 | The service refuses to send an unapproved template outside the allowed window. |
| MSG-06 | Delivery status is recorded for each message as sent, delivered, read, or failed. In P1, read status needs open tracking, which is optional and off by default. | Must | P1 | Statuses update from provider events and appear in the inbox and analytics. |
| MSG-07 | Email is the fallback for buyers who do not use WhatsApp. | Must | P2 | A buyer without WhatsApp receives the same program by email. |
| MSG-08 | SMS and Telegram channels. | Could | P4 | SMS follows country rules, such as registration requirements in India. |

### 8.9 Instagram automation

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| IGM-01 | Creators connect an Instagram professional account through the official API. | Must | P2 | Connection and disconnection work, and permissions are clearly explained. |
| IGM-02 | A keyword in a comment on a post or reel triggers a private reply. A flow can apply to one post or to all. | Must | P2 | Replies respect Meta's limits and send once per comment. |
| IGM-03 | Story replies, story mentions, DM keywords, and a welcome message can also trigger flows. | Should | P2 | Each trigger can be turned on and off per flow. |
| IGM-04 | Flow actions include sending a link, delivering a free product, collecting an email or WhatsApp number with consent, starting a program, sending a discount code, and tagging the contact. | Must | P2 | Each action records an event. Consent is stored where collected. |
| IGM-05 | Messages outside Instagram's allowed window are not sent, and the creator sees why. | Must | P2 | A blocked message shows a clear status. |
| IGM-06 | The creator can take over a conversation from the inbox. | Should | P2 | Automation pauses for that conversation until the creator hands it back. |
| IGM-07 | Revenue is attributed to the post that started the path. | Should | P2 | The dashboard shows revenue per post and per keyword. |
| IGM-08 | If Instagram access is revoked or limited, flows stop, the creator is told, and the rest of the product keeps working. | Must | P2 | No error spreads to other features. |

### 8.10 Booking

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| BKG-01 | Creators set availability, buffers, daily limits, and time zone. | Must | P1 | Slots shown to buyers follow these rules in the buyer's time zone. |
| BKG-02 | Google Calendar sync checks free and busy times and creates events with meeting links. | Must | P1 | A booked slot appears on the creator's calendar with a link. |
| BKG-03 | Free sessions, paid sessions, and session packages. | Must | P1 free, P3 paid | Payment confirms the booking. Package balances track correctly. |
| BKG-04 | Reminders go out on WhatsApp and email, with reschedule and cancel links. | Must | P1 email, P2 WhatsApp | Reminders update or cancel when the booking changes. |
| BKG-05 | Intake questions before the call and one follow-up action after it. In P1 only the intake questions are included, and the follow-up action waits for P2. | Should | P1 | Answers show to the creator. The follow-up is tracked in the buyer's progress. |
| BKG-06 | Two buyers can never book the same slot. | Must | P1 | A concurrency test with simultaneous bookings produces exactly one winner. |

### 8.11 Contacts and inbox

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| CRM-01 | Each contact has tags, source, consent flags, purchases, and program progress. In P1 a contact has tags, source, consent flags, quiz outcome, and bookings. Purchases arrive in P3 and program progress in P2. | Must | P1 | The profile shows all of this in one view. |
| CRM-02 | Creators import and export subscribers. | Must | P1 | Import validates consent status. Export includes consent and tags. |
| CRM-03 | Segments filter contacts by purchase, progress, tags, and source. In P1 segments use tags, source, signup date, and quiz outcome. | Should | P1 | A segment can feed an email or WhatsApp campaign. |
| CRM-04 | A unified inbox shows Instagram, WhatsApp, email, and check-in messages in one thread per person. | Should | P2 | Replies go out on the channel where the person wrote. |

### 8.12 Analytics

In phase one, click counts are buffered and written to the database every six hours, so reports can lag by up to six hours. Counting page views with cached pages and no client script is an open decision.

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| ANL-01 | Every significant action is logged as an event from the first release. | Must | P1 | The event list in section 11 is recorded with creator, source, and time. |
| ANL-02 | A funnel view shows page view, click, checkout start, and purchase, with drop-off. In P1 the funnel runs from click to signup, quiz completion, and booking. Checkout start and purchase arrive in P3. | Must | P1 | Numbers match raw events within the documented tolerance. |
| ANL-03 | A completion dashboard shows completion rate, drop-off by step, and at-risk buyers, with a one-tap nudge. | Must | P2 | Figures match the underlying check-in data exactly. |
| ANL-04 | Revenue by source and by product, repeat buyers, and lifetime value. | Should | P1 source, P3 revenue | Source is detected from tracking parameters, referrer, and in-app browser signals. |
| ANL-05 | Plain-language insights summarize what changed and what to try. | Could | P4 | Each insight links to the data behind it. |
| ANL-06 | Analytics and subscriber data export as CSV. | Must | P1 | Exports contain the fields shown on screen. |

### 8.13 Growth and social proof

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| GRW-01 | Buyers who finish a program are asked for a testimonial, and approved ones show on the page. | Should | P2 | Creators approve each testimonial before it appears. |
| GRW-02 | Buyers can share a generated progress card, such as "Day 12 of 21." In P1 the quiz result share card is a candidate that is not yet approved. Program progress cards arrive in P2. | Should | P1 quiz, P2 programs | Nothing posts without the buyer's action. The card links to the creator's page. |
| GRW-03 | Affiliate and referral links with tracked sales and payouts. | Could | P4 | Commissions calculate and pay out correctly. |
| GRW-04 | A creator directory where buyers browse programs by goal. | Could | P4 | Creators opt in. Listings follow the content policy. |
| GRW-05 | Co-created products with revenue splits. | Could | P4 | Each creator's share is set per product and paid at sale time. |

### 8.14 AI features

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| AI-01 | A creator imports a newsletter archive and receives a draft program outline. | Could | P4 | The creator edits and approves before anything is published. |
| AI-02 | An assistant on the page answers visitor questions from the creator's approved content. | Could | P4 | Answers cite their source, hand off when unsure, and refuse medical, legal, and financial advice. |
| AI-03 | Usage limits per account control cost. | Must, when any AI feature ships | P4 | Limits are configured and visible to creators. |

### 8.15 Admin, trust, and safety

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| ADM-01 | Admin tools to search a user, view orders and messages, issue refunds, and suspend a page. In P1 the tools cover pages, subscribers, suspending a page, and pausing sending. Orders and buyer refunds arrive in P3. | Must | P1 | Each action is written to an audit log with who, what, and when. |
| ADM-02 | A review queue for abuse reports with outcomes recorded. | Must | P1 | Reports show status and resolution time. |
| ADM-03 | A content policy covers prohibited content and health claims, and is shown at sign-up. | Must | P1 | Creators accept it. Programs about health carry the guidance. |
| ADM-04 | Plans, fees, limits, and feature flags are set in configuration, with per-creator overrides by admins. Fees arrive in P3. | Must | P1 | An override takes effect without a deploy and is audited. |
| ADM-05 | Creators and admins can see service status and message failures. | Should | P1 | Failed messages and webhooks are visible with reasons. |

### 8.16 Localization and configuration

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| LOC-01 | All user-facing text comes from message files, not from components, and the product name comes from configuration. | Must | P1 | Changing the product name in `packages/config/lib/site.ts` updates the interface, emails, invoices, and metadata with no code change. |
| LOC-02 | Numbers, currencies, dates, and plurals follow the visitor's locale. | Must | P1 | Formatting uses the locale's rules, never manual formatting. |
| LOC-03 | Adding a language needs only configuration and translations. | Should | P1 | A new locale works after translation, with no code change. Depends on the translation approach, which is still open. |
| LOC-04 | The first release ships at least the default language. A second language, such as Hindi, is proposed for launch. | Should | P1 | Every key exists in each shipped language, or has a configured fallback. |
| LOC-05 | Right-to-left layouts. | Should | P2 | Pages and the dashboard mirror correctly in a right-to-left locale. |

### 8.17 Platform

| ID | Requirement | Priority | Phase | Acceptance criteria |
|---|---|---|---|---|
| PLT-01 | A public REST API and webhooks with API keys and scopes. | Should | P2 | Keys are hashed, scoped, and revocable. Webhooks sign their payloads. |
| PLT-02 | An installable web app for creators. | Should | P1 | The dashboard can be added to a phone home screen and works well at phone width. |
| PLT-03 | Zapier and similar integrations. | Could | P4 | Key events are available as triggers. |

## 9. Non-functional requirements

### 9.1 Performance

| Requirement | Target |
|---|---|
| Public page loading on a mid-range Android phone over a mobile connection | Largest contentful paint within 2.5 seconds for 75% of visits (proposed) |
| JavaScript shipped on a public page | Within a budget set in configuration and checked in CI |
| Checkout page ready to take payment | Within the same budget as public pages |
| Creator dashboard interactions | Responds within 200 ms for common actions (proposed) |
| Program step delivery | Within 2 minutes of the scheduled time (proposed) |

### 9.2 Reliability and scale

| Requirement | Target |
|---|---|
| Availability of public pages and checkout | 99.9% monthly (proposed) |
| Data loss on failure | No more than 5 minutes of data, using point-in-time recovery (proposed) |
| Recovery time after a major incident | Within 1 hour (proposed) |
| Traffic spikes from a viral post | Public pages served from the edge cache. Checkout and messaging scale without losing orders or messages. |
| Retries | Webhooks, payments, and message sends are idempotent and retried safely. |

### 9.3 Security

- Encryption in transit and at rest, with sensitive fields such as bank details and check-in answers encrypted separately.
- Two-factor authentication for creators and re-authentication for payout changes.
- Rate limiting and bot protection on sign-up, checkout, and forms.
- Secrets in a managed vault, never in the repository.
- Regular dependency scanning, secret scanning, and an external security review before public launch.
- Audit logs for admin actions, payout changes, and access to personal data.
- Custom CSS and embeds run in contained scopes so they cannot reach other pages or the dashboard.

### 9.4 Privacy and compliance

- Data protection laws, including India's Digital Personal Data Protection Act and the GDPR where buyers are in Europe.
- Consent records for every messaging channel, with wording, time, and source.
- Data retention and deletion periods set by configuration and applied automatically.
- Tax rules for digital goods in the countries we sell to, following the decision in section 15.
- Payment rules, including strong customer authentication where required.
- Platform rules from Meta for WhatsApp and Instagram, and from payment processors.
- Consumer protection rules for refunds, including the completion refund feature.
- Health and wellness content guidance, so programs do not make medical promises.

### 9.5 Accessibility

- Meet WCAG 2.2 level AA on the product's own screens.
- Keyboard use for every action, visible focus, labels on every input, and text alternatives for icons and progress indicators.
- Respect reduced-motion and zoom settings, and support right-to-left layouts.
- Warn creators when their page design fails contrast checks.

### 9.6 Compatibility

- Latest two versions of major browsers, plus the in-app browsers of Instagram, TikTok, and YouTube.
- Low-end Android phones and slow connections as design targets.
- Installable as a web app on phones.

### 9.7 Observability and operations

- Structured logs with request ids, tracing across web and worker, and alerts on failed webhooks, stuck workflows, message failure rates, and payout errors.
- A status page and a health endpoint that reports which capabilities are on or off.
- Runbooks for incidents, payout failures, and message provider outages.

### 9.8 Maintainability

The engineering rules in `architecture.md` apply. In particular, product identity and defaults change in one configuration file, no production code contains stubs, mocks, or placeholder data, and one command runs every quality check.

## 10. Business model

### 10.1 Revenue options

| Stream | Description |
|---|---|
| Subscription plan | One paid plan in several currencies, with no free tier for now |
| Platform fee on sales | A percentage on creator sales, which can fall or disappear on higher plans |
| Usage pass-through | Message costs, especially WhatsApp and SMS, billed by use or bundled into plans |
| Add-ons | AI usage, extra team seats, advanced analytics |

### 10.2 Principles

1. There is one paid plan and no free tier for now. The plan must feel worth paying for before a creator publishes, and whether to offer a trial is an open decision.
2. Competitors set the anchors. Stan Store charges a flat monthly fee with no free plan. Beacons has a free plan and takes a percentage on lower plans. Check current pricing before final decisions.
3. Plans, prices, fees, and limits live in configuration, with per-creator overrides, so pricing changes need no deploy.
4. Prices exist in several currencies, and fees may differ by region because processor costs differ.
5. In phase one, income comes from creator plans only, billed through Dodo Payments. Platform fees on creator sales start in phase three.

The pricing model is an open decision, listed in section 15.

## 11. Metrics and instrumentation

### 11.1 Success metrics

| Area | Metric | Definition | Target |
|---|---|---|---|
| Business | Gross sales volume | Total value of creator sales per month | Set after beta baseline |
| Business | Platform revenue | Subscriptions plus fees per month | Set after beta baseline |
| Creator activation | Time to publish | Time from sign-up to a published page | Under 24 hours for most creators (proposed) |
| Creator activation | Time to first sale | Time from sign-up to first paid order | Set after beta baseline |
| Creator health | Weekly active creators | Creators who log in or receive an order in a week | Set after beta baseline |
| Creator health | Sign-up to paid | Share of sign-ups who subscribe | Set after beta baseline |
| Product difference | Program completion rate | Buyers who finish at least the configured share of steps | The main product metric. Target set after pilot |
| Buyer | Checkout conversion | Orders divided by checkout starts | Set after beta baseline |
| Buyer | Refund rate | Refunded orders divided by orders | Guardrail, set after beta baseline |
| Platform health | Page speed | Share of visits meeting the performance target | 75% or more (proposed) |
| Platform health | Message delivery | Messages delivered divided by messages sent, by channel | Set per channel after beta |
| Platform health | Webhook failures | Failed events after retries | Near zero, alert on any |
| Support | Tickets per 1,000 orders | Support load as the product grows | Set after beta baseline |

### 11.2 Events to record

Every event carries a creator, an actor where known, a source, a time, and properties.

| Group | Events |
|---|---|
| Page | page_viewed, link_clicked, block_viewed, quiz_answered |
| Store | checkout_started, payment_attempted, order_paid, order_refunded, discount_applied, upsell_accepted |
| Contacts | email_captured, whatsapp_opted_in, contact_tagged, unsubscribed |
| Programs | enrollment_created, step_sent, step_opened, step_completed, step_missed, checkin_submitted, program_completed, program_paused |
| Messaging | message_queued, message_sent, message_delivered, message_read, message_failed, reply_received |
| Instagram | comment_trigger_matched, dm_sent, dm_blocked_by_window, flow_completed |
| Booking | slot_viewed, booking_created, booking_rescheduled, booking_cancelled, booking_attended, booking_no_show |
| Creator | account_created, onboarding_step_completed, page_published, payout_requested, payout_paid |

## 12. Dependencies and constraints

| Dependency | Effect | Action |
|---|---|---|
| Dodo Payments for creator plans | Billing is blocked if the product or account holder is not accepted | Check its acceptance policy and eligible countries before building billing |
| Email provider approval (Brevo, then Amazon SES) | Newsletter sending is limited until approved and domain authentication passes | Apply and set up SPF, DKIM, and DMARC early in P1 |
| Google OAuth verification for calendar access | An unverified app has user limits and a warning screen | Start verification during P1 |
| Payment processors and payouts | Decide where creators can sign up and get paid, from P3 | Choose a payout-capable provider and confirm country coverage and payout currencies |
| WhatsApp business verification and template approval | Blocks WhatsApp delivery until approved | Start verification during P1, ready for P2 |
| Meta app review for Instagram messaging | Blocks Instagram automation until approved | Apply during P1, ready for P2 |
| SMS registration in India | Blocks commercial SMS | Register before enabling SMS |
| Tax approach for creator sales | Changes checkout, invoicing, and legal duties | Decide before P3 |
| Legal review | Needed for terms, privacy policy, creator agreement, and completion refunds | Begin during P1 |
| Hosting regions and always-on API hosting | Affect speed and data residency, and free instances sleep when idle | Choose regions that serve main audiences, and use an always-on API instance before beta |

## 13. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Meta changes Instagram or WhatsApp rules or limits | Core flows stop working | Use official APIs only, build flows so the rest of the product works without them, watch policy changes |
| WhatsApp message costs and template limits | Program economics worsen | Track costs per program, bundle messages into plans, default to email where it makes sense |
| Completion refunds treated as a bet or deposit | Legal exposure | Frame as a partial refund of the buyer's own money, get legal advice before launch |
| International tax complexity | Compliance risk and heavy workload | Decide on merchant of record early, use a tax service for rates |
| Fraud and chargebacks on global checkout | Financial loss | Fraud checks, clear refund policies, evidence collection, reserve policy for new creators |
| Phishing and spam pages | Brand and safety damage | Link checks, report button, review queue, rapid takedown |
| Health claims in programs | Harm and liability | Content policy, creator guidance, review of flagged programs |
| Scope too large | Late or weak first release | Strict phase exit criteria, ship P1 to real creators early |
| Weak differentiation if programs do not matter to buyers | Product looks like a clone | Test programs in the private beta, measure completion and creator results |
| Reliability of scheduled delivery | Missed steps break trust | Durable workflows, idempotent sends, alerts on stuck jobs, delivery tests with forced restarts |
| Dependence on one provider per function | Outage or price change | Providers sit behind our own interfaces, with the option to switch |
| Regional pricing abused through VPNs | Lost revenue | Accept some loss, check card country where the processor allows |

## 14. Assumptions

1. Creators will adopt programs if setup takes under 30 minutes and a template is available.
2. Buyers in our target markets accept WhatsApp messages from a creator when they opt in clearly.
3. Instagram remains a major source of buyers for creators.
4. Payment processors cover enough countries at launch to make global selling real.
5. A single paid plan is attractive enough to drive sign-ups without a free tier.

Each assumption should be tested in the private beta.

## 15. Open questions and decisions

| ID | Question | Needed by |
|---|---|---|
| Q1 | What is the product name and domain? | Before P1 design assets |
| Q2 | What is the pricing model and fee structure? | Before public beta |
| Q3 | Do we act as merchant of record for tax, or leave tax to creators? | Before P2 |
| Q4 | Which countries are supported for creator sign-up and payouts at launch? | Before P1 launch |
| Q5 | Is WhatsApp the default channel for programs, or an option beside email? | Before P2 |
| Q6 | Which second language, if any, ships with the first release? | Before P2 |
| Q7 | Is there a legal entity structure that supports international payouts? | Before P1 launch |
| Q8 | What is the stricter or looser policy on test doubles? See `architecture.md` section 11. | Before P1 build |
| Q9 | Who are the first 20 to 50 private beta creators, and how do we recruit them? | Before private beta |
| Q10 | Do creators need a way to move off the platform, such as exporting products and subscribers? | Before public beta |
| Q11 | What are the plan's name and price, and is there a trial? | Before public beta |
| Q12 | How do we count page views with cached pages and no client script? | Before P1 analytics is final |
| Q13 | How do we handle translated user-facing text, since the final stack has no translation library? | Before a second language ships |
| Q14 | Do creators get custom domains, and how, given path-based page addresses? | Before P1 scope is frozen |

## 16. Out of scope for now

- Physical product inventory and shipping.
- Single sign-on, on-premise hosting, and other enterprise features.
- Native mobile apps.
- Advanced email design tools.
- Exams and accredited certificates.
- Creator-to-creator chat or a social feed.

## 17. Glossary

| Term | Meaning |
|---|---|
| Block | A piece of a creator page, such as a link, a product card, or a quiz |
| Scene | The background gradient of a page, chosen by local time or by the creator |
| Program | A product delivered as ordered steps over time, with check-ins |
| Step | One item in a program, such as a task, a reading, or a reflection |
| Enrollment | One buyer's participation in one program |
| Check-in | A short buyer reply to a step, such as done or a score |
| Streak | Consecutive days with completed steps |
| Completion rate | The share of enrolled buyers who finish at least the configured share of steps |
| Comment-to-DM | An Instagram flow where a comment keyword triggers a private reply |
| Private reply | Instagram's message sent in response to a comment |
| Merchant of record | The seller legally responsible for collecting and paying tax on a sale |
| Ledger | The record of every money movement on the platform |
| Outbox | A table that holds events written with a change, so they are sent reliably afterward |
| Capability | A feature that is available because it is enabled and configured |
