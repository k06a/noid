# NOID — Gravity Breaker

A brick-breaker crossed with an invader shooter, set among planets, stars and black holes whose
gravity bends the ball, every bullet and every falling bonus. Pixel art, retro-futurism, one HTML file.

**Play: https://k06a.github.io/noid/**

- Swipe anywhere to move the ship (mouse / arrows on desktop). The field sizes itself to any screen.
- Fire is automatic (tap FIRE or press F to toggle). Enemies and structures drop ammo types (arrows, rockets,
  homing swarms, cluster shells, ricochet discs, laser, plasma, lightning, railgun, singularity bombs) and gun
  upgrades: barrels ×2/×3/×5 and +1/+2/+3, fire rate ×2/×3/×5.
- Black holes catch what flies past: bullets circle them, the ball swings round and peels away, and a dead-centre
  hit tunnels straight through and comes out faster.
- Space stations are built from modules: cut a module off from every reactor and it breaks away and blows.
- Dyson spheres, asteroid belts, ringed planets, binary stars, black holes with real lensing. The sky is alive:
  bodies pull on each other, orbit, collide and chip into fragments; stars go supernova; black holes strip
  matter off whatever strays close, swallow it and merge. Squadrons hold orbit around all of them.
- Endless rounds: 3 generated waves, then a boss. Before each round pick 1 of 3 sectors
  (Assault / Fortress / Anomaly) from a catalogue of 360 difficulties (35 modifiers × 5 tiers, combined).

A top-10 leaderboard with names is kept on the device.

## Build

```
npm ci
npm run build      # dist/index.html — the whole game in one file
npm run dev        # dist/dev.html   — readable, unminified
npm test           # headless-Chrome smoke test of the packed build
```

The packer (`tools/build.mjs`) lays the file out in order of use so the game starts before the
document has finished loading: boot loader → engine + title → gameplay → bosses + music. Each chunk is
minified with a shared top-level name cache, compressed with **Zopfli** (raw deflate) and inflated in
the browser with `DecompressionStream`.

Releases are git tags (`vX.Y.Z`); every push to `main` is deployed to GitHub Pages by the workflow in
`.github/workflows/pages.yml`.
