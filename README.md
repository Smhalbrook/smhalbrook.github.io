# it from bit — Stephanie Halbrook

A personal site built around John Wheeler's *"it from bit"*: reality emerges from information, and observation helps decide what becomes real.

- **Home** is a quiet field of points — stars and data at once. Near your pointer (or finger) they snap to a lattice and become bits.
- **Portfolio, Journal, About** are faint nodes in the field. Selecting one opens it as a layer over the field.
- **Text resolves when observed**: titles start as encoded noise and collapse into meaning on hover, focus, tap, or after a moment in view. The real text is always in the page for screen readers and no-JS readers.
- **Depth on demand**: glance (title) → summary → full project/entry (with optional dashboard).

Plain HTML/CSS/JS. No framework. No build step is needed to *view* it — `index.html` is already generated.

## Structure

```
index.html            GENERATED — don't edit by hand
template.html         page layout (edit for structure)
css/style.css         design system (colors, fonts, spacing as CSS custom properties)
js/field.js           the star/data field (canvas)
js/resolve.js         the "resolve" reveal
js/dashboard.js       dashboard container (Plotly + iframe renderers)
js/app.js             routing, focus, keyboard, reduced-motion toggle
content/projects/*.md portfolio projects
content/journal/*.md  journal entries
content/about.md      About text
content/data/*.json   chart data for dashboards
content/manifest.json GENERATED list of all content
build.js              zero-dependency build: content/ + template.html → index.html
```

## Edit on GitHub

You can update the live site without running any tools on your computer:

1. Open the file you want in [`content/`](https://github.com/Smhalbrook/smhalbrook.github.io/tree/main/content) — projects live in `content/projects/`, journal entries in `content/journal/`, About is `content/about.md`, and chart data is in `content/data/`.
2. Click the pencil icon to edit.
3. Make your changes, then **Commit changes** to the `main` branch.

The site rebuilds and goes live in about a minute. If something looks off, check the **Actions** tab in the repo for the latest deploy.

To add a new project, create a file like `content/projects/04-my-project.md` (the number sets the default order) with this front matter at the top:

```markdown
---
title: My Project
date: 2026-12-01
order: 4
tags: [forecasting, SQL]
summary: "One or two sentences — the second layer of depth."
dashboard: my-chart              # optional: uses content/data/my-chart.json
dashboard_title: "Weekly volume"  # optional
---

## The question
Full write-up in Markdown.
```

Then commit. You can still run `node build.js` locally first if you want to preview.

## Add a project

1. Create `content/projects/04-my-project.md` (the number sets the default order; the slug is the rest of the name):

   ```markdown
   ---
   title: My Project
   date: 2026-12-01
   order: 4
   tags: [forecasting, SQL]
   summary: "One or two sentences — the second layer of depth."
   dashboard: my-chart              # optional: uses content/data/my-chart.json
   dashboard_title: "Weekly volume"  # optional
   ---

   ## The question
   Full write-up in Markdown: headings, **bold**, *italic*, `code`, lists, > quotes, [links](https://example.com).
   ```

2. Run `node build.js` (Node 18+; no `npm install` needed).
3. Done — the card appears in Portfolio. Deep link: `index.html#project-my-project`.

**Dashboard data** (`content/data/my-chart.json`):

```json
{ "label": "Source: …", "x": ["Jan","Feb"],
  "series": [ { "name": "Actual", "y": [10, 12], "style": "points" },
              { "name": "Trend",  "y": [10, 11], "style": "line" } ] }
```

The build also writes a plain data table under every chart, so the numbers are readable without JavaScript or if the chart CDN is offline. To embed something else (Tableau, Looker, Observable, a Plotly HTML export…), paste a dashboard container straight into a project's Markdown — raw HTML blocks (a tag at the start of a line, ending at a blank line) pass through untouched:

```html
<figure class="dashboard" data-embed="iframe" data-src="https://…">
  <figcaption class="dashboard__caption"><span class="dashboard__title">My dashboard</span></figcaption>
  <div class="dashboard__mount"></div>
</figure>
```

New chart types can be added with `Dashboard.register('name', (figure, data) => { … })` in `js/dashboard.js`.

## Add a journal entry

Create `content/journal/2026-12-05-some-title.md`:

```markdown
---
title: Some Title
date: 2026-12-05
summary: "What this entry is about."
---

Your entry in Markdown.
```

Run `node build.js`. Entries are sorted newest first.

## Edit About

Edit `content/about.md`, then `node build.js`.

## Change the look

Everything visual lives in the custom properties at the top of `css/style.css`: `--accent` (the single accent color), `--bg`, `--font-mono`, `--font-read`, the type scale and spacing. The field reads `--accent` automatically.

## Preview locally

Open `index.html` directly, or serve the folder (recommended):

```bash
python3 -m http.server 8000   # then visit http://localhost:8000
```

## Deploy

**Netlify (drag and drop):** go to <https://app.netlify.com/drop> and drop the whole `it-from-bit-site` folder. Done.

**GitHub Pages:** every push to `main` (and any manual run from the **Actions** tab) rebuilds the site from `content/` and publishes it to <https://smhalbrook.github.io/>. Editing a Markdown file on GitHub is enough — you do not have to run `node build.js` or commit `index.html`.

**Any static host** (Cloudflare Pages, Vercel, S3): upload the folder as-is. If the host can run a build, set the build command to `node build.js` and the output directory to `.`.

## Accessibility & motion

- Works without JavaScript: all sections render as a normal scrolling page.
- Keyboard: Tab through everything; arrow keys move between field nodes; Enter opens; Esc returns to the field. Focus is moved into each section and back to its node.
- Respects `prefers-reduced-motion`, plus an in-page **Reduce motion** toggle (remembered per browser). With motion off, text appears already resolved and the field is still.
- Nothing is ever hidden behind the effect: every title resolves by itself after a moment in view, and the top navigation is always plainly labeled.

## Placeholder content

All projects, journal entries, the About text and the chart data are placeholders, labeled as such. Replace them before publishing.
