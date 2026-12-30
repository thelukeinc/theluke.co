# Luke Inc

The source for **[theluke.co](https://theluke.co/)** — a static, single-page portfolio built with HTML, CSS and vanilla JavaScript. No frameworks, no build step, no dependencies.

The page opens with a one-off glitch title card, then a blank grey sheet. As you scroll, the sheet fades to ink and unfolds into the **“Always Thinking....”** hero, where the lime dot-matrix glitch show kicks in. Keep going and you land on the grey contact section, where glitches leak back in from the top edge. The page ends where it began.

## What's inside

- **Load-in** — a brief full-screen title card where the headline glitches in over the grey, then fades back to the blank page. The real hero “Always Thinking....” headline stays hidden by CSS for the whole load-in window — gated on `.is-booting` and on the card's own presence via `:has(.boot)`, with a CSS-timed reveal backstop — so the two versions can never overlap. It is skipped for reduced motion, deep links and restored scroll positions; any scroll, key press or pointer press skips it, dropping the card headline instantly and absorbing the click so nothing hidden underneath can be activated. If `js/main.js` fails to load or throws while booting, the page fails open to the static hero instead of leaving content hidden.
- **Hero (`#intro`)** — a 300vh scroll “runway” with a sticky, viewport-sized stage. Scroll progress drives the grey → ink fade, staggered headline rows, the “Online” status, tagline, CTA and scroll cue. Once unfolded, CSS layers add ghost headline slices, glitch bars, scanlines, a sweeping scan band, RGB text-shadow buzz, a flickering status and bobbing dots.
- **Edge glitches** — the blank grey page leaks glitch bars out of its bottom edge; the contact section mirrors it with bars and a falling scan band at its top. All three glitch zones share a 6.3s cadence so they feel like one signal.
- **Contact (`#contact`)** — email link with a Copy button, social links, a pre-filled `mailto:` contact form (name, email, project brief) that opens the visitor's mail app, and a footer with a back-to-top link. No data touches a server, and without JavaScript the form still falls back to a `mailto:` action rather than putting answers in the URL.
- **Responsive & touch-friendly** — tested from 320px phones up to wide desktops, including short landscape phones. Microcopy is kept at 11px+ and tap targets at ~44px on touch screens, with safe-area padding for notched devices.
- **Accessible** — semantic landmarks, skip link, visible focus styles (keyboard focus into the nav always reveals it, even after scrolling hid it), labelled form fields, `aria-hidden` decorative layers, live regions for form and copy feedback, and full support for `prefers-reduced-motion`. Falls back to a static hero when JavaScript is off or fails to boot.
- **SEO ready** — description, canonical, robots, Open Graph and Twitter cards, JSON-LD (`WebSite`, `WebPage`, `Person`), web manifest, icons, `robots.txt`, `sitemap.xml` and a custom `404.html`.

## Files

```text
.
├── index.html          Homepage: head/SEO meta, hero, contact form, footer
├── 404.html            Standalone error page (inline CSS, no JS)
├── css/
│   └── style.css       All homepage styles: tokens, layout, glitches, responsive
├── js/
│   └── main.js         Load-in card, scroll unfold timeline, glitch clones, parallax, reveals, form, copy
├── favicon.svg         Scalable favicon
├── apple-touch-icon.png
├── icon-192.png        Web manifest icons
├── icon-512.png
├── og-image.png        1200×630 social share image
├── site.webmanifest    Web app manifest (name, colours, icons)
├── robots.txt          Crawler rules + sitemap location
├── sitemap.xml         Single-URL sitemap
├── _headers            Cloudflare Pages response headers
├── LICENSE             MIT licence text
└── README.md
```

## Run locally

The site is fully static. Open `index.html` directly, or serve the folder so root-relative links and the manifest behave as they would in production:

```bash
python3 -m http.server 4173
# → http://localhost:4173/
# 404 page: http://localhost:4173/404.html
```

### Cloudflare Pages (Git-connected)

The site lives at **[github.com/thelukeinc/theluke.co](https://github.com/thelukeinc/theluke.co)** (`main` branch). In Cloudflare Pages, choose **Connect to Git → GitHub → thelukeinc/theluke.co**, then deploy with:

- **Production branch:** `main`
- **Build command:** *(none — leave blank)*
- **Build output directory:** `/` (root)

Cloudflare serves `404.html` for unknown routes automatically and applies `_headers`. Attach `theluke.co` as the custom domain in Pages → Custom domains. Alternatively, upload `theluke-co-cloudflare-pages.zip` via **Direct Upload** with the same settings.

Any static host works (Netlify, Cloudflare Pages, GitHub Pages, Vercel, S3 + CDN, nginx, Apache). Point your host's 404 handler at `404.html`:

- **Apache:** `ErrorDocument 404 /404.html`
- **Nginx:** `error_page 404 /404.html;`
- **Netlify / Cloudflare Pages / GitHub Pages:** served automatically from `404.html`.

## Customising

- **Copy:** headlines, tagline, contact text and footer live directly in `index.html`. The email address appears in the contact link, the Copy button (`data-copy`), the form's `action`, the `mailto:` hand-off and fallback message in `js/main.js`, and the JSON-LD `email` — update all of them if it changes. Social links in `.contact__socials` point to GitHub (`https://github.com/thelukeinc`), Hugging Face (`https://huggingface.co/TheLukeinc`) and Substack (`https://thelukeinc.substack.com/`) — swap in your profile URLs.
- **Colours:** design tokens sit at the top of `css/style.css` (`--grey`, `--ink`, `--paper`, `--accent` lime, `--mint`). The 404 page keeps its own matching tokens in its `<style>` block.
- **Unfold timing:** `TIMELINE` near the top of `js/main.js` holds the scroll-progress beats (grey → ink, status, aside, cue, index, headline rows, `.is-grey` and `.is-unfolded` thresholds). Stage height (runway length) is `.intro` in `css/style.css`.
- **Load-in timing:** `LOAD_IN_TIMING` in `js/main.js` (hold, normal fade, skip fade) mirrors the `--boot-*` custom properties at the top of `css/style.css`; change both together.
- **Glitch rhythm:** keyframes in CSS sections 08, 09 and 11 share a 6.3s `steps(1, end)` cycle; `think-dot` bobs the headline dots.
- **Domain & SEO:** canonical, Open Graph, Twitter and JSON-LD URLs all point at `https://theluke.co/`. Update them (plus `robots.txt`, `sitemap.xml` and `_headers`) if the site moves. The sitemap's `<lastmod>` and the JSON-LD `WebPage.dateModified` match the latest content change; refresh both when the page is edited. `404.html` is marked `noindex, follow` so errors stay out of search results.
- **404 layout:** `.code` in `404.html` renders the 404s; ghost copies are duplicated in the markup and animated purely with CSS.

## Notes

- Fonts (Archivo, IBM Plex Mono, Instrument Serif) load from Google Fonts. The layout falls back to system fonts if they are blocked.
- The contact form has no backend. With JavaScript, `js/main.js` trims each field before calling `reportValidity()` (so whitespace-only answers are rejected) and then composes a `mailto:` link with the subject and body pre-filled. Without JavaScript, the form's `action="mailto:hello@theluke.co"` handles the hand-off natively, and native `required` / `type="email"` checks apply in both modes. The Copy button uses the Clipboard API, falls back to a hidden textarea + `execCommand("copy")` when unavailable (for example on insecure origins), and announces the result in a live region.
- If `js/main.js` is blocked, missing or throws during boot, the `<html>` enhancement classes are removed and the CSS fallback shows the static hero, copy button hidden, with the contact section intact.
- Reduced-motion visitors get the finished hero immediately — no scroll runway, glitches, parallax or reveal delays — and `js/main.js` adapts live if the preference changes.
- Browser support: current evergreen browsers (Chrome, Edge, Firefox, Safari). Styling uses modern CSS features (`clamp()`, `svh`, `clip-path`, `mask-image`, `overflow: clip`, `mix-blend-mode`) without CSS nesting, so older browsers simply lose some polish rather than the content.

## License

[MIT](LICENSE) © 2026 Luke Chulack (Luke Inc). You're free to use, copy, modify and share this code; please keep the copyright and permission notice in `LICENSE`.
