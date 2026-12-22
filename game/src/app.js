// BotArena screens: arena, replay, leaderboard, compare, developer.
// Every screen is driven by the real engine in engine.js - no
// hard-coded results anywhere.
import { playDuel, roundRobin, compareVersions, TIE_SEAT } from "./engine.js";
import { BOTS, botByName } from "./bots.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const esc = (v) => String(v ?? "-").replace(/[&<>"]/g, "");

function botOptions(selected) {
  return BOTS.map((b) =>
    `<option ${b.name === selected ? "selected" : ""}>${b.name}</option>`).join("");
}

function rowsTable(rows, nameA, nameB, upto) {
  const head = `<tr><th>#</th><th>Size</th><th>Ceil</th><th>Cost</th>` +
    `<th>${esc(nameA)} bid</th><th>${esc(nameB)} bid</th><th>Winner</th>` +
    `<th>Earned</th><th>Cap A/B</th><th>Score A/B</th><th>Why</th></tr>`;
  const body = rows.slice(0, upto).map((r) =>
    `<tr class="${r.winner ? "" : "none"}"><td>${r.n}</td><td>${r.size}</td>` +
    `<td>${r.ceiling}</td><td>${r.cost}</td><td>${r.bidA ?? "pass"}</td>` +
    `<td>${r.bidB ?? "pass"}</td><td>${esc(r.winner || "nobody")}</td>` +
    `<td>${r.earned}</td><td>${r.capA}/${r.capB}</td>` +
    `<td>${r.scoreA}/${r.scoreB}</td><td class="why">${esc(r.reason)}</td></tr>`
  ).join("");
  return `<table>${head}${body}</table>`;
}

function scoreCards(log, leg, upto) {
  const rows = log.legs[leg - 1];
  const cur = upto > 0 ? rows[Math.min(upto, rows.length) - 1] : null;
  const nameA = leg === 1 ? log.botX : log.botY;
  const nameB = leg === 1 ? log.botY : log.botX;
  const card = (name, seat, score, cap) =>
    `<div class="card"><div class="cardname">${esc(name)} <span>seat ${seat}</span></div>` +
    `<div class="bigscore">${score}</div><div>capacity left ${cap} / 24</div></div>`;
  return card(nameA, "A", cur ? cur.scoreA : 0, cur ? cur.capA : 24) +
         card(nameB, "B", cur ? cur.scoreB : 0, cur ? cur.capB : 24) +
         `<div class="card seedcard"><div class="cardname">Seed / log hash</div>` +
         `<div class="seedhash">${esc(log.seed)} · ${esc(log.hash)}</div>` +
         `<div>leg ${leg} of 2 · ties to seat ${TIE_SEAT} · order ${Math.min(upto, 30)} / 30</div></div>`;
}

// ---------- Arena ----------
let arena = { log: null, leg: 1, upto: 0, timer: null };
function arenaRender() {
  const log = arena.log;
  $("arena-cards").innerHTML = scoreCards(log, arena.leg, arena.upto);
  const nameA = arena.leg === 1 ? log.botX : log.botY;
  const nameB = arena.leg === 1 ? log.botY : log.botX;
  $("arena-table").innerHTML =
    rowsTable(log.legs[arena.leg - 1], nameA, nameB, arena.upto);
  $("arena-status").textContent = arena.upto >= 30
    ? (arena.leg === 1
        ? "Leg 1 done - press Step for leg 2, seats swapped."
        : `Duel done: ${log.botX} ${log.totalX} - ${log.totalY} ${log.botY}` +
          (log.winner ? `, ${log.winner} wins.` : ", a draw."))
    : `Order ${arena.upto + 1} of 30, leg ${arena.leg}.`;
}
function arenaNew() {
  arena.log = playDuel(botByName($("arena-a").value),
                       botByName($("arena-b").value), $("arena-seed").value);
  arena.leg = 1; arena.upto = 0; arenaPause(); arenaRender();
}
function arenaStep() {
  if (arena.upto < 30) arena.upto++;
  else if (arena.leg === 1) { arena.leg = 2; arena.upto = 1; }
  arenaRender();
}
function arenaBack() {
  if (arena.upto > 0) arena.upto--;
  else if (arena.leg === 2) { arena.leg = 1; arena.upto = 30; }
  arenaRender();
}
function arenaPause() {
  if (arena.timer) { clearInterval(arena.timer); arena.timer = null; }
  $("arena-play").textContent = "Play";
}
function arenaPlay() {
  if (arena.timer) { arenaPause(); return; }
  $("arena-play").textContent = "Pause";
  arena.timer = setInterval(() => {
    if (arena.leg === 2 && arena.upto >= 30) { arenaPause(); return; }
    arenaStep();
  }, 450);
}

// ---------- Replay ----------
let replay = { log: null, leg: 1, upto: 30 };
function replayRender() {
  const log = replay.log;
  $("replay-cards").innerHTML = scoreCards(log, replay.leg, replay.upto);
  const nameA = replay.leg === 1 ? log.botX : log.botY;
  const nameB = replay.leg === 1 ? log.botY : log.botX;
  $("replay-table").innerHTML =
    rowsTable(log.legs[replay.leg - 1], nameA, nameB, replay.upto);
  $("replay-slider").value = replay.upto;
  const r = replay.upto > 0 ? log.legs[replay.leg - 1][replay.upto - 1] : null;
  $("replay-why").textContent = r
    ? `Order ${r.n}: size ${r.size}, ceiling ${r.ceiling}, cost ${r.cost}. ` +
      `${nameA} bid ${r.bidA ?? "pass"}, ${nameB} bid ${r.bidB ?? "pass"} - ` +
      `${r.winner ? r.winner + " won, earned " + r.earned : "nobody won"} (${r.reason}).`
    : "Step forward to walk the duel order by order.";
}
function replayNew(log) {
  replay.log = log || playDuel(botByName($("replay-a").value),
    botByName($("replay-b").value), $("replay-seed").value);
  replay.leg = 1; replay.upto = 30; replayRender();
}

// ---------- Leaderboard ----------
function leaderboardRender() {
  const seeds = ["arena-1", "arena-2", "arena-3", "arena-4", "arena-5", "arena-6"];
  const table = roundRobin(BOTS, seeds);
  $("board-table").innerHTML =
    `<tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th>` +
    `<th>League pts</th><th>Avg score</th></tr>` +
    table.map((t, i) =>
      `<tr><td>${i + 1}</td><td><b>${esc(t.name)}</b></td><td>${t.played}</td>` +
      `<td>${t.wins}</td><td>${t.draws}</td><td>${t.losses}</td>` +
      `<td><b>${t.points}</b></td><td>${t.avgScore.toFixed(1)}</td></tr>`).join("");
  $("board-note").textContent =
    `Round-robin: every pair, ${seeds.length} seeds, each duel two legs ` +
    `with seats swapped. 3 points a win, 1 a draw.`;
}

// ---------- Compare ----------
function compareRender() {
  const x = botByName($("cmp-x").value), y = botByName($("cmp-y").value);
  const opponents = BOTS.filter((b) => b.name !== x.name && b.name !== y.name)
    .slice(0, 3);
  const seeds = ["cmp-1", "cmp-2", "cmp-3", "cmp-4"];
  const r = compareVersions(x, y, opponents, seeds);
  $("cmp-summary").innerHTML =
    `<div class="card"><div class="cardname">${esc(x.name)} (X)</div>` +
    `<div class="bigscore">${r.winsX} wins</div><div>total score ${r.scoreX}</div></div>` +
    `<div class="card"><div class="cardname">${esc(y.name)} (Y)</div>` +
    `<div class="bigscore">${r.winsY} wins</div><div>total score ${r.scoreY}</div></div>` +
    `<div class="card seedcard"><div class="cardname">Same test</div>` +
    `<div class="seedhash">${opponents.map((o) => o.name).join(", ")}</div>` +
    `<div>seeds ${seeds.join(", ")} · ${r.changed.length} orders flipped</div></div>`;
  $("cmp-table").innerHTML =
    `<tr><th>Opponent</th><th>Seed</th><th>${esc(x.name)}</th><th>Result</th>` +
    `<th>${esc(y.name)}</th><th>Result</th></tr>` +
    r.rows.map((row) =>
      `<tr><td>${esc(row.opponent)}</td><td>${esc(row.seed)}</td>` +
      `<td>${row.xScore}-${row.xOpp}</td><td>${row.xResult}</td>` +
      `<td>${row.yScore}-${row.yOpp}</td><td>${row.yResult}</td></tr>`).join("");
  $("cmp-changed").innerHTML =
    `<tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>Order</th><th>Size/Ceil</th>` +
    `<th>X bid</th><th>Y bid</th><th>Flip</th></tr>` +
    r.changed.slice(0, 14).map((c) =>
      `<tr><td>${esc(c.opponent)}</td><td>${esc(c.seed)}</td><td>${c.leg}</td>` +
      `<td>${c.n}</td><td>${c.size}/${c.ceiling}</td><td>${c.xBid ?? "pass"}</td>` +
      `<td>${c.yBid ?? "pass"}</td><td>${c.xWon ? "X won, Y lost" : "Y won, X lost"}</td></tr>`
    ).join("");
}

// ---------- Developer: export / import duel log JSON ----------
function exportLog() {
  $("dev-json").value = JSON.stringify(arena.log, null, 1);
  $("dev-status").textContent =
    `Exported duel ${arena.log.botX} vs ${arena.log.botY}, ` +
    `seed ${arena.log.seed}, hash ${arena.log.hash}.`;
}
function importLog() {
  try {
    const log = JSON.parse($("dev-json").value);
    if (!log.legs || !log.seed) throw new Error("not a duel log");
    replayNew(log); show("replay");
    $("dev-status").textContent = "Imported - now stepping it in Replay.";
  } catch (e) {
    $("dev-status").textContent = "Import failed: " + e.message;
  }
}

// ---------- Tabs ----------
function show(name) {
  document.querySelectorAll(".screen").forEach((el) =>
    el.classList.toggle("on", el.id === "screen-" + name));
  document.querySelectorAll(".tab").forEach((el) =>
    el.classList.toggle("on", el.dataset.screen === name));
}

function init() {
  for (const [id, sel] of [["arena-a", "Taktik"], ["arena-b", "Marge"],
      ["replay-a", "Taktik"], ["replay-b", "Sprint"],
      ["cmp-x", "Taktik"], ["cmp-y", "Marge"]])
    $(id).innerHTML = botOptions(sel);
  $("bot-blurbs").innerHTML = BOTS.map((b) =>
    `<li><b>${esc(b.name)}</b> - ${esc(b.blurb)}</li>`).join("");
  document.querySelectorAll(".tab").forEach((el) =>
    el.onclick = () => show(el.dataset.screen));
  $("arena-new").onclick = arenaNew;
  $("arena-step").onclick = arenaStep;
  $("arena-back").onclick = arenaBack;
  $("arena-play").onclick = arenaPlay;
  $("replay-new").onclick = () => replayNew();
  $("replay-leg").onclick = () => {
    replay.leg = replay.leg === 1 ? 2 : 1; replayRender(); };
  $("replay-slider").oninput = (e) => {
    replay.upto = Number(e.target.value); replayRender(); };
  $("board-run").onclick = leaderboardRender;
  $("cmp-run").onclick = compareRender;
  $("dev-export").onclick = exportLog;
  $("dev-import").onclick = importLog;
  arenaNew(); replayNew(); leaderboardRender(); compareRender();
  // Screenshot states: ?shot=arena|replay|leaderboard|compare
  const shot = params.get("shot") || "arena";
  if (shot === "arena") { arena.upto = 18; arenaRender(); }
  if (shot === "replay") { replay.upto = 14; replayRender(); }
  show(shot === "leaderboard" ? "leaderboard" : shot);
}
init();
