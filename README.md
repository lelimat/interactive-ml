# interactive-ml
Material of the Interactive Machine Learning website and video courses

# Interactive ML Website

This is a mostly static educational website. Public pages are generated into the project root so existing URLs such as `linear-regression.html` continue to work.

## Shared Head Content

Edit common `<head>` content in:

```text
partials/head.html
```

Use this file for site-wide tags only, such as:

- Google Analytics / `gtag`
- charset and viewport
- favicon links
- other tags that should appear on every page

Keep page-specific SEO and assets in each page template, including:

- `<title>`
- meta description
- canonical URL
- Open Graph / social preview tags
- page-specific CSS or JavaScript

## Build The Static Site

Editable page templates live in:

```text
src/pages/
```

Regenerate the public root HTML files with:

```bash
python3 scripts/build.py
```

The build replaces this marker in each template:

```html
<!-- INCLUDE: head.html -->
```

with the contents of `partials/head.html`.

## Add A New Static Page

1. Add the new template to `src/pages/`, preserving the URL path you want.
2. Put `<!-- INCLUDE: head.html -->` inside the `<head>`.
3. Keep the page's `<title>`, description, canonical, page CSS, and page scripts directly in that template.
4. Run `python3 scripts/build.py`.

## Local Preview

After building, preview the generated root files with:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000/`.
