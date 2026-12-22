// BotArena duel engine: sealed-bid delivery orders, deterministic.
// A duel is 30 orders played twice with seats swapped. Each bot
// starts each leg with 24 capacity units; cost is 3 points per
// unit; a valid bid is an integer above cost, at most the price
// ceiling, from a bot with enough capacity left. Lowest valid
// bid wins, ties go to seat A (fixed, shown in the UI), the
// winner spends the capacity and earns bid minus cost. An order
// with no valid bid goes to nobody.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_SEAT = "A";

export function seedToInt(seed) {
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeOrders(seed) {
  const rand = mulberry32(seedToInt(seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rand() * 5);
    const floor = Math.max(8, size * COST_PER_UNIT + 2);
    const ceiling = Math.min(28, floor + Math.floor(rand() * (29 - floor)));
    orders.push({ n: i + 1, size, ceiling });
  }
  return orders;
}

function validBid(raw, order, capacity) {
  if (!Number.isInteger(raw)) return null;
  if (raw <= order.size * COST_PER_UNIT) return null;
  if (raw > order.ceiling) return null;
  if (capacity < order.size) return null;
  return raw;
}

export function playLeg(botA, botB, orders, seed, leg) {
  const seats = [
    { bot: botA, seat: "A", capacity: START_CAPACITY, score: 0 },
    { bot: botB, seat: "B", capacity: START_CAPACITY, score: 0 },
  ];
  const rows = [];
  orders.forEach((order, i) => {
    const bids = seats.map((s, idx) => validBid(
      s.bot.bid({
        seed, leg, round: i + 1, order,
        ordersLeft: ORDERS_PER_DUEL - i,
        capacity: s.capacity, score: s.score,
        opponentCapacity: seats[1 - idx].capacity,
        opponentScore: seats[1 - idx].score,
        seat: s.seat,
      }), order, s.capacity));
    let winner = null, reason = "";
    if (bids[0] === null && bids[1] === null) {
      reason = "no valid bid - order goes to nobody";
    } else if (bids[1] === null || (bids[0] !== null && bids[0] < bids[1])) {
      winner = 0; reason = bids[1] === null ? "only valid bid" : "lowest bid";
    } else if (bids[0] === null || bids[1] < bids[0]) {
      winner = 1; reason = bids[0] === null ? "only valid bid" : "lowest bid";
    } else {
      winner = 0; reason = "equal bids - seat A priority";
    }
    let earned = 0;
    if (winner !== null) {
      earned = bids[winner] - order.size * COST_PER_UNIT;
      seats[winner].capacity -= order.size;
      seats[winner].score += earned;
    }
    rows.push({
      leg, n: order.n, size: order.size, ceiling: order.ceiling,
      cost: order.size * COST_PER_UNIT,
      bidA: bids[0], bidB: bids[1],
      winner: winner === null ? null : seats[winner].bot.name,
      winnerSeat: winner === null ? null : seats[winner].seat,
      earned, reason,
      capA: seats[0].capacity, capB: seats[1].capacity,
      scoreA: seats[0].score, scoreB: seats[1].score,
    });
  });
  return { rows, scoreA: seats[0].score, scoreB: seats[1].score };
}

export function playDuel(botX, botY, seed) {
  const orders = makeOrders(seed);
  const leg1 = playLeg(botX, botY, orders, seed, 1);
  const leg2 = playLeg(botY, botX, orders, seed, 2);
  const totalX = leg1.scoreA + leg2.scoreB;
  const totalY = leg1.scoreB + leg2.scoreA;
  const log = {
    seed: String(seed), botX: botX.name, botY: botY.name,
    tieSeat: TIE_SEAT, orders,
    legs: [leg1.rows, leg2.rows],
    totalX, totalY,
    winner: totalX === totalY ? null : (totalX > totalY ? botX.name : botY.name),
  };
  log.hash = logHash(log);
  return log;
}

export function logHash(log) {
  const text = JSON.stringify([log.seed, log.botX, log.botY, log.legs]);
  let h1 = 2166136261, h2 = 42424242;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 16777619);
    h2 = Math.imul(h2 ^ text.charCodeAt(i), 1597334677);
  }
  return ((h1 >>> 0).toString(16).padStart(8, "0") +
          (h2 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}

export function roundRobin(bots, seeds) {
  const table = bots.map((b) => ({
    name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
    points: 0, scoreFor: 0,
  }));
  const byName = Object.fromEntries(table.map((t) => [t.name, t]));
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        const log = playDuel(bots[i], bots[j], seed);
        const a = byName[bots[i].name], b = byName[bots[j].name];
        a.played++; b.played++;
        a.scoreFor += log.totalX; b.scoreFor += log.totalY;
        if (log.winner === null) {
          a.draws++; b.draws++; a.points++; b.points++;
        } else if (log.winner === bots[i].name) {
          a.wins++; b.losses++; a.points += 3;
        } else {
          b.wins++; a.losses++; b.points += 3;
        }
      }
    }
  }
  table.forEach((t) => { t.avgScore = t.played ? t.scoreFor / t.played : 0; });
  return table.sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
}

export function compareVersions(botX, botY, opponents, seeds) {
  const rows = [], changed = [];
  let winsX = 0, winsY = 0, draws = 0, scoreX = 0, scoreY = 0;
  for (const opp of opponents) {
    for (const seed of seeds) {
      const lx = playDuel(botX, opp, seed);
      const ly = playDuel(botY, opp, seed);
      scoreX += lx.totalX; scoreY += ly.totalX;
      const rx = lx.winner === botX.name ? "W" : lx.winner === null ? "D" : "L";
      const ry = ly.winner === botY.name ? "W" : ly.winner === null ? "D" : "L";
      if (rx === "W") winsX++; if (ry === "W") winsY++;
      if (rx === "D") draws++;
      rows.push({ opponent: opp.name, seed: String(seed),
        xScore: lx.totalX, xOpp: lx.totalY, xResult: rx,
        yScore: ly.totalX, yOpp: ly.totalY, yResult: ry });
      for (let leg = 0; leg < 2; leg++) {
        for (let n = 0; n < ORDERS_PER_DUEL; n++) {
          const a = lx.legs[leg][n], b = ly.legs[leg][n];
          const aw = a.winner === botX.name, bw = b.winner === botY.name;
          if (aw !== bw) changed.push({
            opponent: opp.name, seed: String(seed), leg: leg + 1, n: n + 1,
            size: a.size, ceiling: a.ceiling,
            xBid: leg === 0 ? a.bidA : a.bidB,
            yBid: leg === 0 ? b.bidA : b.bidB,
            xWon: aw, yWon: bw,
          });
        }
      }
    }
  }
  return { rows, changed, winsX, winsY, draws, scoreX, scoreY };
}
