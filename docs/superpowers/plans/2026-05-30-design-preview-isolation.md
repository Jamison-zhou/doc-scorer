# Design Preview Isolation

## Goal

Remove non-production design preview pages from the Next.js production route tree while preserving the files as design reference material.

## Tasks

1. Move `app/design-preview/` out of the `app/` route tree.
2. Preserve the preview source files under `docs/design-preview-app/`.
3. Add a short note explaining that these files are archived references, not production routes.
4. Verify that production build no longer lists `/design-preview` routes.
