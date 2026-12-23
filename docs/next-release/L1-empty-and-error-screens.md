# L1. Empty, error and "not allowed" screens

- **New:** `/admin` tells a member who isn't an admin that only admins can open it, and what they can do instead.
- **Fixed:** the short message while the site itself is down, also for a moment during a release, can be read on a phone.
- **Fixed:** every message about something that didn't get saved says why, and stops showing once it's no longer true.
- **For builders:** an answer that isn't the site's own, such as a page of nginx or Cloudflare, comes back from `change()` as `too-long`, `blocked` or `offline`. Give each a sentence.
