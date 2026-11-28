# FlagDoctor — Complete Core Frontend Implementation Brief

> **Execution mode:** Implement the complete core frontend in the current local working copy, in one coordinated pass.  
> **In scope:** Exactly six core page types: Landing Page, Dashboard, New Scan, Scan History, Scan Results, and Settings / Integrations.  
> **Out of scope:** Additional product pages and routes listed later in this document.  
> **Git policy:** Local development only. Do not pull, fetch, push, commit, create/switch branches, merge, rebase, stash, reset, clean, or modify remotes. The developer will handle Git operations separately.

---

## 0. Mission and expected result

Build a polished, coherent FlagDoctor frontend that combines:

1. The existing cinematic landing page direction, with genuinely interactive Three.js experiences and scroll-driven storytelling.
2. A complete, usable application experience across the six core pages.
3. A centralized dark/light theme system, with **dark mode as the explicit default**.
4. A consistent design system, navigation, responsive behavior, accessibility, and reliable loading/empty/error states.
5. Real integration with functionality that actually exists in this repository. Do not invent backend endpoints, pretend scans ran, or present fabricated metrics as real product data.

This is an implementation task, not just a design proposal. Inspect the current repository, implement the pages and shared systems, run the available checks, and provide a detailed completion report.

The project is FlagDoctor, a developer tool around the Flagsmith feature-flag ecosystem. Its established capabilities include scanning JavaScript, TypeScript, and Java source code for Flagsmith references and comparing resolved references against a Flagsmith environment snapshot. Existing diagnostic rules include:

- **FD001:** A referenced flag is absent from the selected snapshot.
- **FD002:** A referenced flag is archived but still referenced.
- **FD004:** The expected value type is incompatible with the remote value, when the supported SDK/method/value conditions are met.
- **FD006:** A reference cannot be statically resolved.

The existing CLI examples previously documented include:

```bash
npm run flagdoctor -- init
npm run flagdoctor -- scan --env development
npm run flagdoctor -- scan --env production
npm run flagdoctor -- scan --env production --format json
```

**Verify every command, rule description, status, and data shape against the current source and documentation before displaying it.** The repository may have changed since these notes were written.

---

# 1. Local workflow and repository inspection

Work in the existing local repository:

```text
D:\Projects\FlagOps
```

Before editing:

1. Read `AGENTS.md`, `CLAUDE.md` if present, the root README, and relevant package documentation.
2. Inspect the current branch and working tree using read-only commands such as:

   ```powershell
   git status --short
   git branch --show-current
   git log -5 --oneline
   ```

3. Do not switch branches or perform any remote operation.
4. Identify the actual frontend package, framework, router, styling system, installed UI/icon libraries, animation dependencies, and existing page structure.
5. Inspect existing landing-page work and all current Three.js / React Three Fiber scenes before altering them.
6. Inspect the existing API package, backend routes, CLI commands, scan report types, configuration schema, and any available persistence layer to determine what the frontend can genuinely call.
7. Identify existing functionality and teammate work that must be preserved.

Do not assume a route, endpoint, API method, package script, or backend capability exists. Discover it from the source.

### Strict preservation rules

- Do not discard, overwrite, reset, clean, stash, or silently replace local changes.
- Do not rewrite the existing scanner, Flagsmith adapter, rules engine, CLI, or shared contracts merely to make the frontend easier.
- Do not make unrelated backend, database, deployment, infrastructure, or CI changes.
- Prefer changes inside the existing web/frontend package and shared styling/components.
- Changes outside the frontend are allowed only when strictly necessary for a real, already-supported frontend integration; explain every such change in the final report.

---

# 2. Exact product scope: six core page types only

Implement the following six page types and their routes. Reuse the existing router and layouts where possible.

| #   | Page                    | Route            | Responsibility                                               |
| --- | ----------------------- | ---------------- | ------------------------------------------------------------ |
| 1   | Landing Page            | `/`              | Cinematic product introduction and entry point               |
| 2   | Dashboard               | `/dashboard`     | Scan overview, recent activity, diagnostic summary           |
| 3   | New Scan                | `/scans/new`     | Configure and launch a supported scan workflow               |
| 4   | Scan History            | `/scans`         | Browse and filter previous scans                             |
| 5   | Scan Results            | `/scans/:scanId` | Inspect one scan and its findings in depth                   |
| 6   | Settings / Integrations | `/settings`      | Flagsmith configuration guidance/status and user preferences |

Do not add separate pages/routes for:

- Login or signup.
- Repository management.
- FlagRadar as a standalone page.
- Environment comparison as a standalone page.
- Documentation as a standalone product page.

FlagRadar may appear as a **conceptual visualization section on the landing page**, not as a separate route. Environment labels and environment selection can appear within New Scan and Settings, but do not create an environment-comparison page.

Do not create placeholder routes for out-of-scope pages. If the app already contains other routes, preserve them unless they are clearly obsolete and removal is explicitly justified.

---

# 3. Product architecture and navigation

## 3.1 Public landing-page navigation

Create or preserve a minimal floating navbar containing:

- FlagDoctor wordmark/logo.
- Product / How it works anchor.
- Diagnostics anchor.
- Documentation or CLI link only when a valid destination exists.
- GitHub repository link using the actual repository URL already established in project configuration/docs.
- Dark/light theme toggle.
- A clear `Get Started` CTA linking to `/dashboard` or `/scans/new`, depending on the actual onboarding flow. Choose one and use it consistently.

Do not create dead links or buttons without actions.

## 3.2 Application shell

The five application pages (`/dashboard`, `/scans/new`, `/scans`, `/scans/:scanId`, `/settings`) should share a coherent application shell:

- Persistent sidebar or responsive navigation drawer.
- Compact application header.
- FlagDoctor identity.
- Navigation links for Dashboard, New Scan, Scan History, and Settings.
- Theme toggle in a consistent location.
- A clear active-route state.
- Responsive mobile navigation.

Do not add a separate sidebar item for an out-of-scope page.

The shell should feel like a premium developer diagnostic tool: information-dense but calm, with strong hierarchy and clear status communication.

## 3.3 Route behavior

- `/` is the public marketing homepage.
- Application routes should render inside the shared app shell.
- Unknown routes should use a sensible not-found state or existing route fallback.
- A direct refresh on a valid application route must work in the development setup.
- Preserve all existing router behavior and paths that are already in use.

---

# 4. Shared design system

Build a centralized design system rather than styling each page independently.

## 4.1 Visual identity

FlagDoctor's visual language:

- Near-black / charcoal backgrounds in dark mode.
- Electric lime as the recognizable brand accent.
- Off-white typography in dark mode.
- Botanical green-tinted neutrals in light mode.
- Muted cyan for informational states.
- Amber for warnings.
- Restrained red for errors.
- Thin borders, restrained shadows, clear spacing, and technical annotations.
- Monospaced type for code, file paths, diagnostics, command output, and metadata.
- Modern sans-serif type for headings and general interface copy.

Avoid generic SaaS templates, random gradient blobs, overused glassmorphism, excessive neon, and identical cards repeated across every section.

## 4.2 Dark mode — explicit default

Dark mode is the default for a first-time visitor. Preserve the existing dark homepage as closely as practical. Inspect the actual current theme before setting final tokens; do not unintentionally restyle the existing dark experience.

A starting semantic palette, to be reconciled with existing styles:

```css
:root,
[data-theme='dark'] {
  color-scheme: dark;
  --background: #080b08;
  --background-secondary: #0d120d;
  --surface: #101510;
  --surface-elevated: #171e17;
  --surface-hover: #1d281d;
  --text-primary: #f0f4ec;
  --text-secondary: #a7b3a6;
  --text-muted: #788578;
  --border: #263126;
  --border-strong: #394839;
  --accent: #b7ff32;
  --accent-strong: #91d91d;
  --success: #84cc16;
  --warning: #f5b942;
  --danger: #ff5b57;
  --info: #39c5cf;
  --code-background: #0b100c;
}
```

The values above are a starting proposal, not a mandate to override existing colors if the current dark theme already has carefully tuned values.

## 4.3 Light mode — Soft Botanical / Technical

Use this palette as the light-theme direction:

| Semantic token       | Value     |
| -------------------- | --------- |
| Background           | `#F4F7F1` |
| Secondary background | `#EEF3EA` |
| Main surface         | `#FFFFFF` |
| Elevated surface     | `#EAF0E7` |
| Hover surface        | `#E2EBDD` |
| Primary text         | `#19251B` |
| Secondary text       | `#637164` |
| Muted text           | `#788578` |
| Border               | `#DCE5D9` |
| Strong border        | `#C5D2C1` |
| Brand lime           | `#A3E635` |
| Dark green accent    | `#477A19` |
| Info / cyan          | `#087E8B` |
| Warning              | `#9A5B08` |
| Error                | `#B42318` |
| Success              | `#287A42` |
| Code background      | `#EDF2E9` |

Design rules:

- Avoid using pure white as every background layer; use the warm botanical page background and white primary surfaces for contrast.
- Keep cards clean and mostly white.
- Use forest-green/dark-green text for links and important text where lime lacks contrast.
- Reserve bright lime for highlights, selected states, accents, and selected CTA treatments. Ensure button text is readable.
- Use soft shadows sparingly and rely on spacing and borders for hierarchy.
- Do not merely invert the dark theme.

## 4.4 Semantic tokens and implementation

Use the existing styling system. Prefer centralized CSS variables and map them into Tailwind or component styles as appropriate.

Create semantic tokens for at least:

- Page background and secondary background.
- Surface, elevated surface, hover surface.
- Primary, secondary, and muted text.
- Border and strong border.
- Accent and accent foreground.
- Success, warning, danger, and info.
- Input background and focus ring.
- Code background.
- Navbar/sidebar surfaces.
- Overlay and shadow.

Do not scatter hex codes throughout the component tree. Theme-aware components should consume semantic tokens.

---

# 5. Dark/light mode behavior

Implement the theme as a first-class application-wide system.

## 5.1 Default and persistence

- First visit defaults to **dark**.
- Do not automatically follow the operating-system preference; dark is the explicit product default.
- Store the user's choice using the existing preference mechanism or `localStorage` with key `flagdoctor-theme`.
- Restore the saved choice on subsequent visits and refreshes.
- Invalid/unavailable stored values must fall back safely to dark.
- Navigation between all routes must preserve the selected theme.
- Theme switching must update the UI without a page reload.
- Handle storage access errors gracefully.

Prevent theme flash on first render. If appropriate for the current Vite app architecture, set the `data-theme` attribute on the document before React mounts using a minimal, safe initialization script. Keep the React theme state synchronized with the document attribute. Do not introduce hydration or rendering issues.

## 5.2 Theme toggle

Provide one reusable, accessible toggle component:

- Moon icon indicates the action to switch to dark mode while light mode is active.
- Sun icon indicates the action to switch to light mode while dark mode is active.
- Add accessible name/label and keyboard support.
- Include visible focus styling and a useful tooltip where appropriate.
- Use the existing icon library; do not add an icon package just for this.
- Use it in the landing navbar and application header/shell. Avoid unnecessary duplicate controls.

## 5.3 Theme transitions

Use restrained transitions (roughly 180–250ms) for background, border, and text-color changes. Avoid transitioning every property on every element. Respect reduced-motion settings and ensure theme changes do not interfere with scroll animations.

## 5.4 Three.js theme awareness

Every existing Three.js scene must respond to theme changes:

- Background and fog.
- Ambient, directional, and point lighting.
- Particles and background elements.
- Node, edge, orbital-ring, and core materials.
- Emissive colors and hover/selected states.
- Floating HTML labels/tooltips.
- Source-to-environment bridges and diagnostic visualizations.

Dark scene: preserve atmospheric charcoal and electric-lime illumination.

Light scene: use soft botanical neutrals, deeper greens for lines and nodes, lime highlights, readable cyan details, and softer lighting. Do not simply invert the canvas.

Theme changes must not reset the page scroll position, break a selected node, duplicate render loops, or leak GPU resources. Update materials safely; if scene recreation is unavoidable, clean up and restore state correctly.

## 5.5 Other visualizations

Ensure any charts, terminal panels, code snippets, tables, diagnostic badges, and tooltips remain readable in both themes. Never rely on color alone to communicate severity; include text/icon labels.

---

# 6. Page 1 — Cinematic landing page (`/`)

The homepage is the brand's signature. Preserve and refine the current identity rather than replacing it with a generic template.

## 6.1 Hero — interactive 3D Flag Network

Suggested copy (refine only if existing copy is already stronger):

Eyebrow: `FEATURE FLAG INTELLIGENCE SYSTEM`

Headline:

> Your feature flags.  
> Under control.

Supporting copy:

> Find missing, archived, and incorrectly typed Flagsmith references before they become problems in your codebase.

CTAs:

- `Explore FlagDoctor` — scrolls to the product/process section or opens the correct app entry point.
- `View on GitHub` — uses the real repository URL.

Upgrade the existing Three.js hero scene. The visual can include:

- A central diagnostic core.
- Orbiting flag nodes and interconnected edges.
- Orbital rings and subtle particles.
- Green, amber, red, and cyan node states.
- Atmospheric depth, lighting, and controlled motion.

Interactions:

1. Hovering a node highlights it and its connected edges, subtly dims unrelated nodes, and shows a compact tooltip.
2. Clicking a node selects it, focuses the view/visual emphasis, and reveals an illustrative detail panel with flag name, state, and source-file reference.
3. Clicking elsewhere or a dismiss control clears selection.
4. Pointer movement creates subtle parallax/camera response.
5. Scroll progress gently changes rotation, scale, or camera framing as the visitor leaves the hero.

All sample node names, scan states, and source paths must be clearly illustrative, not real telemetry.

## 6.2 Scroll chapter transition — the problem

Headline:

> Feature flags don't always leave quietly.

Create a full-screen chapter that rises over the hero as the visitor scrolls:

- The hero remains visible behind the incoming section for part of the transition.
- The incoming section moves upward and becomes the primary visual layer.
- Use deliberate stacking contexts and sticky/scroll-driven behavior, not brittle negative-margin hacks.
- Provide a clear visual separation through background, type, and layout.

Explain the actual product problems:

- Missing feature flags.
- References to archived flags.
- Remote configuration value-type mismatches.
- Dynamic references that cannot be statically resolved.

Use code fragments, broken network connections, warning markers, and meaningful motion instead of four generic static cards.

## 6.3 Horizontal scrollytelling — How FlagDoctor works

This is a major visual moment. Pin the section while its internal panels move horizontally in response to normal vertical page scrolling.

Three panels:

**01 — SCAN**

Headline: `Start with the source.`

Show an animated source-code editor with JavaScript/TypeScript/Java snippets, scanning cursor, highlighted Flagsmith references, file labels, and line numbers.

**02 — COMPARE**

Headline: `Check against reality.`

Show source references being compared against a Flagsmith environment snapshot, with matches, missing entries, and connection lines.

**03 — DIAGNOSE**

Headline: `Turn uncertainty into findings.`

Show the supported FD001, FD002, FD004, and FD006 findings with severity and source references.

Behavior:

- Pin the section and map vertical scroll progress to horizontal track movement.
- Show subtle progress such as `01 / 03`.
- Animate each panel's content as it becomes active.
- Resume normal vertical scrolling after the last panel.
- Reverse smoothly when scrolling upward.
- Do not hijack the global wheel or trap users.
- On mobile, use a touch-friendly interaction or a simplified vertical sequence.

## 6.4 Stacked diagnostic cards

Headline:

> Every warning has a reason.

Create four layered cards that scroll over one another:

- FD001 — referenced flag is missing from the selected snapshot.
- FD002 — code still references an archived flag.
- FD004 — expected value type is incompatible with the remote value, under the rule's actual supported conditions.
- FD006 — reference cannot be statically resolved.

Cards should enter from below, reach a sticky/pinned position, and be overlapped by the next card. Keep previous cards partially visible. Use restrained depth, perspective, severity accents, concise code examples, and labels. Avoid an excessively long or uncomfortable scroll sequence.

## 6.5 Second Three.js scene — Source-to-environment bridge

Do not repeat the hero network unchanged. Create a visually distinct 3D scene with two conceptual worlds:

**Source-code world:** floating panels for illustrative files such as `checkout.ts`, `features.ts`, and `App.java`, with highlighted flag references.

**Flagsmith environment world:** feature-flag nodes, environment labels, and illustrative remote values/states.

Between them, animate data streams/connections:

- Valid matches form a connection.
- Missing connections break and turn red.
- Type mismatches show an amber warning pulse.
- Informational/unresolved references use restrained cyan styling.

Hovering a source reference highlights its environment connection; hovering a flag highlights its source reference(s); clicking a connection opens a compact illustrative detail panel. Scroll moves the camera through the scene.

Clearly label this as a conceptual homepage demonstration, not a live backend integration.

## 6.6 FlagRadar conceptual visualization

Headline:

> See the relationships behind every flag.

Create an interactive conceptual network visualization showing relationships between repositories, source files, feature-flag nodes, environment associations, and diagnostic states.

Interactions:

- Hover highlights connected nodes.
- Hovering a file highlights its associated flags.
- Clicking opens a small detail panel.
- A subtle radar sweep/pulse moves through the scene.
- Scroll may adjust the camera or network arrangement.

This is a homepage section only. Do not create `/flag-radar` in this task. Do not imply that this conceptual visualization is an operational persisted product feature.

## 6.7 CLI workflow showcase

Headline:

> Your workflow. A little more predictable.

Create a polished terminal scene with commands verified from the current repository. Candidate examples:

```bash
npm run flagdoctor -- init
npm run flagdoctor -- scan --env development
```

Show sequential command typing, restrained scanning progress, syntax highlighting, findings, and final summary. A copy button must actually copy the displayed command. Clearly label sample output as illustrative. Do not invent scan results or claim the browser performed a real local repository scan.

## 6.8 Final CTA and footer

Headline:

> Know what your code is pointing to.

Supporting copy:

> Scan your code. Compare your environment. Find the flags that need attention.

Bring back a subtle motif from the hero network. Include working CTAs to real product/repository destinations and a minimal footer. Do not invent documentation links.

## 6.9 Chapter progression

Add a restrained chapter indicator/progress rail, for example:

- 01 / INTRO
- 02 / THE PROBLEM
- 03 / THE PROCESS
- 04 / DIAGNOSTICS
- 05 / THE NETWORK
- 06 / WORKFLOW

Update active state and progress from scroll position. It must not obstruct content, especially on smaller screens. Ensure keyboard and reduced-motion behavior remain comfortable.

---

# 7. Page 2 — Dashboard (`/dashboard`)

The dashboard is the operational home after the landing page. It should be immediately understandable and useful, not just a collection of decorative charts.

## 7.1 Information hierarchy

At the top:

- Heading such as `Overview` or `Dashboard`.
- Short contextual sentence.
- Primary `New Scan` action.
- Optional last-updated timestamp only if provided by real data.

Show summary metrics only when real backend/API data exists, such as:

- Total scans.
- Latest scan status.
- Findings by severity or rule.
- Number of repositories/environments only if those concepts are genuinely represented by the existing backend.

Never fabricate counts. If no data source exists, use a well-designed first-run empty state rather than made-up numbers.

## 7.2 Main dashboard content

Include:

- Recent scans list/table with date, source/repository label, environment, status, and findings summary where available.
- A compact findings breakdown using supported rule IDs and accurate labels.
- A clear empty state when no scans exist, with a CTA to New Scan and CLI instructions when appropriate.
- Loading, error, and partial/failed scan states that match the real report status model.

If a dashboard chart is useful, keep it small and meaningful. Avoid decorative charts with invented data.

## 7.3 Behavior

- `New Scan` opens `/scans/new`.
- Selecting a recent scan opens `/scans/:scanId` when a valid scan identifier exists.
- A link to all scan history opens `/scans`.
- Refresh and navigation must retain correct data state.

---

# 8. Page 3 — New Scan (`/scans/new`)

Create a clear, guided scan-configuration experience.

## 8.1 User flow

Use a concise, well-designed form or stepper with the fields that the existing scanner/API can genuinely support. Potential concepts to verify:

1. Source selection (local path, repository reference, uploaded source, or existing configured source — only if supported).
2. Environment selection (development/production or actual discovered environment names).
3. Scan configuration/options that are genuinely supported by the existing configuration schema.
4. Review and start.

Do not invent repository integrations or source-upload capabilities.

The actual CLI currently uses a local source provider, a Flagsmith snapshot adapter, configuration, and `FLAGSMITH_TOKEN`. Determine whether a browser-accessible scan API exists. A browser cannot directly read an arbitrary local disk path simply because a text input contains it; do not pretend otherwise.

## 8.2 Real execution requirement

Inspect the current API/server functionality and identify whether it can execute a scan.

- If an actual supported endpoint exists, call it using the real request schema and handle its actual response.
- If only CLI scanning is supported and no web scan API exists, do not create a fake API or simulate a successful scan. Build an honest, polished CLI-first state that explains how to run the real command locally and links to the supported CLI workflow. Keep the page useful as a setup/configuration guide rather than claiming that a browser scan has occurred.
- Do not add a new backend, database, job queue, or persistence system as an unrequested shortcut.

## 8.3 Validation and feedback

- Validate required fields.
- Show inline errors and helpful copy.
- Disable submit only when appropriate.
- Show pending/progress state only if a real operation is running.
- Handle completed, partial, failed, and cancelled states only where supported.
- Do not manufacture scan IDs, timestamps, completion counts, or findings.

---

# 9. Page 4 — Scan History (`/scans`)

Create a useful scan-history page.

## 9.1 Layout

Include:

- Page title and `New Scan` CTA.
- Search field if real records are available.
- Filters for environment, scan status, and time/date only when supported by actual data.
- Sortable table/list with useful columns such as source, environment, started/completed time, status, and findings count where available.
- Pagination or incremental loading only if the data layer supports it.

## 9.2 States

Implement:

- Loading skeleton.
- Empty state with a New Scan action and CLI-first instructions where needed.
- Error state with retry where retry is safe.
- Populated state using real scan-history data.

Do not seed production-looking fake history. A clearly labelled development fixture/demo mode is acceptable only if the existing project already has such a pattern and the UI explicitly marks it as sample data.

## 9.3 Interactions

- Clicking a scan opens `/scans/:scanId`.
- Search/filter controls genuinely filter the available records.
- Clear-filters action works.
- New Scan opens `/scans/new`.

---

# 10. Page 5 — Scan Results (`/scans/:scanId`)

This is the most important operational page. Make it detailed, clear, and easy to investigate.

## 10.1 Header and summary

Display only data returned by the actual scan report, such as:

- Scan identity/source.
- Environment.
- Start/end time if available.
- Overall status (`completed`, `partial`, `failed`, or the exact current contract values).
- Counts by severity/rule if derivable from the report.

Distinguish a completed scan from a partial or failed scan. Do not present provisional findings from an incomplete scan as confirmed. Follow the real report semantics.

## 10.2 Findings explorer

Create a structured findings list with:

- Rule ID (FD001, FD002, FD004, FD006 where present).
- Severity and status labels.
- Clear finding title and explanation.
- Flag name or unresolved-reference label, where available.
- Repository-relative file path.
- Line and column, where available.
- SDK/method metadata where available.
- Code snippet, if the report provides one.
- Suggestion/context only when supported by the finding data.

## 10.3 Filtering and detail

Provide filters/search for rule, severity, and file when the relevant fields exist. Selecting a finding should reveal a clear detail panel/drawer or expanded row. Keep selection and keyboard access sensible.

Do not invent autofix behavior. The existing rules do not promise automatic fixes. Do not present disabled flags as errors unless the rule engine actually reports them as such.

## 10.4 JSON/report access

If a real JSON report or export endpoint/file is available, provide a working download/copy action. Otherwise omit the action rather than creating a dead button. Respect the actual JSON schema version and field names from the source.

## 10.5 Invalid IDs and unavailable scans

A non-existent scan ID should show an informative not-found state with navigation back to Scan History. Handle permission and server errors only if those concepts exist in the current backend.

---

# 11. Page 6 — Settings / Integrations (`/settings`)

Create a clear configuration area without weakening the project's security model.

## 11.1 Sections

Potential sections, based on actual current capabilities:

- Flagsmith connection/status.
- Environment selection or environment references.
- CLI/configuration guidance.
- Theme preference (the global toggle remains available elsewhere too).
- Basic application preferences only where meaningful.

Use tabs or grouped sections only if they improve clarity; do not overbuild.

## 11.2 Flagsmith credential security — critical

The current CLI integration has been designed to read the organisation API token from `FLAGSMITH_TOKEN` and not store it in `flagdoctor.yaml`, logs, or scan output. Preserve that security model.

- Never store a Flagsmith API token in `localStorage`, session storage, URL parameters, frontend source, or client-side config.
- Never log or render a token value.
- Never request that a user paste a real secret into a field that merely stores it in the browser.
- `flagdoctor.yaml` must not contain credentials if the current schema rejects them.
- If a secure backend secret-management mechanism genuinely exists, use its documented flow and never return the secret to the client.
- If no secure backend credential-management flow exists, show clear instructions for setting `FLAGSMITH_TOKEN` in the local execution environment and an honest connection-status explanation. Do not pretend a connection has been tested.

## 11.3 Configuration

Inspect the actual `flagdoctor.yaml` schema and Flagsmith adapter/discovery behavior. Only show controls corresponding to fields/actions the current implementation supports. Do not create settings that the scanner ignores.

Include helpful validation and clear saved/not-saved states only when persistence actually exists.

---

# 12. Real data, API integration, and honest product behavior

This is a core requirement across all pages.

Before building data-heavy views, inspect:

- API routes and request/response schemas.
- Existing shared Zod schemas and types.
- Scan report contract and status behavior.
- Any persistence or history mechanism.
- Existing mock fixtures and whether they are test-only or explicitly for a demo mode.

Rules:

1. Use existing typed contracts and API endpoints wherever available.
2. Create a small frontend API/service layer instead of scattering raw fetch calls across components.
3. Handle loading, empty, partial, failed, and error states explicitly.
4. Do not invent endpoint URLs, request fields, or response properties.
5. Do not show fake scan completion, fake findings, fake activity, or fake metric totals as real.
6. If an endpoint/data capability does not exist, provide an honest empty/CLI-first state and report the limitation.
7. Do not add a database or backend architecture as part of this frontend-only scope unless a minimal integration change is strictly necessary and already supported by the repository's design.
8. If sample fixtures are used for visual development, label them clearly as sample/demo data and ensure production UI does not silently use them as real data.

---

# 13. Motion, Three.js, and scroll implementation

Inspect current dependencies and reuse them where possible.

Preferred tools:

- Three.js / React Three Fiber for true 3D.
- GSAP + ScrollTrigger for pinned/horizontal/stacked scroll sequences if needed and compatible with the current stack.
- Existing Framer Motion/Motion for smaller UI transitions when already present.

Do not add duplicate animation libraries without a clear technical reason. Install dependencies only in the correct local npm workspace, never globally.

## 13.1 Scroll behavior

- Use sticky positioning for simple overlaps.
- Use ScrollTrigger for genuine pinned horizontal sequences where appropriate.
- Keep native browser scrolling functional.
- Do not hijack the mouse wheel globally.
- Ensure reverse scrolling works.
- Recalculate measurements on resize/content changes.
- Avoid sticky/pin layout bugs and document-height jumps.
- Clean up triggers/contexts on component unmount and route changes.
- Support React Strict Mode.

## 13.2 Three.js performance

- Lazy-load heavy scenes.
- Pause scenes when outside the viewport.
- Limit device pixel ratio where appropriate.
- Reuse geometries/materials where possible.
- Dispose GPU resources correctly.
- Avoid unnecessary React re-renders.
- Avoid an uncontrolled number of particles and lights.
- Provide a useful fallback when WebGL is unavailable.
- Respect reduced-motion preferences.

## 13.3 Reduced motion

When `prefers-reduced-motion: reduce` is active:

- Disable or simplify continuous rotations and particle movement.
- Replace intense pinned transitions with direct, readable content progression.
- Keep all content accessible without motion.
- Avoid smooth-scroll behavior that makes navigation uncomfortable.

---

# 14. Responsive design

The design must be intentional at desktop, tablet, and mobile sizes.

Test at minimum:

- 1440px desktop.
- 1024px tablet/compact desktop.
- 768px tablet/small laptop.
- 390px mobile.

## Landing page

- Desktop gets the full cinematic 3D scenes, pinned horizontal sequence, overlapping cards, and chapter rail.
- Tablet reduces particle density and adjusts typography and camera framing.
- Mobile recomposes the hero; reduce or disable expensive 3D features; use a touch-friendly/stacked process section; keep content readable; prevent accidental horizontal overflow.

## Application pages

- Sidebar becomes a usable mobile drawer or compact navigation.
- Tables become responsive rows/cards or an accessible horizontally scrollable table where appropriate.
- Findings detail panels fit the viewport.
- Forms use full-width controls and clear labels.
- Theme toggle remains accessible.

Never let decorative 3D scenes or pinned animations prevent users from reaching content.

---

# 15. Accessibility and interaction standards

- Use semantic headings and landmarks.
- Provide keyboard-accessible navigation and controls.
- Add visible focus indicators.
- Use accessible labels for icon-only controls.
- Ensure tooltips are not the only way to access essential information.
- Maintain contrast in both themes.
- Do not rely on color alone for diagnostic states.
- Ensure hover-only content has a click/touch/keyboard equivalent.
- Respect reduced motion.
- Ensure forms have labels, validation messages, and meaningful error associations.
- Use appropriate table semantics when presenting tabular scan data.

---

# 16. Suggested reusable component architecture

Adapt these names to existing project conventions. Avoid duplicating existing components.

Possible shared components:

- `PublicNavbar`
- `AppShell`
- `AppSidebar` / `MobileNavigation`
- `AppHeader`
- `ThemeProvider` or central theme controller
- `ThemeToggle`
- `PageHeader`
- `StatusBadge`
- `SeverityBadge`
- `EmptyState`
- `ErrorState`
- `LoadingSkeleton`
- `CodeBlock`
- `TerminalWindow`
- `ScanSummary`
- `FindingsList`
- `FindingDetail`
- `FilterBar`
- `Confirm/feedback components` only where required

Potential page components:

- `LandingPage`
- `DashboardPage`
- `NewScanPage`
- `ScanHistoryPage`
- `ScanResultsPage`
- `SettingsPage`

Potential service layer (only where needed):

- `scanService`
- `settingsService` or `flagsmithConfigService`
- Shared typed API client

Keep components small enough to maintain, but do not fragment every heading or wrapper into its own component.

---

# 17. Implementation order — execute all in this task

Complete the task in a coordinated sequence, without stopping after only the first page:

### Step A — Foundation

- Inspect existing structure and actual backend/API capabilities.
- Establish route structure and shared app shell.
- Establish semantic design tokens.
- Implement default-dark persistent theme system and toggle.

### Step B — Public homepage

- Refine existing hero and 3D interactions.
- Implement scroll chapters, overlap, horizontal process, stacked diagnostics, second 3D scene, FlagRadar concept, CLI showcase, CTA/footer.
- Ensure landing page supports both themes.

### Step C — Application shell and core pages

- Dashboard.
- New Scan.
- Scan History.
- Scan Results.
- Settings / Integrations.
- Real API/service integration where the repository supports it.
- Honest empty/CLI-first states where it does not.

### Step D — Theme completeness

Audit every implemented route, overlay, menu, form, code block, badge, and 3D scene in both themes. Do not leave isolated dark-only components in light mode.

### Step E — Responsive/accessibility/performance

Test the layouts, motion behavior, focus states, WebGL fallback, reduced motion, and cleanup.

### Step F — Verification

Run the real project checks and manually inspect the running app.

Do not declare completion if only the landing page is finished. The deliverable is all six core page types plus the shared theme and navigation systems.

---

# 18. Testing and browser verification

Inspect `package.json` files to discover the actual scripts. Run available relevant checks, such as:

- Build.
- Typecheck.
- Lint.
- Tests.
- Format check.

Do not invent script names. Run the appropriate workspace-level and root-level commands based on the repository configuration.

Start the local development server and inspect the rendered application in a real browser if browser tooling is available.

Verify:

### Routing

- `/` loads.
- `/dashboard` loads directly and through navigation.
- `/scans/new` loads directly and through navigation.
- `/scans` loads directly and through navigation.
- `/scans/:scanId` loads with a real valid ID and handles an invalid ID gracefully.
- `/settings` loads directly and through navigation.

### Themes

- First visit is dark.
- Toggle switches both ways.
- Refresh preserves preference.
- Route navigation preserves theme.
- All six pages render correctly in both themes.
- All 3D scenes respond to theme changes.
- No visible theme flash on startup.

### Homepage interactions

- Node hover and click selection.
- Deselect/reset behavior.
- Hero scroll transformation.
- Horizontal pinned process and reverse scroll.
- Stacked diagnostic cards and reverse scroll.
- Source-to-environment interactions.
- FlagRadar hover/click interactions.
- Chapter progress rail.
- Mobile behavior and reduced-motion behavior.

### Application behavior

- Dashboard real-data/empty/error states.
- New Scan validation and actual supported action or CLI-first instructions.
- Scan History filtering and navigation.
- Scan Results finding selection/filtering and status semantics.
- Settings instructions/status and credential security.

### Visual checks

At minimum inspect both themes at 1440px and 390px. Also check 1024px/768px where feasible. Check for horizontal page overflow, clipping, text contrast, sticky/pinned layout defects, layout shifts, and console errors.

Do not claim browser verification if it was not actually performed. Report any parts that could not be tested.

---

# 19. Explicitly out of scope — do not implement now

The following pages/features belong to a later phase. Do not create their routes, navigation links, or placeholder pages in this task:

1. **Repository Management** — proposed future route `/repositories`.
2. **Standalone FlagRadar page** — proposed future route `/flag-radar`.
3. **Environment Comparison page** — proposed future route `/environments/compare`.
4. **Authentication pages** — `/login` and `/signup`.

Do not expand scope into these pages. The homepage may contain a conceptual FlagRadar section, and New Scan/Settings may include only the environment controls necessary for existing functionality.

---

# 20. Final acceptance criteria

The task is complete only when all of the following are true:

- [ ] Exactly the six core page types are implemented and reachable.
- [ ] Existing routes and teammate functionality are preserved.
- [ ] The public landing page retains the FlagDoctor identity and has a polished interactive 3D hero.
- [ ] A second distinct 3D source-to-environment scene is implemented or the limitation is clearly reported.
- [ ] Horizontal pinned scrolling works on desktop and has a mobile adaptation.
- [ ] At least one incoming section overlaps the preceding section intentionally.
- [ ] Diagnostic cards stack and reverse correctly.
- [ ] The FlagRadar visualization is clearly presented as conceptual unless backed by a real feature.
- [ ] Dashboard has real-data and honest empty/error states.
- [ ] New Scan uses actual supported capabilities and never fakes a completed scan.
- [ ] Scan History uses actual history data where available and honest empty states otherwise.
- [ ] Scan Results respects the real scan report contract and partial/failed semantics.
- [ ] Settings preserves the `FLAGSMITH_TOKEN` security model and never stores secrets in browser storage.
- [ ] Dark mode is the first-visit default.
- [ ] Light mode uses the Soft Botanical / Technical palette.
- [ ] Theme preference persists across refreshes and routes.
- [ ] Every page and every Three.js scene is theme-aware.
- [ ] Responsive behavior works at the target sizes.
- [ ] Reduced-motion and keyboard accessibility are addressed.
- [ ] Build, typecheck, lint, tests, and format checks pass where available.
- [ ] Browser verification is completed or limitations are stated honestly.
- [ ] No out-of-scope pages were created.
- [ ] No Git or remote operations were performed.

---

# 21. Final report required from the agent

When implementation and verification are finished, provide:

1. **Repository inspection:** frontend framework, router, styling system, current API/backend capabilities discovered.
2. **Pages:** routes and functionality implemented for each of the six core pages.
3. **Homepage:** all major sections, Three.js scenes, hover/click interactions, pinned/horizontal/overlapping scroll behavior.
4. **Theme system:** tokens, default-dark initialization, toggle locations, persistence, light-theme palette, and theme-aware 3D work.
5. **Data integration:** exact existing endpoints/services used; clearly identify any CLI-only or unsupported workflows and the honest UI fallback implemented.
6. **Security:** how Flagsmith credentials remain protected.
7. **Files:** major files created/modified and any non-frontend changes with justification.
8. **Dependencies:** packages added/removed and why.
9. **Verification:** exact commands and pass/fail results for build, typecheck, lint, tests, and format check.
10. **Browser checks:** routes, interactions, responsive breakpoints, and both themes actually inspected.
11. **Known limitations:** remaining issues, visual compromises, or capabilities that require a future backend phase.
12. **Scope confirmation:** explicitly confirm that Repository Management, standalone FlagRadar, Environment Comparison, Login, and Signup pages were not implemented.

## Final instruction

Implement the complete six-page FlagDoctor core frontend in this one task. Make the landing page cinematic and interactive, make the application pages genuinely useful, and make dark/light mode consistent everywhere. Preserve the current project architecture and the actual capabilities of the scanner. Do not fabricate data or functionality. Work locally only and leave Git operations to the developer.
