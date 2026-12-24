# L8. Light and dark

- **New:** a button in the header switches between light and dark, and the browser remembers the choice. Other tabs of the site that are open follow.
- **Changed:** the site starts in light. Before, it followed the device and couldn't be changed. The browser extension Dark Reader leaves the site alone. The docs and the progress board (`bun run docs`) are always light.
- **For builders:** `ModeSwitch` in the kit is the button, and `lib/page-mode.ts` is the one place that sets the mode of a page. In a site test, `showIn(page, "dark")` shows a page in dark. `colorScheme` no longer changes anything.
