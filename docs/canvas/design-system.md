# Design system

Product: Splashh

> **Approved Spec 5 reconciliation (2026-12-14).** D204–D227 and [Spec 5](../../.scratch/spec-5-ui-ux-scaffold/spec.md) govern implementation. The boards below remain evidence of the original light design; they do not establish delivered dark states or override auth/config decisions. Missing exported states may be derived from approved requirements and reviewed. Product policies/defaults/assets are config-driven, visual constants are shared theme tokens and words are surface-owned catalogs. English only; use `en-US` formatting and separate account IANA timezone. Fonts are self-hosted Bricolage Grotesque/DM Sans; do not load Hindi-specific fonts in this release.

This file describes the look, feel and building blocks used on every canvas screen. It is read from the canvas (about 45 boards), not invented. Where the canvas is inconsistent or has a known gap, the section says so. Tickets this file feeds: T05.01 Design tokens and Tailwind theme, T05.02 Component library, T05.03 Feedback and data patterns, T05.04 Dashboard app shell, T05.08 Public utility page template, T05.09 Marketing site shell.

Values marked `[to decide]` or in brackets are placeholders and are not final.

---

## 1. Principles

1. **Calm, like a notebook.** Warm neutrals, plenty of white space, few boxes. Lists are flat rows with a thin divider, not a card per row.
2. **One strong action per area.** One dark button (ink) per header or panel. Everything else is quiet (white with a border).
3. **Data first.** On analytics, statistics and admin screens the number comes first, then the label, then a short note.
4. **Real editors, not mini-forms.** Page editor, newsletter editor and form editor are full-screen with a tool rail, a left panel, a live canvas and a right inspector.
5. **Tabs plus sections.** A screen with more than one job gets tabs. Inside a tab, content is grouped in sections with a heading and one line of help.
6. **Say what will happen.** Buttons name the result ("Publish form", "Refund payment"). Destructive actions say what is lost.
7. **Keyboard and screen reader first.** 44 px targets, visible focus, real buttons, ARIA state on every toggle.
8. **Public pages belong to the creator.** Visitor-facing pages use the creator's colours and say almost nothing about the product.

---

## 2. Foundations

### 2.1 Colour

All colours are flat. There are no gradients in the dashboard. The only gradients are the soft page backgrounds on public pages and an optional overlay in the form editor.

#### Neutrals (dashboard)

| Token            | Hex       | Use                                                               |
| ---------------- | --------- | ----------------------------------------------------------------- |
| `bg`             | `#F4F2EE` | App background, sidebar, hover fills, quiet panels inside a panel |
| `surface`        | `#FDFCFA` | Main content panel                                                |
| `card`           | `#FFFFFF` | Cards, inputs, list rows, buttons (secondary)                     |
| `card-quiet`     | `#FBFAF7` | Usage banners, template tiles                                     |
| `line`           | `#ECE8E0` | Card and panel borders                                            |
| `divider`        | `#EFEBE4` | Row dividers inside lists                                         |
| `control-border` | `#D9D4C9` | Input, secondary button and pill borders                          |
| `line-strong`    | `#C9C3B6` | Table header underline, chart axis                                |
| `ink`            | `#1B1B18` | Headings, body text, primary button fill                          |
| `ink-2`          | `#34332E` | Secondary text, inactive pills                                    |
| `muted`          | `#55544D` | Help text, notes, labels (use for text on `bg` and `surface`)     |
| `muted-2`        | `#6B6A63` | Section headings in the sidebar                                   |
| `off`            | `#8A9487` | Switch off-track, dashed "add" borders                            |

Older boards (Home, Audience, Forms, Referrals) use `#55605A` and `#34403A` for muted text. They are close to `muted` and `ink-2`. Use the tokens above everywhere.

#### Brand

| Token        | Hex       | Use                                                                                                                       |
| ------------ | --------- | ------------------------------------------------------------------------------------------------------------------------- |
| `forest`     | `#0F5A3F` | Links, focus ring, selected borders, active tab underline, switch on-track, progress and chart fill, primary-brand button |
| `forest-ink` | `#123A22` | Text on `lime-soft`                                                                                                       |
| `lime`       | `#C6F26B` | Logo tile, highlight button on dark, avatar fill on dark                                                                  |
| `lime-ink`   | `#0E1A14` | Text on `lime`                                                                                                            |
| `lime-soft`  | `#E9F7D2` | Selected row fill, "good" chip, active nav item, success flash                                                            |
| `lime-tint`  | `#F1F8E6` | Selected theme card fill in the form editor                                                                               |

#### Status

| Meaning          | Fill      | Text      | Border    | Use                                                  |
| ---------------- | --------- | --------- | --------- | ---------------------------------------------------- |
| Good             | `#E9F7D2` | `#123A22` |           | Live, Open, Verified, Done, Paid                     |
| Warning / danger | `#FFE8D9` | `#7A2E0A` | `#F8C7A8` | Failed, Needs fixing, Suspended, destructive buttons |
| Info             | `#E4ECFA` | `#1F3A73` |           | In review, Scheduled, Working, Queued                |
| Neutral          | `#EFEBE4` | `#34332E` |           | Draft, Expired, Unused, Not set up                   |
| Caution          | `#FDF3D0` | `#6B4B00` |           | "Watch" checks in the form editor                    |
| Strong red       | `#B3340A` |           |           | Alert dot, error text on white                       |

A status is never colour alone. It always carries a word ("Live", "Failed"), and checks also carry a symbol (✓ or !).

#### Dark surfaces

| Token        | Hex                   | Use                                                  |
| ------------ | --------------------- | ---------------------------------------------------- |
| `ink`        | `#1B1B18`             | Referral banner, dark call-out blocks, cookie notice |
| `ink-line`   | `#3A4B41` / `#5A6B61` | Borders on dark                                      |
| `ink-text-2` | `#D9D4C9`             | Secondary text on dark                               |

#### Public page themes (the creator's choice)

Public-facing pages use a theme pair. The default is Peach.

| Theme           | Page      | Text      | Accent    | Button text |
| --------------- | --------- | --------- | --------- | ----------- |
| Peach (default) | `#FFE9D6` | `#2A2870` | `#4B49B8` | `#FFFFFF`   |
| Sage            | `#E6EEE4` | `#123A22` | `#0F5A3F` | `#FFFFFF`   |
| Ink             | `#14171A` | `#F4F2EE` | `#C6F26B` | `#14171A`   |
| Paper           | `#FBFAF7` | `#1B1B18` | `#1B1B18` | `#FFFFFF`   |
| Dusk            | `#2A2870` | `#FFFFFF` | `#FFD4B8` | `#2A2870`   |
| Brick           | `#F6E3D8` | `#5A1F0C` | `#B3340A` | `#FFFFFF`   |

Supporting Peach values: card `#FFFFFF`, secondary text `#3B3A8C`, soft fill `#ECE9F8`, border `#BDB7C9`, page background gradient `#FFEEDD` to `#FFE0C8` to `#F5D7C0`.

#### Contrast (measured)

| Pair                                      | Ratio    | Passes                                    |
| ----------------------------------------- | -------- | ----------------------------------------- |
| `ink` on `surface`                        | 16.8 : 1 | AA, AAA                                   |
| `muted` on `surface`                      | 7.4 : 1  | AA, AAA                                   |
| `muted` on `bg`                           | 6.8 : 1  | AA                                        |
| `forest` on `surface`                     | 8.0 : 1  | AA, AAA                                   |
| White on `forest`                         | 8.2 : 1  | AA, AAA                                   |
| `forest-ink` on `lime-soft`               | 11.3 : 1 | AA, AAA                                   |
| `#7A2E0A` on `#FFE8D9`                    | 8.0 : 1  | AA, AAA                                   |
| `#1F3A73` on `#E4ECFA`                    | 9.3 : 1  | AA, AAA                                   |
| White on `ink`                            | 17.3 : 1 | AA, AAA                                   |
| `lime-ink` on `lime`                      | 13.9 : 1 | AA, AAA                                   |
| `#2A2870` on white (Peach)                | 12.8 : 1 | AA, AAA                                   |
| White on `#4B49B8` (Peach button)         | 7.1 : 1  | AA                                        |
| `off` (`#8A9487`) on `surface`            | 3.1 : 1  | Passes for UI parts (3 : 1), not for text |
| `control-border` (`#D9D4C9`) on `surface` | 1.4 : 1  | **Fails** 3 : 1 for UI parts              |

**Known gap.** Input, pill and secondary-button borders use `#D9D4C9`. That is 1.4 : 1 against the panel, which is below the 3 : 1 that WCAG asks for the edge of a control. The fix is to draw those borders in `off` (`#8A9487`) or to give inputs a visible fill. The canvas has not been changed yet. Decide before T05.01 is built.

### 2.2 Typography

| Role                                 | Font                                                             | Fallback                        |
| ------------------------------------ | ---------------------------------------------------------------- | ------------------------------- |
| Headings, big numbers, logo          | Bricolage Grotesque, weight 600 to 800 (700 is standard)         | DM Sans, system-ui              |
| Body, controls, labels               | DM Sans, weight 400, 500, 600, 700                               | Noto Sans Devanagari, system-ui |
| Hindi and other Indian scripts       | Noto Sans Devanagari, 400 and 600                                | system-ui                       |
| Public page fonts (creator's choice) | Bricolage Grotesque, Playfair Display, Lora, DM Sans, Space Mono | system-ui                       |

Headings use letter-spacing `-0.02em` (`-0.01em` below 22 px). Body uses `normal`. Line height is 1.5 for body and 1.1 to 1.25 for headings and big numbers.

| Style              | Size                         | Weight                               | Use                                             |
| ------------------ | ---------------------------- | ------------------------------------ | ----------------------------------------------- |
| Display            | 44 to 56 px (marketing only) | 700                                  | Marketing hero and page titles                  |
| Page title (h1)    | 32 px                        | 700                                  | Dashboard screen title                          |
| Public title       | 26 px                        | 700                                  | Visitor-facing card title                       |
| Section title (h2) | 20 px                        | 700                                  | Section or card heading                         |
| Card title         | 18 px                        | 700                                  | Card or list item title                         |
| Big number         | 28 to 34 px                  | 700                                  | Stat tile value                                 |
| Body large         | 16 px                        | 400                                  | Visitor-facing text, marketing body             |
| Body               | 15 px                        | 400                                  | Default text, inputs, buttons (primary)         |
| Control            | 14 px                        | 600                                  | Buttons (secondary), pills, labels, table cells |
| Help               | 13 px                        | 400                                  | Notes under a field or heading                  |
| Overline           | 12 px                        | 700, uppercase, `0.05em` to `0.06em` | Small headings (h3), table headers              |
| Tiny               | 11 px                        | 400                                  | Chart tick labels                               |

Rules: never go below 12 px except chart ticks. Do not use italic. Keep line length under 70 characters in reading text (blog, legal).

### 2.3 Spacing

A 2 px base with a working scale of 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48, 64, 72.

| Use                                   | Value                                                         |
| ------------------------------------- | ------------------------------------------------------------- |
| Gap inside a control (icon and label) | 6 to 8 px                                                     |
| Gap between buttons                   | 8 px (10 px in page headers)                                  |
| Gap between rows in a stack           | 4 px (selectable rows), 0 (divided rows)                      |
| Vertical padding of a divided row     | 10 to 14 px                                                   |
| Card padding                          | 24 px (16 to 20 px for compact cards and tiles)               |
| Gap between sections on a screen      | 24 to 32 px                                                   |
| Main panel padding                    | 40 to 48 px top, `clamp(20px, 4vw, 56px)` sides, 64 px bottom |
| Page gutter on mobile                 | 16 to 20 px                                                   |

### 2.4 Shape

| Token    | Value       | Use                                                        |
| -------- | ----------- | ---------------------------------------------------------- |
| `r-xs`   | 3 to 6 px   | Progress bars, checkboxes                                  |
| `r-sm`   | 8 to 10 px  | Buttons, inputs, small controls                            |
| `r-md`   | 12 to 14 px | Selectable rows, stat tiles, option cards, inner call-outs |
| `r-lg`   | 18 px       | Cards and sections                                         |
| `r-xl`   | 20 px       | Main content panel                                         |
| `r-2xl`  | 24 to 28 px | Public cards, marketing cards, phone frame                 |
| `r-pill` | 999 px      | Chips, pills, public buttons, tabs on public pages         |

Borders are 1 px (`line`). Selected items use a 2 px `forest` border. There are no heavy borders, except the device frame (8 to 10 px, `ink`).

### 2.5 Elevation

The dashboard is flat. It uses borders, not shadows.

| Level | Style                                       | Use                        |
| ----- | ------------------------------------------- | -------------------------- |
| 0     | Border `line`, no shadow                    | Cards, sections, rows      |
| 1     | `0 1px 2px rgba(27,27,24,0.14)`             | Active segment in a toggle |
| 2     | `0 12px 40px rgba(27,27,24,0.18)` to `0.25` | Device frames in editors   |

### 2.6 Layout and breakpoints

| Name    | Width           | Behaviour                                                       |
| ------- | --------------- | --------------------------------------------------------------- |
| Phone   | 360 to 480 px   | Single column. Public pages are designed here first.            |
| Tablet  | 768 px          | Sidebar becomes a drawer. Two columns wrap to one.              |
| Desktop | 1280 to 1360 px | Sidebar 248 px plus content. This is the dashboard design size. |
| Editor  | 1440 px         | Full-screen editors (page, newsletter, form).                   |

Layout is built with flex-wrap and `minmax`, not fixed breakpoints, so panels wrap on their own. Examples: a two-column screen is `flex: 3 1 480px` plus `flex: 2 1 300px`. Grids use `repeat(auto-fit, minmax(190px, 1fr))` for tiles. Requirements: no horizontal page scroll at 360 px, 200 percent zoom works, reduced motion respected.

### 2.7 Motion

The canvas defines no animation. Targets for build:

- State changes (toggle, tab, selection) change in 120 to 160 ms.
- Panels and drawers slide in 200 ms.
- Nothing loops. Respect `prefers-reduced-motion` by turning all of it off.

### 2.8 Icons

Line icons, 24 px grid, 1.8 px stroke, round caps and joins, `currentColor`. Shown at 20 px in the sidebar, 16 px inside inputs. Icons are decoration and carry `aria-hidden="true"`. A button with only an icon needs an `aria-label`. Never use an icon alone to carry meaning.

### 2.9 Imagery

Images in the dashboard are user content (avatars, share images, media). Thumbnails use a solid tinted tile with the file type when no image exists. Public pages use a round avatar (64 to 96 px). Every image has alt text. Missing alt text blocks publish.

---

## 3. Components

Each component lists its anatomy, variants, states, and rules. Pixel values are the canvas values.

### 3.1 Button

Anatomy: label, optional icon. Height 44 px minimum (public pages 48 to 52 px). Padding `0 14px` (secondary) or `0 18px` (primary). Radius 10 px (public: pill).

| Variant        | Fill                     | Text       | Border                | Use                                           |
| -------------- | ------------------------ | ---------- | --------------------- | --------------------------------------------- |
| Primary (dark) | `ink`                    | white      | none                  | The one main action                           |
| Brand          | `forest`                 | white      | none                  | Publish, subscribe, go-live actions           |
| Secondary      | white                    | `ink`      | 1 px `control-border` | Everything else                               |
| Destructive    | `#FFE8D9`                | `#7A2E0A`  | 1 px `#F8C7A8`        | Delete, suspend, refund                       |
| Ghost / link   | transparent              | `forest`   | none, underlined      | Inline actions: "Open audit log", "Copy link" |
| On dark        | `lime`                   | `lime-ink` | none                  | Buttons on dark panels                        |
| Public primary | `#4B49B8` (theme accent) | white      | none                  | Visitor pages, pill shaped, 48 px             |
| Dashed add     | transparent              | `ink`      | 1 px dashed `off`     | "Add a rule", "Add a choice", "Add field"     |

States: hover (a slight darken or fill `bg`), focus (2 px `forest` outline, 2 px offset), pressed, disabled (opacity 0.5, no pointer). A blocked destructive action stays visible at 0.55 opacity and explains why when pressed ("Used in 2 places. Remove it there first."). Only one primary button per header. Use `<a>` for navigation and `<button>` for actions.

### 3.2 Text field

Label above (14 px, 600). Input 44 px high (public 48 px), padding `0 14px`, radius 10 px (public 12 px), border 1 px `control-border`, white fill, 15 px text (public 16 px, so phones do not zoom). Optional help line below (13 px, `muted`), optional error line.

States: focus (2 px `forest` outline), error (text `#7A2E0A` 600 weight, explains the fix, linked to the field with `aria-describedby`), disabled. Textareas have a 12 px by 14 px padding and resize vertically. Search fields carry a leading 16 px icon and a visually hidden label.

Validation: on submit, not on every key. The message says what to do ("Enter a valid email address."), never only "Invalid".

### 3.3 Switch

Track 44 by 26 px, radius 13 px, knob 20 px white. On: `forest`, knob right. Off: `off` (`#8A9487`), knob left. The whole row is the click target (min 44 px high). Markup: `button role="switch" aria-checked`. The label sits left, the optional note sits under it. Never rely on the track colour alone: the knob position also changes.

### 3.4 Checkbox

24 px box, radius 6 px, 2 px border `off`. Checked: `forest` fill, white ✓. Row is a `button role="checkbox" aria-checked` at least 44 px high. Used for consent, include/exclude lists, and permission confirmations. Consent text sits right of the box and is always the exact wording that is stored.

### 3.5 Segmented choice and pills

Two shapes of "pick one":

- **Pill** (filters and options): 44 px high, radius 999, 14 px 600. Selected is `ink` fill and white text. Unselected is white with `control-border`. Marked `aria-pressed`.
- **Segment** (device toggle: Desktop / Mobile): a `bg` track containing buttons, selected is white with elevation 1.
- **Option card** (themes, large choices): `forest` 2 px border and `lime-tint` fill when selected.

Use a `role="group"` with an `aria-label` around any set.

### 3.6 Select / cycle button

The canvas uses a cycle button instead of a native select inside tight rows (logic rules, segment rules, column mapping). It shows the current value, and each press moves to the next. Use a native select in build where there are more than four options.

### 3.7 Chip (status)

Radius 999, padding `3px 10px`, 12 px 700. Colours from the status table. Chips never act as buttons. Text is one or two words. Always set a text label.

### 3.8 Tag

A chip the user controls. A button 44 px high, radius 999, border `control-border`, text plus a "✕". Names are lowercase with hyphens. `aria-label="Remove tag name"`.

### 3.9 Tabs

A row of text buttons over a 1 px `line` rule. 44 px high, padding `0 18px`, 15 px. Active tab is 700 weight with a 3 px `forest` bottom border that overlaps the rule. Inactive is 500 weight, `muted`. A one-line help sentence sits below the tabs and changes with the tab. Use tabs when a screen has more than one job. On the public design previews (marketing, standalone, visitor pages) pills are used for the state switcher instead.

### 3.10 Sidebar (shell navigation)

248 px wide, `bg` fill, no border. Top: logo tile (30 px, radius 9, `lime`) and product name (20 px, Bricolage). Items are 44 px high, radius 10, 20 px icon and label (15 px).

| State   | Style                                                    |
| ------- | -------------------------------------------------------- |
| Default | `ink-2`, weight 500                                      |
| Active  | `#E9E5DC` fill, `ink`, weight 600, `aria-current="page"` |

Groups: Home, Analytics, Design, Newsletter, Audience, Quizzes, Forms, Referrals; **More:** Meetings, Pages, Landings, Media, Custom domains, Pixels, Queues. Account items (Profile, Billing, Settings) are pinned at the bottom above a divider. Group headings are 12 px, 600, uppercase, `muted-2`. Unbuilt features never appear. Admin has its own sidebar (below).

**Admin sidebar.** Same shell with an "Admin" tag, grouped Overview, People, Safety, Billing, Platform, Records. Badges (count) are pill chips, warning colour, `ink` when active. Footer shows two-factor status, signed-in account, session time and Sign out.

### 3.11 Page shell

```
[ sidebar 248 ] [ main panel: surface, r-xl, border line, margin 12 ]
                  header: h1 + one-line subtitle   .... actions
                  (tabs)
                  content sections
```

The main panel is `surface` with a 1 px `line` border and a 20 px radius, inset 12 px from the window on top, right and bottom. The sidebar and panel are `flex-wrap`, so on narrow widths the sidebar goes above.

### 3.12 Page header

Overline or one-line context (13 px `muted`), h1 (32 px), optional actions on the right. Actions wrap under the title on narrow widths. Up to three actions: secondary, secondary, then one primary. A flash message (3.27) may sit in the header.

### 3.13 Card / section

White, 1 px `line` border, radius 18, padding 24, 14 px gap inside. Heading (h2 20 px) plus an optional help line (13 px, `muted`). A card holds one idea. Do not nest cards more than one level. Inside a card, use quiet panels (`bg`, radius 14, padding 16) for a sub-group such as "Actions" or "Decision".

### 3.14 List row (divided)

The default list. A `ul` with no markers. Each `li` has a 1 px `divider` top border, 10 to 14 px vertical padding, flex-wrap with an 8 by 14 gap. Left: title (600) and a note line (13 px, `muted`). Right: chip, then a secondary button. The last row has no bottom border.

### 3.15 Selectable row (list-detail)

For a list on the left and detail on the right. 52 px minimum, radius 12, padding `6px 12px`, `justify-content: space-between`.

| State    | Style                                                         |
| -------- | ------------------------------------------------------------- |
| Default  | White fill, 1 px `line`                                       |
| Selected | `lime-soft` fill, 2 px `forest` border, `aria-pressed="true"` |

Left: name (600) with a note below. Right: a chip or a count. Used for creators, reports, versions, segments, forms, outcomes.

### 3.16 Stat tile

White, 1 px `line`, radius 14 (cards 18), padding `14px 16px` (cards `20px`). Three lines: label (13 px `muted`), value (28 to 34 px, Bricolage 700), note (13 px `muted`). A status chip may sit next to the note ("Healthy", "Watch"). Grid: `repeat(auto-fit, minmax(190px, 1fr))` with a 12 to 16 px gap. Value is the biggest thing on the tile. A change is written in words ("+31 this week"), never only coloured.

### 3.17 Table (div-grid)

Tables are built from div grids with `role="table"`, `row`, `columnheader`, `cell`, because the canvas runtime has no native table inside loops. Head row: 12 px, 700, uppercase, `muted`, 1 px `line-strong` bottom border. Body rows: 12 px vertical padding, `divider` bottom border, 14 px text. Set a `min-width` and put the table in an `overflow-x: auto` wrapper so it scrolls on a phone. A selectable table row is a full-width button with `aria-pressed`. Numeric columns are right-aligned.

### 3.18 Bar and meter

Single-value bars: track `divider` (6 to 8 px high, radius 3 to 4), fill `forest`, width set as a percentage. Add `role="progressbar"` with `aria-valuenow/min/max`. Stepper bars (referral milestones, quiz progress) are equal segments with a 6 px gap.

### 3.19 Chart

Rules from the data-visualisation guide:

- One series, `forest`, bars with a 4 px rounded top, anchored on a baseline.
- Axis and grid are `line` and `line-strong`, never black.
- Labels are 11 px `muted`. Direct-label the peak, not every bar.
- Each bar has a text tip (`title`) such as "880 opens, 2h to 4h after sending". The chart as a whole has `role="img"` with an `aria-label` that states the main finding.
- More than one series needs a legend and a table view. Use the fixed colour order: `forest`, `#4B49B8`, `#B3340A`, `#1F3A73`. Never cycle.
- No dual-axis charts.

### 3.20 Avatar

Round, 34 to 56 px (64 to 96 on public pages). Initials in 700 weight on `lime-soft` with `forest-ink` text. On `ink` panels use `lime` with `lime-ink`. A real image replaces the initials. Always `aria-hidden` when the name sits beside it.

### 3.21 Dropzone

Dashed 2 px `off` border, radius 16, padding 36, centred text: bold instruction, one grey line of limits, a secondary button "Choose a file". On selection, the button shows the file name and row count.

### 3.22 Stepper (wizard)

A row of pills: done `lime-soft` with `forest-ink`, current `ink` with white, upcoming `divider` with `ink-2`. Each is a number plus a short name ("2 Match columns"). Back is secondary, Continue or the final action is primary.

### 3.23 Thumbnail and media tile

A square tile: top area is the image or a tinted block with the file type, then name (14 px 600, one line, ellipsis) and meta (12 px `muted`). Selected uses the selectable-row style. Grid `repeat(auto-fill, minmax(150px, 1fr))`.

### 3.24 Code and DNS row

Name and type on the first line (name in 600, type in `muted`), value below in a code face at 13 px with `word-break: break-all`. Right side: a status chip (Verified, Waiting, Not added) and a Copy button.

### 3.25 Preview frames

| Frame           | Spec                                                               |
| --------------- | ------------------------------------------------------------------ |
| Phone           | 372 by 720, 10 px `ink` border, radius 40                          |
| Desktop browser | max 820 by 600, 1 px border, radius 12                             |
| Email           | 600 px wide body on a tinted page                                  |
| Search result   | White card, URL 12 px, title 18 px in `#1F3A73`, description 14 px |
| Share card      | Image area, domain 12 px, title bold                               |

Frames sit on a `bg` canvas and carry elevation 2. A frame is always labelled with its device name.

### 3.26 Editor shell

Used for the page editor, newsletter editor and form editor.

```
[ top bar: back · title · status chip · device toggle · undo/redo · status text · primary action ]
[ rail 76 ][ left panel 320 ][ live canvas, centred frame ][ inspector 320 ]
```

- **Top bar:** white, 1 px bottom `line`, 56 to 64 px high. Back link (to the list screen), title input, a status chip (Draft / Live), device toggle, undo and redo (44 px square), a status sentence ("Draft · 3 unpublished changes"), then the primary action ("Publish form").
- **Rail (76 px):** icon plus 12 px label buttons, 56 px high, radius 12. Active is `lime-soft`.
- **Left panel:** the list or palette for the active rail item (blocks, themes, colours, fonts, questions, settings, share, checks).
- **Canvas:** the live preview. Clicking an item in the canvas selects it. The canvas never scrolls the whole editor.
- **Inspector:** properties of the selected item. If nothing is selected it shows page-level settings.
- **Undo/redo:** history stack of 40 states. A change counter feeds the status text.
- **Checks panel:** the last rail item. Lists pass and fail rows with a "Fix" link that jumps to the cause. A summary banner at the top reads "Ready to publish" (good) or "3 things to fix before publishing" (warning). Checks include contrast (4.5 : 1 text, 3 : 1 large and UI), missing alt text, missing titles, empty choices, no email question when adding to Audience, missing consent text, logic loops, length.

### 3.27 Feedback

| Pattern               | Style                                                                                                                   | Behaviour                                                                                                   |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Flash (inline)        | `lime-soft` fill, `forest-ink` text, 14 px 600, radius 12, in the page header                                           | Announced with `role="status"`. Replaces itself on the next action. Cleared when the person changes screen. |
| Error line            | `#7A2E0A` 600 14 px, under the field                                                                                    | Linked with `aria-describedby`                                                                              |
| Banner (warning)      | `#FFE8D9` fill, `#7A2E0A` text, radius 12                                                                               | For account states (payment failed, paused) and placeholder notices                                         |
| Empty state           | One sentence plus one action, centred, no illustration                                                                  | "No draft. Your live page is up to date."                                                                   |
| Confirm (destructive) | First press changes the label to "Confirm: delete for good" and shows a sentence about what is lost. Second press acts. | No browser dialogs                                                                                          |
| Reason required       | Action buttons stay enabled. Pressing without a reason shows "Add a reason first. It is required for every action."     | Admin actions                                                                                               |
| Loading               | Skeleton rows in `divider`, no spinners over 400 ms                                                                     | Defined for build                                                                                           |

The approved rule remains inline-first, including visible brief confirmations. Use a toast only for a confirmation that would otherwise be off-screen: configured eight-second dismissal, paused on hover/focus, with a dismiss control and polite announcement without moving focus. Keep essential information/actions persistent. Replace the historical two-press destructive pattern above with accessible dialogs and typed confirmation for account/page deletion (D212).

### 3.28 Modal and drawer

Not drawn as separate boards. Defined for build: focus is trapped, Escape closes, focus returns to the trigger, the background is dimmed with `rgba(27,27,24,0.4)`. A blocking modal (re-accept the terms) has no close button and one primary action. A drawer holds the sidebar on tablets and below.

### 3.29 Cookie notice

Historical visual: a sticky bottom-right card, `ink` fill, white text, 14 px, max 420 px wide, radius 18. The blanket necessary-cookie/OK assumption is superseded by D224. Inventory actual cookies and browser storage, including third parties, auth, theme, drafts and service-worker caches. Spec 15 decides disclosures/categories/choices and pre-activation consent before affected behavior ships; Spec 5 supplies accessible presentation/hooks. Do not infer consent policy from the old screenshot or add optional tracking.

### 3.30 Marketing header and footer

Header: 72 px high, logo, 5 nav pills (Home, Features, Pricing, Blog, Contact), language switcher (pill, 44 px), Sign in (text), Start now (dark pill). Footer: `bg` fill, product blurb on the left, legal and information links on the right, 44 px high link rows.

### 3.31 Public card (visitor-facing)

Used by all standalone public pages. White fill, radius 28, padding 32, max 440 to 560 px, text in the theme ink (`#2A2870` in Peach). Title 26 px, text 15 px, primary pill button 48 px, secondary text link underlined. Footer under the card: creator name and "Terms · Privacy · Report this page", then "Made with [Product name]" at 12 px. Pages say nothing else about the product.

### 3.32 Form-runtime question (Typeform-style)

One question per screen: number, title (Bricolage 700), optional description, the answer control, and "press Enter" hint. Choice answers are tinted option rows with a letter key (A, B, C). Rating shows stars, hearts or numbers. A thin progress bar runs along the top. Required questions mark the title with an asterisk. Styling follows the form theme (section 4.2).

---

## 4. Patterns

### 4.1 Screen recipes

| Recipe             | Structure                                                     | Examples                                                            |
| ------------------ | ------------------------------------------------------------- | ------------------------------------------------------------------- |
| List and detail    | Selectable-row list (2/5 width) beside a detail section (3/5) | Creators, Reports, Versions, Segments, Forms                        |
| Overview           | Stat tiles, then flat sections                                | Home, Analytics, Failed sends, Issue statistics                     |
| Tabs and sections  | Tabs, then a help line, then sections                         | Newsletter, Settings, Billing, Quizzes, Meetings, Import and export |
| Wizard             | Stepper, one step visible, Back and Continue                  | Onboarding, CSV import, Linktree import                             |
| Settings form      | Stacked fields, switches, one Save button                     | SEO, Sending domain, Sender details                                 |
| Full-screen editor | Editor shell (3.26)                                           | Page, Newsletter, Form                                              |
| Visitor page       | Public card on a themed backdrop                              | Signup, Quiz, Booking, Confirm, Unsubscribe                         |
| Marketing page     | Header, sections of 1100 px max, footer                       | Landing, Features, Pricing, Blog, Legal                             |
| Admin              | Admin sidebar, flat lists, reason-required actions            | Admin console                                                       |

### 4.2 Form and quiz theming (creator controls)

Themes (4.1 colours), colour slots (background, questions, answers, button, button text), fonts (heading and body), size (S 17, M 20, L 24 base), mode (one at a time, all on one page), alignment, button shape (square 4, rounded 12, pill), overlay (0 to 100), switches (welcome screen, numbers, progress, badge). Editing any colour sets the theme to "Custom". The checks panel validates contrast against the chosen colours.

### 4.3 Data states every list must define

Default, empty ("Nothing here yet" plus one action), filtered-empty ("No match. Clear the filter."), loading, error (with retry), and a permission or plan state ("Locked: your plan ended 3 days ago. Subscribe to unlock.").

### 4.4 Plan and billing states

One paid plan. No free plan. States shown across the product: none, pending, active, grace, locked. A locked account keeps read access and export, and shows a warning banner with one action. Prices, trial length and tax are placeholders (`₹[price]`).

### 4.5 Consent and unsubscribe

Any form that adds an email to the audience shows the consent line next to the email field. The exact text and its version are stored. Every email has an unsubscribe link and the creator's postal details. Unsubscribe is one click, then a confirmation page.

### 4.6 Destructive and sensitive actions

1. Say what is lost in one sentence.
2. Use the destructive button style.
3. First press changes the label to a confirm label. Second press acts.
4. Admin actions also need a reason, write an audit entry, and tell the creator by email.

### 4.7 Placeholders

Anything not decided is written in square brackets: `[Product name]`, `[domain]`, `₹[price]`, `[reward to decide]`, `[limit]`. The legal pages carry an on-screen note that a qualified person must write them. Placeholders are never replaced with invented real-looking data in production copy.

---

## 5. Accessibility baseline

- Contrast: 4.5 : 1 for text under 24 px, 3 : 1 for large text and for the visual edge of controls (see the known gap in 2.1).
- Targets: 44 by 44 px minimum on every control, including icon buttons and switch rows.
- Focus: a 2 px `forest` outline with a 2 px offset on every focusable element. Never removed.
- Semantics: real `button`, `a`, `label`, `input`. Toggles use `aria-pressed`, `role="switch"`, `role="checkbox"`. Current page uses `aria-current="page"`. Groups of related controls use `role="group"` with a label.
- Status: flash messages use `role="status"`. Charts are `role="img"` with a text summary and a text tip on each mark.
- Meaning never by colour alone.
- Alt text on images, required before publish. Decorative images use empty alt.
- Forms: visible labels, errors linked to fields, 16 px text on phones.
- Keyboard: every action works with the keyboard. In the editors, the canvas is not a trap.
- Motion: respect `prefers-reduced-motion`.
- Language: Hindi and other scripts render in Noto Sans Devanagari. Layout allows 30 percent longer text.
- Forced colours: borders stay visible; do not rely on background fills alone.

---

## 6. Content and voice

- Plain words, short sentences, active voice. "We will email you" not "An email will be sent".
- Buttons start with a verb and name the result: "Publish form", "Send message", "Add 6 blocks to my draft".
- Say who and what: "Sent to 4,860 people" not "Sent".
- Numbers use Indian grouping when the audience is Indian (`4,86,000` where appropriate) and a space before units ("6 hours"). Dates read "Fri 13 Nov, 6:05 pm". Times show the time zone once (Asia/Kolkata) on scheduling screens.
- Errors say what to do next. Empty states give one next step.
- Sentence case everywhere. No exclamation marks in the dashboard.
- Quiz and form copy belongs to the creator. The product only writes its own screens.

---

## 7. Building with the canvas runtime (for whoever ports these screens)

The canvas boards are `.dc.html` files. These rules shaped the markup and are the reason for some patterns above.

- One shared sidebar component, imported by every dashboard board with an `active` prop.
- Markup is plain HTML with `{{dotted.lookup}}` only. No expressions in templates. Conditions and loops are `sc-if` and `sc-for`.
- No nested loops. A list inside a list is flattened into one list of per-item props.
- No loops inside native `table` or `svg`. Tables are div grids with ARIA roles.
- Attribute values are a single lookup, not mixed text.
- Real characters (not escapes) in markup. Do not close a script tag inside a string.
- Every screen carries its own demo data, written to be consistent across boards (one creator, Meera Iyer, newsletter Friday Focus, 4,860 subscribers).

When porting to code: the same tokens (section 2) become the Tailwind theme (T05.01), the components (section 3) become the component library (T05.02), and the feedback and data patterns (3.27, 4.3) become T05.03.

---

## 8. Token reference (copy-ready)

```ts
export const color = {
  bg: "#F4F2EE",
  surface: "#FDFCFA",
  card: "#FFFFFF",
  cardQuiet: "#FBFAF7",
  line: "#ECE8E0",
  divider: "#EFEBE4",
  controlBorder: "#D9D4C9",
  lineStrong: "#C9C3B6",
  ink: "#1B1B18",
  ink2: "#34332E",
  muted: "#55544D",
  muted2: "#6B6A63",
  off: "#8A9487",
  forest: "#0F5A3F",
  forestInk: "#123A22",
  lime: "#C6F26B",
  limeInk: "#0E1A14",
  limeSoft: "#E9F7D2",
  limeTint: "#F1F8E6",
  good: { bg: "#E9F7D2", fg: "#123A22" },
  warn: { bg: "#FFE8D9", fg: "#7A2E0A", border: "#F8C7A8" },
  info: { bg: "#E4ECFA", fg: "#1F3A73" },
  neutral: { bg: "#EFEBE4", fg: "#34332E" },
  caution: { bg: "#FDF3D0", fg: "#6B4B00" },
  danger: "#B3340A",
  navActive: "#E9E5DC",
} as const;

export const font = {
  heading: "'Bricolage Grotesque','DM Sans',system-ui,sans-serif",
  body: "'DM Sans','Noto Sans Devanagari',system-ui,sans-serif",
} as const;

export const size = {
  tiny: 11,
  overline: 12,
  help: 13,
  control: 14,
  body: 15,
  bodyLg: 16,
  card: 18,
  h2: 20,
  h1: 32,
} as const;
export const radius = {
  xs: 4,
  sm: 10,
  md: 12,
  lg: 18,
  xl: 20,
  xxl: 28,
  pill: 999,
} as const;
export const space = [
  2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28, 32, 40, 48, 64, 72,
] as const;
export const target = { min: 44, public: 48 } as const;
export const layout = {
  sidebar: 248,
  rail: 76,
  panel: 320,
  inspector: 320,
  editor: 1440,
  content: 1360,
  marketing: 1100,
} as const;
```

---

## 9. Approved decisions and delivery prerequisites

The interview is closed; these are the rulings and assigned delivery prerequisites, not invitations to guess values.

1. **Control borders.** Correct the known contrast gap and verify meaningful control boundaries at 3:1, used text/surface pairs at 4.5:1. The historical copy-ready `controlBorder` value is not approved for a failing control. Actual token values belong to the shared theme.
2. **Muted text.** Unify old board variants using the adopted semantic tokens; review actual contrast in both modes.
3. **Feedback.** Inline-first status/errors/banners; off-screen confirmation toasts only, eight-second configured timeout paused on hover/focus. Accessible destructive dialogs with typed confirmation for account/page deletion replace two-press confirmation.
4. **Dark mode.** Required alongside light mode, default System, with actual reviewed dark tokens/states before acceptance (O-S5-01). Explicit choices synchronize across platform hosts through the configured 365-day preference cookie exception to D133; authentication cookies retain their own security posture. Creator public pages keep their selected appearance.
5. **Numbers/language.** English-only interface, configured `en-US` formatting and separate saved IANA timezone. No region preference UI or visible language selector yet. No multilingual variants/RTL commitment.
6. **Storage.** Replace the blanket cookie claim with an observed storage inventory and Spec 15 disclosure/consent decisions before affected release (O-S5-04). Include local/session storage, IndexedDB, service-worker caches and integrations.
7. **Content.** Spec 16 supplies approved marketing claims/imagery/blog copy; Spec 15 supplies legal text. No demo data or sample posts in production. Reviewed content and operator-verified platform legal name/address gate affected releases (O-S5-03/O-S5-05).
8. **Brand.** Create/review actual Splashh wordmark/symbol and favicon/maskable/PWA assets; the old P tile remains an unapproved placeholder (O-S5-02). Config owns asset references.
9. **Navigation.** Preserve grouped sidebar and tablet/mobile drawer using one registry; show only registered, implemented, role-permitted routes. Hide empty groups, use Booking consistently and keep implemented account entries at bottom. Deferred canvas sections do not authorize extra products.
10. **Identity and utilities.** Account name/timezone/security stay with Spec 4; selected-page public profile stays with T06.13/T06.11; creator sender details with T09.07. Phase-one utility signup/confirmation/quiz/booking uses shared lightweight design without creator theme or branding-preference inheritance, retaining page IDs only for functional association (D218).
11. **Component delivery.** Needed M0 shell/auth/account primitives first, specialized components at first consuming tickets. Dev-only gallery replaces a Storybook dependency and is excluded from production.
12. **Evidence.** Add 320 CSS-pixel reflow, actual 400% zoom from 1280, 200% text resizing, forced colors/reduced motion, meaningful-state automation and recorded manual screen-reader/device evidence. Promised browser versions need actual coverage. Bundle ceilings and retention/timing/support policies are in config, not application literals.

Original canvas runtime restrictions (div tables, template lookup limits, embedded demo data) are not requirements for production React/Astro. Use native semantics where appropriate and never port the demo creator/metrics. See Spec 5 §5 for all 18 ticket amendments and §11 for release blockers.
