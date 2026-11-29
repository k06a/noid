# NOID — Gravity Breaker

A brick-breaker crossed with an invader shooter, set among planets, stars and black holes whose
gravity bends the ball, every bullet and every falling bonus. Pixel art, retro-futurism, one HTML file.

**Play: https://k06a.github.io/noid/**

- Swipe anywhere to fly the ship — sideways and up and down inside the lower band (mouse / arrows or WASD on
  desktop); hit the ball on the way up to smash it. The field sizes itself to any screen.
- The ball leaves the ship at once; it only sticks while the magnet power-up is running. A column on the left
  shows every power-up in effect with a bar that drains as it runs out.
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

- Boosts multiply (×2 on top of ×3 is ×6), wingmen and shockwave bombs drop too; 18 kinds of enemies, among them
  homing seekers, shield projectors, rams, healers, spinners and thieves that snatch falling bonuses.
- Speed view: during warps and fire-rate boosts the lens widens, and steering banks the whole view into the turn.

- Every boss leaves three space capsules to open by hand. Five rarities — common, rare, epic, legendary, cosmic —
  each revealed by a climb of ever wilder effects; what is inside (barrels, fire rate, hull, wingmen forever,
  burning balls…) lasts for the rest of the run.

- Hangar: four ships to choose from (unlocked by clearing rounds), each with its own hull, guns and number of
  artifact slots. Artifacts are found in boss capsules, kept between runs, and compared stat by stat
  (fire rate, damage, blast radius, hull, luck, barrels) before being fitted into the limited slots.

A top-10 leaderboard with names is kept on the device.

## Build

```
npm ci
npm run build      # dist/index.html — the whole game in one file
npm run dev        # dist/dev.html   — readable, unminified
npm test           # headless-Chrome smoke test of the packed build
node tools/assets.mjs   # regenerate favicon, icons and the link preview (assets/) from the game itself
```

The packer (`tools/build.mjs`) lays the file out in order of use so the game starts before the
document has finished loading: boot loader → engine + title → gameplay → bosses + music. Each chunk is
minified with a shared top-level name cache, compressed with **Zopfli** (raw deflate) and inflated in
the browser with `DecompressionStream`.

Releases are git tags (`vX.Y.Z`); every push to `main` is deployed to GitHub Pages by the workflow in
`.github/workflows/pages.yml`.
