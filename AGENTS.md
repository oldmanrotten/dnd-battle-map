# Dungeon Map

The TanStack Start root and index routes live in `src/routes`. Encounter features live in `src/dungeon`:

- `DungeonMap.tsx` coordinates the toolbar, roster, map settings, and saved session.
- `MapCanvas.tsx` owns pointer capture and the viewport transform. Token positions and grid spacing are stored in image pixels and transformed together with the map.
- `TokenPanel.tsx` renders the floating statistics panel and edit form.
- `session.ts` defines the encounter data and its browser-local IndexedDB store. Uploaded images are stored as blobs and displayed using temporary object URLs.
- `dungeon.css` contains the scoped workspace styles. Starter artwork lives in `public/dungeon` and was adapted from the supplied reference.

Keep session writes separate from transient drag feedback. Initialize browser-only APIs after hydration or from user events.
