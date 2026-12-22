// Built-in deterministic bots. The bot interface: an object with
// a name and bid(state) returning an integer bid or null (pass).
// state: { seed, leg, round, order {n,size,ceiling}, ordersLeft,
// capacity, score, opponentCapacity, opponentScore, seat }.
// Add your own bot to BOTS below and it appears on every screen.
import { COST_PER_UNIT, seedToInt, mulberry32 } from "./engine.js";

const cost = (s) => s.order.size * COST_PER_UNIT;
const clamp = (s, bid) =>
  bid > cost(s) && bid <= s.order.ceiling && s.capacity >= s.order.size
    ? Math.round(bid) : null;

export const Sprint = {
  name: "Sprint",
  blurb: "Bids just above cost to win volume early.",
  bid(s) { return clamp(s, cost(s) + 1 + (s.round % 2)); },
};

export const Marge = {
  name: "Marge",
  blurb: "Bids for margin: about 72% of the ceiling, passes thin orders.",
  bid(s) {
    if (s.order.ceiling - cost(s) < 4) return null;
    return clamp(s, Math.max(cost(s) + 3, s.order.ceiling * 0.72));
  },
};

export const Taktik = {
  name: "Taktik",
  blurb: "Adapts to capacity left versus orders left; spends late.",
  bid(s) {
    const pressure = s.capacity / Math.max(1, s.ordersLeft);
    const share = pressure > 1.2 ? 0.45 : pressure > 0.7 ? 0.6 : 0.8;
    if (s.ordersLeft <= 3 && s.capacity >= s.order.size)
      return clamp(s, cost(s) + 1);
    return clamp(s, Math.max(cost(s) + 1, s.order.ceiling * share));
  },
};

export const ZufallFix = {
  name: "Zufall-fix",
  blurb: "Seeded pseudo-random bids - same seed, same bids, always.",
  bid(s) {
    const rand = mulberry32(seedToInt(
      s.seed + ":zufall:" + s.leg + ":" + s.round + ":" + s.seat));
    if (rand() < 0.15) return null;
    const span = s.order.ceiling - cost(s);
    if (span < 1) return null;
    return clamp(s, cost(s) + 1 + Math.floor(rand() * span));
  },
};

export const Sparsam = {
  name: "Sparsam",
  blurb: "Hoards capacity for small, rich orders; passes the rest.",
  bid(s) {
    const richness = (s.order.ceiling - cost(s)) / s.order.size;
    if (richness < 2.2 && s.ordersLeft > 6) return null;
    return clamp(s, cost(s) + Math.max(2, s.order.size));
  },
};

export const BOTS = [Sprint, Marge, Taktik, ZufallFix, Sparsam];
export const botByName = (name) =>
  BOTS.find((b) => b.name === name) || BOTS[0];
