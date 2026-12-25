# N1. Colors, type and corners

- **Changed:** every page has the colors of the new look: white in light, deep blue in dark, darker edges on buttons and fields, and a softer red in dark.
- **Changed:** text comes in six sizes. Buttons, fields and labels are a little larger, lesson text is 17 px, and a field on a touch screen is 17 px.
- **Changed:** plain corners are 8 px, cards have no shadow, and everything has the same focus ring, also fields.
- **Changed:** the pictures that apps show for a link have a white ground.
- **For builders:** use `text-meta`, `text-ui`, `text-read`, `text-card-title`, `text-h2` and `text-title`; `bun run check` stops other sizes. [design.md](../design.md) says which prototype name is which kit token. New: `--destructive-soft`, `--success`, `--brand-ink`, `shadow-dialog`, `rounded-leaf-cover` and `rounded-leaf-front`, none used by a page yet except `shadow-dialog`.
