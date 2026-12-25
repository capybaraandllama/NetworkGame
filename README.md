# Ghostroute

A browser game about intercepting traffic across a 6×6 relay network.

The source splits a 10–30 packet message and sends it to the sink one or more
times. You place four probability-based malware listeners on relay nodes and
try to recover every unique packet across the transmissions.

## Run locally

No build step or dependencies are needed for the game itself.

```bash
cd NetworkGame
python3 -m http.server 8000
```

Open <http://localhost:8000/>.

## Rules

- **Grid:** 6×6 nodes. The source and sink spawn on separate border cells.
- **Message:** 10–30 uniquely numbered packets.
- **Copies:** Easy sends 5 copies, Standard sends 3, Hard sends 1.
- **Deck:** Four listeners are drawn from a deck. Each listener has a
  per-packet interception probability (35–68%).
- **Routing:** Every packet chooses an online neighbor at random, heavily
  weighted toward nodes closer to the sink. Packets take independent routes.
- **Interception:** A listener rolls once for each packet that reaches its node.
  A packet only counts once; duplicate catches do not add progress.
- **Node load:** Each relay has a capacity of 5–9 packets per copy. If it goes
  over capacity, it goes offline for the next copy. Offline nodes route nothing
  and cannot catch packets.
- **Win condition:** Recover all unique packets to reconstruct the full message.
  Otherwise, the result grades your coverage.

The **Forecast** overlay runs a passive route-density simulation. It is useful
for finding likely choke points before committing listeners, but it is only an
estimate.

## Project structure

- `index.html` — game shell and UI markup
- `src/styles.css` — the console visual system and responsive layout
- `src/logic.js` — routing, node load, interception, and mission simulation
- `src/game.js` — rendering, interaction, packet animation, and results
- `scripts/build-artifact.py` — inlines the source into a body-only page
  fragment for the Artifact publisher (`ghostroute-artifact.html`)

## Notes on the simulation model

A copy is prepared in one pass: routes are generated using breadth-first
distances to the sink, listener rolls are resolved in packet-arrival order, and
node overloads are timestamped when capacity is first exceeded. The UI then
plays the prepared event timeline. This keeps the result deterministic within a
copy, makes "Skip copy" safe, and lets the animation show exactly the same
outcomes the simulation recorded.
