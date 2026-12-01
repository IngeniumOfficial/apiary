---
"@apiary-dev/solid": minor
---

Target SolidJS 2. The widgets now require `solid-js` and `@solidjs/web` v2, ship
ESM only (Solid 2 is ESM-only), and drop the `classList` prop — `classList` is a
compile error on native elements in Solid 2, so use the per-part class props and
render props instead.
