# Use a client-side Vite + React + TypeScript SPA for the HTML UI

Although the initial request asked for an "HTML UI", the trainer must coordinate multi-hand splits up to four hands, separate El Cortez Double-Deck (`NDAS`/`DAS`) and 6-Deck (`DAS`) Basic Strategy tables, face-down pitch visibility rules, three isolated skill drills, and rule-filtered statistical heatmaps. We decided to use a 100% client-side Vite + React + TypeScript single-page application persisted in browser `localStorage` (with JSON export/import) and zero backend, providing strict type safety and unit-testable domain logic while still compiling to static HTML, CSS, and JavaScript.

## Considered Options

- **Zero-build vanilla HTML/CSS/JS**: Opens directly via `file://` without `npm`, but manual DOM state synchronization across split hands, hidden pitch cards, and interactive analytics matrices is error-prone and harder to unit-test.
- **Full-stack application with a backend database**: Adds unnecessary server and deployment complexity for a single-player trainer whose session statistics fit cleanly in `localStorage` with JSON backup.
