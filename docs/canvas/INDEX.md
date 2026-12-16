# Canvas index

Product: Splashh

> **Spec 5 approval (D204–D227, 2026-12-14).** Read [the reconciled specification](../../.scratch/spec-5-ui-ux-scaffold/spec.md) before implementing T05 tickets. Settled decisions override obsolete canvas copy/claims. Missing states may be derived from approved requirements, documented and reviewed; T05.01–03 use `design-system.md` and the dev gallery without requiring replacement screenshots. This authorization does not mean those states or dark designs have already been reviewed.

This file tells every grilling and building agent which canvas screens belong to which ticket. Put all canvas screens as image files in `docs/canvas/` and keep this file at `docs/canvas/INDEX.md`.

## Spec 6 approval

The [approved Spec 6 design](../../.scratch/spec-6-page-builder-and-blocks/spec.md) and [D228–D241](../../.scratch/stack-reconciliation/decisions_H.md#spec-6-decisions) govern its mapped screens. Pages use unlimited pages and the current creator address pattern. The editor and Media offer features as their owners deliver them. Under D240, derive missing states from approved behavior and the design system. Attach rendered examples with recovery, keyboard and focus evidence and record the actual review before visual acceptance. Additional exports are optional.

## How agents use it

1. Open the ticket you are working on and find its row below.
2. Open every image listed in the "Canvas file(s)" column and read it directly. Do not ask the user to describe a screen that is in the canvas.
3. Write down everything the screen shows (regions, controls, fields, states, labels, responsive layouts) under "Canvas details" in the decision log.
4. Use the decision log for settled conflicts. For approved Spec 5 and Spec 6 missing states, derive and document designs for review; ask only about newly missing product decisions, not facts available in the repo.
5. Match mapped screens subject to approved rulings. Acceptance also requires documented derived states, accessibility corrections and real behavior; a matching screenshot does not prove delivery.

## How to fill this file

- One image file can belong to several tickets. List the file in each row.
- If a ticket has no canvas screen yet, leave the cell blank. For Spec 5, D205 permits the approved design-system/gallery foundation and reviewed derived states instead of requiring a new export. Other tickets still need their own approved visual requirements.
- Rows already filled come from screenshots shared so far. Everything else is blank on purpose.

## Image file names

Image names follow the board title: every character that is not a letter or a number becomes an underscore, then `_1x.png` is added. Example: "Page editor (full page customization)" becomes `Page_editor__full_page_customization__1x.png`.

Some boards are one file with tabs or states (marketing site, standalone public pages, visitor pages, admin console, quizzes, billing). Those rows point to the same image. The current Spec 5 exports show landing, signup, Account settings and subscription confirmation only. Hidden tabs are not visible design evidence. D205 permits deriving their required states and documenting them for review; additional exports can supplement that evidence.

## Tickets with no canvas screen yet

T05.01 to T05.03 design system, T06.08 contact form block, T08.06 sections, T08.08 custom embed block, T11.06 remembered results and retake. Left blank on purpose.

## Index

| Ticket | Title                                                   | Canvas file(s)                                                                                                                 |
| ------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| T04.05 | Onboarding flow                                         | Onboarding_wizard_1x.png                                                                                                       |
| T04.08 | Linktree import                                         | Import_from_Linktree_1x.png                                                                                                    |
| T05.01 | Design tokens and Tailwind theme                        |                                                                                                                                |
| T05.02 | Component library                                       |                                                                                                                                |
| T05.03 | Feedback and data patterns                              |                                                                                                                                |
| T05.04 | Dashboard app shell and navigation                      | Sidebar__shared_component__1x.png, Home_1x.png                                                                                 |
| T05.05 | Authentication screens                                  | Sign_in__sign_up__two_factor_1x.png                                                                                            |
| T05.06 | Account, profile, and settings screens                  | Profile_1x.png, Settings_1x.png                                                                                                |
| T05.07 | Dashboard home                                          | Home_1x.png                                                                                                                    |
| T05.08 | Public utility page template                            | Visitor_pages__confirm__unsubscribe__manage_booking_1x.png                                                                     |
| T05.09 | Marketing site shell                                    | Marketing_site__landing__features__pricing__blog__legal__contact__errors_1x.png                                                |
| T05.10 | Landing page                                            | Marketing_site__landing__features__pricing__blog__legal__contact__errors_1x.png                                                |
| T05.11 | Features pages                                          | Marketing_site__landing__features__pricing__blog__legal__contact__errors_1x.png                                                |
| T05.12 | Pricing page                                            | Marketing_site__landing__features__pricing__blog__legal__contact__errors_1x.png                                                |
| T05.13 | Blog templates                                          | Marketing_site__landing__features__pricing__blog__legal__contact__errors_1x.png                                                |
| T05.14 | Legal and information page templates                    | Marketing_site__landing__features__pricing__blog__legal__contact__errors_1x.png                                                |
| T05.16 | Language switcher and locale handling                   | Marketing_site__landing__features__pricing__blog__legal__contact__errors_1x.png, Settings_1x.png                               |
| T06.02 | Pages list and management                               | Pages__multiple_pages__1x.png                                                                                                  |
| T06.03 | Editor shell and block management                       | Page_editor__full_page_customization__1x.png                                                                                   |
| T06.04 | Live preview and undo/redo                              | Page_editor__full_page_customization__1x.png                                                                                   |
| T06.05 | Link block                                              | Page_editor__full_page_customization__1x.png                                                                                   |
| T06.06 | Text, divider, image, and social icons blocks           | Page_editor__full_page_customization__1x.png                                                                                   |
| T06.07 | Video and music embed blocks                            | Page_editor__full_page_customization__1x.png                                                                                   |
| T06.08 | Contact form block                                      |                                                                                                                                |
| T06.09 | Slots for newsletter, quiz, and booking blocks          | Page_editor__full_page_customization__1x.png                                                                                   |
| T06.10 | Block visibility and scheduling                         | Page_editor__full_page_customization__1x.png                                                                                   |
| T06.11 | Asset upload pipeline and media library                 | Media_library_1x.png                                                                                                           |
| T06.12 | Block validation and publish checks                     | Page_editor__full_page_customization__1x.png                                                                                   |
| T06.13 | Page profile and header                                 | Page_editor__full_page_customization__1x.png                                                                                   |
| T07.01 | Public page rendering                                   | Public_page__what_a_visitor_sees__1x.png, Public_page__desktop__1x.png                                                         |
| T07.06 | Visitor report                                          | Visitor_pages__confirm__unsubscribe__manage_booking_1x.png                                                                     |
| T07.08 | SEO settings                                            | SEO_and_sharing_1x.png                                                                                                         |
| T07.11 | Public page states, compatibility, and speed budget     | Visitor_pages__confirm__unsubscribe__manage_booking_1x.png                                                                     |
| T08.01 | Theme model and presets                                 | Page_editor__full_page_customization__1x.png (design tabs, partly)                                                             |
| T08.02 | Scenes and backgrounds                                  | Page_editor__full_page_customization__1x.png (design tabs, partly)                                                             |
| T08.03 | Fonts                                                   | Page_editor__full_page_customization__1x.png (design tabs, partly)                                                             |
| T08.04 | Layouts                                                 | Page_editor__full_page_customization__1x.png (design tabs, partly)                                                             |
| T08.05 | Block styling and flat look                             | Page_editor__full_page_customization__1x.png (design tabs, partly)                                                             |
| T08.06 | Sections                                                |                                                                                                                                |
| T08.07 | Custom CSS                                              | Page_editor__full_page_customization__1x.png                                                                                   |
| T08.08 | Custom embed block                                      |                                                                                                                                |
| T08.09 | Drafts and Publish                                      | Page_editor__full_page_customization__1x.png, Version_history_and_scheduled_publish_1x.png                                     |
| T08.10 | Scheduled publishing and version history                | Version_history_and_scheduled_publish_1x.png                                                                                   |
| T08.11 | Contrast and accessibility checks in the editor         | Page_editor__full_page_customization__1x.png                                                                                   |
| T08.12 | Design panel assembly and plan states                   | Page_editor__full_page_customization__1x.png (design tabs, partly)                                                             |
| T09.06 | Unsubscribe system                                      | Visitor_pages__confirm__unsubscribe__manage_booking_1x.png                                                                     |
| T09.07 | Creator postal and contact details                      | Settings_1x.png                                                                                                                |
| T10.02 | Signup block, signup page, and form settings            | Standalone_pages__signup__quiz__booking__newsletter_archive_1x.png, Newsletter_1x.png                                          |
| T10.03 | Double opt-in and confirmation                          | Visitor_pages__confirm__unsubscribe__manage_booking_1x.png, Standalone_pages__signup__quiz__booking__newsletter_archive_1x.png |
| T10.04 | Subscribers screen and profile                          | Audience_1x.png, Subscriber_profile_1x.png                                                                                     |
| T10.05 | Welcome email                                           | Newsletter_1x.png                                                                                                              |
| T10.06 | Newsletter settings, issues data model, and issues list | Newsletter_1x.png                                                                                                              |
| T10.08 | Segments                                                | Segments_1x.png                                                                                                                |
| T10.09 | Issue statistics                                        | Newsletter_issue_statistics_1x.png                                                                                             |
| T10.10 | CSV import and export                                   | Import_and_export_1x.png                                                                                                       |
| T10.11 | Lead magnets                                            | Visitor_pages__confirm__unsubscribe__manage_booking_1x.png                                                                     |
| T10.12 | Sending limits and automatic pausing                    | Admin_console_1x.png                                                                                                           |
| T10.13 | Failed sends and bounce reasons                         | Failed_sends_and_bounces_1x.png                                                                                                |
| T10.14 | Stretch: public newsletter archive                      | Standalone_pages__signup__quiz__booking__newsletter_archive_1x.png                                                             |
| T10.15 | Stretch: custom sending domain                          | Custom_sending_domain_1x.png                                                                                                   |
| T10.16 | Issue editor shell                                      | Newsletter_email_editor_1x.png                                                                                                 |
| T10.17 | Email block model and renderer                          | Newsletter_email_editor_1x.png                                                                                                 |
| T10.18 | Content tab: add a block and the outline                | Newsletter_email_editor_1x.png                                                                                                 |
| T10.19 | Canvas, inline editing, and format toolbar              | Newsletter_email_editor_1x.png                                                                                                 |
| T10.20 | Right panel: summary and block settings                 | Newsletter_email_editor_1x.png                                                                                                 |
| T10.21 | Personalization and preview as subscriber               | Newsletter_email_editor_1x.png                                                                                                 |
| T10.22 | Layouts tab and templates                               | Newsletter_email_editor_1x.png                                                                                                 |
| T10.23 | Design tab                                              | Newsletter_email_editor_1x.png                                                                                                 |
| T10.24 | Send tab                                                | Newsletter_email_editor_1x.png                                                                                                 |
| T10.25 | Checks tab and pre-send checks                          | Newsletter_email_editor_1x.png                                                                                                 |
| T10.26 | Preview modes and email client rendering                | Newsletter_email_editor_1x.png                                                                                                 |
| T10.27 | Editor state, autosave, undo and redo                   | Newsletter_email_editor_1x.png                                                                                                 |
| T11.02 | Quiz builder                                            | Quizzes_1x.png                                                                                                                 |
| T11.03 | Outcomes and result pages                               | Quizzes_1x.png                                                                                                                 |
| T11.04 | Quiz runtime                                            | Standalone_pages__signup__quiz__booking__newsletter_archive_1x.png                                                             |
| T11.05 | Email gate and tagging                                  | Standalone_pages__signup__quiz__booking__newsletter_archive_1x.png, Quizzes_1x.png                                             |
| T11.06 | Remembered results and retake                           |                                                                                                                                |
| T11.07 | Quiz analytics                                          | Quizzes_1x.png                                                                                                                 |
| T12.02 | Availability setup                                      | Meetings__scheduler__1x.png                                                                                                    |
| T12.03 | Event types                                             | Meetings__scheduler__1x.png                                                                                                    |
| T12.08 | Booking page and block                                  | Standalone_pages__signup__quiz__booking__newsletter_archive_1x.png                                                             |
| T12.10 | Reschedule and cancel                                   | Visitor_pages__confirm__unsubscribe__manage_booking_1x.png                                                                     |
| T12.11 | Creator bookings view and subscriber link               | Meetings__scheduler__1x.png                                                                                                    |
| T13.03 | Checkout and billing screen                             | Billing__one_plan__1x.png                                                                                                      |
| T13.04 | Customer portal                                         | Billing__one_plan__1x.png                                                                                                      |
| T13.06 | Subscription lifecycle: grace, unpublish, lock          | Billing__one_plan__1x.png                                                                                                      |
| T14.06 | Analytics overview and link reports                     | Analytics_1x.png                                                                                                               |
| T14.07 | Funnel view                                             | Analytics_1x.png                                                                                                               |
| T14.08 | Newsletter and booking summaries                        | Analytics_1x.png, Newsletter_issue_statistics_1x.png                                                                           |
| T14.09 | CSV export of reports                                   | Analytics_1x.png                                                                                                               |
| T15.01 | Admin area, access control, and audit log               | Admin_console_1x.png                                                                                                           |
| T15.02 | Creator search and detail                               | Admin_console_1x.png                                                                                                           |
| T15.03 | Moderation actions                                      | Admin_console_1x.png                                                                                                           |
| T15.04 | Abuse report queue                                      | Admin_console_1x.png                                                                                                           |
| T15.05 | Per-creator overrides and flags                         | Admin_console_1x.png                                                                                                           |
| T15.06 | Content policy, acceptance, and legal documents         | Admin_console_1x.png, Marketing_site__landing__features__pricing__blog__legal__contact__errors_1x.png                          |
| C01    | Custom domains for pages                                | Custom_domains_1x.png                                                                                                          |
| C02    | Tracking pixels                                         | Pixels_1x.png                                                                                                                  |
| C03    | Creator landing pages                                   | Landings_1x.png                                                                                                                |
| C04    | Scheduled queue view                                    | Queues_1x.png                                                                                                                  |
| C06    | Meetings calendar scheduler view                        | Meetings__scheduler__1x.png                                                                                                    |
| C07    | Pages screen (multi-page management)                    | Pages__multiple_pages__1x.png                                                                                                  |
| C08    | Forms data model and forms list                         | Forms_1x.png                                                                                                                   |
| C09    | Form editor                                             | Form_editor__Typeform_style__1x.png                                                                                            |
| C10    | Form runtime page and block                             | Form_editor__Typeform_style__1x.png                                                                                            |
| C11    | Form responses and open/close rules                     | Forms_1x.png                                                                                                                   |

## Screens on the canvas not in any ticket yet

List any canvas screen here that does not match a ticket above. The grilling agent turns each one into a question for the user.

| Canvas file      | What it shows                                   | Notes                                                                                                               |
| ---------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Referrals_1x.png | Creators invite creators, with reward tracking. | The tickets only mention referral credits as an open question (S13-6). Needs a decision before it becomes a ticket. |
