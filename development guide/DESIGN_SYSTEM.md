# Eventline Design System

This guide documents the existing visual foundation in [shared/styles.css](../shared/styles.css) and [shared/Portal.jsx](../shared/Portal.jsx), plus proposed rules for new features. Both portals must feel like the same product. Existing CSS is the source of truth; do not introduce an unrelated theme.

## 1. Complete current color palette

| Color | Hex | Use |
|---|---|---|
| Ink | `#17213A` | Main text, inputs, buttons |
| Canvas | `#F6F7FB` | Page background |
| Surface | `#FFFFFF` | Cards, header, inputs, inverse text |
| Muted | `#66718A` | Body descriptions, secondary text |
| Primary | `#5145C9` | Primary actions, links, eyebrow labels |
| Hero base | `#211B53` | Dark purple hero background |
| Hero glow | `#6358D7` | Hero radial gradient |
| Hero body | `#D6D2FF` | Text on hero |
| Hero eyebrow | `#BCB4FF` | Small labels on hero |
| Ticket border | `#AAA1FF` | Dashed ticket accent |
| Ticket surface | `#FFFFFF0D` | Translucent white (about 5% opacity) |
| Button border | `#D7DCE8` | Secondary buttons |
| Input border | `#D5DAE5` | Form fields |
| Focus ring | `#A69EFF` | Keyboard focus |
| Header border | `#E1E4EE` | Dashboard divider |
| Card border | `#E0E4ED` | Account and module cards |
| Error text | `#9C2639` | Validation/error alerts |
| Error surface | `#FFF0F1` | Error background |
| Error border | `#F5CCD2` | Error outline |

The current CSS also uses transparent for the radial gradient and currentColor for role badge borders. Disabled buttons use 0.65 opacity. The current palette does not define success or warning colors; proposed additions for team approval: success text #166534 on #F0FDF4, warning text #92400E on #FFFBEB. Never use color alone to convey status. Check contrast before adopting a new combination.

For future refactoring, define semantic CSS variables in shared/styles.css (e.g. --color-primary, --color-ink, --color-canvas, --color-surface, --color-muted). Existing CSS currently uses literal values; these variables are proposed, not already implemented. Avoid changing the existing palette without team agreement.

## 2. Typography

Font stack: Inter, system-ui, sans-serif. Inter is not bundled or explicitly loaded by the current project; system fallback applies if unavailable.

| Element | Existing specification |
|---|---|
| Brand | 24px / 800 / -1px tracking; 20px on mobile |
| Role badge | 11px uppercase / 1px tracking; 9px mobile |
| Hero heading | clamp(42px, 5vw, 76px), line-height 1.04, -3px tracking; mobile 40px / -1px |
| Form heading | 34px, -1.2px tracking |
| Dashboard H1 | 42px, -2px tracking |
| Eyebrow | 12px / 800 / 2px tracking / uppercase |
| Body | Inherited default size (normally 16px), paragraph line-height 1.65 |
| Form label | 14px / 650 |
| Primary button | Inherited size / 700 |
| Link | Inherited size / 650 |
| Password toggle | 13px |
| Form switch text | 14px |

Proposed new screens: use one H1 per page, H2 for sections (24px/700), H3 for cards (18px/650), body 16px and metadata 14px. Avoid arbitrary font sizes or extra font families.

## 3. Layout and spacing
- Dashboard max width 1040px, centered, section padding 60px 24px.
- Header padding 22px clamp(20px, 5vw, 72px); white background and bottom border.
- Authentication layout: min-height 100vh, two columns minmax(320px, .95fr) 1.05fr; form card max 420px.
- Breakpoint at 740px: auth layout becomes single column, hero ticket hidden; hero padding 28px and form area 34px 22px.
- Existing cards: white, 1px border, radius 14px, padding 24px.
- Existing modules grid: repeat(auto-fit, minmax(200px, 1fr)), gap 14px.
- Form gap 18px, label gap 8px; input padding 14px, radius 9px.
- Proposed spacing scale for new screens: 4, 8, 12, 16, 24, 32, 48, 60px. Prefer 24px page gutters and 16px card gaps. Do not add heavy shadows; existing cards are flat and bordered.
- Test at 360px, 740px, 1024px and 1440px. Avoid horizontal page overflow; tables may scroll within a labeled region.

## 4. Existing component patterns

| Component/pattern | Rule |
|---|---|
| Primary action | button.primary, purple fill, white text, 15px padding, 9px radius inherited, 700 weight |
| Secondary action | Default button: white, ink text, 1px border, 11px 16px padding, 9px radius |
| Link | Purple text; use React Router Link for internal navigation |
| Input | Associated label, full width, white fill, 14px padding, 9px radius |
| Focus | 3px #A69EFF outline, 2px offset; preserve keyboard focus |
| Error | .error, role="alert", error colors, 12px padding, 8px radius |
| Brand | .brand with Eventline wordmark and role badge |
| Account/card | .account and .modules > div, existing white bordered card styling |
| Loading | .center for full-screen session restoration; disable submit while pending |
| Ticket motif | .ticket, dashed border, radius 16px, padding 24px; decorative hero only |

Example:
```jsx
<section className="account">
  <h2>Event details</h2>
  <form onSubmit={handleSubmit}>
    <label>Event title<input name="title" required /></label>
    {error && <p className="error" role="alert">{error}</p>}
    <button className="primary" disabled={busy}>
      {busy ? 'Saving…' : 'Save event'}
    </button>
  </form>
</section>
```
This is an illustrative JSX fragment; supply state and handlers in the actual component.

## 5. Rules for future features
These are proposed conventions, not claims that all components already exist.

- Reuse existing CSS and extract reusable React components into shared/components/ when multiple screens need them. Keep feature-only styles scoped; avoid additional global selectors and inline color literals. Do not introduce another UI framework or icon package without team agreement.
- Keep primary actions purple in both portals. Use one dominant primary action per form or card action group; secondary actions use outlined buttons. Destructive actions must be clearly labeled and confirmed when irreversible.
- Organizer pages: dashboard shell, clear page heading, event-management forms, tables and action buttons. Attendee pages: event discovery cards, search/filter controls, event detail, booking and feedback flows. Preserve shared brand and visual language.
- Event card proposal: consistent 16:9 image crop, title, date, venue, category, price/availability and clear action. Use a neutral placeholder if no image; do not invent event data.
- Tables: semantic table markup, descriptive headers, empty state, compact row actions, responsive overflow.
- Forms: visible labels, meaningful validation, explicit required fields, keyboard navigation, submit loading state; never rely on placeholder as label. Show useful error messages without exposing internal details.
- Provide loading, empty, error, success and disabled states. Announce meaningful async updates with appropriate live regions.
- Use semantic buttons for actions, links for navigation, visible focus, descriptive image alt text, and accessible names for icon buttons. Maintain WCAG AA contrast (4.5:1 normal text, 3:1 large text); verify actual combinations rather than assuming all current colors pass.
- Dialogs, if introduced, need focus management, Escape dismissal where appropriate, accessible title and focus restoration. Use a consistent icon style and avoid decorative clutter.
- Reuse AuthContext/request and ProtectedRoute for authenticated flows. UI role hiding is not a substitute for backend authorization.
- Review both portals on desktop/mobile before merging any shared CSS change.

## 6. UI PR checklist
- [ ] Existing brand, palette and type hierarchy preserved.
- [ ] Shared patterns reused; no unrelated global CSS changes.
- [ ] Mobile, tablet and desktop checked.
- [ ] Labels, keyboard focus, contrast and interactive states verified.
- [ ] Loading, empty, error and success states covered.
- [ ] Both applications build and existing login/dashboard still work.

References: [actual stylesheet](../shared/styles.css), [existing portal](../shared/Portal.jsx), [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [React](https://react.dev/).
