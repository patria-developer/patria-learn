# F3. Platform kit

- **New:** 43 parts in the Classroom look, from buttons and form fields to course cards and lesson pages. Each works in light and dark, and on a phone.
- **For builders:** import each part from its own file, such as `@patria/platform-kit/parts/button`. Then a page only downloads what it uses. They take no class names and no styles, so a page can't restyle them.
- **For builders:** the live previews are at `/kit`. A new part needs a preview, or its test fails.
- **For builders:** shadcn's own files don't follow our rules. After `shadcn add`, rebuild the part on our colors. The tests catch what's left.
