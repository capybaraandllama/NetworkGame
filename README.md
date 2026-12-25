# Ghostroute

A browser game about intercepting traffic across a 6×6 relay graph.

The source splits a 20–50 packet message and sends it to the sink one or more
times. You place a difficulty-scaled deck of probability-based malware listeners
on relay nodes and try to recover every unique packet across the transmissions.
Relays that overload stay dark for 1–5 copies, so traffic can be forced to reroute
or disappear entirely.

## Run locally

No build step or dependencies are needed for the game itself.

```bash
cd NetworkGame
python3 -m http.server 8000
```

Open <http://localhost:8000/>.

## Rules

- **Relay graph:** 6×6 nodes arranged on a grid, connected as a graph. Every
  node has 3–7 links, including long-range links across the board. The source
  and sink spawn on separate border cells at least four graph hops apart.
- **Message:** 20–50 uniquely numbered packets.
- **Copies:** Easy sends 5 copies, Standard sends 3, Hard sends 1.
- **Deck:** Easy draws four listeners, Standard draws five, and Hard draws six.
  Changing difficulty before the transfer resizes the active deck.
  Each listener has a per-packet interception probability (35–68%).
- **Routing:** Every packet chooses a connected online relay at random, heavily
  weighted toward nodes closer to the sink. Packets take independent routes.
  Hover or tap a node to trace its links.
- **Interception:** A listener rolls once for each packet that reaches its node.
  A packet only counts once; duplicate catches do not add progress.
- **Node load:** Each relay has a capacity of 4–7 packets per copy. If it goes
  over capacity, it gets a randomly rolled blackout of 1–5 following copies.
  Offline nodes route nothing and cannot catch packets.
- **Win condition:** Recover all unique packets to reconstruct the full message.
  Otherwise, the result grades your coverage.

The **Forecast** overlay runs a passive route-density simulation across the
relay graph. It is useful for finding likely choke points before committing
listeners, but it is only an estimate.

## Views and instructions

The board opens in **FLOAT** view: nodes are laid out with a deterministic
force-directed pass, and edges connect their actual graph links. Use the
**GRID / FLOAT** switch above the board to compare layouts. The grid view keeps
the same graph and game rules; only the drawing changes.

A **How to play** panel sits in the right-hand rail, with a **Full Brief**
button for the longer field manual. Hover or tap any relay to highlight its
links and inspect its capacity, load, and listener.

## Project structure

- `index.html` — game shell and UI markup
- `src/styles.css` — the console visual system and responsive layout
- `src/logic.js` — routing, node load, interception, and mission simulation
- `src/game.js` — rendering, interaction, packet animation, and results
- `scripts/build-artifact.py` — inlines the source into a body-only page
  fragment for the Artifact publisher (`ghostroute-artifact.html`)

## Notes on the simulation model

A copy is prepared in one pass: routes are generated using breadth-first
distances to the sink over the relay graph, listener rolls are resolved in
packet-arrival order, and node overloads are timestamped when capacity is first
exceeded. The UI then plays the prepared event timeline. This keeps the result deterministic within a
copy, makes "Skip copy" safe, and lets the animation show exactly the same
outcomes the simulation recorded.
