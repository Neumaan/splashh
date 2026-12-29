# Platform feature document

Working name: [Product name]

A creator platform that starts as a link-in-bio page with a newsletter, booking, and quizzes, and grows into a storefront and a delivery engine built for behavior change. This document lists what Stan Store and Beacons already offer, then what we add on top, and says which phase each feature belongs to. Phase one is defined in detail in `phase-one.md`.

## 1. Positioning

Linktree sends people to a page. Stan Store and Beacons help creators sell from that page. Gumroad sells a file. In all of them, the job ends at checkout.

Our product is a general-purpose creator page and storefront, like Linktree. It is open to any creator, business, or professional anywhere in the world. Musicians, coaches, artists, educators, writers, freelancers, and small shops can all use it. We do not target a single niche.

The difference is what happens after the click. Any creator can turn a signup or, later, a purchase into a program of small actions delivered over WhatsApp, email, or SMS, with check-ins, and then see who finished and who got stuck. The program engine is optional. A musician selling a sample pack never touches it. A coach or newsletter writer can build a business on it. For creators who use it, our main metric is completion, not only clicks and sales.

The platform is global from day one. Phase one has no selling by creators, because we cannot pay creators out yet. When creator selling arrives in phase three, creators can charge in many currencies, and India gets local payment methods and tax invoices on top.

## 2. How to read this document

Each feature has a status and a phase.

| Status | Meaning |
|---|---|
| Parity | Stan Store, Beacons, or Linktree already has it, or creators expect it. We need it to be taken seriously. |
| Better | Competitors have a version, and we do it better for our audience. |
| New | Neither competitor offers it. |

| Phase | Scope |
|---|---|
| P1 | Link-in-bio pages, full customization, newsletter, quizzes, free booking, and creator plan billing through Dodo Payments. See `phase-one.md`, which wins for anything in phase one. |
| P2 | Programs, WhatsApp delivery, Instagram auto-DMs, unified inbox, completion dashboard, source-aware pages, public API. |
| P3 | Creator commerce, which needs a payout method. Store, paid bookings, memberships, tips, global payments, tax, regional pricing, commitment refunds, and payouts. |
| P4 | Growth loops, AI tools, and integrations. |

Phase one changed from the first version of this document. We cannot pay creators out yet, so everything that moves money to creators moved to phase three. The order of phases two and three can swap once a payout method exists. Where a P1 label refers to an extra candidate listed in `phase-one.md` section 2.3, such as starter templates, waitlist pages, testimonials, tracked campaign links, quiz share cards, or creator referral credits, it is proposed and not yet approved.

Competitor details come from public pricing pages, help centers, and review sites, checked in November 2026. Competitors change plans often and sources disagree on some details. Items marked "Verify" could not be confirmed and need a check against the live product before we use them in marketing.

## 3. What Stan Store and Beacons already provide

### 3.1 Stan Store

Stan Store is a paid-only link-in-bio storefront for creators, coaches, and digital sellers.

- Two plans. Creator is listed at $29 per month ($300 per year). Creator Pro is listed at $99 per month ($948 per year). There is a 14-day trial and no free plan.
- No transaction fee from Stan. Stripe or PayPal processing fees still apply, along with a 1% currency conversion fee and a small cash-out fee on US accounts.
- Storefront with digital products, courses, coaching calls and bookings, subscriptions, and basic lead capture on the Creator plan.
- Email broadcasts, email flows, upsells, discount codes, and pixel tracking for Meta, Google, Pinterest, and TikTok. Several reviewers report these sit behind the Creator Pro plan.
- Mobile-first, template-style pages with limited design freedom.
- Stanley, an AI content coach, sold as a separate subscription.
- Weak spots reported by reviewers. No blogging or SEO tools, limited design customization, and most growth features locked to the higher plan.

### 3.2 Beacons

Beacons is a link-in-bio platform with a store, media kit, and AI tools, aimed at full-time content creators.

- A permanent free plan with unlimited links, basic email capture, a tip jar, and visible Beacons branding.
- Four plans in total. Listed prices run from roughly $10 to $90 per month depending on the plan and the source, and plan names differ between sources. Check the live pricing page.
- A 9% seller fee on the free plan and the lowest paid plan. Higher plans lower or remove it.
- Digital store with payment plans and buy-now-pay-later options through providers such as Klarna, Affirm, and Afterpay, depending on region and product price.
- Auto-generated media kit for brand deals, and an AI brand-pitch tool on a paid plan.
- Courses with video hosting, requests for custom paid work, and a shoppable TikTok feed.
- Smart Reply auto-DMs for Instagram.
- Custom domain on a paid plan.
- Weak spots reported by reviewers. The 9% fee on cheap plans, and AI features locked behind paid tiers.

### 3.3 Side-by-side comparison

| Feature | Stan Store | Beacons | Our platform | Status | Phase |
|---|---|---|---|---|---|
| Link-in-bio page with unlimited links | Yes | Yes | Yes | Parity | P1 |
| Themes and layout customization | Limited | Yes | Yes, with niche templates | Better | P1 |
| Free plan | No, 14-day trial | Yes | No, one paid plan for now | Different | P1 |
| Custom domain | Verify | Paid plan | Later, needs a separate design | Parity | Later |
| Digital product sales | Yes | Yes | Yes | Parity | P3 |
| Courses | Yes | Yes, with video hosting | Yes, as programs | Better | P2 |
| Memberships and subscriptions | Yes | Verify | Yes | Parity | P3 |
| Paid coaching calls and bookings | Yes | Requests for custom work | Yes, built-in calendar | Better | P1 free, P3 paid |
| Order bumps and upsells | Pro plan | Verify | Yes | Parity | P3 |
| Discount codes | Pro plan | Verify | Yes | Parity | P3 |
| Tip jar | Verify | Yes | Yes | Parity | P3 |
| Payment plans and EMI | Verify | Yes, via BNPL providers | Yes, via the chosen provider | Better | P3 |
| UPI, INR pricing, GST invoices | No | No | Yes | New | P3 |
| Multi-currency prices and checkout | Verify | Verify | Yes | Better | P3 |
| Tax collection and tax invoices (VAT, GST, sales tax) | Verify | Verify | Yes | Better | P3 |
| Link scheduling and pinning | Verify | Verify | Yes | Parity | P1 |
| QR code for page and links | Verify | Verify | Yes | Parity | P1 |
| Embeds for video, music, and social posts | Verify | Verify | Yes | Parity | P1 |
| Contact form and request block | Verify | Requests | Yes | Parity | P1 |
| SEO and social preview settings | Verify | Verify | Yes | Parity | P1 |
| Multiple pages per account | Verify | Verify | Yes | Parity | P1 |
| Buyer account with purchase library | Verify | Verify | Yes | Better | P3 |
| Email capture | Yes | Yes | Yes | Parity | P1 |
| Newsletter with double opt-in, segments, and one-click unsubscribe | Pro plan | Yes | Yes | Parity | P1 |
| Built-in booking with calendar sync, free sessions | Yes | Requests | Yes | Parity | P1 |
| Quizzes with outcome results and email capture | Verify | Verify | Yes | Better | P1 |
| Email broadcasts and flows | Pro plan | Yes | Yes | Parity | P1 for broadcasts, flows pending approval |
| Pixel tracking | Pro plan | Verify | Yes | Parity | P2 |
| WhatsApp delivery and reminders | No | No | Yes | New | P2 |
| Instagram auto-DMs and comment-to-DM | Verify | Yes, Smart Reply | Yes, tied to programs, quizzes, and checkout | Better | P2 |
| Full page customization (layouts, fonts, CSS, branding removal) | Limited | Yes, more options | Yes, down to each block | Better | P1 |
| Regional pricing by country | Verify | Verify | Yes | New | P3 |
| Source-aware page (changes by traffic source and country) | No | No | Yes | New | P2 |
| Revenue attribution per Instagram post or reel | No | No | Yes | New | P3 |
| Unified inbox for DMs, WhatsApp, and email | No | No | Yes | New | P2 |
| Shareable progress cards for stories | No | No | Yes | New | P1 for quiz results, P2 for programs |
| Gifting and group purchases | Verify | Verify | Yes | Parity | P3 |
| Co-created products with automatic revenue splits | No | No | Yes | New | P4 |
| Ask-my-page AI assistant for visitors | No | No | Yes | New | P4 |
| Media kit for brand deals | Verify | Yes | Yes | Parity | P2 |
| AI tools | Stanley, billed separately | AI credits, brand pitch | Archive-to-program, plain-language insights | Better | P4 |
| Programs with drip actions and check-ins | No | No | Yes | New | P2 |
| Adaptive page and quiz funnel | No | No | Yes | New | P1 for quizzes, P2 for adaptive pages |
| Commitment refunds | No | No | Yes | New | P3 |
| Completion dashboard | No | No | Yes | New | P2 |
| Outcome-based pricing | No | No | Yes | New | P3 |
| Creator discovery directory | No | No | Yes | New | P4 |

## 4. Core features we need for parity

These are table stakes. Creators will not switch to us without them.

### 4.1 Page builder

- Public page at `domain.com/{slug}`, rendered server-side so it loads fast on a phone browser inside Instagram or TikTok.
- Profile with avatar, bio, and social icons.
- Link blocks with drag-and-drop reordering and a visibility toggle.
- Block types. Standard link, social icons, text, image, divider, video and music embeds, newsletter signup, quiz, and booking. Product cards arrive with the store in P3.
- Themes with color, font, and button style controls.
- Click and view tracking from the first day.
- A "Powered by" badge, only if a free tier is added later.
- Deeper customization is described in section 5.15.

### 4.2 Store

Phase 3. Every item here needs payouts to creators, which we cannot do yet.

- Digital products with file upload and automatic delivery after payment.
- Expiring download links and email receipts.
- Pay-what-you-want pricing and free products used as lead magnets.
- Order bumps at checkout and one-click upsells after purchase.
- Discount codes, with limits by date, usage count, and product.
- Checkout inside the page, with no redirect to a separate site.
- Tip jar.

### 4.3 Email capture and marketing

- Signup block on the page with a lead magnet option.
- Subscriber list with tags and source tracking.
- Broadcast emails and simple automated flows, such as a welcome sequence. Abandoned-cart reminders arrive with the store in P3.
- Import and export of subscribers, so creators with an existing newsletter can bring their list.

### 4.4 Account and creator tools

- Sign up with email and password or Google. Each page claims its own slug. Payout setup arrives with the store in P3.
- One paid plan, with no free tier for now, billed through Dodo Payments.
- Mobile-friendly creator dashboard, since many creators manage everything from a phone.

### 4.5 More page features creators expect

Linktree and similar tools offer these, and a general-purpose product needs them.

- Link scheduling. A link appears and disappears on dates the creator sets, which suits launches and sales.
- Pinned and highlighted links, with an optional animation to draw attention.
- Collapsible link groups, so a long list stays tidy.
- Embeds for YouTube, Spotify, Apple Music, SoundCloud, and social posts.
- Click-to-chat and click-to-call links for WhatsApp, phone, and email.
- Contact form and a "request a quote" block, for freelancers and service businesses.
- Save-contact button that downloads a contact card.
- QR code for the page and for each link, downloadable as an image, for print and events.
- Link shortener and a UTM builder for campaign tracking.
- Password-protected links and age-gated or sensitive-content links.
- SEO and sharing settings. Page title, description, preview image, and an option to hide the page from search engines.
- Multiple pages per account, such as one per campaign or brand.
- Backgrounds with color, gradient, image, or video, custom fonts, and a dark mode.
- Link-level analytics. Clicks, unique visitors, device, country, and referrer.
- Import from Linktree and similar tools, so a creator can bring their links in one step.
- Accessibility checks, such as color contrast warnings and alt text prompts.
- A/B testing of link titles and order, later.
- CSV export of analytics and subscriber data.

Status: Parity. Phase: P1 for the basics, contact forms, SEO settings, multiple pages, and import. P4 for A/B testing.

### 4.6 Global selling

- Prices in many currencies. The buyer sees their local currency. The creator chooses between automatic conversion and fixed prices per currency.
- Payment methods by region. Cards, Apple Pay, Google Pay, PayPal, UPI, and local methods such as bank debits or wallets where the processor supports them. The creator can turn methods on or off.
- Tax handling. Collect and report VAT, GST, and US sales tax where required, and print tax-compliant invoices. See section 8 for the merchant of record decision.
- Country controls. A creator can block sales to chosen countries.
- Payouts through the payout-capable provider chosen for phase three, such as Stripe Connect or Razorpay's marketplace product. Show payout status and fees clearly.
- Fraud and chargeback handling, with evidence collection for disputes.
- Receipts and emails in the buyer's language, and a page language setting for creators.
- Right-to-left text support, for Arabic, Hebrew, and similar languages.

Status: Better. Phase: P3, because it depends on paying creators out. Translated pages and right-to-left layouts are P1 if a second language ships, otherwise P2.

### 4.7 Other things creators can sell

Beyond files and programs, general-purpose creators will ask for these.

- Memberships with gated content and recurring billing.
- Community access, such as an invite to a WhatsApp community, Telegram group, or Discord server, granted automatically after purchase.
- Tickets for webinars and live events, with reminders and replay links.
- Bundles of several products at one price.
- License keys for software or presets.
- Paid posts and paid newsletter issues.
- Physical products and print-on-demand, later.
- Donations and fundraising goals.

Status: Parity. Phase: P3, because almost every item needs payouts to creators. Free community invites and free event registration can come earlier.

### 4.8 Buyer experience

Buyers matter as much as creators, because they decide whether checkout feels safe.

- Passwordless sign-in for buyers, such as an email link, decided when buyers arrive in phase three.
- A library page listing everything the buyer has purchased, including downloads, programs, and bookings.
- Receipts, invoices, and refund requests in one place.
- Fast checkout with saved details and wallet payments.
- A clear refund policy shown on each product page, set by the creator.
- Buyer support form that reaches the creator, with a fallback to our team.

Status: Better. Phase: P3, when buyers can purchase.

### 4.9 Platform and trust

- Two-factor authentication for creators.
- Identity and bank verification before the first payout.
- Abuse reporting, a blocklist, and a content policy.
- Public API and webhooks, plus Zapier support.
- Installable mobile web app for creators, with a native app later.
- Admin tools for support. Search a user, view their orders, issue a refund, and suspend a page.
- Data export and account deletion for creators and buyers.

Status: Parity. Phase: P1 for 2FA, abuse tools, admin tools, and data export. P2 for the public API and webhooks. P3 for identity and bank verification, which arrive with payouts.

### 4.10 Phase one feature set

Phase one is the first release. It contains no flow of money to creators. The full requirements, acceptance criteria, and build order are in `phase-one.md`.

- Link-in-bio pages with blocks, links, social icons, short link codes with click tracking, link previews, QR codes, link scheduling, SEO settings, link safety, and analytics.
- Full page customization with themes, scenes, fonts, layouts, per-block styling, custom CSS, drafts, scheduled publishing, and version history. Editing never changes the live page, and only Publish does.
- A newsletter with signup forms, double opt-in, a welcome email, broadcasts, segments, one-click unsubscribe, bounce handling, and sending limits that protect deliverability.
- Quizzes with questions, outcomes, result pages, an optional email gate, subscriber tags, and analytics.
- Booking with availability rules, event types, Google Calendar sync, Meet links, email reminders, and reschedule and cancel links, for free sessions only.
- One paid plan billed through Dodo Payments, with no free tier for now, and entitlements that follow the subscription.
- Accounts with email and password or Google sign-in, onboarding, data export, and deletion.
- Admin tools, abuse reports, link checks, and an audit log.
- Event logging and analytics for pages, links, signups, quizzes, and bookings.

The first loop works like this. A visitor takes a quiz, enters an email to see the result, and is subscribed and tagged by outcome. The welcome email links to the creator's booking page.

Status: Parity and Better. Phase: P1.

## 5. Features that set us apart

### 5.1 Global payments with local methods

Stan Store is built around Stripe and US creators, and Beacons charges a high fee on lower plans. We support creators and buyers worldwide, and add local depth for India.

- International checkout through a payout-capable provider, for example Stripe Connect, with cards, Apple Pay, Google Pay, and local methods where available. PayPal as an extra option.
- Checkout with UPI, cards, net banking, and wallets for Indian buyers, for example through Razorpay, with prices in INR.
- Prices in many currencies, with the buyer's local currency shown by default.
- GST-compliant invoices for Indian creators, including GSTIN fields for registered sellers. VAT and sales tax invoices for other regions.
- Payouts in INR to an Indian bank account, and payouts in local currency in other supported countries.
- EMI and payment plans for higher-priced programs.
- Fee structure to decide before launch. One option is 0% platform fee on a creator's first earnings, then a low percentage, so the risk of trying us is small.

Build note. Check which processor supports which creator countries and payout currencies before promising a country list.

Status: New for India, parity for international. Phase: P3, once we have a way to pay creators out. Creator plan billing in P1 uses Dodo Payments and is a separate system.

### 5.2 Programs instead of files

This is the core difference. A product can be a program, not only a download.

How it works.

1. The creator builds a program as a series of steps. Each step has a message, an optional resource, and an action the buyer should take.
2. The creator sets a schedule, such as one step per day for 21 days or one step per week for 6 weeks.
3. After purchase, the buyer receives each step on WhatsApp, email, or both.
4. The buyer replies "done" or taps a button to mark a step complete. Some steps ask a short question, such as "How did it go, 1 to 5?"
5. Missed steps trigger a gentle reminder, then a catch-up option.

Details.

- Step types. Read, do, reflect, and check-in.
- Pause and resume, for buyers who travel or get sick.
- Time zone aware delivery, with a buyer-chosen send time.
- Reusable program templates for common habits, which creators can copy and edit.
- Programs can include a live call or a downloadable file, so creators can mix formats.
- Buyer view. A simple page showing progress, the current streak, and the next step.

Status: New. Phase: P2 for programs delivered to subscribers and to free signups. Selling a program for money is P3.

### 5.3 WhatsApp-first delivery

WhatsApp is the main messaging app in India, Brazil, Indonesia, and many other markets. Delivery, receipts, reminders, and check-ins should all work there, with email as the default for buyers who prefer it.

- Order confirmation and receipt on WhatsApp.
- Program steps and reminders on WhatsApp.
- Booking reminders to reduce no-shows.
- Two-way replies, so a buyer can answer a check-in by message.
- Opt-in captured at checkout, with an easy way to stop messages.
- Email as the default channel for buyers who do not use WhatsApp.
- SMS, web push, and Telegram as later channels.

Build note. This needs the WhatsApp Business Platform. Message templates must be approved in advance, and marketing messages cost money per conversation. See section 9.

Status: New. Phase: P2.

### 5.4 Adaptive page and quiz funnel

A normal link page shows every visitor the same list. Ours can ask one question and reshape itself.

- Creator adds a short quiz block, for example "Where are you with this habit?" with three or four answers.
- Each answer maps to a different offer, such as a free guide for beginners, a starter program for people ready to begin, and a coaching call for people who keep falling off.
- The page remembers the answer and shows returning visitors their next step instead of the same menu.
- Quiz answers are saved against the visitor's email if they sign up, so the creator can segment their list.

Status: New. Phase: P1 for quizzes, results, the email gate, and tags. P2 for adaptive pages that reshape themselves for each visitor.

### 5.5 Commitment devices at checkout

People finish what they have committed to. We build that into the sale.

- Implementation intention field at checkout. The buyer completes the sentence "When ___ happens, I will ___."
- Optional completion refund. The creator sets a rule, such as "finish 18 of 21 steps and get 30% back." The buyer sees the rule before paying.
- Optional accountability buddy. The buyer can invite a friend who gets the same program at a discount and both get reminders about each other's progress.
- Streak counter and milestone messages inside the program.

Build note. Completion refunds touch payments and consumer protection rules. The refund must be a clearly stated partial refund of the buyer's own money, not a prize. Get legal advice before launch. See section 9.

Status: New. Phase: P3, because refunds need payments.

### 5.6 Completion dashboard for creators

Competitor dashboards report clicks and sales. Ours reports whether buyers got results.

- Completion rate per program.
- Drop-off chart showing the step where most people stop.
- List of at-risk buyers, such as those who missed two steps in a row.
- One-tap nudge to an at-risk buyer, by WhatsApp or email.
- Average check-in score per step.
- Comparison between program versions, so a creator can see whether a shorter task on day 4 reduced drop-off.

Status: New. Phase: P2.

### 5.7 Newsletter-native tools

The product starts from a newsletter, so it should work well for newsletter writers.

- Archive importer. A creator pastes or imports past issues, and the AI drafts a program outline, such as a 21-day habit program built from the best material. The creator edits before publishing.
- Weekly experiment slot. Each issue ends with one small experiment. The page has a "this week's experiment" block that links to a short sign-up and check-in.
- Built-in newsletter sending, so creators do not need a separate email tool.
- Subscriber-to-buyer view, showing which issues led to purchases.

Status: New. Phase: P1 for the built-in newsletter. P2 for the weekly experiment slot. P4 for the archive importer.

### 5.8 Built-in booking

Booking is common, but ours connects to the program engine.

- Free discovery calls, paid one-to-one sessions, and bundles such as "4 calls over 4 weeks."
- Google Calendar sync with automatic Google Meet links. Zoom as a later option.
- Availability rules. Working hours, buffers between calls, daily limits, and time zone detection.
- Intake questions before the call.
- Reminders on WhatsApp and email.
- Reschedule and cancel links.
- Recurring bookings and session packages.
- After each call, the client receives one small action to complete before the next session, and the creator sees whether they did it.

Status: Better. Phase: P1 for free sessions with calendar sync and email reminders. P2 for WhatsApp reminders and follow-up actions. P3 for paid sessions and packages.

### 5.9 Outcome-based pricing

These options are hard for file-download platforms to copy.

- Pay what you want, with a suggested price.
- Pay after the first week. The buyer starts free and is charged if they continue.
- Pay on completion, with a deposit up front and the rest after the buyer finishes.
- Scholarship seats. The creator sets aside a few free or discounted spots and the buyer applies.

Status: New. Phase: P3.

### 5.10 Advanced analytics

Log every event from day one, even before the dashboards exist. Events include page view, click, signup, checkout start, purchase, booking, message sent, message read, and step completed.

Funnel and revenue.
- Funnel from page visit to click to checkout to purchase, with drop-off at each stage.
- Revenue per product, per day, and per traffic source.
- Repeat buyers and lifetime value.
- Abandoned checkout count and recovery rate.

Traffic.
- Source tracking for Instagram, TikTok, YouTube, newsletter, and others, with revenue per source. Creators want to know which platform earns money, not only which sends visitors.
- UTM support for campaign tracking.

Quiz and program.
- Which quiz answers lead to which purchases.
- Completion rate, drop-off step, and at-risk buyers.

Booking.
- Show-up rate and no-show rate.
- Which offers lead to booked calls.

Messaging.
- Open and reply rates for email and WhatsApp.
- Which messages came before a sale.

Plain-language insights.
- An AI summary at the top of the dashboard, such as "Your sleep program loses most people on day 4. Try a shorter task there."

Status: Better. Phase: P1 for funnel, source, quiz, newsletter, and booking analytics. P2 for the completion dashboard. P3 for revenue analytics.

### 5.11 Social proof and sharing

- Automatic testimonial request after a buyer completes a program, shown on the creator's page after approval.
- Public progress or certificate page that a buyer can share, which also advertises the creator.
- Before and after check-in scores, shown only with buyer permission.

Status: New. Phase: a testimonials block the creator fills in is a P1 candidate, not yet approved in `phase-one.md`. P2 for automatic requests after programs and shareable certificates.

### 5.12 Growth loops

These bring buyers and creators to the platform.

- Creator directory. Buyers browse programs by goal, such as sleep, focus, or fitness. This brings customers, not only tools.
- Affiliate and referral system. Buyers and other creators earn a cut for sharing, with tracked links and automatic payouts.
- Cross-promotion. Newsletter swaps and shared bundles between creators.
- "Powered by" badge, only if a free tier is added later.
- Referral credit for creators who invite other creators.

Status: New. Phase: optional creator referral credits are a P1 candidate, not yet approved in `phase-one.md`. The badge returns only if a free tier is added. P4 for the rest.

### 5.13 Creator operations

- Team access with limited roles, so an editor or assistant can update pages without seeing payouts.
- Waitlists and launch pages for cohort-based programs.
- Starter templates for many types of creator, such as musicians, artists, coaches, educators, writers, freelancers, and small shops, so a page can go live in about 10 minutes.
- Media kit page for brand deals.
- Integrations through Zapier or webhooks.

Status: Parity and New. Phase: starter templates and waitlist pages are P1 candidates, not yet approved in `phase-one.md`. P2 for team roles and the media kit. P4 for integrations.

### 5.14 Instagram auto-DMs connected to everything

Beacons offers auto-DM replies and many standalone tools do too. Ours connects the DM to the rest of the platform, so a conversation can end in a sale, a booking, or a program start without leaving Instagram.

Triggers.
- A keyword in a comment on a post or reel, such as "Comment GUIDE."
- A story reply or story mention.
- A keyword in a direct message, and a welcome message when someone first messages the creator.
- A click-to-message ad.
- A comment during a live broadcast.

Actions.
- Send a link to a product, the page, or a booking.
- Deliver a free product or lead magnet.
- Ask for an email address or WhatsApp number with clear consent. This is the most important action, because the Instagram messaging window is short and a WhatsApp or email opt-in lets the conversation continue.
- Start a program by sending step 1 inside the DM.
- Run the quiz from the adaptive page as a short chat, and route the buyer to the right offer.
- Send a discount code and tag the contact for later campaigns.
- Post an optional public reply under the comment.
- Hand the chat to the creator, who takes over from the unified inbox in section 5.19.

Controls.
- A flow can apply to one post, all future posts, or chosen keywords.
- Exact keyword match or any comment.
- Paced sending, so the queue stays under Meta's rate limits.
- Ready-made templates for a lead magnet, a product launch, and a booking offer.

Platform rules to design around. These come from Meta's documentation as summarized by third-party guides in October 2026, so confirm them with Meta before building.
- Automation must start from something the person did. There is no cold DM, and auto-DMing every new follower is not generally available.
- Meta allows one private reply per comment, within 7 days of the comment.
- After a person messages the account, a 24-hour window opens for standard messages. Chats that start from a click-to-message ad get up to 7 days.
- Meta lists a limit of 750 private replies per hour per professional account.
- The creator needs an Instagram professional account, and we need Meta app review and the messaging permission. Review takes time, so apply early.

Status: Better. Phase: P2, with the Meta application started in P1.

### 5.15 Full page customization

Creators who care about branding leave tools with rigid templates. We give control at three levels.

Global design.
- Fonts from a large library, plus uploaded custom fonts on paid plans.
- Color palettes, gradients, image or video backgrounds, and separate light and dark settings.
- Palette suggestions pulled from the creator's avatar or logo.
- Custom favicon, social preview image, and custom domain.
- Platform branding removed on paid plans.

Layout.
- Section layouts such as list, grid, carousel, cards, full-width banner, and product showcase.
- Longer pages made of sections, such as hero, products, testimonials, FAQ, and newsletter signup, so a page can act as a small website.
- Starter templates a creator can clone, and later a gallery where creators share templates.

Block-level control.
- Color, border, corner radius, shadow, spacing, hover effect, and animation on each block.
- Custom CSS on paid plans, scoped to the creator's own page.
- A custom embed block that runs inside a sandboxed frame, so third-party code cannot touch the rest of the page.

Editing tools.
- Live preview in phone and desktop frames.
- Undo and redo, drafts, scheduled publishing, and version history with one-click restore.
- Accessibility warnings for low contrast and missing alt text.

Status: Better. Phase: P1.

The features from 5.16 onward go beyond what Stan Store, Beacons, and Linktree offer. Each uses the data and delivery engine we already build.

### 5.16 Source-aware pages

The page changes based on who is looking at it.

- Traffic source. A visitor from an Instagram reel sees the product from that reel first. A visitor from the newsletter sees the newest issue's offer.
- Country. Local currency, local language, and the right payment methods.
- Visitor state. New visitors see an intro offer. Returning visitors see their next step. Buyers see their program.
- Campaign. A QR code on a poster can open a version of the page built for that event.

The creator sets rules in a simple editor, such as "if source is Instagram, show block X first."

Status: New. Phase: P2.

### 5.17 Content-to-revenue attribution

Creators want to know which post made money. Comment keywords and tracked links give us a path from post to purchase.

- Give each post or reel its own keyword and tracked link.
- Follow the path from comment to DM to page visit to checkout to purchase.
- Show revenue per post, per keyword, and per platform.
- Highlight the content that attracts buyers who finish programs, not only buyers who pay.

Status: New. Phase: tracked links that report signups per post are a P1 candidate, not yet approved in `phase-one.md`. P3 for revenue per post.

### 5.18 Regional pricing

One base price, adjusted by country so buyers in lower-income markets can afford it.

- The creator sets a base price, and the platform suggests a price for each country based on local purchasing power.
- The creator can accept, edit, or turn off any country.
- Show the original price crossed out with the local price, so the discount is clear.
- Limit abuse from VPN use by checking payment country against the buyer's location where the processor allows it.

This helps creators in India sell abroad and creators abroad sell to India.

Status: New. Phase: P3.

### 5.19 Unified inbox and mini-CRM

One inbox for every conversation.

- Instagram DMs, WhatsApp replies, email replies, and program check-ins in a single thread per person.
- Each person has a profile showing purchases, program progress, quiz answers, tags, and the source that brought them in.
- Saved replies, assignment to a team member, and tags.
- Filters such as "bought in the last 7 days" or "stuck on step 4."
- Segments that feed email and WhatsApp campaigns.

Status: New. Phase: P2.

### 5.20 Shareable progress cards

Buyers who make progress want to share it, and each share advertises the creator.

- The platform generates an image such as "Day 12 of 21, 12-day streak" with the program name and the creator's handle.
- One tap shares it to Instagram stories, WhatsApp status, or other apps.
- The card links to the creator's page.
- Buyers choose whether to share. Nothing posts automatically.

Status: New. Phase: quiz result cards are a P1 candidate, not yet approved in `phase-one.md`. P2 for program progress cards.

### 5.21 Gifting and group purchases

- Buy a product, program, or booking as a gift, with a message and a delivery date.
- Team or group pricing, such as five seats at a reduced rate.
- Buddy pricing, where a buyer invites a friend to join at a discount.

Status: Parity. Phase: P3.

### 5.22 Co-created products with revenue splits

Two or more creators can sell a product together.

- Each creator sets their share on the product, such as 60/40.
- The platform splits each payment at sale time and pays each creator, where the payment processor supports split payouts.
- Joint pages and bundles that show both creators.

Status: New. Phase: P4.

### 5.23 Ask-my-page assistant

A chat box on the page that answers visitor questions.

- Answers come only from the creator's products, FAQs, and content, and cite where they came from.
- Recommends a product or program that fits what the visitor describes.
- Passes the chat to the creator for anything it cannot answer.
- The creator reviews the knowledge it uses and sees every conversation.
- Refuses medical, legal, and financial advice.

Status: New. Phase: P4.

### 5.24 Program extras

- Voice-note steps. The creator records short voice messages that arrive in WhatsApp as steps. This feels personal and costs less time than live calls.
- Restart offers. A buyer who drops off gets a gentle option to restart with the next cohort, free or at a discount.
- Creator guarantee. A creator can offer "finish the program or get a refund," using the same completion tracking as the commitment refund.

Status: New. Phase: P2 for voice notes, P3 for restart offers and guarantees.

## 6. Pricing model to decide

### 6.1 Phase one

Phase one has no creator sales, so there is no platform fee. Income comes from creator plans only. Plans, prices, and limits live in configuration and map to products in Dodo Payments. `phase-one.md` section 6 lists the limits a plan can set, such as subscribers, emails per month, quizzes, event types, custom CSS, and uploaded fonts. There is one paid plan and no free tier for now, and the plan does not limit the number of pages.

Competitors set the anchors.

- Stan Store charges $29 or $99 per month, with no free plan and no transaction fee from Stan.
- Beacons has a free plan, and takes 9% of sales on the free and lowest paid plan.

Plan prices must exist in several currencies. Dodo Payments handles tax on our plans as merchant of record.

### 6.2 Phase three

When creators can sell, we add a platform fee on creator sales. Options.

1. A low percentage fee on creator sales, on top of the plan.
2. Zero fee on a creator's first earnings, then a low percentage.
3. Flat monthly fee only.

Whichever we choose, a creator who earns a first sale should feel the platform was cheap to try.

## 7. Phased roadmap

### Phase 1. Link-in-bio, newsletter, booking, and quizzes

See `phase-one.md` for the full list.

- Accounts, sign-in with email and password or Google, page slugs, and onboarding.
- Page builder, link blocks, QR codes, link safety, and analytics.
- Full customization, including themes, scenes, fonts, layouts, block styling, custom CSS, drafts, scheduled publishing, and version history.
- Newsletter with double opt-in, broadcasts, segments, unsubscribe, and bounce handling.
- Quizzes with outcomes, email gate, tags, and analytics.
- Booking with Google Calendar, email reminders, and free sessions.
- Creator plan billing through Dodo Payments, and entitlements.
- Admin tools, abuse reports, and two-factor authentication.
- Start the WhatsApp business verification and the Meta app review for Instagram messaging, so phase two is not blocked.

### Phase 2. Programs, WhatsApp, and Instagram

- Program builder and delivery engine, with free programs delivered to subscribers.
- WhatsApp and email delivery with check-ins, and voice-note steps.
- Completion dashboard with at-risk subscribers.
- Instagram auto-DMs and comment-to-DM flows.
- Unified inbox and mini-CRM.
- Adaptive pages and source-aware pages.
- Shareable progress cards, testimonial requests, certificates, cohorts, and waitlists.
- Pixel tracking, media kit, team roles, and the public API and webhooks.

### Phase 3. Creator commerce

Starts when we have a way to pay creators out.

- Choose a payout-capable payment setup and a legal entity that supports it.
- Store, digital products, order bumps, upsells, discount codes, bundles, and the tip jar.
- Global payments, multi-currency prices, UPI, GST invoices, and VAT and sales tax.
- Payouts, the ledger, identity and bank verification, fraud checks, and chargeback handling.
- Paid bookings and packages, memberships, and payment plans.
- Buyer library and passwordless buyer sign-in.
- Commitment features and refunds, outcome-based pricing, restart offers, and guarantees.
- Regional pricing, gifting, license keys, and event tickets.
- Revenue attribution per post.

### Phase 4. Growth and AI

- Creator directory.
- Affiliate and referral system with payouts.
- Co-created products with revenue splits.
- Archive-to-program AI tool and the page assistant.
- A/B testing for links and emails.
- Physical products and print-on-demand.
- SMS and Telegram channels.
- Integrations such as Zapier.

## 8. Technical notes

The full stack is in `techstack.md`, and the engineering rules are in `architecture.md`.

- Phase one stack. Astro for the marketing site, the blog, and creator profiles, and Vite and React for the dashboard, both on Cloudflare Workers. Fastify on Render for the API with an oRPC contract. Neon Postgres 18 with Drizzle, reached only by the API. Better Auth with email and password and Google. Inngest for background work. Dodo Payments for the creator plan. Email through Brevo with Amazon SES at scale. Upstash Redis for rate limits. The Google Calendar API for booking. Cloudflare R2 for files. See `techstack.md`.
- Tax. In phase one Dodo Payments is the merchant of record for our plans and handles tax on them. For creator sales in phase three we must decide whether we act as merchant of record or leave tax to creators.
- Phase three payments. Payouts need a payout-capable provider, such as Stripe Connect or Razorpay's marketplace product, and a legal entity that supports it. That work is not started.
- Store prices as integer minor units with a currency code, never as decimals.
- Keep all user-facing text out of components from the start. The translation approach is still open.
- Scheduled work, such as newsletter sends, booking reminders, and later program steps, runs as durable workflows that retry failures and record delivery status.
- Secure file storage with signed, expiring download links.
- Custom domains need a separate design. The final stack uses one origin with path-based slugs, so per-creator domains would need their own routing and certificates.
- Public pages are server-rendered by Astro, ship no JavaScript by default, and are cached at the edge until the creator publishes, because most traffic comes from phones. Short links redirect through the API on every click and are never cached.
- Link safety. Phishing and spam are common on link-in-bio pages, so add a report button, a blocklist, and automatic checks for known bad domains.
- Store every event in one append-only events table from the start, so dashboards can be built later without backfilling.

## 9. Risks and open questions

### Phase one

- Newsletter abuse. Spam through the newsletter can ruin deliverability for every creator. Use double opt-in by default, limits for new accounts, and automatic pausing when complaint rates rise.
- Email provider approval. Sending is blocked until the provider grants production access and domain authentication passes.
- Google approval for calendar access. An unverified app has user limits and a warning screen. Start verification early.
- Dodo Payments eligibility. Its documentation requires a product to meet its acceptance policy, and the account holder's identity document to come from an eligible country. Check this before building billing.
- Custom code on pages. Custom CSS and embeds can be abused for phishing or tracking. Scope CSS to the creator's page, run embeds in sandboxed frames, and scan pages for known bad domains.
- Data protection. Subscribers' emails and quiz answers are personal data. Review India's Digital Personal Data Protection Act, and GDPR and similar laws for subscribers abroad. Store only what we need and record consent.
- Competitor accuracy. Re-check Stan Store and Beacons plans and features before launch, since both change pricing and plan contents often.
- Name and brand. The product still needs a name and a domain.

### Later phases

- WhatsApp rules (P2). Templates need approval, subscribers must opt in, and marketing messages are charged per conversation.
- Dependence on Meta (P2). Instagram messaging needs app review, and Meta can change its rules, limits, or message windows. Build the flows so the rest of the product works if access is restricted, and never use unofficial automation that risks a creator's account.
- Health claims (P2). Programs about fitness, sleep, or mental health should not make medical promises. Add creator guidelines and a content policy.
- AI assistant accuracy (P4). The page assistant must answer only from approved content and hand off when unsure.
- Payouts (P3). We need a payout-capable provider and legal entity before any creator commerce.
- Commitment refunds (P3). The structure must not resemble a bet or a deposit that a buyer loses. Frame it as a partial refund for finishing, and confirm the wording with a lawyer.
- Payout and refund flow (P3). Decide how completion refunds, standard refunds, and chargebacks interact with creator payouts.
- International tax and compliance (P3). Selling digital goods abroad triggers VAT, GST, or sales tax rules in many countries.
- Sanctions and restricted countries (P3). Payment processors block some countries. We need a list of where creators can sign up, be paid, and sell.
- Fraud and chargebacks (P3). Global checkout raises card fraud and dispute rates. Decide who absorbs the loss, the creator or us.
- Regional pricing abuse (P3). Buyers may use a VPN to get a lower price. Accept some leakage and limit it where the processor shows the card's country.

## 10. Decisions

Settled.

1. The platform is global from day one.
2. The product is general-purpose, like Linktree, and is not built for a single niche.
3. Phase one is link-in-bio, full customization, newsletter, quizzes, and free booking, with no creator payouts.
4. Creator plans are billed through Dodo Payments.
5. The database is Neon Postgres 18, authentication is Better Auth with email and password and Google, and the stack follows the final specification in `techstack.md`.
6. There is one paid plan and no free tier for now.
7. Page addresses are path-based, `domain.com/{slug}`, and one user can own many pages.

Still open.

1. Product name and the real domain.
2. The plan's name, price, limits, and whether there is a trial.
3. When to add Amazon SES beside Brevo for newsletter volume.
4. How and when creators get paid out, which decides the start of phase three.
5. Tax approach for creator sales. Merchant of record, or tax left to creators.
6. Countries supported for creator sign-up at launch, and for payouts later.
7. Whether WhatsApp is the default channel for programs or an option next to email.
8. Which languages ship in phase one, and how translated text is handled.
9. How page views are counted with cached pages and no client script.
10. Whether creators get custom domains, and how.
