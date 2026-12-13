# Test build

The core loop of the product, running entirely in the browser on the real engine:

**Coach:** programs list → the builder in three parts → the final program → Excel file to print, or send to the client app.

1. **Cut sheet.** One form with every program setting: length, cycles, training days, and the style and structure of each workout. From it the engine builds the blank program, and the blank Excel file can be downloaded.
2. **Exercises.** The coach fills each line of each workout. The cut-sheet numbers can be changed per line.
3. **Confirm.** The whole program is read back, settings and exercises together. Nothing is final until the coach confirms.

**Client:** today → the workout runner (one set at a time, rest timer, clocks for timed blocks) → workout done → program and progress → settings (best lifts, look).

It exists so the flow can be tested by hand before the full apps are built. It has no accounts and no server: one browser plays the coach and one test client, and data stays in that browser.

```
npm install
npm run check     # typecheck, build, render every screen, then drive the built app end to end in a simulated browser
npm run build     # writes dist/: index.html, app.js, exercises.json
```

- `src/logic.ts` — the plan behind the three parts, `sync()` (keeps each workout's lines in step with the cut sheet) and `toDraft()`, which turns the plan into the engine's program draft. A line with no exercise becomes an engine open slot. No programming rules live in the app.
- `src/App.tsx` — the screens. Colours, fonts and corners come from `packages/design-tokens/themes.json`.
- `src/shims/crypto.ts` — a browser stand-in for the hash function the engine uses.

Not in this build: accounts and sign-in, coach and client on separate devices, forms and signing, payments, video, the clients list, exercise swaps, and the native iOS and Android apps.
