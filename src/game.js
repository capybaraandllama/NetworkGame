import {
  DIFFICULTIES,
  HOP_MS,
  createMission,
  indexToRC,
  seededRandom,
} from "./logic.js";

const $ = (id) => document.getElementById(id);
const dom = {
  opStamp: $("opStamp"),
  opId: $("opId"),
  operationName: $("operationName"),
  briefText: $("briefText"),
  sourceLabel: $("sourceLabel"),
  sinkLabel: $("sinkLabel"),
  packetTotal: $("packetTotal"),
  copiesTotal: $("copiesTotal"),
  progressCount: $("progressCount"),
  progressBar: $("progressBar"),
  progressFill: $("progressFill"),
  packetStrip: $("packetStrip"),
  board: $("board"),
  boardFrame: $("boardFrame"),
  canvas: $("packetCanvas"),
  edgeCanvas: $("edgeCanvas"),
  stateEyebrow: $("stateEyebrow"),
  stateTitle: $("stateTitle"),
  copyCounter: $("copyCounter"),
  forecastBtn: $("forecastBtn"),
  skipBtn: $("skipBtn"),
  viewSwitch: document.querySelector(".view-switch"),
  forecastState: $("forecastState"),
  forecastCopy: $("forecastCopy"),
  forecastList: $("forecastList"),
  cards: $("cards"),
  deployCount: $("deployCount"),
  deckHint: $("deckHint"),
  sendBtn: $("sendBtn"),
  sendLabel: $("sendLabel"),
  clearBtn: $("clearBtn"),
  logList: $("logList"),
  logDot: $("logDot"),
  toast: $("toast"),
  footerSeed: $("footerSeed"),
  boardHint: $("boardHint"),
  helpBtn: $("helpBtn"),
  manualBtn: $("manualBtn"),
  helpOverlay: $("helpOverlay"),
  helpClose: $("helpClose"),
  helpDone: $("helpDone"),
  resultOverlay: $("resultOverlay"),
  resultOp: $("resultOp"),
  resultTitle: $("resultTitle"),
  resultSubtitle: $("resultSubtitle"),
  gradeRing: $("gradeRing"),
  gradeValue: $("gradeValue"),
  resultStats: $("resultStats"),
  resultFraction: $("resultFraction"),
  resultStrip: $("resultStrip"),
  payloadVerdict: $("payloadVerdict"),
  replayBtn: $("replayBtn"),
  reviewBtn: $("reviewBtn"),
  newBtn: $("newBtn"),
};

const ctx = dom.canvas.getContext("2d");
const edgeCtx = dom.edgeCanvas.getContext("2d");
const difficultyButtons = [...document.querySelectorAll("[data-difficulty]")];
const viewButtons = [...document.querySelectorAll("[data-view]")];
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const ui = {
  mission: null,
  phase: "setup",
  difficulty: "standard",
  selectedCard: null,
  forecastOn: false,
  forecastData: null,
  captured: new Set(),
  freshPackets: new Set(),
  nodeEls: [],
  nodeCenters: [],
  liveUsage: [],
  eventTimeline: [],
  eventIndex: 0,
  currentAnimation: null,
  activeCopyNumber: 0,
  toastTimer: null,
  freshTimer: null,
  activeModal: null,
  previousFocus: null,
  generation: 0,
  effects: [],
  canvasWidth: 0,
  canvasHeight: 0,
  edgeWidth: 0,
  edgeHeight: 0,
  hoverNode: null,
  inspectNode: null,
  view: "float",
  floatLayout: null,
  lastResult: null,
  helpSeen: false,
};

/* Utilities ------------------------------------------------------------- */

function pad2(value) {
  return String(value).padStart(2, "0");
}

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function colorWithAlpha(hex, alpha) {
  const value = hex.replace("#", "");
  if (value.length !== 6) return `rgba(115, 236, 208, ${alpha})`;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function toast(message, options = {}) {
  dom.toast.textContent = message;
  dom.toast.classList.toggle("warn", Boolean(options.warn));
  dom.toast.classList.add("visible");
  window.clearTimeout(ui.toastTimer);
  ui.toastTimer = window.setTimeout(() => {
    dom.toast.classList.remove("visible");
  }, options.duration ?? 2800);
}

function updateNodeCenters() {
  resizeCanvas();
  if (!ui.nodeEls.length) return;
  const frameRect = dom.boardFrame.getBoundingClientRect();
  ui.nodeCenters = ui.nodeEls.map((el) => {
    const rect = el.getBoundingClientRect();
    return {
      x: rect.left - frameRect.left + rect.width / 2,
      y: rect.top - frameRect.top + rect.height / 2,
    };
  });
  drawEdges();
}

function resizeEdgeCanvas() {
  const rect = dom.boardFrame.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(rect.width * dpr);
  const height = Math.round(rect.height * dpr);
  if (dom.edgeCanvas.width !== width || dom.edgeCanvas.height !== height) {
    dom.edgeCanvas.width = width;
    dom.edgeCanvas.height = height;
  }
  edgeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ui.edgeWidth = rect.width;
  ui.edgeHeight = rect.height;
}

function drawEdges() {
  if (!edgeCtx) return;
  resizeEdgeCanvas();
  edgeCtx.clearRect(0, 0, ui.edgeWidth, ui.edgeHeight);
  const mission = ui.mission;
  if (!mission || ui.nodeCenters.length !== mission.nodes.length) return;

  const activeNode = ui.hoverNode ?? ui.inspectNode;
  const hasActive = Number.isInteger(activeNode);
  const nodeWidth = ui.nodeEls[0]?.getBoundingClientRect().width ?? 0;
  const trim = nodeWidth * 0.46;

  edgeCtx.save();
  edgeCtx.globalCompositeOperation = "lighter";
  for (const edge of mission.edges) {
    const from = ui.nodeCenters[edge.a];
    const to = ui.nodeCenters[edge.b];
    if (!from || !to) continue;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length <= trim * 2 + 1) continue;
    const ux = dx / length;
    const uy = dy / length;
    const x1 = from.x + ux * trim;
    const y1 = from.y + uy * trim;
    const x2 = to.x - ux * trim;
    const y2 = to.y - uy * trim;
    const incident = hasActive && (edge.a === activeNode || edge.b === activeNode);

    let alpha;
    let width;
    if (incident) {
      alpha = 0.58;
      width = 1.3;
    } else if (hasActive) {
      alpha = edge.kind === "grid" ? 0.035 : 0.02;
      width = 0.6;
    } else {
      alpha = edge.kind === "grid" ? 0.18 : 0.12;
      width = 0.82;
    }

    edgeCtx.beginPath();
    edgeCtx.moveTo(x1, y1);
    edgeCtx.lineTo(x2, y2);
    edgeCtx.strokeStyle = colorWithAlpha("#73ecd0", alpha);
    edgeCtx.lineWidth = width;
    edgeCtx.shadowBlur = incident ? 5 : 0;
    edgeCtx.shadowColor = incident ? "rgba(115, 236, 208, 0.5)" : "transparent";
    edgeCtx.stroke();
  }
  edgeCtx.restore();
}

function resizeCanvas() {
  const rect = dom.boardFrame.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.round(rect.width * dpr);
  const height = Math.round(rect.height * dpr);
  if (dom.canvas.width !== width || dom.canvas.height !== height) {
    dom.canvas.width = width;
    dom.canvas.height = height;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ui.canvasWidth = rect.width;
  ui.canvasHeight = rect.height;
}

/* Mission setup -------------------------------------------------------- */

function setDifficultyUI() {
  for (const button of difficultyButtons) {
    button.setAttribute(
      "aria-pressed",
      button.dataset.difficulty === ui.difficulty ? "true" : "false",
    );
  }
}

function startNewMission(difficulty = ui.difficulty) {
  ui.generation += 1;
  ui.mission = createMission({ difficulty });
  ui.difficulty = difficulty;
  ui.phase = "setup";
  ui.selectedCard = null;
  ui.forecastOn = false;
  ui.forecastData = null;
  ui.captured = new Set();
  ui.freshPackets.clear();
  ui.liveUsage = Array(ui.mission.nodes.length).fill(0);
  ui.eventTimeline = [];
  ui.eventIndex = 0;
  ui.currentAnimation = null;
  ui.activeCopyNumber = 0;
  ui.effects = [];
  ui.hoverNode = null;
  ui.inspectNode = null;
  ui.floatLayout = null;
  ui.lastResult = null;
  closeModal(dom.helpOverlay, { restore: false });
  closeModal(dom.resultOverlay, { restore: false });
  clearCanvas();
  setDifficultyUI();
  setBoardGradient();

  dom.logList.innerHTML = "";
  addLog("system", `Operation <strong>${escapeHtml(ui.mission.codename)}</strong> loaded.`);
  addLog(
    "system",
    `Source <strong>${ui.mission.nodes[ui.mission.source].label}</strong> → sink <strong>${ui.mission.nodes[ui.mission.sink].label}</strong>. ${ui.mission.totalPackets} packets.`,
  );
  const degrees = ui.mission.neighbors.map((list) => list.length);
  addLog(
    "system",
    `Relay graph live: <strong>${ui.mission.edges.length} links</strong>, ${Math.min(...degrees)}–${Math.max(...degrees)} per node.`,
  );
  addLog(
    "system",
    `Deck drawn: <strong>${ui.mission.cards.map((card) => card.name).join(", ")}</strong>.`,
  );
  addLog("system", "Awaiting listener deployment.");

  renderAll();
}

function getFloatLayout() {
  if (!ui.floatLayout) ui.floatLayout = computeFloatingLayout(ui.mission);
  return ui.floatLayout;
}

function positionForNode(index) {
  if (ui.view === "float") {
    const point = getFloatLayout()[index];
    return { x: point.x * 100, y: point.y * 100 };
  }
  const node = ui.mission.nodes[index];
  return {
    x: ((node.index % ui.mission.size) + 0.5) / ui.mission.size * 100,
    y: (Math.floor(node.index / ui.mission.size) + 0.5) / ui.mission.size * 100,
  };
}

function setBoardGradient() {
  const source = positionForNode(ui.mission.source);
  const sink = positionForNode(ui.mission.sink);
  dom.boardFrame.style.setProperty("--source-x", `${source.x}%`);
  dom.boardFrame.style.setProperty("--source-y", `${source.y}%`);
  dom.boardFrame.style.setProperty("--sink-x", `${sink.x}%`);
  dom.boardFrame.style.setProperty("--sink-y", `${sink.y}%`);
}

function computeFloatingLayout(mission) {
  const rng = seededRandom((mission.seed ^ 0x9e3779b9) >>> 0);
  const count = mission.nodes.length;
  const positions = Array.from({ length: count }, (_, index) => ({
    x: 0.5,
    y: 0.5,
  }));
  const pinned = new Map([
    [mission.source, { x: 0.1, y: 0.5 }],
    [mission.sink, { x: 0.9, y: 0.5 }],
  ]);

  for (const [index, point] of pinned) positions[index] = { ...point };
  for (let index = 0; index < count; index += 1) {
    if (pinned.has(index)) continue;
    const angle = (index / count) * Math.PI * 2 + rng() * 0.45;
    const radius = 0.16 + rng() * 0.29;
    positions[index] = {
      x: 0.5 + Math.cos(angle) * radius,
      y: 0.5 + Math.sin(angle) * radius,
    };
  }

  const k = Math.sqrt(1 / count) * 1.05;
  const margin = 0.075;
  let temperature = 0.075;

  for (let iteration = 0; iteration < 430; iteration += 1) {
    const fx = Array(count).fill(0);
    const fy = Array(count).fill(0);

    for (let a = 0; a < count; a += 1) {
      for (let b = a + 1; b < count; b += 1) {
        let dx = positions[b].x - positions[a].x;
        let dy = positions[b].y - positions[a].y;
        let distance = Math.hypot(dx, dy);
        if (distance < 0.001) {
          dx = (rng() - 0.5) * 0.01;
          dy = (rng() - 0.5) * 0.01;
          distance = Math.hypot(dx, dy) || 0.001;
        }
        const force = (k * k) / distance * 0.62;
        const ux = dx / distance;
        const uy = dy / distance;
        fx[a] -= ux * force;
        fy[a] -= uy * force;
        fx[b] += ux * force;
        fy[b] += uy * force;
      }
    }

    for (const edge of mission.edges) {
      const dx = positions[edge.b].x - positions[edge.a].x;
      const dy = positions[edge.b].y - positions[edge.a].y;
      const distance = Math.hypot(dx, dy) || 0.001;
      const force = (distance * distance) / k * 0.82;
      const ux = dx / distance;
      const uy = dy / distance;
      fx[edge.a] += ux * force;
      fy[edge.a] += uy * force;
      fx[edge.b] -= ux * force;
      fy[edge.b] -= uy * force;
    }

    for (let index = 0; index < count; index += 1) {
      if (pinned.has(index)) continue;
      fx[index] += (0.5 - positions[index].x) * 0.018;
      fy[index] += (0.5 - positions[index].y) * 0.018;
      const force = Math.hypot(fx[index], fy[index]);
      if (force > 0.00001) {
        const step = Math.min(force, temperature);
        positions[index].x += (fx[index] / force) * step;
        positions[index].y += (fy[index] / force) * step;
      }
      positions[index].x = Math.min(1 - margin, Math.max(margin, positions[index].x));
      positions[index].y = Math.min(1 - margin, Math.max(margin, positions[index].y));
    }

    temperature *= 0.985;
  }

  // Hard collision pass. The floating view needs breathing room for circular
  // node pods and for edge lines to stay readable at every viewport size.
  const minDistance = 0.14;
  for (let pass = 0; pass < 90; pass += 1) {
    for (let a = 0; a < count; a += 1) {
      for (let b = a + 1; b < count; b += 1) {
        const dx = positions[b].x - positions[a].x;
        const dy = positions[b].y - positions[a].y;
        const distance = Math.hypot(dx, dy);
        if (distance >= minDistance) continue;
        const safeDistance = distance || 0.001;
        const overlap = (minDistance - safeDistance) / 2;
        const ux = (dx || 0.001) / safeDistance;
        const uy = (dy || 0.001) / safeDistance;
        if (!pinned.has(a)) {
          positions[a].x -= ux * overlap;
          positions[a].y -= uy * overlap;
        }
        if (!pinned.has(b)) {
          positions[b].x += ux * overlap;
          positions[b].y += uy * overlap;
        }
      }
    }
    for (let index = 0; index < count; index += 1) {
      if (pinned.has(index)) continue;
      positions[index].x = Math.min(1 - margin, Math.max(margin, positions[index].x));
      positions[index].y = Math.min(1 - margin, Math.max(margin, positions[index].y));
    }
  }

  return positions;
}

function syncViewButtons() {
  for (const button of viewButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.view === ui.view));
  }
}

function applyBoardView() {
  const floating = ui.view === "float";
  dom.board.classList.toggle("floating", floating);
  dom.boardFrame.classList.toggle("floating-view", floating);
  if (floating) {
    const layout = getFloatLayout();
    for (const [index, el] of ui.nodeEls.entries()) {
      el.style.left = `${layout[index].x * 100}%`;
      el.style.top = `${layout[index].y * 100}%`;
    }
  } else {
    for (const el of ui.nodeEls) {
      el.style.removeProperty("left");
      el.style.removeProperty("top");
    }
  }
  syncViewButtons();
  setBoardGradient();
  window.requestAnimationFrame(updateNodeCenters);
}

function setView(view) {
  if (ui.phase === "running") {
    toast("The view is locked while a transmission is in flight.", { warn: true });
    return;
  }
  if (view !== "grid" && view !== "float") return;
  if (ui.view === view) return;
  ui.view = view;
  applyBoardView();
  addLog("system", `Board view set to <strong>${view === "float" ? "floating graph" : "grid"}</strong>.`);
  toast(view === "float" ? "Floating graph view." : "Grid view.");
}

function renderAll() {
  renderMissionMeta();
  renderCards();
  renderBoard();
  renderProgress();
  renderForecast();
  renderActions();
  renderStatus();
  renderTopbarControls();
  updateNodeCenters();
}

function renderMissionMeta() {
  const mission = ui.mission;
  if (!mission) return;
  dom.opStamp.textContent = `OP-${mission.opNumber}`;
  dom.opId.textContent = `OP-${mission.opNumber}`;
  dom.operationName.textContent = mission.codename;
  dom.briefText.textContent = mission.brief;
  dom.sourceLabel.textContent = mission.nodes[mission.source].label;
  dom.sinkLabel.textContent = mission.nodes[mission.sink].label;
  dom.packetTotal.innerHTML = `${pad2(mission.totalPackets)}<small> PKT</small>`;
  dom.copiesTotal.textContent = pad2(mission.copies);
  dom.footerSeed.textContent = `NET ${mission.seed.toString(16).toUpperCase().padStart(8, "0").slice(-8)}`;
  dom.copyCounter.textContent =
    ui.phase === "running" && ui.activeCopyNumber
      ? `${pad2(ui.activeCopyNumber)} / ${pad2(mission.copies)}`
      : ui.phase === "complete"
        ? `${pad2(mission.copies)} / ${pad2(mission.copies)}`
        : `— / ${pad2(mission.copies)}`;
}

function nodeAriaLabel(node) {
  const links = ui.mission?.neighbors[node.index]?.length ?? 0;
  const parts = [`Node ${node.label}`, `${links} linked relays`];
  if (node.isSource) parts.push("source endpoint");
  else if (node.isSink) parts.push("sink endpoint");
  else parts.push(`capacity ${node.capacity} packets`);
  if (node.listener) {
    parts.push(`${node.listener.name} listener at ${Math.round(node.listener.p * 100)} percent`);
  }
  if (ui.phase === "setup" && node.listener) parts.push("tap to recall");
  if (node.offlineTurns > 0) {
    parts.push(`offline for ${node.offlineTurns} more cop${node.offlineTurns === 1 ? "y" : "ies"}`);
  }
  return parts.join(", ");
}

function nodeMarkup(node) {
  const classes = ["node"];
  if (node.isSource) classes.push("source", "endpoint");
  if (node.isSink) classes.push("sink", "endpoint");
  if (node.listener) classes.push("has-listener");
  if (
    ui.phase === "setup" &&
    ui.selectedCard !== null &&
    !node.isSource &&
    !node.isSink &&
    !node.listener
  ) {
    classes.push("deploy-target");
  }

  const style = node.listener
    ? ` style="--listener-color:${node.listener.color}"`
    : "";
  const heat = ui.forecastData
    ? ` style="--heat:${ui.forecastData[node.index].intensity.toFixed(3)}"`
    : "";

  if (node.isSource || node.isSink) {
    const kind = node.isSource ? "SRC" : "SNK";
    const side = node.isSource ? "INGRESS" : "EGRESS";
    const topRight = node.isSource ? "ENTRY" : "EXIT";
    return `
      <button type="button" class="${classes.join(" ")}" data-node="${node.index}"
        aria-label="${escapeHtml(nodeAriaLabel(node))}">
        <span class="node-heat"${heat}></span>
        <span class="node-top"><span class="node-id">${node.label}</span><span class="node-cap">${topRight}</span></span>
        <span class="endpoint-ring" aria-hidden="true"></span>
        <span class="endpoint-mark"><b>${kind}</b><small>${side}</small></span>
      </button>`;
  }

  const listener = node.listener
    ? `
      <span class="listener-badge" aria-hidden="true">
        <span class="listener-code">${node.listener.code}</span>
        <span class="listener-pct">${Math.round(node.listener.p * 100)}%</span>
      </span>`
    : "";

  return `
    <button type="button" class="${classes.join(" ")}" data-node="${node.index}"
      aria-label="${escapeHtml(nodeAriaLabel(node))}"${style}>
      <span class="node-heat"${heat}></span>
      <span class="node-top"><span class="node-id">${node.label}</span><span class="node-cap" data-cap="${node.index}">${node.capacity}</span></span>
      <span class="node-glyph" aria-hidden="true"></span>
      ${listener}
      <span class="node-load" aria-hidden="true"><span data-load="${node.index}"></span></span>
      <span class="offline-flag" aria-hidden="true">OFFLINE</span>
      <span class="overload-flag" aria-hidden="true">LIMIT</span>
    </button>`;
}

function renderBoard() {
  const mission = ui.mission;
  if (!mission) return;
  ui.hoverNode = null;
  dom.board.innerHTML = mission.nodes.map(nodeMarkup).join("");
  ui.nodeEls = [...dom.board.querySelectorAll(".node")];

  // The forecast heat is applied after innerHTML because inline vars are
  // easier to keep in one place than injecting them into every node template.
  if (ui.forecastData) applyForecastHeat();
  renderBoardModeClasses();
  applyBoardView();
}

function renderBoardModeClasses() {
  dom.boardFrame.classList.toggle("forecasting", ui.forecastOn);
  dom.boardFrame.classList.toggle("transmitting", ui.phase === "running");
}

function renderCards() {
  const mission = ui.mission;
  if (!mission) return;
  dom.cards.innerHTML = mission.cards
    .map((card) => {
      const placed = card.placedAt !== null;
      const selected = ui.selectedCard === card.cardIndex;
      const nodeLabel = placed ? mission.nodes[card.placedAt].label : null;
      const status = placed
        ? `<span class="card-status">${nodeLabel}</span>`
        : `<span class="card-status ready">READY</span>`;
      const disabled = ui.phase !== "setup";
      return `
        <button type="button" class="listener-card${placed ? " placed" : ""}"
          data-card="${card.cardIndex}" aria-pressed="${selected}"
          style="--card-color:${card.color}"${disabled ? " disabled" : ""}
          aria-label="${escapeHtml(`${card.name}, ${Math.round(card.p * 100)} percent chance per packet, ${placed ? `deployed at ${nodeLabel}` : "not deployed"}`)}">
          <span class="card-head">
            <span class="card-code">${card.code}</span>
            <span class="card-chance">${Math.round(card.p * 100)}%</span>
          </span>
          <span class="card-name">${card.name}</span>
          <span class="card-foot">
            ${status}
            <span class="card-rarity">${card.rarity}</span>
          </span>
        </button>`;
    })
    .join("");
  dom.deployCount.textContent = `${mission.deployedCount} / ${mission.cards.length}`;

  if (ui.phase === "setup") {
    if (ui.selectedCard !== null) {
      const card = mission.cards[ui.selectedCard];
      dom.deckHint.textContent = `Choose a node for ${card.name}. Source and sink are off-limits.`;
    } else if (mission.allDeployed) {
      dom.deckHint.textContent = `All ${mission.cards.length} taps are in place. Start the transfer, or tap a card to redeploy it.`;
    } else {
      dom.deckHint.textContent = "Select a card, then choose a node. Tap a placed listener to recall it.";
    }
  } else if (ui.phase === "running") {
    dom.deckHint.textContent = "Routes are live. Listeners cannot be moved until this operation ends.";
  } else {
    dom.deckHint.textContent = "Operation closed. Start a new network to run another operation.";
  }
}

function renderProgress() {
  const mission = ui.mission;
  if (!mission) return;
  const total = mission.totalPackets;
  const captured = ui.captured;
  const percentage = total ? (captured.size / total) * 100 : 0;
  dom.progressCount.textContent = `${pad2(captured.size)} / ${pad2(total)}`;
  dom.progressFill.style.width = `${percentage}%`;
  dom.progressBar.setAttribute("aria-valuemax", String(total));
  dom.progressBar.setAttribute("aria-valuenow", String(captured.size));
  dom.progressBar.setAttribute("aria-valuetext", `${captured.size} of ${total} packets recovered`);

  dom.packetStrip.innerHTML = Array.from({ length: total }, (_, index) => {
    const classes = ["packet-cell"];
    if (captured.has(index)) classes.push("captured");
    if (ui.freshPackets.has(index)) classes.push("fresh");
    return `<span class="${classes.join(" ")}"></span>`;
  }).join("");
}

function renderForecast() {
  if (!ui.forecastData) {
    dom.forecastState.textContent = "IDLE";
    dom.forecastCopy.textContent =
      "Sweep the relay graph to estimate where packets gather. Forecast routes are approximate.";
    dom.forecastList.innerHTML = `<div class="forecast-empty">NO SWEEP ON FILE</div>`;
    dom.forecastBtn.setAttribute("aria-pressed", "false");
    return;
  }

  dom.forecastState.textContent = ui.forecastOn ? "LIVE" : "CACHED";
  dom.forecastCopy.textContent = ui.forecastOn
    ? "Heat shows estimated route density. Brighter nodes sit on more forecast paths."
    : "Heat is hidden. Turn the forecast back on to overlay route density.";
  dom.forecastBtn.setAttribute("aria-pressed", String(ui.forecastOn));

  const ranked = ui.forecastData
    .filter((entry) => {
      const node = ui.mission.nodes[entry.nodeIndex];
      return !node.isSource && !node.isSink;
    })
    .sort((a, b) => b.intensity - a.intensity)
    .slice(0, 6);

  dom.forecastList.innerHTML = `
    <div class="forecast-head"><span>HOT NODE</span><span>DENSITY</span></div>
    ${ranked
      .map(
        (entry) => `
      <div class="forecast-row">
        <b>${ui.mission.nodes[entry.nodeIndex].label}</b>
        <div class="forecast-track"><span style="width:${Math.max(3, entry.intensity * 100)}%"></span></div>
        <span class="heat-label">${Math.round(entry.intensity * 100)}%</span>
      </div>`,
      )
      .join("")}
    <div class="forecast-foot">320 simulated packets / relay graph bias factored.</div>`;
}

function renderActions() {
  const mission = ui.mission;
  if (!mission) return;
  if (ui.phase === "setup") {
    dom.sendBtn.disabled = !mission.allDeployed;
    dom.sendLabel.textContent = "INITIATE TRANSFER";
    dom.clearBtn.disabled = mission.deployedCount === 0;
    dom.forecastBtn.disabled = false;
    dom.forecastBtn.hidden = false;
    dom.skipBtn.hidden = true;
    dom.viewSwitch.hidden = false;
  } else if (ui.phase === "running") {
    dom.sendBtn.disabled = true;
    dom.sendLabel.textContent = "TRANSMISSION IN FLIGHT";
    dom.clearBtn.disabled = true;
    dom.forecastBtn.hidden = true;
    dom.skipBtn.hidden = false;
    dom.viewSwitch.hidden = true;
  } else {
    dom.sendBtn.disabled = false;
    dom.sendLabel.textContent = "RUN NEW OPERATION";
    dom.clearBtn.disabled = true;
    dom.forecastBtn.hidden = true;
    dom.skipBtn.hidden = true;
    dom.viewSwitch.hidden = false;
  }
  dom.clearBtn.disabled = ui.phase !== "setup" || mission.deployedCount === 0;
}

function renderStatus() {
  const mission = ui.mission;
  if (!mission) return;
  dom.sourceLabel.textContent = mission.nodes[mission.source].label;
  dom.sinkLabel.textContent = mission.nodes[mission.sink].label;
  if (ui.phase === "setup") {
    dom.stateEyebrow.textContent = "SETUP PHASE";
    dom.stateTitle.textContent = "Deploy your taps";
    dom.boardHint.textContent = "Relays link to 3–7 nodes. Top-right is capacity. Overloads go dark for 1–5 copies.";
    dom.logDot.classList.remove("active");
  } else if (ui.phase === "running") {
    dom.stateEyebrow.textContent = `TRANSMISSION ${pad2(ui.activeCopyNumber)} / ${pad2(mission.copies)}`;
    dom.stateTitle.textContent = "Message in flight";
    dom.boardHint.textContent = "Live load is routed / capacity. Overloads go dark for 1–5 copies.";
    dom.logDot.classList.add("active");
  } else {
    dom.stateEyebrow.textContent = "OPERATION CLOSED";
    dom.stateTitle.textContent = "Trace complete";
    dom.boardHint.textContent = "Final copy shown. Overloaded relays were offline for 1–5 copies.";
    dom.logDot.classList.remove("active");
  }
  dom.copyCounter.textContent =
    ui.phase === "running" && ui.activeCopyNumber
      ? `${pad2(ui.activeCopyNumber)} / ${pad2(mission.copies)}`
      : ui.phase === "complete"
        ? `${pad2(mission.copies)} / ${pad2(mission.copies)}`
        : `— / ${pad2(mission.copies)}`;
}

function renderTopbarControls() {
  const locked = ui.phase === "running";
  dom.helpBtn.setAttribute("aria-disabled", String(locked));
  dom.newBtn.setAttribute("aria-disabled", String(locked));
  for (const button of difficultyButtons) {
    button.setAttribute("aria-disabled", String(locked));
  }
}

/* Forecast ------------------------------------------------------------- */

function toggleForecast() {
  if (ui.phase !== "setup" && ui.phase !== "complete") {
    toast("Forecast is unavailable during a live transmission.", { warn: true });
    return;
  }
  if (!ui.forecastData) {
    ui.forecastData = ui.mission.forecast();
  }
  ui.forecastOn = !ui.forecastOn;
  dom.boardFrame.classList.toggle("forecasting", ui.forecastOn);
  applyForecastHeat();
  renderForecast();
  renderCards();
  if (ui.forecastOn) {
    addLog("system", "Traffic forecast overlaid. Density is an estimate, not a guarantee.");
    toast("Forecast overlaid. Brighter nodes carry more expected traffic.");
  } else {
    toast("Forecast heat hidden.");
  }
}

function applyForecastHeat() {
  if (!ui.forecastData) return;
  for (const el of ui.nodeEls) {
    const index = Number(el.dataset.node);
    const entry = ui.forecastData[index];
    if (entry) el.style.setProperty("--heat", entry.intensity.toFixed(3));
  }
}

/* Setup interactions --------------------------------------------------- */

function selectCard(cardIndex) {
  if (ui.phase !== "setup") return;
  const mission = ui.mission;
  const card = mission.cards[cardIndex];
  if (!card) return;

  if (card.placedAt !== null) {
    const nodeLabel = mission.nodes[card.placedAt].label;
    mission.recallCard(cardIndex);
    ui.selectedCard = cardIndex;
    addLog("system", `${card.name} recalled from ${nodeLabel}.`);
    toast(`${card.name} recalled. Choose a new node.`);
  } else if (ui.selectedCard === cardIndex) {
    ui.selectedCard = null;
  } else {
    ui.selectedCard = cardIndex;
    ui.inspectNode = null;
    if (window.matchMedia("(max-width: 800px)").matches) {
      dom.boardFrame.scrollIntoView({
        behavior: reducedMotionQuery.matches ? "auto" : "smooth",
        block: "center",
      });
    }
  }
  renderBoard();
  renderCards();
  renderActions();
}

function inspectRelay(nodeIndex) {
  const mission = ui.mission;
  const node = mission.nodes[nodeIndex];
  if (!node) return;
  ui.inspectNode = ui.inspectNode === nodeIndex ? null : nodeIndex;
  ui.hoverNode = null;
  drawEdges();

  if (ui.inspectNode === null) {
    toast("Link highlight cleared.");
    return;
  }

  const links = mission.neighbors[nodeIndex].length;
  const role = node.isSource ? "source" : node.isSink ? "sink" : `capacity ${node.capacity}`;
  const load = ui.liveUsage[nodeIndex] ?? 0;
  const state =
    node.offlineTurns > 0
      ? `offline ${node.offlineTurns} more cop${node.offlineTurns === 1 ? "y" : "ies"}`
      : ui.phase === "running" || ui.phase === "complete"
        ? `load ${load}/${Number.isFinite(node.capacity) ? node.capacity : "∞"}`
        : "online";
  const listener = node.listener
    ? ` · ${node.listener.name} ${Math.round(node.listener.p * 100)}%`
    : "";
  toast(`${node.label} · ${links} linked relays · ${role} · ${state}${listener}.`);
}

function handleNodeClick(nodeIndex) {
  const mission = ui.mission;
  const node = mission.nodes[nodeIndex];
  if (!node) return;

  if (ui.phase !== "setup") {
    inspectRelay(nodeIndex);
    return;
  }

  if (ui.selectedCard !== null) {
    if (node.isSource || node.isSink) {
      toast("Source and sink endpoints cannot host a listener.", { warn: true });
      return;
    }
    const card = mission.cards[ui.selectedCard];
    if (node.listener) {
      toast(`${node.label} already hosts ${node.listener.name}. Recall it first.`, { warn: true });
      return;
    }
    const result = mission.deployCard(ui.selectedCard, nodeIndex);
    if (!result.ok) {
      toast("That node cannot host this listener.", { warn: true });
      return;
    }
    ui.selectedCard = null;
    ui.inspectNode = null;
    addLog("system", `${card.name} deployed at <strong>${node.label}</strong>.`);
    toast(`${card.name} deployed to ${node.label}.`);
    renderBoard();
    renderCards();
    renderActions();
    return;
  }

  if (node.listener) {
    const card = node.listener;
    mission.recallCard(card.cardIndex);
    ui.selectedCard = card.cardIndex;
    ui.inspectNode = null;
    addLog("system", `${card.name} recalled from <strong>${node.label}</strong>.`);
    toast(`${card.name} recalled. Choose a new node.`);
    renderBoard();
    renderCards();
    renderActions();
    return;
  }

  inspectRelay(nodeIndex);
}

function clearDeployment() {
  if (ui.phase !== "setup") return;
  ui.mission.clearDeployment();
  ui.selectedCard = null;
  ui.inspectNode = null;
  renderBoard();
  renderCards();
  renderActions();
  addLog("system", "All listeners recalled. Grid clear.");
  toast("All listeners recalled.");
}

/* Transmission --------------------------------------------------------- */

async function beginTransmission() {
  const mission = ui.mission;
  if (ui.phase !== "setup") return;
  if (!mission.allDeployed) {
    toast(`Deploy all ${mission.cards.length} listeners before starting the transfer.`, { warn: true });
    return;
  }
  if (!mission.begin()) return;

  ui.phase = "running";
  ui.generation += 1;
  const runId = ui.generation;
  ui.selectedCard = null;
  ui.inspectNode = null;
  ui.hoverNode = null;
  ui.forecastOn = false;
  ui.forecastData = null;
  dom.boardFrame.classList.remove("forecasting");
  ui.captured = new Set(mission.captured);
  ui.freshPackets.clear();
  dom.resultOverlay.hidden = true;
  closeModal(dom.resultOverlay, { restore: false });

  addLog("system", "<strong>Transfer initiated.</strong> Passive intercept only.");
  renderCards();
  renderActions();
  renderMissionMeta();
  renderStatus();
  renderForecast();
  updateNodeCenters();

  try {
    await runOperation(runId);
  } catch (error) {
    console.error("Transmission simulation failed", error);
    if (ui.generation === runId) {
      ui.phase = "complete";
      ui.currentAnimation = null;
      dom.skipBtn.hidden = true;
      dom.logDot.classList.remove("active");
      renderCards();
      renderActions();
      renderStatus();
      toast("The simulation hit a fault. Start a new network.", { warn: true });
    }
  }
}

async function runOperation(runId) {
  const mission = ui.mission;
  for (let copy = 0; copy < mission.copies; copy += 1) {
    if (ui.generation !== runId) return;
    const plan = mission.planCopy();
    if (!plan) break;
    ui.activeCopyNumber = plan.copyNumber;
    prepareCopyUI(plan);
    await animateCopy(plan, runId);
    if (ui.generation !== runId) return;

    mission.applyCopy(plan);
    ui.captured = new Set(mission.captured);
    ui.freshPackets.clear();
    renderProgress();
    renderMissionMeta();
    renderStatus();

    const newCount = plan.newCaptureIds.length;
    const overloadCount = plan.overloads.length;
    addLog(
      "copy",
      `COPY ${plan.copyNumber} COMPLETE · <strong>+${newCount}</strong> packet${newCount === 1 ? "" : "s"} · ${plan.catches.length} intercept${plan.catches.length === 1 ? "" : "s"} · ${overloadCount} overload${overloadCount === 1 ? "" : "s"}.`,
    );

    if (copy < mission.copies - 1) {
      dom.stateEyebrow.textContent = `COPY ${pad2(plan.copyNumber)} COMPLETE`;
      dom.stateTitle.textContent = newCount ? `+${newCount} packets recovered` : "No new packets recovered";
      dom.skipBtn.hidden = true;
      dom.forecastBtn.hidden = true;
      await wait(reducedMotionQuery.matches ? 180 : 900);
      if (ui.generation !== runId) return;
    }
  }

  if (ui.generation !== runId) return;
  ui.phase = "complete";
  mission.phase = "complete";
  ui.activeCopyNumber = mission.copies;
  renderCards();
  renderActions();
  renderMissionMeta();
  renderStatus();
  addLog(
    "system",
    `Operation closed. <strong>${ui.captured.size}/${mission.totalPackets}</strong> unique packets recovered.`,
  );
  await wait(reducedMotionQuery.matches ? 80 : 620);
  if (ui.generation !== runId) return;
  showResults();
}

function buildEventTimeline(plan) {
  const timeline = [];
  for (const visit of plan.visits) {
    timeline.push({ type: "visit", time: visit.time, visit });
  }
  for (const overload of plan.overloads) {
    timeline.push({ type: "overload", time: overload.time, overload });
  }
  for (const packet of plan.packets) {
    if (!packet.lost) {
      timeline.push({
        type: "arrival",
        time: packet.startDelay + (packet.path.length - 1) * HOP_MS,
        packet,
      });
    }
  }
  const order = { visit: 0, overload: 1, arrival: 2 };
  timeline.sort((a, b) => a.time - b.time || order[a.type] - order[b.type]);
  return timeline;
}

function prepareCopyUI(plan) {
  const mission = ui.mission;
  ui.eventTimeline = buildEventTimeline(plan);
  ui.eventIndex = 0;
  ui.liveUsage = Array(mission.nodes.length).fill(0);
  ui.effects = [];
  ui.freshPackets.clear();
  ui.activeCopyNumber = plan.copyNumber;

  for (const [index, node] of mission.nodes.entries()) {
    const el = ui.nodeEls[index];
    if (!el) continue;
    el.classList.remove("offline", "overloaded", "is-catching");
    const online = plan.online[index];
    if (!online) el.classList.add("offline");

    const cap = el.querySelector("[data-cap]");
    if (cap) cap.textContent = online ? node.capacity : "OFF";
    const offlineFlag = el.querySelector(".offline-flag");
    if (offlineFlag) {
      offlineFlag.textContent = online ? "OFFLINE" : `OFF ${node.offlineTurns}`;
    }
    const overloadFlag = el.querySelector(".overload-flag");
    if (overloadFlag) overloadFlag.textContent = "LIMIT";
    const load = el.querySelector("[data-load]");
    if (load) {
      load.style.width = "0%";
      load.classList.remove("warm", "hot");
    }
    el.setAttribute("aria-label", nodeAriaLabel(node));
  }

  dom.boardFrame.classList.toggle("forecasting", false);
  dom.stateEyebrow.textContent = `TRANSMISSION ${pad2(plan.copyNumber)} / ${pad2(mission.copies)}`;
  dom.stateTitle.textContent = "Message in flight";
  dom.copyCounter.textContent = `${pad2(plan.copyNumber)} / ${pad2(mission.copies)}`;
  dom.forecastBtn.hidden = true;
  dom.skipBtn.hidden = false;
  dom.logDot.classList.add("active");
  addLog(
    "copy",
    `COPY ${plan.copyNumber} launched · ${mission.totalPackets} packets · ${plan.lostCount} lost route${plan.lostCount === 1 ? "" : "s"}.`,
  );
  if (plan.offlineAtStart.length) {
    const labels = plan.offlineAtStart
      .map((index) => {
        const node = mission.nodes[index];
        return `${node.label} (${node.offlineTurns}T)`;
      })
      .join(", ");
    addLog("overload", `Offline this copy: <strong>${labels}</strong>.`);
  }
  updateNodeCenters();
}

function animateCopy(plan, runId) {
  return new Promise((resolve) => {
    let finished = false;
    let raf = 0;
    const start = performance.now();

    const finish = (skipped) => {
      if (finished) return;
      finished = true;
      window.cancelAnimationFrame(raf);
      processEventsUpTo(Infinity);
      if (!skipped) {
        drawFrame(plan.durationMs);
      }
      clearCanvas();
      ui.currentAnimation = null;
      ui.effects = [];
      dom.skipBtn.hidden = true;
      dom.logDot.classList.remove("active");
      window.setTimeout(
        () => {
          if (ui.generation !== runId) return;
          resolve();
        },
        skipped || reducedMotionQuery.matches ? 120 : 260,
      );
    };

    ui.currentAnimation = {
      plan,
      skip: () => finish(true),
    };

    if (reducedMotionQuery.matches) {
      processEventsUpTo(Infinity);
      dom.logDot.classList.remove("active");
      dom.skipBtn.hidden = true;
      ui.currentAnimation = null;
      window.setTimeout(() => {
        if (ui.generation !== runId) return;
        resolve();
      }, 220);
      return;
    }

    const frame = (now) => {
      if (finished || ui.generation !== runId) return;
      const elapsed = now - start;
      const capped = Math.min(elapsed, plan.durationMs);
      processEventsUpTo(capped);
      drawFrame(capped);
      if (elapsed >= plan.durationMs) {
        finish(false);
        return;
      }
      raf = window.requestAnimationFrame(frame);
    };

    raf = window.requestAnimationFrame(frame);
  });
}

function processEventsUpTo(elapsed) {
  const mission = ui.mission;
  while (ui.eventIndex < ui.eventTimeline.length) {
    const event = ui.eventTimeline[ui.eventIndex];
    if (event.time > elapsed) break;
    ui.eventIndex += 1;

    if (event.type === "visit") {
      const visit = event.visit;
      ui.liveUsage[visit.nodeIndex] += 1;
      updateNodeLoad(visit.nodeIndex);
      if (visit.catch) handleCatch(visit, event.time);
    } else if (event.type === "overload") {
      handleOverload(event.overload, event.time);
    } else if (event.type === "arrival") {
      const center = ui.nodeCenters[mission.sink];
      if (center) {
        ui.effects.push({
          x: center.x,
          y: center.y,
          start: event.time,
          color: "#ff6f9f",
          maxRadius: 15,
          width: 1,
        });
      }
    }
  }
}

function updateNodeLoad(nodeIndex) {
  const node = ui.mission.nodes[nodeIndex];
  if (!node || node.isSource || node.isSink) return;
  const el = ui.nodeEls[nodeIndex];
  if (!el) return;
  const usage = ui.liveUsage[nodeIndex];
  const ratio = Math.min(1, usage / node.capacity);
  const load = el.querySelector("[data-load]");
  if (load) {
    load.style.width = `${ratio * 100}%`;
    load.classList.toggle("warm", ratio >= 0.6 && ratio <= 1);
    load.classList.toggle("hot", ratio > 1);
  }
  const cap = el.querySelector("[data-cap]");
  if (cap) cap.textContent = `${Math.min(usage, 99)}/${node.capacity}`;
  if (usage > node.capacity) el.classList.add("overloaded");
}

function handleCatch(visit, time) {
  const card = visit.catch;
  const mission = ui.mission;
  const el = ui.nodeEls[visit.nodeIndex];
  const center = ui.nodeCenters[visit.nodeIndex];

  if (el) {
    el.classList.remove("is-catching");
    void el.offsetWidth;
    el.classList.add("is-catching");
    window.clearTimeout(el._catchTimer);
    el._catchTimer = window.setTimeout(() => {
      el.classList.remove("is-catching");
    }, 520);
  }
  if (center) {
    ui.effects.push({
      x: center.x,
      y: center.y,
      start: time,
      color: card.isNew ? "#73ecd0" : "#f7c96b",
      maxRadius: card.isNew ? 33 : 20,
      width: card.isNew ? 1.7 : 1,
    });
  }

  if (!card.isNew) return;
  ui.captured.add(visit.packetId);
  ui.freshPackets.add(visit.packetId);
  window.clearTimeout(ui.freshTimer);
  ui.freshTimer = window.setTimeout(() => {
    ui.freshPackets.clear();
    renderProgress();
  }, 560);
  renderProgress();
  addLog(
    "capture",
    `P${pad2(visit.packetId + 1)} captured at <strong>${visit.catch.nodeLabel}</strong> by ${visit.catch.cardCode}.`,
  );
}

function handleOverload(overload, time) {
  const mission = ui.mission;
  const node = mission.nodes[overload.nodeIndex];
  const el = ui.nodeEls[overload.nodeIndex];
  const center = ui.nodeCenters[overload.nodeIndex];
  if (el) {
    el.classList.add("overloaded");
    const cap = el.querySelector("[data-cap]");
    if (cap) cap.textContent = `${overload.usage}/${node.capacity}`;
    const overloadFlag = el.querySelector(".overload-flag");
    if (overloadFlag) overloadFlag.textContent = `DOWN ${overload.turns}`;
  }
  if (center) {
    ui.effects.push({
      x: center.x,
      y: center.y,
      start: time,
      color: "#ff6464",
      maxRadius: 37,
      width: 1.5,
    });
  }
  addLog(
    "overload",
    `<strong>${node.label}</strong> overloaded at ${overload.usage}/${node.capacity}. Offline for ${overload.turns} cop${overload.turns === 1 ? "y" : "ies"}.`,
  );
}

/* Canvas --------------------------------------------------------------- */

function clearCanvas() {
  if (!ctx) return;
  ctx.clearRect(0, 0, ui.canvasWidth, ui.canvasHeight);
}

function pathPoint(packet, elapsed, centers) {
  if (packet.path.length < 2) return null;
  const progress = (elapsed - packet.startDelay) / HOP_MS;
  if (progress < 0 || progress >= packet.path.length - 1) return null;
  const segment = Math.floor(progress);
  const local = progress - segment;
  const from = centers[packet.path[segment]];
  const to = centers[packet.path[segment + 1]];
  if (!from || !to) return null;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy) || 1;
  const offset = ((packet.id % 5) - 2) * 1.8;
  const perpX = (-dy / length) * offset;
  const perpY = (dx / length) * offset;
  return {
    x: from.x + dx * local + perpX,
    y: from.y + dy * local + perpY,
    prevX: from.x + dx * Math.max(0, local - 0.12) + perpX,
    prevY: from.y + dy * Math.max(0, local - 0.12) + perpY,
    segment,
  };
}

function drawFrame(elapsed) {
  if (!ctx) return;
  clearCanvas();
  const centers = ui.nodeCenters;
  if (!centers.length) return;

  ui.effects = ui.effects.filter((effect) => elapsed - effect.start <= 780);
  for (const effect of ui.effects) {
    const age = Math.max(0, elapsed - effect.start);
    const progress = age / 780;
    const radius = 5 + progress * effect.maxRadius;
    const alpha = Math.max(0, 1 - progress);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = colorWithAlpha(effect.color, alpha * 0.8);
    ctx.lineWidth = effect.width;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(effect.x, effect.y, Math.max(1, radius * 0.45), 0, Math.PI * 2);
    ctx.strokeStyle = colorWithAlpha(effect.color, alpha * 0.35);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  const plan = ui.currentAnimation?.plan;
  if (!plan) return;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (const packet of plan.packets) {
    const point = pathPoint(packet, elapsed, centers);
    if (!point) continue;
    const captured = ui.captured.has(packet.id);
    const color = captured ? "#f7c96b" : "#73ecd0";

    ctx.beginPath();
    ctx.moveTo(point.prevX, point.prevY);
    ctx.lineTo(point.x, point.y);
    ctx.strokeStyle = colorWithAlpha(color, 0.26);
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(point.x, point.y, 2.15, 0, Math.PI * 2);
    ctx.fillStyle = colorWithAlpha(color, 0.94);
    ctx.shadowColor = colorWithAlpha(color, 0.9);
    ctx.shadowBlur = 8;
    ctx.fill();
  }
  ctx.restore();
}

/* Log ------------------------------------------------------------------ */

function logStamp() {
  if (ui.phase === "running" && ui.activeCopyNumber) return `C${ui.activeCopyNumber}`;
  if (ui.phase === "complete") return "END";
  return "SET";
}

function addLog(kind, html) {
  if (!dom.logList) return;
  const entry = document.createElement("li");
  entry.className = `log-entry ${kind}`;
  entry.innerHTML = `<time>${logStamp()}</time><p>${html}</p>`;
  dom.logList.prepend(entry);
  while (dom.logList.children.length > 34) {
    dom.logList.lastElementChild?.remove();
  }
}

/* Modals --------------------------------------------------------------- */

function openModal(overlay) {
  if (!overlay) return;
  ui.previousFocus =
    document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : null;
  ui.activeModal = overlay;
  overlay.hidden = false;
  document.body.classList.add("modal-open");
  const focusTarget = overlay.querySelector(
    "button:not(:disabled), [href], input, select, textarea",
  );
  window.setTimeout(() => focusTarget?.focus(), 30);
}

function closeModal(overlay, options = {}) {
  if (!overlay) return;
  overlay.hidden = true;
  document.body.classList.remove("modal-open");
  if (ui.activeModal === overlay) ui.activeModal = null;
  if (options.restore !== false) {
    if (ui.previousFocus instanceof HTMLElement && ui.previousFocus.isConnected) {
      ui.previousFocus.focus();
    } else if (overlay === dom.helpOverlay) {
      dom.helpBtn.focus();
    } else if (overlay === dom.resultOverlay) {
      dom.sendBtn.focus();
    }
  }
}

function openHelp() {
  if (ui.phase === "running") {
    toast("Finish or skip the transmission before opening the field manual.", { warn: true });
    return;
  }
  openModal(dom.helpOverlay);
  ui.helpSeen = true;
}

function closeHelp() {
  closeModal(dom.helpOverlay);
}

function handleModalKeydown(event) {
  if (!ui.activeModal) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeModal(ui.activeModal);
    return;
  }
  if (event.key !== "Tab") return;
  const focusable = [
    ...ui.activeModal.querySelectorAll(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((el) => el.offsetParent !== null);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

/* Results -------------------------------------------------------------- */

function resultGrade(coverage) {
  if (coverage >= 1) return { grade: "S", color: "#73ecd0", title: "Message reconstructed." };
  if (coverage >= 0.85) return { grade: "A", color: "#7ea9ff", title: "Payload nearly whole." };
  if (coverage >= 0.65) return { grade: "B", color: "#f7c96b", title: "Message mostly recovered." };
  if (coverage >= 0.4) return { grade: "C", color: "#ff8668", title: "Partial intercept." };
  return { grade: "D", color: "#ff6464", title: "Message fragmented." };
}

function showResults() {
  const mission = ui.mission;
  const coverage = mission.totalPackets ? ui.captured.size / mission.totalPackets : 0;
  const result = resultGrade(coverage);
  const percent = Math.round(coverage * 100);
  const missing = mission.totalPackets - ui.captured.size;
  ui.lastResult = { coverage, percent, grade: result.grade };

  dom.resultOp.textContent = `OP-${mission.opNumber}`;
  dom.resultTitle.textContent = result.title;
  dom.resultSubtitle.textContent =
    coverage >= 1
      ? `All ${mission.totalPackets} packets recovered across ${mission.copies} transmission${mission.copies === 1 ? "" : "s"}.`
      : `${ui.captured.size} of ${mission.totalPackets} unique packets recovered. ${missing} still encrypted.`;
  dom.gradeValue.textContent = result.grade;
  dom.gradeRing.style.setProperty("--grade", String(percent));
  dom.gradeRing.style.setProperty("--grade-color", result.color);

  dom.resultStats.innerHTML = `
    <div class="result-stat"><span>PACKETS</span><b>${ui.captured.size}/${mission.totalPackets}</b></div>
    <div class="result-stat"><span>COVERAGE</span><b>${percent}%</b></div>
    <div class="result-stat"><span>INTERCEPTS</span><b>${mission.catches}</b></div>
    <div class="result-stat"><span>OVERLOADS</span><b>${mission.overloadCount}</b></div>`;

  dom.resultFraction.textContent = `${pad2(ui.captured.size)} / ${pad2(mission.totalPackets)}`;
  dom.resultStrip.innerHTML = Array.from({ length: mission.totalPackets }, (_, index) => {
    const classes = ["packet-cell"];
    if (ui.captured.has(index)) classes.push("captured");
    return `<span class="${classes.join(" ")}"></span>`;
  }).join("");
  dom.payloadVerdict.textContent =
    coverage >= 1
      ? "Payload reconstructed. The courier channel is fully exposed."
      : `Recovered fragments are incomplete. ${missing} packet${missing === 1 ? "" : "s"} were lost or never crossed an active tap.`;
  dom.payloadVerdict.classList.toggle("decrypted", coverage >= 1);

  openModal(dom.resultOverlay);
}

/* Actions -------------------------------------------------------------- */

function changeDifficulty(next) {
  if (!DIFFICULTIES[next]) return;
  if (ui.phase === "running") {
    toast("Difficulty is locked while a transmission is in flight.", { warn: true });
    return;
  }
  if (ui.phase === "complete") {
    startNewMission(next);
    toast(`New ${DIFFICULTIES[next].label} operation loaded.`);
    return;
  }
  ui.difficulty = next;
  ui.mission.difficulty = next;
  ui.mission.copies = DIFFICULTIES[next].copies;
  const listenerCount = ui.mission.setListenerCount(DIFFICULTIES[next].listeners);
  if (ui.selectedCard !== null && ui.selectedCard >= listenerCount) {
    ui.selectedCard = null;
  }
  setDifficultyUI();
  renderBoard();
  renderCards();
  renderActions();
  renderMissionMeta();
  renderStatus();
  addLog(
    "system",
    `Window set to <strong>${DIFFICULTIES[next].label}</strong> · ${ui.mission.copies} transmission${ui.mission.copies === 1 ? "" : "s"} · ${listenerCount} listeners.`,
  );
  toast(`${DIFFICULTIES[next].label}: ${ui.mission.copies} transmission${ui.mission.copies === 1 ? "" : "s"} · ${listenerCount} listeners.`);
}

function handleSend() {
  if (ui.phase === "setup") {
    beginTransmission();
  } else if (ui.phase === "complete") {
    startNewMission();
  }
}

/* Event wiring --------------------------------------------------------- */

function wireEvents() {
  dom.cards.addEventListener("click", (event) => {
    const button = event.target.closest("[data-card]");
    if (!button) return;
    selectCard(Number(button.dataset.card));
  });

  dom.board.addEventListener("click", (event) => {
    const button = event.target.closest("[data-node]");
    if (!button) return;
    handleNodeClick(Number(button.dataset.node));
  });

  dom.board.addEventListener("pointerover", (event) => {
    const node = event.target.closest?.("[data-node]");
    if (!node) return;
    const index = Number(node.dataset.node);
    if (ui.hoverNode === index) return;
    ui.hoverNode = index;
    drawEdges();
  });

  dom.board.addEventListener("pointerout", (event) => {
    const node = event.target.closest?.("[data-node]");
    if (!node) return;
    if (event.relatedTarget instanceof Node && node.contains(event.relatedTarget)) return;
    if (ui.hoverNode === null) return;
    ui.hoverNode = null;
    drawEdges();
  });

  dom.board.addEventListener("focusin", (event) => {
    const node = event.target.closest?.("[data-node]");
    if (!node) return;
    const index = Number(node.dataset.node);
    if (ui.hoverNode === index) return;
    ui.hoverNode = index;
    drawEdges();
  });

  dom.board.addEventListener("focusout", (event) => {
    const node = event.target.closest?.("[data-node]");
    if (!node) return;
    if (event.relatedTarget instanceof Node && node.contains(event.relatedTarget)) return;
    if (ui.hoverNode === null) return;
    ui.hoverNode = null;
    drawEdges();
  });

  dom.board.addEventListener("keydown", (event) => {
    const button = event.target.closest("[data-node]");
    if (!button) return;
    const index = Number(button.dataset.node);
    const row = Math.floor(index / ui.mission.size);
    const col = index % ui.mission.size;
    let next = null;
    if (event.key === "ArrowUp" && row > 0) next = index - ui.mission.size;
    if (event.key === "ArrowDown" && row < ui.mission.size - 1) next = index + ui.mission.size;
    if (event.key === "ArrowLeft" && col > 0) next = index - 1;
    if (event.key === "ArrowRight" && col < ui.mission.size - 1) next = index + 1;
    if (next === null) return;
    event.preventDefault();
    ui.nodeEls[next]?.focus();
  });

  dom.sendBtn.addEventListener("click", handleSend);
  dom.clearBtn.addEventListener("click", clearDeployment);
  dom.forecastBtn.addEventListener("click", toggleForecast);
  dom.skipBtn.addEventListener("click", () => {
    ui.currentAnimation?.skip();
  });

  for (const button of difficultyButtons) {
    button.addEventListener("click", () => changeDifficulty(button.dataset.difficulty));
  }

  for (const button of viewButtons) {
    button.addEventListener("click", () => setView(button.dataset.view));
  }

  dom.newBtn.addEventListener("click", () => {
    if (ui.phase === "running") {
      toast("You cannot abandon a live transmission. Skip the copy first.", { warn: true });
      return;
    }
    startNewMission();
    toast("New network generated.");
  });

  dom.helpBtn.addEventListener("click", openHelp);
  dom.manualBtn.addEventListener("click", openHelp);
  dom.helpClose.addEventListener("click", closeHelp);
  dom.helpDone.addEventListener("click", closeHelp);
  dom.reviewBtn.addEventListener("click", () => closeModal(dom.resultOverlay));
  dom.replayBtn.addEventListener("click", () => {
    closeModal(dom.resultOverlay, { restore: false });
    startNewMission();
  });

  for (const scrim of document.querySelectorAll("[data-close-modal]")) {
    scrim.addEventListener("click", () => {
      if (scrim.dataset.closeModal === "help") closeHelp();
      else closeModal(dom.resultOverlay);
    });
  }

  document.addEventListener("keydown", handleModalKeydown);
  window.addEventListener("resize", () => {
    window.requestAnimationFrame(updateNodeCenters);
  });

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(() => {
      window.requestAnimationFrame(updateNodeCenters);
    });
    observer.observe(dom.boardFrame);
  }

  reducedMotionQuery.addEventListener?.("change", () => {
    if (ui.phase === "running" && ui.currentAnimation) {
      // The active copy will finish at its normal cadence; future copies use
      // the updated preference.
      toast("Motion preference changed. It applies from the next copy.");
    }
  });
}

/* Boot ----------------------------------------------------------------- */

function init() {
  wireEvents();
  startNewMission();
}

init();
