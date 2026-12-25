export const GRID_SIZE = 6;
export const HOP_MS = 150;

export const DIFFICULTIES = {
  easy: {
    id: "easy",
    label: "EASY",
    copies: 5,
    listeners: 4,
    tagline: "Five transmissions",
    detail: "Five transmissions and four listeners. More chances to catch every packet.",
  },
  standard: {
    id: "standard",
    label: "STANDARD",
    copies: 3,
    listeners: 5,
    tagline: "Three transmissions",
    detail: "Three transmissions and five listeners. A balanced interception window.",
  },
  hard: {
    id: "hard",
    label: "HARD",
    copies: 1,
    listeners: 6,
    tagline: "One transmission",
    detail: "One transmission and six listeners. Every packet you miss is gone.",
  },
};

const LISTENER_DECK = [
  { key: "null-probe", code: "NP", name: "NULL PROBE", p: 0.35, color: "#7cc8ff", rarity: "COMMON" },
  { key: "packet-spike", code: "PS", name: "PACKET SPIKE", p: 0.4, color: "#78e7d2", rarity: "COMMON" },
  { key: "ghost-wire", code: "GW", name: "GHOST WIRE", p: 0.42, color: "#b9a2ff", rarity: "UNCOMMON" },
  { key: "mirror-tap", code: "MT", name: "MIRROR TAP", p: 0.45, color: "#f7c96b", rarity: "UNCOMMON" },
  { key: "rootkit", code: "RK", name: "ROOTKIT", p: 0.48, color: "#8de36f", rarity: "UNCOMMON" },
  { key: "deep-scope", code: "DS", name: "DEEP SCOPE", p: 0.52, color: "#ff9e7a", rarity: "RARE" },
  { key: "black-box", code: "BX", name: "BLACK BOX", p: 0.55, color: "#ff75ad", rarity: "RARE" },
  { key: "siphon", code: "SY", name: "SIPHON", p: 0.58, color: "#65e6b4", rarity: "RARE" },
  { key: "quantum-tap", code: "QT", name: "QUANTUM TAP", p: 0.62, color: "#7da8ff", rarity: "EXOTIC" },
  { key: "oracle", code: "OR", name: "ORACLE", p: 0.68, color: "#ffcc5c", rarity: "EXOTIC" },
];

const OP_A = [
  "GLASS", "SILENT", "HOLLOW", "IRON", "AMBER", "BROKEN", "NORTH", "PALE",
  "DEAD", "BLACK", "RED", "SLOW", "COLD", "LAST",
];
const OP_B = [
  "CATHEDRAL", "MERIDIAN", "HARBOR", "CIRCUIT", "CASCADE", "WITNESS",
  "SIGNAL", "MIRROR", "ORCHARD", "RELAY", "STATIC", "LATTICE", "ECHO",
];

function mulberry32(seed) {
  let value = seed >>> 0;
  return function random() {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededRandom(seed) {
  return mulberry32(seed);
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function shuffle(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function weightedPick(rng, items, weights) {
  const total = weights.reduce((sum, value) => sum + value, 0);
  let roll = rng() * total;
  for (let i = 0; i < items.length; i += 1) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

export function rcToIndex(row, col, size = GRID_SIZE) {
  return row * size + col;
}

export function indexToRC(index, size = GRID_SIZE) {
  return { row: Math.floor(index / size), col: index % size };
}

export function nodeLabel(index, size = GRID_SIZE) {
  const { row, col } = indexToRC(index, size);
  return `${String.fromCharCode(65 + col)}${row + 1}`;
}

export function buildNeighbors(size = GRID_SIZE) {
  return Array.from({ length: size * size }, (_, index) => {
    const { row, col } = indexToRC(index, size);
    const neighbors = [];
    if (row > 0) neighbors.push(rcToIndex(row - 1, col, size));
    if (row < size - 1) neighbors.push(rcToIndex(row + 1, col, size));
    if (col > 0) neighbors.push(rcToIndex(row, col - 1, size));
    if (col < size - 1) neighbors.push(rcToIndex(row, col + 1, size));
    return neighbors;
  });
}

export function generateRelayGraph(rng, size = GRID_SIZE) {
  const count = size * size;
  const neighbors = Array.from({ length: count }, () => []);
  const edges = [];
  const edgeKeys = new Set();

  function edgeKey(a, b) {
    return a < b ? `${a}:${b}` : `${b}:${a}`;
  }

  function addEdge(a, b, kind = "link") {
    if (a === b) return false;
    if (neighbors[a].length >= 7 || neighbors[b].length >= 7) return false;
    const key = edgeKey(a, b);
    if (edgeKeys.has(key)) return false;
    edgeKeys.add(key);
    edges.push({ a, b, kind });
    neighbors[a].push(b);
    neighbors[b].push(a);
    return true;
  }

  // The spatial grid is the backbone, so the network always starts connected.
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const index = rcToIndex(row, col, size);
      if (col < size - 1) addEdge(index, index + 1, "grid");
      if (row < size - 1) addEdge(index, index + size, "grid");
    }
  }

  // Every relay gets a third link. Corners hold the only 2-degree nodes after
  // the grid pass, but the repair can also help any unusually sparse node.
  const candidates = [];
  for (let a = 0; a < count; a += 1) {
    for (let b = a + 1; b < count; b += 1) {
      if (!edgeKeys.has(edgeKey(a, b))) candidates.push([a, b]);
    }
  }
  const shuffledCandidates = shuffle(rng, candidates);
  let cursor = 0;

  for (let node = 0; node < count; node += 1) {
    if (neighbors[node].length >= 3) continue;
    for (let i = 0; i < shuffledCandidates.length; i += 1) {
      const [a, b] = shuffledCandidates[i];
      if (a !== node && b !== node) continue;
      if (neighbors[a].length >= 7 || neighbors[b].length >= 7) continue;
      if (!edgeKeys.has(edgeKey(a, b))) {
        addEdge(a, b, "link");
        break;
      }
    }
  }

  // Add a handful of relay links above the 3-degree floor. This produces the
  // requested 3–7 connections per node without flattening the graph into a
  // near-complete mesh.
  const extraBudget = randInt(rng, 14, 22);
  let extraAdded = 0;
  let attempts = 0;
  while (extraAdded < extraBudget && attempts < candidates.length * 3) {
    attempts += 1;
    const [a, b] = candidates[Math.floor(rng() * candidates.length)];
    if (neighbors[a].length >= 7 || neighbors[b].length >= 7) continue;
    if (edgeKeys.has(edgeKey(a, b))) continue;
    if (addEdge(a, b, "link")) extraAdded += 1;
  }

  // Repair any node left below the minimum by the random draw.
  for (let node = 0; node < count; node += 1) {
    if (neighbors[node].length >= 3) continue;
    for (let i = 0; i < shuffledCandidates.length; i += 1) {
      const [a, b] = shuffledCandidates[i];
      if (a !== node && b !== node) continue;
      if (neighbors[a].length >= 7 || neighbors[b].length >= 7) continue;
      if (!edgeKeys.has(edgeKey(a, b))) {
        addEdge(a, b, "link");
        break;
      }
    }
  }

  for (const list of neighbors) list.sort((a, b) => a - b);
  return { neighbors, edges };
}

export function bfsDistances(sink, online, neighbors = buildNeighbors()) {
  const distances = Array(neighbors.length).fill(Infinity);
  distances[sink] = 0;
  const queue = [sink];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const current = queue[cursor];
    for (const next of neighbors[current]) {
      if (!online[next] || distances[next] !== Infinity) continue;
      distances[next] = distances[current] + 1;
      queue.push(next);
    }
  }
  return distances;
}

export function routePacket(rng, source, sink, online, neighbors = buildNeighbors(), maxSteps = 90) {
  const distances = bfsDistances(sink, online, neighbors);
  if (distances[source] === Infinity) return [source];

  const path = [source];
  const visited = new Set([source]);
  let current = source;
  let steps = 0;

  while (current !== sink && steps < maxSteps) {
    const candidates = neighbors[current].filter(
      (next) => online[next] && distances[next] !== Infinity,
    );
    if (candidates.length === 0) break;

    let pool = candidates.filter((next) => !visited.has(next));
    if (pool.length === 0) pool = candidates;

    const weights = pool.map((next) => {
      if (distances[next] < distances[current]) return 12;
      if (distances[next] === distances[current]) return 1.1;
      return 0.12;
    });

    const next = weightedPick(rng, pool, weights);
    path.push(next);
    visited.add(next);
    current = next;
    steps += 1;
  }

  // A safety valve for pathological loops: finish on a shortest path.
  if (current !== sink) {
    let cursor = current;
    let guard = 0;
    while (cursor !== sink && guard < 40) {
      const candidates = neighbors[cursor].filter(
        (next) => online[next] && distances[next] === distances[cursor] - 1,
      );
      if (candidates.length === 0) break;
      cursor = candidates[0];
      path.push(cursor);
      guard += 1;
    }
  }

  return path;
}

function chooseEndpoints(rng, size, neighbors) {
  const border = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (row === 0 || col === 0 || row === size - 1 || col === size - 1) {
        border.push(rcToIndex(row, col, size));
      }
    }
  }

  const online = Array.from({ length: size * size }, () => true);
  const shuffledBorder = shuffle(rng, border);

  // Prefer a source/sink pair that is meaningfully far apart in the relay
  // graph, not just on opposite edges. Otherwise a random chord can turn the
  // whole operation into a one-hop courier run.
  for (const minDistance of [5, 4, 3, 2]) {
    for (const source of shuffledBorder) {
      const distances = bfsDistances(source, online, neighbors);
      const sinkPool = border.filter(
        (candidate) => candidate !== source && distances[candidate] >= minDistance,
      );
      if (sinkPool.length) {
        return { source, sink: pick(rng, sinkPool) };
      }
    }
  }

  const source = shuffledBorder[0];
  const sink = shuffledBorder.find((candidate) => candidate !== source) ?? (source + 1) % (size * size);
  return { source, sink };
}

function offlineTurnsFor(rng) {
  const roll = rng();
  if (roll < 0.38) return 1;
  if (roll < 0.68) return 2;
  if (roll < 0.86) return 3;
  if (roll < 0.96) return 4;
  return 5;
}

function drawListeners(rng, count) {
  return shuffle(rng, LISTENER_DECK)
    .slice(0, count)
    .map((card, index) => ({
      ...card,
      id: `${card.key}-${index}`,
      cardIndex: index,
      placedAt: null,
    }));
}

function makeCodeName(rng) {
  return `${pick(rng, OP_A)} ${pick(rng, OP_B)}`;
}

export class Mission {
  constructor(options = {}) {
    const difficulty = DIFFICULTIES[options.difficulty] ? options.difficulty : "standard";
    this.seed = options.seed ?? Math.floor(Math.random() * 0xffffffff);
    this.rng = mulberry32(this.seed);
    this.size = GRID_SIZE;
    this.difficulty = difficulty;
    this.copies = options.copies ?? DIFFICULTIES[difficulty].copies;
    this.copyIndex = 0;
    this.phase = "setup";
    this.codename = makeCodeName(this.rng);
    this.opNumber = String(randInt(this.rng, 100, 999));
    this.brief = [
      "Intercept the courier relay before the payload resolves.",
      "The source retransmits the same message. Every copy is another chance.",
      "A packet is recovered once. Duplicate intercepts do not help.",
    ][randInt(this.rng, 0, 2)];

    const graph = generateRelayGraph(this.rng, this.size);
    this.neighbors = graph.neighbors;
    this.edges = graph.edges;
    const { source, sink } = chooseEndpoints(this.rng, this.size, this.neighbors);
    this.source = source;
    this.sink = sink;
    this.totalPackets = randInt(this.rng, 20, 50);
    this.payload = Array.from({ length: this.totalPackets }, () =>
      randInt(this.rng, 0, 255).toString(16).padStart(2, "0").toUpperCase(),
    );

    this.nodes = Array.from({ length: this.size * this.size }, (_, index) => {
      const isEndpoint = index === source || index === sink;
      return {
        index,
        label: nodeLabel(index, this.size),
        capacity: isEndpoint ? Infinity : randInt(this.rng, 4, 7),
        usage: 0,
        offlineTurns: 0,
        online: true,
        listener: null,
        isSource: index === source,
        isSink: index === sink,
      };
    });

    const maxListeners = Math.max(
      4,
      ...Object.values(DIFFICULTIES).map((entry) => entry.listeners ?? 4),
    );
    this.deckCards = drawListeners(this.rng, maxListeners);
    this.listenerCount = options.listeners ?? DIFFICULTIES[difficulty].listeners ?? 4;
    this.cards = this.deckCards.slice(0, this.listenerCount);
    this.captured = new Set();
    this.catches = 0;
    this.duplicates = 0;
    this.overloadCount = 0;
    this.copiesSent = 0;
    this.lastPlan = null;
    this.forecastSeed = Math.floor(this.rng() * 0xffffffff);
  }

  get isComplete() {
    return this.copyIndex >= this.copies;
  }

  get isFullyIntercepted() {
    return this.captured.size === this.totalPackets;
  }

  get deployedCount() {
    return this.cards.filter((card) => card.placedAt !== null).length;
  }

  get allDeployed() {
    return this.deployedCount === this.cards.length;
  }

  deployCard(cardIndex, nodeIndex) {
    const card = this.cards[cardIndex];
    const node = this.nodes[nodeIndex];
    if (!card || !node || this.phase !== "setup") return { ok: false, reason: "invalid" };
    if (node.isSource || node.isSink) {
      return { ok: false, reason: "endpoint" };
    }
    if (node.listener && node.listener.cardIndex !== cardIndex) {
      return { ok: false, reason: "occupied" };
    }
    if (card.placedAt !== null && card.placedAt !== nodeIndex) {
      this.nodes[card.placedAt].listener = null;
    }
    if (node.listener && node.listener.cardIndex === cardIndex) {
      return { ok: true, unchanged: true };
    }
    card.placedAt = nodeIndex;
    node.listener = card;
    return { ok: true };
  }

  recallCard(cardIndex) {
    const card = this.cards[cardIndex];
    if (!card || card.placedAt === null) return false;
    this.nodes[card.placedAt].listener = null;
    card.placedAt = null;
    return true;
  }

  clearDeployment() {
    for (const card of this.cards) {
      if (card.placedAt !== null) {
        this.nodes[card.placedAt].listener = null;
        card.placedAt = null;
      }
    }
  }

  setListenerCount(count) {
    const next = Math.max(1, Math.min(this.deckCards.length, count));
    for (const card of this.cards.slice(next)) {
      if (card.placedAt !== null) {
        this.nodes[card.placedAt].listener = null;
        card.placedAt = null;
      }
    }
    this.listenerCount = next;
    this.cards = this.deckCards.slice(0, next);
    return next;
  }

  begin() {
    if (this.phase !== "setup" || !this.allDeployed) return false;
    this.phase = "running";
    return true;
  }

  planCopy() {
    if (this.copyIndex >= this.copies) return null;

    const copyNumber = this.copyIndex + 1;
    const online = this.nodes.map(
      (node) => node.isSource || node.isSink || node.offlineTurns <= 0,
    );
    const offlineAtStart = this.nodes
      .filter((node) => !online[node.index])
      .map((node) => node.index);

    const localUsage = Array(this.nodes.length).fill(0);
    const overloaded = new Map();
    const overloads = [];
    const visits = [];
    const packets = [];
    const newCaptureIds = new Set();
    const catches = [];
    let durationMs = 0;

    for (let packetId = 0; packetId < this.totalPackets; packetId += 1) {
      const path = routePacket(this.rng, this.source, this.sink, online, this.neighbors);
      const startDelay = Math.floor(this.rng() * 520) + (packetId % 7) * 32;
      packets.push({ id: packetId, path, startDelay, lost: path[path.length - 1] !== this.sink });
      durationMs = Math.max(durationMs, startDelay + Math.max(0, path.length - 1) * HOP_MS);

      for (let pathIndex = 1; pathIndex < path.length; pathIndex += 1) {
        const nodeIndex = path[pathIndex];
        if (nodeIndex === this.sink) continue;
        const time = startDelay + pathIndex * HOP_MS;
        const visit = { time, nodeIndex, packetId, pathIndex };
        visits.push(visit);
      }
    }

    visits.sort((a, b) => a.time - b.time || a.packetId - b.packetId);

    // Node load is charged in arrival order so an overload is timestamped at
    // the packet that actually tips the node over its limit.
    for (const visit of visits) {
      const nodeIndex = visit.nodeIndex;
      localUsage[nodeIndex] += 1;
      if (overloaded.has(nodeIndex)) continue;
      const capacity = this.nodes[nodeIndex].capacity;
      if (Number.isFinite(capacity) && localUsage[nodeIndex] > capacity) {
        overloaded.set(nodeIndex, visit.time);
      }
    }

    // The overload timestamp is the first packet over capacity; final usage is
    // retained for the log. The blackout duration is rolled separately when the
    // copy resolves.
    for (const [nodeIndex, firstTime] of overloaded.entries()) {
      const capacity = this.nodes[nodeIndex].capacity;
      const usage = localUsage[nodeIndex];
      const turns = offlineTurnsFor(this.rng);
      overloads.push({ time: firstTime, nodeIndex, turns, usage, capacity });
    }
    overloads.sort((a, b) => a.time - b.time);

    const rolled = new Set();

    for (const visit of visits) {
      const node = this.nodes[visit.nodeIndex];
      const card = node.listener;
      if (!card || !online[visit.nodeIndex]) continue;

      const rollKey = `${visit.packetId}:${visit.nodeIndex}`;
      if (rolled.has(rollKey)) continue;
      rolled.add(rollKey);

      if (this.rng() >= card.p) continue;

      const isNew = !this.captured.has(visit.packetId) && !newCaptureIds.has(visit.packetId);
      if (isNew) newCaptureIds.add(visit.packetId);
      visit.catch = {
        cardIndex: card.cardIndex,
        cardCode: card.code,
        cardName: card.name,
        nodeLabel: node.label,
        isNew,
      };
      catches.push({
        time: visit.time,
        packetId: visit.packetId,
        nodeIndex: visit.nodeIndex,
        nodeLabel: node.label,
        cardCode: card.code,
        cardName: card.name,
        isNew,
      });
    }

    return {
      copyNumber,
      packets,
      visits,
      catches,
      overloads,
      online,
      offlineAtStart,
      localUsage,
      nextOffline: overloads.map((entry) => ({ nodeIndex: entry.nodeIndex, turns: entry.turns })),
      newCaptureIds: [...newCaptureIds],
      lostCount: packets.filter((packet) => packet.lost).length,
      durationMs: durationMs + 320,
      totalVisits: visits.length,
    };
  }

  applyCopy(plan) {
    if (!plan) return;
    for (const packetId of plan.newCaptureIds) {
      this.captured.add(packetId);
    }
    this.catches += plan.catches.length;
    this.duplicates += plan.catches.filter((event) => !event.isNew).length;
    this.overloadCount += plan.overloads.length;

    const nextOffline = new Map(plan.nextOffline.map((entry) => [entry.nodeIndex, entry.turns]));
    for (const node of this.nodes) {
      if (node.isSource || node.isSink) {
        node.offlineTurns = 0;
        node.online = true;
        continue;
      }
      if (nextOffline.has(node.index)) {
        node.offlineTurns = nextOffline.get(node.index);
      } else if (node.offlineTurns > 0) {
        node.offlineTurns -= 1;
      }
      node.usage = plan.localUsage[node.index];
      node.online = node.offlineTurns === 0;
    }

    this.copyIndex += 1;
    this.copiesSent = this.copyIndex;
    if (this.copyIndex >= this.copies) this.phase = "complete";
    this.lastPlan = plan;
  }

  forecast(samples = 320) {
    const online = this.nodes.map(() => true);
    const rng = mulberry32(this.forecastSeed);
    const counts = Array(this.nodes.length).fill(0);
    for (let sample = 0; sample < samples; sample += 1) {
      const path = routePacket(rng, this.source, this.sink, online, this.neighbors);
      for (let i = 1; i < path.length - 1; i += 1) {
        counts[path[i]] += 1;
      }
    }
    const max = Math.max(...counts, 1);
    return counts.map((count, index) => ({
      nodeIndex: index,
      count,
      intensity: count / max,
    }));
  }
}

export function createMission(options = {}) {
  return new Mission(options);
}

export const deck = LISTENER_DECK;
