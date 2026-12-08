// src/games/catalog.ts
var CATALOG = [
  {
    id: "uno",
    name: "UNO",
    players: "2\u20137 seats",
    tagline: "Colour, chaos, control.",
    blurb: "Six house rule sets, from clean classic to Show 'em No Mercy. Count the colours, stack the pain, hold the wild.",
    accent: "#e0574a",
    variants: [
      { id: "classic", name: "Classic", note: "Official rules. Draw one, play or pass." },
      { id: "attack", name: "Attack", note: "Stack +2 and +4 onto the next player." },
      { id: "nomercy", name: "No Mercy", note: "+6, +10, Discard All, Skip All and the 25-card mercy cut." },
      { id: "seven0", name: "Seven-O", note: "Play a 7 to swap hands, a 0 to rotate every hand." },
      { id: "jumpin", name: "Jump-In", note: "Slap down an exact match out of turn." },
      { id: "chaos", name: "Chaos", note: "Stacking, 7-0 swaps and jump-ins at once." }
    ]
  },
  {
    id: "teenpatti",
    name: "Teen Patti",
    players: "2\u20137 seats",
    tagline: "Three cards. No mercy.",
    blurb: "Blind or seen, chaal or raise, pack before the show. Bots price every bet with Monte Carlo equity and read your aggression.",
    accent: "#c8a96a",
    variants: [{ id: "classic", name: "Classic", note: "Boot ante, blind and seen stakes, showdown when two remain." }]
  },
  {
    id: "bluff",
    name: "Bluff",
    players: "2\u20137 seats",
    tagline: "Say it with a straight face.",
    blurb: "Claim the rank, drop the cards face down, dare the table to doubt you. Bots run hypergeometric bluff detection on every claim.",
    accent: "#7f9cf5",
    variants: [{ id: "classic", name: "Cheat", note: "Claims must climb. Challenge the last play and the pile moves." }]
  },
  {
    id: "trumps",
    name: "Trumps",
    players: "2\u20137 seats",
    tagline: "Count the suit, own the trick.",
    blurb: "Six tricks, one trump suit, perfect information after the cut. Expert bots run double-dummy rollouts on sampled hands.",
    accent: "#6fbf9b",
    variants: [{ id: "classic", name: "Trump Cut", note: "Follow suit if you can. Highest trump takes the trick." }]
  },
  {
    id: "sequence",
    name: "Sequence",
    players: "2\u20137 seats",
    tagline: "Five in a line, then another.",
    blurb: "The 10\xD710 board, wild jacks and dead cards. Bots score every window on the board and block your fourth chip.",
    accent: "#d9a7e0",
    variants: [{ id: "classic", name: "Tournament Board", note: "Two-eyed jacks open, one-eyed jacks strike, corners are free." }]
  }
];
var GAME_IDS = CATALOG.map((g) => g.id);
var DECK_THEMES = [
  { id: "ivory", name: "Ivory", note: "Warm paper, ink pips." },
  { id: "noir", name: "Noir", note: "Black card stock, silver edge." },
  { id: "crimson", name: "Crimson", note: "Oxblood backs, cream face." },
  { id: "neon", name: "Neon", note: "Lime line art on graphite." }
];
function isDeckTheme(value) {
  return DECK_THEMES.some((d) => d.id === value);
}

// src/lib/cards.ts
var SUITS = ["S", "H", "D", "C"];
var SUIT_GLYPH = { S: "\u2660", H: "\u2665", D: "\u2666", C: "\u2663" };
var RANK_LABEL = {
  1: "A",
  2: "2",
  3: "3",
  4: "4",
  5: "5",
  6: "6",
  7: "7",
  8: "8",
  9: "9",
  10: "10",
  11: "J",
  12: "Q",
  13: "K"
};
function rankLabel(r) {
  return RANK_LABEL[r] ?? String(r);
}
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = a + 1831565813 >>> 0;
    let t = a;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffle(items, rand) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}
function makeDeck(copies = 1) {
  const deck = [];
  for (let c = 0; c < copies; c++) {
    for (const s of SUITS) {
      for (let r = 1; r <= 13; r++) {
        deck.push({ id: `${s}${r}-${c}`, s, r });
      }
    }
  }
  return deck;
}
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

// src/lib/format.ts
function renderLog(entries, names) {
  return entries.slice(-80).map(
    (entry) => entry.replace(/#(\d+)/g, (_match, digits) => {
      const seat = Number(digits);
      return names?.[seat] ?? `Seat ${seat + 1}`;
    })
  );
}

// src/games/uno/engine.ts
var DRAW_VALUES = /* @__PURE__ */ new Set(["d2", "w4", "w6", "w10"]);
function rules(variant) {
  return {
    stacking: variant !== "classic",
    seven0: variant === "seven0" || variant === "nomercy" || variant === "chaos",
    jumpIn: variant === "jumpin" || variant === "chaos",
    noMercy: variant === "nomercy"
  };
}
function buildDeck(variant) {
  const cards = [];
  let n = 0;
  const push = (c, v) => {
    cards.push({ id: `u${n++}`, c, v });
  };
  const noMercy = rules(variant).noMercy;
  for (const color of ["r", "g", "b", "y"]) {
    push(color, "0");
    for (const value of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "skip", "rev", "d2"]) {
      push(color, value);
      push(color, value);
    }
    if (noMercy) {
      push(color, "discard");
      push(color, "discard");
      push(color, "skipall");
      push(color, "skipall");
    }
  }
  for (let i = 0; i < 4; i++) {
    push("w", "wild");
    push("w", "w4");
  }
  if (noMercy) {
    for (let i = 0; i < 4; i++) push("w", "w6");
    for (let i = 0; i < 2; i++) push("w", "w10");
  }
  return cards;
}
function step(s, from, count = 1) {
  let seat = from;
  for (let i = 0; i < count; i++) {
    let guard = 0;
    do {
      seat = (seat + s.dir + s.seats) % s.seats;
      guard++;
    } while (s.out[seat] && guard < s.seats + 2);
  }
  return seat;
}
function top(s) {
  return s.discard[s.discard.length - 1];
}
function canPlayOn(s, card) {
  if (s.pending > 0) {
    if (!rules(s.variant).stacking) return false;
    return DRAW_VALUES.has(card.v);
  }
  const face = top(s);
  if (!face) return true;
  if (card.c === "w") return true;
  if (card.c === s.color) return true;
  return card.v === face.v;
}
function drawOne(s) {
  if (s.deck.length === 0) {
    if (s.discard.length <= 1) return null;
    const face = s.discard.pop();
    s.shuffles += 1;
    s.deck = shuffle(
      s.discard.map((c) => ({ ...c })),
      rng((s.seed ^ s.shuffles * 2654435761) >>> 0)
    );
    s.discard = [face];
  }
  return s.deck.pop() ?? null;
}
function bestColor(hand) {
  const counts = { r: 0, g: 0, b: 0, y: 0 };
  for (const card of hand) if (card.c !== "w") counts[card.c] += 1;
  let best = "r";
  for (const color of ["r", "g", "b", "y"]) if (counts[color] > counts[best]) best = color;
  return best;
}
function cardPoints(card) {
  if (card.v === "wild") return 50;
  if (card.v === "w10") return 50;
  if (card.v === "w6") return 40;
  if (card.v === "w4") return 30;
  if (card.v === "d2" || card.v === "skip" || card.v === "rev" || card.v === "discard" || card.v === "skipall") return 20;
  return Number(card.v) || 0;
}
function finish(s, winner, note) {
  const rest = Array.from({ length: s.seats }, (_, i) => i).filter((i) => i !== winner && !s.out[i]).sort((a, b) => s.hands[a].length - s.hands[b].length || a - b);
  const dead = s.out.map((isOut, seat) => isOut ? seat : -1).filter((seat) => seat >= 0).sort((a, b) => s.eliminated.indexOf(b) - s.eliminated.indexOf(a));
  s.standings = [winner, ...rest, ...dead.filter((seat) => !rest.includes(seat) && seat !== winner)];
  s.over = true;
  s.turn = winner;
  s.log.push(note);
}
function checkMercy(s, seat) {
  if (!rules(s.variant).noMercy || s.over) return;
  if (s.hands[seat].length < 25 || s.out[seat]) return;
  s.out[seat] = true;
  s.eliminated.push(seat);
  s.log.push(`Mercy rule: #${seat} hits 25 cards and is out.`);
  s.hands[seat] = [];
  const live = Array.from({ length: s.seats }, (_, i) => i).filter((i) => !s.out[i]);
  if (live.length <= 1 && live[0] !== void 0) {
    finish(s, live[0], `#${live[0]} is the last player standing.`);
  }
}
function drawMany(s, seat, count) {
  for (let i = 0; i < count; i++) {
    const card = drawOne(s);
    if (!card) break;
    s.hands[seat].push(card);
  }
  checkMercy(s, seat);
}
function rotateHands(s) {
  const live = Array.from({ length: s.seats }, (_, i) => i).filter((i) => !s.out[i]);
  const snapshot2 = live.map((seat) => s.hands[seat]);
  live.forEach((seat, index) => {
    const from = live[(index - s.dir + live.length) % live.length];
    s.hands[seat] = snapshot2[live.indexOf(from)];
  });
  s.log.push("Zero played \u2014 every hand rotates.");
}
function swapHands(s, seat, target) {
  if (target === seat || target < 0 || target >= s.seats || s.out[target]) return;
  const a = s.hands[seat];
  s.hands[seat] = s.hands[target];
  s.hands[target] = a;
  s.log.push(`Seven played \u2014 #${seat} swaps hands with #${target}.`);
}
function applyEffect(s, seat, card, action) {
  const set = rules(s.variant);
  switch (card.v) {
    case "skip":
      s.turn = step(s, seat, 2);
      return;
    case "rev":
      s.dir = s.dir === 1 ? -1 : 1;
      s.turn = s.seats === 2 ? seat : step(s, seat, 1);
      return;
    case "d2":
      s.pending += 2;
      s.pendingKind = "d2";
      s.turn = step(s, seat, 1);
      return;
    case "w4":
      s.pending += 4;
      s.pendingKind = "w4";
      s.turn = step(s, seat, 1);
      return;
    case "w6":
      s.pending += 6;
      s.pendingKind = "w6";
      s.turn = step(s, seat, 1);
      return;
    case "w10":
      s.pending += 10;
      s.pendingKind = "w10";
      s.turn = step(s, seat, 1);
      return;
    case "discard": {
      const before = s.hands[seat].length;
      s.hands[seat] = s.hands[seat].filter((c) => c.c !== s.color);
      s.log.push(`Discard All \u2014 #${seat} sheds ${before - s.hands[seat].length} cards.`);
      if (s.hands[seat].length === 0) {
        finish(s, seat, `#${seat} empties their hand.`);
        return;
      }
      s.turn = step(s, seat, 1);
      return;
    }
    case "skipall":
      s.log.push("Skip All \u2014 the table is skipped.");
      s.turn = seat;
      return;
    case "0":
      if (set.seven0) {
        rotateHands(s);
        s.turn = step(s, seat, 1);
        return;
      }
      break;
    case "7":
      if (set.seven0) {
        const target = Number(action.target);
        if (Number.isInteger(target)) swapHands(s, seat, target);
        s.turn = step(s, seat, 1);
        return;
      }
      break;
    default:
      break;
  }
  s.turn = step(s, seat, 1);
}
function playCard(s, seat, card, action) {
  if (!canPlayOn(s, card)) return { state: s, error: "That card does not match the table." };
  if (s.pending > 0 && !DRAW_VALUES.has(card.v)) return { state: s, error: "Stack a draw card or take the cards." };
  s.hands[seat] = s.hands[seat].filter((c) => c.id !== card.id);
  s.discard.push(card);
  s.drewId = null;
  if (card.c === "w") {
    const chosen = String(action.color ?? "");
    if (chosen === "r" || chosen === "g" || chosen === "b" || chosen === "y") s.color = chosen;
    else s.color = bestColor(s.hands[seat]);
    s.log.push(`#${seat} plays a wild and calls ${s.color.toUpperCase()}.`);
  } else {
    s.color = card.c;
    s.log.push(`#${seat} plays ${label(card)}.`);
  }
  if (s.hands[seat].length === 0) {
    finish(s, seat, `#${seat} goes out.`);
    return { state: s };
  }
  applyEffect(s, seat, card, action);
  return { state: s };
}
function label(card) {
  const names = {
    skip: "Skip",
    rev: "Reverse",
    d2: "+2",
    w4: "Wild +4",
    w6: "Wild +6",
    w10: "Wild +10",
    wild: "Wild",
    discard: "Discard All",
    skipall: "Skip All"
  };
  return `${card.c === "w" ? "" : card.c.toUpperCase()}${names[card.v] ?? card.v}`;
}
var unoEngine = {
  create({ seats, seed, variant }) {
    const rand = rng(seed);
    const deck = shuffle(buildDeck(variant), rand);
    const hands = Array.from({ length: seats }, () => []);
    for (let round = 0; round < 7; round++) {
      for (let seat = 0; seat < seats; seat++) hands[seat].push(deck.pop());
    }
    let face = deck.pop();
    while (face.c === "w") {
      deck.unshift(face);
      face = deck.pop();
    }
    return {
      seats,
      seed,
      variant,
      deck,
      discard: [face],
      hands,
      turn: 0,
      dir: 1,
      color: face.c,
      pending: 0,
      pendingKind: null,
      drewId: null,
      out: Array.from({ length: seats }, () => false),
      eliminated: [],
      shuffles: 0,
      over: false,
      standings: [],
      log: [`UNO ${variant === "nomercy" ? "No Mercy" : variant} dealt. ${seats} seats, 7 cards each.`, `Top card ${label(face)}.`]
    };
  },
  view(state, you, names) {
    const set = rules(state.variant);
    const face = top(state);
    const actions = [];
    if (!state.over) {
      if (you === state.turn) {
        if (state.pending > 0) {
          if (set.stacking) {
            for (const card of state.hands[you]) if (DRAW_VALUES.has(card.v)) actions.push({ type: "play", cardId: card.id });
          }
          actions.push({ type: "draw" });
        } else if (state.drewId) {
          const drawn = state.hands[you].find((c) => c.id === state.drewId);
          if (drawn && canPlayOn(state, drawn)) actions.push({ type: "play", cardId: drawn.id });
          actions.push({ type: "pass" });
        } else {
          for (const card of state.hands[you]) if (canPlayOn(state, card)) actions.push({ type: "play", cardId: card.id });
          actions.push({ type: "draw" });
        }
      } else if (set.jumpIn && state.pending === 0 && face) {
        for (const card of state.hands[you]) {
          if (card.c !== "w" && card.c === face.c && card.v === face.v) actions.push({ type: "jump", cardId: card.id });
        }
      }
    }
    return {
      gameId: "uno",
      you,
      turn: state.over ? null : state.turn,
      over: state.over,
      standings: state.standings,
      log: renderLog(state.log, names),
      seats: Array.from({ length: state.seats }, (_, seat) => ({
        seat,
        name: names?.[seat] ?? `Seat ${seat + 1}`,
        cards: state.hands[seat].length,
        active: !state.out[seat],
        score: -state.hands[seat].length
      })),
      hand: [...state.hands[you]].sort((a, b) => a.c.localeCompare(b.c) || cardPoints(b) - cardPoints(a)),
      table: {
        top: face,
        color: state.color,
        dir: state.dir,
        pending: state.pending,
        pendingKind: state.pendingKind,
        deckCount: state.deck.length,
        discardCount: state.discard.length,
        variant: state.variant,
        sevenZero: set.seven0,
        jumpIn: set.jumpIn,
        stacking: set.stacking,
        drewId: state.drewId,
        out: state.out,
        canPlay: you === state.turn && !state.over,
        wildColorHint: bestColor(state.hands[you] ?? [])
      },
      actions,
      rules: { seats: state.seats, variant: state.variant }
    };
  },
  actor(state) {
    return state.over ? null : state.turn;
  },
  over(state) {
    return state.over;
  },
  standings(state) {
    return state.standings;
  },
  act(state, seat, action) {
    const s = clone(state);
    if (s.over) return { state: s, error: "Game is over." };
    if (action.type === "jump") {
      if (!rules(s.variant).jumpIn) return { state: s, error: "Jump-in is off in this variant." };
      if (s.pending > 0) return { state: s, error: "Finish the draw stack first." };
      const face = top(s);
      const card = s.hands[seat].find((c) => c.id === action.cardId);
      if (!face || !card) return { state: s, error: "Card not found." };
      if (card.c === "w" || card.c !== face.c || card.v !== face.v) return { state: s, error: "Jump-in needs an exact match." };
      if (card.v === "7" && rules(s.variant).seven0) {
        const target = Number(action.target);
        if (Number.isInteger(target)) swapHands(s, seat, target);
      }
      const result = playCard(s, seat, card, action);
      if (result.error) return result;
      if (!s.over) s.turn = step(s, seat, 1);
      return { state: s };
    }
    if (seat !== s.turn) return { state: s, error: "Not your turn." };
    if (action.type === "play") {
      const card = s.hands[seat].find((c) => c.id === action.cardId);
      if (!card) return { state: s, error: "Card not in hand." };
      if (s.drewId && card.id !== s.drewId) return { state: s, error: "Once you draw, play that card or pass." };
      if (card.v === "7" && rules(s.variant).seven0) {
        const target = Number(action.target);
        if (!Number.isInteger(target) || target === seat) return { state: s, error: "Choose another seat to swap hands with." };
      }
      return playCard(s, seat, card, action);
    }
    if (action.type === "draw") {
      if (s.pending > 0) {
        const amount = s.pending;
        s.pending = 0;
        s.pendingKind = null;
        s.drewId = null;
        drawMany(s, seat, amount);
        if (s.over) return { state: s };
        s.log.push(`#${seat} takes ${amount} and is skipped.`);
        s.turn = step(s, seat, 1);
        return { state: s };
      }
      if (s.drewId) return { state: s, error: "You already drew this turn." };
      const card = drawOne(s);
      if (!card) {
        s.turn = step(s, seat, 1);
        return { state: s };
      }
      s.hands[seat].push(card);
      if (canPlayOn(s, card)) {
        s.drewId = card.id;
        s.log.push(`#${seat} draws a card.`);
      } else {
        s.log.push(`#${seat} draws and passes.`);
        s.turn = step(s, seat, 1);
      }
      return { state: s };
    }
    if (action.type === "pass") {
      if (!s.drewId) return { state: s, error: "Nothing to pass." };
      s.drewId = null;
      s.log.push(`#${seat} passes.`);
      s.turn = step(s, seat, 1);
      return { state: s };
    }
    return { state: s, error: "Unknown action." };
  },
  bot(state, seat, difficulty) {
    const s = state;
    const set = rules(s.variant);
    const rand = rng((s.seed ^ s.log.length * 2654435761 ^ seat * 40503) >>> 0);
    const hand = s.hands[seat];
    if (s.pending > 0) {
      const stackable = set.stacking ? hand.filter((c) => DRAW_VALUES.has(c.v)) : [];
      if (stackable.length > 0) {
        const ranked = stackable.sort((a, b) => {
          const order = { d2: 2, w4: 4, w6: 6, w10: 10 };
          return (order[b.v] ?? 0) - (order[a.v] ?? 0);
        });
        return { type: "play", cardId: ranked[0].id, color: bestColor(hand) };
      }
      return { type: "draw" };
    }
    const face = top(s);
    if (!face) return { type: "draw" };
    const playable = hand.filter((c) => canPlayOn(s, c));
    if (playable.length === 0) {
      if (s.drewId) return { type: "pass" };
      return { type: "draw" };
    }
    if (s.drewId) {
      const drawn = playable.find((c) => c.id === s.drewId);
      if (!drawn) return { type: "pass" };
      return { type: "play", cardId: drawn.id, color: bestColor(hand.filter((c) => c.id !== drawn.id)) };
    }
    const nextSeat4 = step(s, seat, 1);
    const pressure = s.hands[nextSeat4].length <= 2;
    const colors = { r: 0, g: 0, b: 0, y: 0 };
    for (const card of hand) if (card.c !== "w") colors[card.c] += 1;
    const scored = playable.map((card) => {
      let score = -cardPoints(card) * 0.12;
      if (card.c !== "w") {
        score += colors[card.c] * 0.7;
        if (colors[card.c] === 1) score -= 1.4;
      }
      if (card.c === "w" && hand.length > 2) score -= 3.5;
      if (pressure) {
        if (card.v === "skip" || card.v === "rev") score += 6;
        if (card.v === "d2") score += 8;
        if (card.v === "w4") score += 10;
        if (card.v === "w6") score += 12;
        if (card.v === "w10") score += 14;
        if (card.v === "skipall") score += 7;
        if (card.v === "discard") score += 5;
      }
      if (hand.length === 1) score += 200;
      if (set.seven0 && card.v === "7" && hand.length > 3) score += 2.5;
      if (set.seven0 && card.v === "0" && hand.length > 4) score += 1.2;
      return { card, score };
    });
    scored.sort((a, b) => b.score - a.score);
    const noise = difficulty === "easy" ? 0.45 : difficulty === "normal" ? 0.16 : difficulty === "hard" ? 0.05 : 0;
    let chosen = scored[0].card;
    if (rand() < noise) {
      const pool = scored.slice(0, Math.min(3, scored.length));
      chosen = pool[Math.floor(rand() * pool.length)].card;
    }
    const rest = hand.filter((c) => c.id !== chosen.id);
    const action = { type: "play", cardId: chosen.id, color: bestColor(rest.length > 0 ? rest : hand) };
    if (set.seven0 && chosen.v === "7") {
      const options = Array.from({ length: s.seats }, (_, i) => i).filter((i) => i !== seat && !s.out[i]).sort((a, b) => s.hands[a].length - s.hands[b].length);
      action.target = options[0] ?? (seat + 1) % s.seats;
    }
    return action;
  }
};

// src/games/bluff/engine.ts
var MAX_CLAIM = 4;
function nextSeat(seats, seat) {
  return (seat + 1) % seats;
}
function finish2(s, winner) {
  const rest = Array.from({ length: s.seats }, (_, i) => i).filter((i) => i !== winner).sort((a, b) => s.hands[a].length - s.hands[b].length || a - b);
  s.standings = [winner, ...rest];
  s.over = true;
  s.pendingWin = null;
  s.log.push(`#${winner} is out of cards and takes the hand.`);
}
function takePile(s, seat, reason) {
  const pile = s.pile;
  s.hands[seat] = [...s.hands[seat], ...pile].sort((a, b) => a.r - b.r || a.s.localeCompare(b.s));
  s.log.push(`${reason} #${seat} picks up ${pile.length} card${pile.length === 1 ? "" : "s"}.`);
  s.pile = [];
  s.claim = null;
  s.lastPlay = null;
  s.pendingWin = null;
  s.turn = seat;
}
function honestyChance(s, observer, rank, count) {
  const mine = s.hands[observer].filter((c) => c.r === rank).length;
  const unknown = 52 - s.hands[observer].length;
  const remaining = 4 - mine;
  let p = 1;
  for (let i = 0; i < count; i++) {
    p *= Math.max(0, remaining - i) / Math.max(1, unknown - i);
  }
  return p;
}
function activeHands(state) {
  return state.hands.filter((h) => h.length > 0).length;
}
function playableRanks(s, seat) {
  const min = s.claim ? s.claim.rank : 1;
  const own = new Set(s.hands[seat].map((c) => c.r));
  const ranks = [];
  for (let r = min; r <= 13; r++) if (own.has(r)) ranks.push(r);
  return ranks;
}
var bluffEngine = {
  create({ seats, seed }) {
    const rand = rng(seed);
    const deck = shuffle(makeDeck(1), rand);
    const handSize = Math.floor(52 / seats);
    const hands = Array.from({ length: seats }, () => []);
    let index = 0;
    for (let round = 0; round < handSize; round++) {
      for (let seat = 0; seat < seats; seat++) {
        hands[seat].push(deck[index++]);
      }
    }
    for (const hand of hands) hand.sort((a, b) => a.r - b.r || a.s.localeCompare(b.s));
    const first = Math.floor(rand() * seats);
    return {
      seats,
      seed,
      hands,
      pile: [],
      claim: null,
      lastPlay: null,
      turn: first,
      pendingWin: null,
      over: false,
      standings: [],
      history: [],
      log: [
        `Bluff dealt: ${handSize} cards each, ${seats} players. Claims must stay level or climb.`,
        `#${first} opens the table.`
      ]
    };
  },
  view(state, you, names) {
    const pending = state.pendingWin !== null;
    const canChallenge = Boolean(state.lastPlay && state.lastPlay.seat !== you && !state.over);
    const actions = [];
    if (!state.over && you === state.turn) {
      if (pending) {
        if (canChallenge) actions.push({ type: "challenge" });
        actions.push({ type: "pass" });
      } else {
        actions.push({ type: "play" });
        if (canChallenge) actions.push({ type: "challenge" });
      }
    }
    return {
      gameId: "bluff",
      you,
      turn: state.over ? null : state.turn,
      over: state.over,
      standings: state.standings,
      log: renderLog(state.log, names),
      seats: Array.from({ length: state.seats }, (_, seat) => ({
        seat,
        name: names?.[seat] ?? `Seat ${seat + 1}`,
        cards: state.hands[seat].length,
        active: state.hands[seat].length > 0,
        score: -state.hands[seat].length
      })),
      hand: state.hands[you],
      table: {
        pileCount: state.pile.length,
        claim: state.claim,
        lastPlay: state.lastPlay ? { seat: state.lastPlay.seat, count: state.lastPlay.cards.length } : null,
        pendingWin: state.pendingWin,
        minRank: state.claim ? state.claim.rank : 1,
        playableRanks: state.over ? [] : playableRanks(state, you),
        history: state.history.slice(-6),
        handSize: state.hands[you].length,
        activeHands: activeHands(state)
      },
      actions,
      rules: { seats: state.seats, variant: "classic" }
    };
  },
  actor(state) {
    return state.over ? null : state.turn;
  },
  over(state) {
    return state.over;
  },
  standings(state) {
    return state.standings;
  },
  act(state, seat, action) {
    const s = clone(state);
    if (s.over) return { state: s, error: "Hand is finished." };
    if (seat !== s.turn) return { state: s, error: "Not your turn." };
    if (action.type === "play") {
      if (s.pendingWin !== null) return { state: s, error: "Someone is out \u2014 call the bluff or let it stand." };
      const rank = Number(action.rank);
      const ids = Array.isArray(action.cards) ? action.cards : [];
      if (!Number.isInteger(rank) || rank < 1 || rank > 13) return { state: s, error: "Choose a rank." };
      if (ids.length < 1 || ids.length > MAX_CLAIM) return { state: s, error: "Play 1 to 4 cards." };
      if (new Set(ids).size !== ids.length) return { state: s, error: "Duplicate cards." };
      const cards = s.hands[seat].filter((c) => ids.includes(c.id));
      if (cards.length !== ids.length) return { state: s, error: "Those cards are not in your hand." };
      if (s.claim && rank < s.claim.rank) {
        return { state: s, error: `Claims must be ${rankLabel(s.claim.rank)} or higher.` };
      }
      s.hands[seat] = s.hands[seat].filter((c) => !ids.includes(c.id));
      s.pile.push(...cards);
      s.claim = { rank, count: cards.length, seat };
      s.lastPlay = { seat, cards, rank };
      s.history.push({ seat, rank, count: cards.length });
      s.log.push(`#${seat} lays ${cards.length} card${cards.length === 1 ? "" : "s"} and claims ${cards.length} \xD7 ${rankLabel(rank)}.`);
      if (s.hands[seat].length === 0) {
        s.pendingWin = seat;
        s.turn = nextSeat(s.seats, seat);
        s.log.push(`#${seat} is out of cards. The table must challenge or concede.`);
      } else {
        s.turn = nextSeat(s.seats, seat);
      }
      return { state: s };
    }
    if (action.type === "challenge") {
      if (!s.lastPlay) return { state: s, error: "There is nothing to challenge." };
      if (s.lastPlay.seat === seat) return { state: s, error: "You cannot challenge your own claim." };
      const last = s.lastPlay;
      const honest = last.cards.every((c) => c.r === last.rank);
      const previousWin = s.pendingWin;
      if (honest) {
        s.log.push(`#${seat} calls the bluff ... #${last.seat} was honest (${last.cards.map((c) => `${rankLabel(c.r)}${c.s}`).join(" ")}).`);
        if (previousWin === last.seat) {
          takePile(s, seat, "False call.");
          finish2(s, last.seat);
        } else {
          takePile(s, seat, "False call.");
        }
      } else {
        s.log.push(`#${seat} catches #${last.seat} bluffing (${last.cards.map((c) => `${rankLabel(c.r)}${c.s}`).join(" ")}).`);
        takePile(s, last.seat, "Caught in the lie.");
      }
      return { state: s };
    }
    if (action.type === "pass") {
      if (s.pendingWin === null) return { state: s, error: "Nothing to pass." };
      finish2(s, s.pendingWin);
      return { state: s };
    }
    return { state: s, error: "Unknown action." };
  },
  bot(state, seat, difficulty) {
    const s = state;
    const rand = rng((s.seed ^ s.log.length * 2654435761 ^ seat * 97) >>> 0);
    if (s.pendingWin !== null) {
      if (s.lastPlay && s.lastPlay.seat !== seat && s.pendingWin !== seat) {
        const chance = honestyChance(s, seat, s.lastPlay.rank, s.lastPlay.cards.length);
        const bluffChance = 1 - chance;
        const threshold = difficulty === "easy" ? 0.8 : difficulty === "normal" ? 0.58 : difficulty === "hard" ? 0.42 : 0.32;
        if (bluffChance > threshold) return { type: "challenge" };
      }
      return { type: "pass" };
    }
    const hand = s.hands[seat];
    const minRank = s.claim ? s.claim.rank : 1;
    if (hand.length <= 3 && difficulty !== "easy") {
      const groups = /* @__PURE__ */ new Map();
      for (const card of hand) {
        if (card.r < minRank) continue;
        const list = groups.get(card.r) ?? [];
        list.push(card);
        groups.set(card.r, list);
      }
      const options = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || b[0] - a[0]);
      const sized = options.filter(([, cards]) => cards.length === hand.length);
      const pick = sized[0] ?? options[0];
      if (pick) {
        const claimRank = Math.max(minRank, pick[0]);
        return { type: "play", rank: claimRank, cards: hand.map((c) => c.id) };
      }
    }
    const rankScores = [];
    for (let rank = minRank; rank <= 13; rank++) {
      const own = hand.filter((c) => c.r === rank);
      if (own.length === 0) continue;
      const remaining = 4 - own.length;
      const suspicion = 4 - remaining;
      rankScores.push({
        rank,
        cards: own.slice(0, MAX_CLAIM),
        score: own.length * 26 + rank * 1.4 - suspicion * 3
      });
    }
    const bluffBias = difficulty === "easy" ? 0.06 : difficulty === "normal" ? 0.14 : difficulty === "hard" ? 0.22 : 0.3;
    const wantBluff = rand() < bluffBias && hand.length > 3;
    if (rankScores.length === 0) {
      const cards = [...hand].sort((a, b) => a.r - b.r).slice(0, Math.min(2, hand.length));
      let bestRank = minRank;
      let bestScore = -Infinity;
      for (let rank = minRank; rank <= 13; rank++) {
        const remaining = 4 - hand.filter((c) => c.r === rank).length;
        const score = remaining * 4 + rank * 0.6;
        if (score > bestScore) {
          bestScore = score;
          bestRank = rank;
        }
      }
      return { type: "play", rank: bestRank, cards: cards.map((c) => c.id) };
    }
    rankScores.sort((a, b) => b.score - a.score);
    const chosen = rankScores[0].cards.map((c) => c.id);
    if (wantBluff) {
      const spare = hand.filter((c) => !chosen.includes(c.id) && c.r !== rankScores[0].rank).sort((a, b) => a.r - b.r)[0];
      if (spare) chosen.push(spare.id);
    }
    if (s.lastPlay && s.lastPlay.seat !== seat && s.claim && s.claim.seat !== seat) {
      const chance = honestyChance(s, seat, s.claim.rank, s.claim.count);
      const watched = s.history.filter((h) => h.seat === s.claim.seat).length;
      const historyPenalty = watched > 3 ? 0.06 : 0;
      const threshold = difficulty === "easy" ? 0.16 : difficulty === "normal" ? 0.22 : difficulty === "hard" ? 0.27 : 0.33;
      if (1 - chance > threshold + historyPenalty && rand() < (difficulty === "easy" ? 0.4 : 0.85)) {
        return { type: "challenge" };
      }
    }
    return { type: "play", rank: rankScores[0].rank, cards: chosen.slice(0, MAX_CLAIM) };
  }
};

// src/games/teenpatti/eval.ts
function evaluateTeenPatti(cards) {
  const ranks = cards.map((c2) => c2.r).sort((a2, b2) => b2 - a2);
  const suits = cards.map((c2) => c2.s);
  const sameSuit = suits.every((s) => s === suits[0]);
  const [a, b, c] = ranks;
  if (a === b && b === c) return [6, a];
  const isRun = (x, y, z) => x - y === 1 && y - z === 1;
  const isAceLow = ranks[0] === 3 && ranks[1] === 2 && ranks[2] === 1;
  const runHigh = isAceLow ? 14 : isRun(a, b, c) ? a : 0;
  if (runHigh > 0 && sameSuit) return [5, runHigh];
  if (runHigh > 0) return [4, runHigh];
  if (sameSuit) return [3, a, b, c];
  if (a === b) return [2, a, c];
  if (b === c) return [2, b, a];
  return [1, a, b, c];
}
function compareHands(left, right) {
  const l = evaluateTeenPatti(left);
  const r = evaluateTeenPatti(right);
  const length = Math.max(l.length, r.length);
  for (let i = 0; i < length; i++) {
    const lv = l[i] ?? 0;
    const rv = r[i] ?? 0;
    if (lv !== rv) return lv - rv;
  }
  return 0;
}
var TP_CATEGORY = {
  6: "Trail",
  5: "Pure sequence",
  4: "Sequence",
  3: "Colour",
  2: "Pair",
  1: "High card"
};

// src/games/teenpatti/engine.ts
function nextActive(s, from) {
  for (let step2 = 1; step2 <= s.seats; step2++) {
    const seat = (from + step2) % s.seats;
    if (s.inHand[seat]) return seat;
  }
  return from;
}
function activeSeats(s) {
  return Array.from({ length: s.seats }, (_, i) => i).filter((i) => s.inHand[i]);
}
function callCostFor(s, seat) {
  return s.seen[seat] ? s.stake * 2 : s.stake;
}
function finish3(s, winner, reason) {
  s.chips[winner] += s.pot;
  s.pot = 0;
  s.over = true;
  s.turn = winner;
  s.standings = [winner, ...activeSeats(s).filter((i) => i !== winner), ...Array.from({ length: s.seats }, (_, i) => i).filter((i) => !s.inHand[i])];
  s.standings = [...new Set(s.standings)];
  for (let i = s.standings.length; i < s.seats; i++) {
    const missing = Array.from({ length: s.seats }, (_, k) => k).find((k) => !s.standings.includes(k));
    if (missing === void 0) break;
    s.standings.push(missing);
  }
  s.log.push(`${reason} #${winner} takes the pot.`);
}
function showdown(s, caller) {
  const live = activeSeats(s);
  for (const seat of live) s.revealed[seat] = s.hands[seat];
  let best = live[0];
  let tie = false;
  for (const seat of live.slice(1)) {
    const cmp = compareHands(s.hands[seat], s.hands[best]);
    if (cmp > 0) {
      best = seat;
      tie = false;
    } else if (cmp === 0) {
      tie = true;
    }
  }
  if (tie) {
    const winners = live.filter((seat) => compareHands(s.hands[seat], s.hands[best]) === 0);
    const fallback = winners.find((seat) => seat !== caller) ?? winners[0];
    s.log.push("Showdown tie \u2014 the call goes against the caller.");
    finish3(s, fallback, "Showdown.");
    return;
  }
  const cat = TP_CATEGORY[evaluateTeenPatti(s.hands[best])[0]] ?? "hand";
  s.log.push(`Showdown: #${best} wins with ${cat} (${s.hands[best].map((c) => `${rankLabel(c.r)}${SUIT_GLYPH[c.s]}`).join(" ")}).`);
  finish3(s, best, "Showdown.");
}
function pay(s, seat, amount) {
  if (s.chips[seat] < amount) return false;
  s.chips[seat] -= amount;
  s.pot += amount;
  return true;
}
function tpEquity(hero, known, opponents, samples, rand) {
  const pool = makeDeck(1).filter((c) => !hero.some((h) => h.id === c.id) && !known.some((k) => k.id === c.id));
  let score = 0;
  for (let i = 0; i < samples; i++) {
    const shuffled = shuffle([...pool], rand);
    let cursor = 0;
    let bestCmp = 0;
    let beaten = false;
    for (let o = 0; o < opponents; o++) {
      const hand = shuffled.slice(cursor, cursor + 3);
      cursor += 3;
      const cmp = compareHands(hero, hand);
      if (cmp < 0) {
        beaten = true;
        break;
      }
      if (cmp === 0) bestCmp = 0;
    }
    if (!beaten) score += bestCmp === 0 ? 1 : 0;
  }
  return score / samples;
}
function equityOf(s, seat, samples, rand) {
  const opponents = activeSeats(s).length - 1;
  if (opponents <= 0) return 1;
  return tpEquity(s.hands[seat], s.hands[seat], opponents, samples, rand);
}
var teenPattiEngine = {
  create({ seats, seed }) {
    const rand = rng(seed);
    const deck = shuffle(makeDeck(1), rand);
    const hands = Array.from(
      { length: seats },
      (_, seat) => deck.slice(seat * 3, seat * 3 + 3).sort((a, b) => b.r - a.r)
    );
    const boot = 10;
    return {
      seats,
      seed,
      hands,
      seen: Array.from({ length: seats }, () => false),
      inHand: Array.from({ length: seats }, () => true),
      chips: Array.from({ length: seats }, () => 1e3 - boot),
      revealed: {},
      pot: boot * seats,
      boot,
      stake: boot,
      maxStake: 200,
      turn: 0,
      dealer: seats - 1,
      round: 1,
      over: false,
      standings: [],
      log: [`Teen Patti dealt. ${boot} boot from each seat, ${boot * seats} in the pot.`, "#0 opens on a blind stake."]
    };
  },
  view(state, you, names) {
    const live = activeSeats(state);
    const seen = state.seen[you];
    const costs = {
      call: callCostFor(state, you),
      raise: Math.min(state.maxStake, Math.max(state.stake + state.boot, Math.ceil(state.stake * 1.5))),
      show: callCostFor(state, you)
    };
    const actions = [];
    if (!state.over && you === state.turn) {
      if (!seen) actions.push({ type: "see" });
      const cost = callCostFor(state, you);
      const chips = state.chips[you];
      if (chips >= cost) actions.push({ type: "chaal", cost });
      const raiseTo = Math.min(state.maxStake, Math.max(state.stake + state.boot, Math.ceil(state.stake * 1.5)));
      const raiseCost = state.seen[you] ? raiseTo * 2 : raiseTo;
      if (raiseTo > state.stake && chips >= raiseCost) {
        actions.push({ type: "raise", amount: raiseTo, cost: raiseCost });
      }
      actions.push({ type: "pack" });
      if (live.length === 2 && state.pot >= state.boot * state.seats * 2 && chips >= cost) {
        actions.push({ type: "show", cost });
      }
    }
    return {
      gameId: "teenpatti",
      you,
      turn: state.over ? null : state.turn,
      over: state.over,
      standings: state.standings,
      log: renderLog(state.log, names),
      seats: Array.from({ length: state.seats }, (_, seat) => ({
        seat,
        name: names?.[seat] ?? `Seat ${seat + 1}`,
        cards: state.inHand[seat] ? 3 : 0,
        active: state.inHand[seat],
        score: state.chips[seat]
      })),
      hand: seen ? state.hands[you] : [],
      table: {
        pot: state.pot,
        boot: state.boot,
        stake: state.stake,
        maxStake: state.maxStake,
        chips: state.chips,
        seen: state.seen,
        inHand: state.inHand,
        revealed: state.revealed,
        live,
        seen_you: seen,
        callCost: costs.call,
        raiseTo: costs.raise,
        showCost: costs.show,
        canShow: live.length === 2 && state.pot >= state.boot * state.seats * 2,
        round: state.round
      },
      actions,
      rules: { seats: state.seats, variant: "classic" }
    };
  },
  actor(state) {
    return state.over ? null : state.turn;
  },
  over(state) {
    return state.over;
  },
  standings(state) {
    return state.standings;
  },
  act(state, seat, action) {
    const s = clone(state);
    if (s.over) return { state: s, error: "Hand is finished." };
    if (seat !== s.turn) return { state: s, error: "Not your turn." };
    if (!s.inHand[seat]) return { state: s, error: "You have packed." };
    if (action.type === "see") {
      if (!s.seen[seat]) {
        s.seen[seat] = true;
        s.log.push(`#${seat} looks at their cards.`);
      }
      return { state: s };
    }
    if (action.type === "chaal") {
      const cost = callCostFor(s, seat);
      if (!pay(s, seat, cost)) return { state: s, error: "Not enough chips to call." };
      s.round += 1;
      s.log.push(`#${seat} calls ${cost}${s.seen[seat] ? " (seen)" : " (blind)"}. Pot ${s.pot}.`);
      s.turn = nextActive(s, seat);
      return { state: s };
    }
    if (action.type === "raise") {
      const amount = Number(action.amount);
      if (!Number.isFinite(amount) || amount <= s.stake) return { state: s, error: "A raise must lift the stake." };
      if (amount > s.maxStake) return { state: s, error: "Above the table cap." };
      const nextStake = Math.min(s.maxStake, Math.round(amount));
      const cost = s.seen[seat] ? nextStake * 2 : nextStake;
      if (!pay(s, seat, cost)) return { state: s, error: "Not enough chips to raise." };
      s.stake = nextStake;
      s.round += 1;
      s.log.push(`#${seat} raises the stake to ${nextStake} and puts in ${cost}.`);
      s.turn = nextActive(s, seat);
      return { state: s };
    }
    if (action.type === "pack") {
      s.inHand[seat] = false;
      s.log.push(`#${seat} packs.`);
      const live = activeSeats(s);
      if (live.length === 1) {
        finish3(s, live[0], "Everyone else packed.");
        return { state: s };
      }
      s.turn = nextActive(s, seat);
      return { state: s };
    }
    if (action.type === "show") {
      if (activeSeats(s).length !== 2) return { state: s, error: "Show is only available heads-up." };
      if (s.pot < s.boot * s.seats * 2) return { state: s, error: "The pot is too small for a show." };
      const cost = callCostFor(s, seat);
      if (!pay(s, seat, cost)) return { state: s, error: "Not enough chips to call the show." };
      showdown(s, seat);
      return { state: s };
    }
    return { state: s, error: "Unknown action." };
  },
  bot(state, seat, difficulty) {
    const s = state;
    const rand = rng((s.seed ^ s.round * 2246822519 ^ seat * 3266489917 ^ s.pot) >>> 0);
    const live = activeSeats(s);
    if (live.length === 1) return { type: "pack" };
    if (!s.seen[seat] && s.round <= 2 && difficulty !== "expert" && rand() < 0.3) {
      const cost = callCostFor(s, seat);
      if (s.chips[seat] >= cost) return { type: "chaal", cost };
      return { type: "pack" };
    }
    const samples = difficulty === "easy" ? 70 : difficulty === "normal" ? 160 : difficulty === "hard" ? 260 : 380;
    const equity = equityOf(s, seat, samples, rand);
    const callCost = callCostFor(s, seat);
    const potOdds = callCost / (s.pot + callCost);
    const opponents = live.length - 1;
    const aggression = difficulty === "easy" ? 0.04 : difficulty === "normal" ? 0.09 : difficulty === "hard" ? 0.13 : 0.17;
    const caution = difficulty === "easy" ? 0.72 : difficulty === "normal" ? 0.86 : difficulty === "hard" ? 0.94 : 1;
    const raiseTo = Math.min(s.maxStake, Math.max(s.stake + s.boot, Math.ceil(s.stake * 1.5)));
    const raiseCost = s.seen[seat] ? raiseTo * 2 : raiseTo;
    if (live.length === 2 && s.pot >= s.boot * s.seats * 2) {
      const showCost = callCostFor(s, seat);
      if (equity > Math.max(0.42, potOdds * 0.85) && s.chips[seat] >= showCost) {
        return { type: "show", cost: showCost };
      }
    }
    if (equity > potOdds + aggression && raiseTo > s.stake && s.chips[seat] >= raiseCost && rand() < 0.72) {
      return { type: "raise", amount: raiseTo, cost: raiseCost };
    }
    if (equity > potOdds * caution && s.chips[seat] >= callCost) {
      return { type: "chaal", cost: callCost };
    }
    if (difficulty === "expert" && opponents >= 2 && rand() < 0.05 && s.chips[seat] >= raiseCost) {
      return { type: "raise", amount: raiseTo, cost: raiseCost };
    }
    if (equity > potOdds * 0.55 && rand() < 0.25 && s.chips[seat] >= callCost) {
      return { type: "chaal", cost: callCost };
    }
    return { type: "pack" };
  }
};

// src/games/trumps/engine.ts
function nextSeat2(seats, seat) {
  return (seat + 1) % seats;
}
function pipValue(card) {
  return card.r === 1 ? 15 : card.r >= 10 ? 10 : card.r;
}
function trickWinner(plays, trump) {
  if (plays.length === 0) return 0;
  const led = plays[0].card.s;
  let best = plays[0];
  for (const play of plays) {
    const card = play.card;
    const bestIsTrump = best.card.s === trump;
    const cardIsTrump = card.s === trump;
    if (cardIsTrump && !bestIsTrump) {
      best = play;
    } else if (cardIsTrump === bestIsTrump && card.s === (cardIsTrump ? trump : led) && best.card.s === (bestIsTrump ? trump : led)) {
      if (card.r > best.card.r) best = play;
    }
  }
  return best.seat;
}
function legalCards(hand, trick) {
  if (trick.length === 0) return hand;
  const led = trick[0].card.s;
  const following = hand.filter((c) => c.s === led);
  return following.length > 0 ? following : hand;
}
function bestReply(hand, trick, trump, plays) {
  const legal = legalCards(hand, trick);
  if (legal.length === 1) return legal[0];
  if (trick.length === 0) {
    const plain = legal.filter((c) => c.s !== trump).sort((a, b) => a.r - b.r);
    return plain[0] ?? [...legal].sort((a, b) => a.r - b.r)[0];
  }
  const currentWinner = trickWinner(trick, trump);
  const winning = legal.filter((card) => {
    const probe = [...trick, { seat: -1, card }];
    return trickWinner(probe, trump) === -1;
  });
  const pool = winning.length > 0 ? winning : legal;
  void currentWinner;
  void plays;
  if (winning.length > 0) {
    return winning.sort((a, b) => (a.s === trump ? 1 : 0) - (b.s === trump ? 1 : 0) || a.r - b.r)[0];
  }
  const nonTrump = pool.filter((c) => c.s !== trump).sort((a, b) => a.r - b.r);
  return nonTrump[0] ?? [...pool].sort((a, b) => a.r - b.r)[0];
}
function samplePool(state, seat) {
  const known = new Set(state.hands[seat].map((c) => c.id));
  for (const card of state.played) known.add(card.id);
  for (const play of state.trick) known.add(play.card.id);
  return makeDeck(1).filter((c) => !known.has(c.id));
}
function rollout(state, seat, hands, trick, leader, trump, rand) {
  const table = hands.map((hand) => [...hand]);
  let staged = [...trick];
  let lead = leader;
  let taken = 0;
  let guard = 0;
  while (guard++ < 200 && table.some((hand) => hand.length > 0)) {
    if (staged.length === state.seats) {
      const winner = trickWinner(staged, trump);
      if (winner === seat) taken++;
      lead = winner;
      staged = [];
      continue;
    }
    const turn = staged.length === 0 ? lead : nextSeat2(state.seats, staged[staged.length - 1].seat);
    const hand = table[turn];
    if (hand.length === 0) break;
    const card = bestReply(hand, staged, trump, staged.map((p) => p.card));
    table[turn] = hand.filter((c) => c.id !== card.id);
    staged.push({ seat: turn, card });
  }
  if (staged.length > 0) {
    const winner = trickWinner(staged, trump);
    if (winner === seat) taken++;
  }
  void rand;
  return taken;
}
function standingsOf(state) {
  return Array.from({ length: state.seats }, (_, i) => i).sort(
    (a, b) => state.tricks[b] - state.tricks[a] || state.points[b] - state.points[a] || a - b
  );
}
function finish4(state) {
  state.over = true;
  state.standings = standingsOf(state);
  state.log.push(`Hand complete. #${state.standings[0]} takes the round with ${state.tricks[state.standings[0]]} tricks.`);
}
var trumpsEngine = {
  create({ seats, seed }) {
    const rand = rng(seed);
    const deck = shuffle(makeDeck(1), rand);
    const handSize = Math.min(10, Math.floor(52 / seats));
    const hands = Array.from({ length: seats }, () => []);
    let index = 0;
    for (let round = 0; round < handSize; round++) {
      for (let seat = 0; seat < seats; seat++) hands[seat].push(deck[index++]);
    }
    for (const hand of hands) hand.sort((a, b) => a.s === b.s ? a.r - b.r : a.s.localeCompare(b.s));
    const trump = deck[index].s;
    const leader = Math.floor(rand() * seats);
    return {
      seats,
      seed,
      hands,
      trump,
      leader,
      turn: leader,
      trick: [],
      tricks: Array.from({ length: seats }, () => 0),
      points: Array.from({ length: seats }, () => 0),
      played: [],
      handSize,
      trickNo: 0,
      over: false,
      standings: [],
      log: [
        `Trumps: ${handSize} tricks, ${SUIT_GLYPH[trump]} is trump.`,
        `#${leader} leads the first trick.`
      ]
    };
  },
  view(state, you, names) {
    const hand = state.hands[you];
    const legal = state.over ? [] : legalCards(hand, state.trick);
    const actions = legal.map((card) => ({ type: "play", cardId: card.id }));
    return {
      gameId: "trumps",
      you,
      turn: state.over ? null : state.turn,
      over: state.over,
      standings: state.standings,
      log: renderLog(state.log, names),
      seats: Array.from({ length: state.seats }, (_, seat) => ({
        seat,
        name: names?.[seat] ?? `Seat ${seat + 1}`,
        cards: state.hands[seat].length,
        active: true,
        score: state.tricks[seat]
      })),
      hand: hand.slice().sort((a, b) => a.r - b.r || a.s.localeCompare(b.s)),
      table: {
        trump: state.trump,
        trick: state.trick.map((play) => ({ seat: play.seat, card: play.card })),
        tricks: state.tricks,
        points: state.points,
        trickNo: state.trickNo,
        handSize: state.handSize,
        legalIds: legal.map((c) => c.id)
      },
      actions,
      rules: { seats: state.seats, variant: "classic" }
    };
  },
  actor(state) {
    return state.over ? null : state.turn;
  },
  over(state) {
    return state.over;
  },
  standings(state) {
    return state.standings;
  },
  act(state, seat, action) {
    const s = clone(state);
    if (s.over) return { state: s, error: "Hand is finished." };
    if (seat !== s.turn) return { state: s, error: "Not your turn." };
    if (action.type !== "play") return { state: s, error: "Play a card." };
    const cardId = String(action.cardId ?? "");
    const hand = s.hands[seat];
    const card = hand.find((c) => c.id === cardId);
    if (!card) return { state: s, error: "That card is not in your hand." };
    if (!legalCards(hand, s.trick).some((c) => c.id === cardId)) {
      return { state: s, error: `You must follow ${SUIT_GLYPH[s.trick[0]?.card.s ?? card.s]}.` };
    }
    s.hands[seat] = hand.filter((c) => c.id !== cardId);
    s.trick.push({ seat, card });
    s.played.push(card);
    if (s.trick.length === s.seats) {
      const winner = trickWinner(s.trick, s.trump);
      s.tricks[winner] += 1;
      s.points[winner] += s.trick.reduce((sum, play) => sum + pipValue(play.card), 0);
      s.log.push(`Trick ${s.trickNo + 1}: #${winner} takes it with ${rankLabel(s.trick.find((p) => p.seat === winner).card.r)}${SUIT_GLYPH[s.trick.find((p) => p.seat === winner).card.s]}.`);
      s.trickNo += 1;
      s.trick = [];
      s.leader = winner;
      s.turn = winner;
      if (s.trickNo >= s.handSize) finish4(s);
    } else {
      s.turn = nextSeat2(s.seats, seat);
    }
    return { state: s };
  },
  bot(state, seat, difficulty) {
    const s = state;
    const legal = legalCards(s.hands[seat], s.trick);
    if (legal.length === 1) return { type: "play", cardId: legal[0].id };
    const rand = rng((s.seed ^ s.trickNo * 2246822519 ^ seat * 3266489917 ^ s.trick.length) >>> 0);
    if (difficulty === "easy" && rand() < 0.32) {
      return { type: "play", cardId: legal[Math.floor(rand() * legal.length)].id };
    }
    const samples = difficulty === "easy" ? 24 : difficulty === "normal" ? 70 : difficulty === "hard" ? 140 : 240;
    const pool = samplePool(s, seat);
    const opponents = Array.from({ length: s.seats }, (_, i) => i).filter((i) => i !== seat);
    const scores = /* @__PURE__ */ new Map();
    for (const card of legal) scores.set(card.id, 0);
    for (let sample = 0; sample < samples; sample++) {
      const shuffled = shuffle([...pool], rand);
      const hands = s.hands.map((hand, i) => i === seat ? [...hand] : []);
      let cursor = 0;
      for (const opponent of opponents) {
        const count = s.hands[opponent].length;
        hands[opponent] = shuffled.slice(cursor, cursor + count);
        cursor += count;
      }
      for (const card of legal) {
        const handsCopy = hands.map((hand) => [...hand]);
        handsCopy[seat] = handsCopy[seat].filter((c) => c.id !== card.id);
        const staged = [...s.trick, { seat, card }];
        let lead = s.leader;
        if (staged.length === s.seats) {
          lead = trickWinner(staged, s.trump);
          const won = lead === seat ? 1 : 0;
          scores.set(card.id, (scores.get(card.id) ?? 0) + won + rollout(s, seat, handsCopy, [], lead, s.trump, rand));
        } else {
          scores.set(card.id, (scores.get(card.id) ?? 0) + rollout(s, seat, handsCopy, staged, lead, s.trump, rand));
        }
      }
    }
    const ranked = legal.map((card) => ({ card, score: scores.get(card.id) ?? 0 })).sort((a, b) => b.score - a.score || a.card.r - b.card.r);
    const noise = difficulty === "easy" ? 0.45 : difficulty === "normal" ? 0.14 : difficulty === "hard" ? 0.05 : 0;
    if (rand() < noise) {
      const window = ranked.slice(0, Math.min(3, ranked.length));
      return { type: "play", cardId: window[Math.floor(rand() * window.length)].card.id };
    }
    return { type: "play", cardId: ranked[0].card.id };
  }
};

// src/games/sequence/board.ts
var BOARD_SIZE = 10;
var BOARD_CELLS = BOARD_SIZE * BOARD_SIZE;
function isCorner(index) {
  const row = Math.floor(index / BOARD_SIZE);
  const col = index % BOARD_SIZE;
  return (row === 0 || row === BOARD_SIZE - 1) && (col === 0 || col === BOARD_SIZE - 1);
}
function buildBoard() {
  const codes = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      if (rank === 11) continue;
      codes.push(`${rank}${suit}`);
    }
  }
  const pool = shuffle([...codes, ...codes], rng(1592614637));
  const board = new Array(BOARD_CELLS).fill("W");
  let cursor = 0;
  for (let i = 0; i < BOARD_CELLS; i++) {
    if (isCorner(i)) continue;
    board[i] = pool[cursor++];
  }
  return board;
}
var BOARD = buildBoard();
function boardCode(card) {
  return `${card.r}${card.s}`;
}
function isWildCell(index) {
  return BOARD[index] === "W";
}
var DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1]
];
function windowsThrough(cell) {
  const row = Math.floor(cell / BOARD_SIZE);
  const col = cell % BOARD_SIZE;
  const windows = [];
  for (const [dr, dc] of DIRECTIONS) {
    for (let offset = -4; offset <= 0; offset++) {
      const cells = [];
      let ok = true;
      for (let k = 0; k < 5; k++) {
        const r = row + dr * (offset + k);
        const c = col + dc * (offset + k);
        if (r < 0 || r >= BOARD_SIZE || c < 0 || c >= BOARD_SIZE) {
          ok = false;
          break;
        }
        cells.push(r * BOARD_SIZE + c);
      }
      if (ok) windows.push(cells);
    }
  }
  return windows;
}

// src/games/sequence/engine.ts
function isOneEyed(card) {
  return card.r === 11 && (card.s === "S" || card.s === "H");
}
function isTwoEyed(card) {
  return card.r === 11 && (card.s === "D" || card.s === "C");
}
function nextSeat3(seats, seat) {
  return (seat + 1) % seats;
}
function usable(state, seat, cell) {
  if (isWildCell(cell)) return true;
  return state.chips[cell] === seat;
}
function findSequences(state, seat, cell) {
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  for (const window of windowsThrough(cell)) {
    if (!window.includes(cell)) continue;
    let ok = true;
    let reused = 0;
    for (const index of window) {
      if (!usable(state, seat, index)) {
        ok = false;
        break;
      }
      if (state.locked[index] && state.chips[index] === seat) reused += 1;
    }
    if (!ok || reused > 1) continue;
    const key = window.slice().sort((a, b) => a - b).join(",");
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(window);
  }
  return found;
}
function finish5(state, winner) {
  const rest = Array.from({ length: state.seats }, (_, i) => i).filter((i) => i !== winner).sort((a, b) => state.sequences[b] - state.sequences[a] || chipCount(state, b) - chipCount(state, a) || a - b);
  state.over = true;
  state.standings = [winner, ...rest];
  state.log.push(`#${winner} completes the winning sequence.`);
}
function chipCount(state, seat) {
  return state.chips.filter((chip) => chip === seat).length;
}
function finishByScore(state) {
  state.standings = Array.from({ length: state.seats }, (_, seat) => seat).sort(
    (a, b) => state.sequences[b] - state.sequences[a] || chipCount(state, b) - chipCount(state, a) || a - b
  );
  state.over = true;
  state.log.push("The board has no legal moves left \u2014 the hand is scored on sequences and chips.");
}
function noteIdle(state) {
  state.idle = (state.idle ?? 0) + 1;
  if (state.idle >= state.seats * 6) {
    finishByScore(state);
    return true;
  }
  return false;
}
function drawCard(state, rand) {
  if (state.deck.length === 0 && state.discard.length > 0) {
    state.deck = shuffle(state.discard, rand);
    state.discard = [];
  }
  const card = state.deck.pop();
  if (card) state.hands[state.turn].push(card);
}
function emptyCells() {
  const cells = [];
  for (let i = 0; i < BOARD_CELLS; i++) if (!isWildCell(i)) cells.push(i);
  return cells;
}
function placementValue(state, seat, cell) {
  let score = 0;
  for (const window of windowsThrough(cell)) {
    let mine = 0;
    let empty = 0;
    let opponent = 0;
    for (const index of window) {
      if (isWildCell(index)) mine += 1;
      else if (index === cell || state.chips[index] === seat) mine += 1;
      else if (state.chips[index] === null) empty += 1;
      else opponent += 1;
    }
    if (mine === 5) score += 5e3;
    else score += mine * mine * 3 + (mine === 4 ? 55 : 0) + empty * 0.6;
    if (opponent === 4) score += 220;
    else if (opponent === 3) score += 18;
  }
  const row = Math.floor(cell / 10);
  const col = cell % 10;
  score += 2 - Math.abs(4.5 - row) * 0.25 - Math.abs(4.5 - col) * 0.25;
  return score;
}
function threatValue(state, seat, cell) {
  let score = 0;
  for (const window of windowsThrough(cell)) {
    let opp = 0;
    let empty = 0;
    for (const index of window) {
      if (isWildCell(index)) opp += 1;
      else if (state.chips[index] === seat) opp += 1;
      else if (state.chips[index] === null) empty += 1;
    }
    if (opp >= 4) score += 100;
    else score += opp * opp;
    score += empty * 0.1;
  }
  return score;
}
function movesFor(state, seat) {
  const hand = state.hands[seat];
  const empties = emptyCells().filter((cell) => state.chips[cell] === null);
  const moves = [];
  for (const card of hand) {
    if (isTwoEyed(card)) {
      moves.push({ cardId: card.id, kind: "place", cells: empties });
      continue;
    }
    if (isOneEyed(card)) {
      const targets = Array.from({ length: BOARD_CELLS }, (_, i) => i).filter(
        (cell) => state.chips[cell] !== null && state.chips[cell] !== seat && !state.locked[cell]
      );
      moves.push({ cardId: card.id, kind: "strike", cells: targets });
      continue;
    }
    const code = boardCode(card);
    const cells = Array.from({ length: BOARD_CELLS }, (_, i) => i).filter((i) => state.board[i] === code && state.chips[i] === null);
    if (cells.length === 0) moves.push({ cardId: card.id, kind: "dead", cells: [] });
    else moves.push({ cardId: card.id, kind: "place", cells });
  }
  return moves;
}
var sequenceEngine = {
  create({ seats, seed }) {
    const rand = rng(seed);
    const deck = shuffle(makeDeck(2), rand);
    const handSize = seats <= 4 ? 6 : 5;
    const hands = Array.from({ length: seats }, () => []);
    for (let round = 0; round < handSize; round++) {
      for (let seat = 0; seat < seats; seat++) hands[seat].push(deck.pop());
    }
    return {
      seats,
      seed,
      variant: "classic",
      board: BOARD,
      chips: Array.from({ length: BOARD_CELLS }, () => null),
      locked: Array.from({ length: BOARD_CELLS }, () => false),
      hands,
      deck,
      discard: [],
      turn: 0,
      sequences: Array.from({ length: seats }, () => 0),
      sequencesToWin: seats <= 4 ? 2 : 1,
      over: false,
      standings: [],
      log: [`Sequence: ${seats} seats, ${handSize} cards each.`, `${seats <= 4 ? 2 : 1} sequence${seats <= 4 ? "s" : ""} to win.`],
      lastPlaced: null,
      idle: 0
    };
  },
  view(state, you, names) {
    const hand = state.hands[you];
    const moves = state.over ? [] : movesFor(state, you);
    let placeCard = "";
    let placeCells = [];
    const actions = [];
    if (!state.over && state.turn === you) {
      for (const move of moves) {
        if (move.kind === "place" && move.cells.length > 0) {
          if (!placeCard) {
            placeCard = move.cardId;
            placeCells = move.cells;
          }
          actions.push({ type: "play", cardId: move.cardId });
        }
        if (move.kind === "strike" && move.cells.length > 0) actions.push({ type: "strike", cardId: move.cardId });
        if (move.kind === "dead") actions.push({ type: "dead", cardId: move.cardId });
      }
      if (actions.length === 0) actions.push({ type: "pass" });
    }
    return {
      gameId: "sequence",
      you,
      turn: state.over ? null : state.turn,
      over: state.over,
      standings: state.standings,
      log: renderLog(state.log, names),
      seats: Array.from({ length: state.seats }, (_, seat) => ({
        seat,
        name: names?.[seat] ?? `Seat ${seat + 1}`,
        cards: state.hands[seat].length,
        active: true,
        score: state.sequences[seat]
      })),
      hand,
      table: {
        board: state.board,
        chips: state.chips,
        locked: state.locked,
        moves,
        sequences: state.sequences,
        sequencesToWin: state.sequencesToWin,
        deckCount: state.deck.length,
        discardCount: state.discard.length,
        lastPlaced: state.lastPlaced,
        placeCard,
        placeCells
      },
      actions,
      rules: { seats: state.seats, variant: "classic", sequencesToWin: state.sequencesToWin }
    };
  },
  actor(state) {
    return state.over ? null : state.turn;
  },
  over(state) {
    return state.over;
  },
  standings(state) {
    return state.standings;
  },
  act(state, seat, action) {
    const s = clone(state);
    if (s.over) return { state: s, error: "Game is over." };
    if (seat !== s.turn) return { state: s, error: "Not your turn." };
    const hand = s.hands[seat];
    const card = hand.find((c) => c.id === action.cardId);
    if (!card) return { state: s, error: "Card not in hand." };
    const rand = rng((s.seed ^ s.hands.reduce((n, h) => n + h.length, 0) * 2654435761) >>> 0);
    if (action.type === "dead") {
      if (card.r === 11) return { state: s, error: "Jacks are never dead." };
      const code = boardCode(card);
      const open = Array.from({ length: BOARD_CELLS }, (_, i) => i).some((i) => s.board[i] === code && s.chips[i] === null);
      if (open) return { state: s, error: "That card still has an open space." };
      s.hands[seat] = hand.filter((c) => c.id !== card.id);
      s.discard.push(card);
      s.log.push(`#${seat} swaps a dead ${rankLabel(card.r)}${SUIT_GLYPH[card.s]}.`);
      drawCard(s, rand);
      if (noteIdle(s)) return { state: s };
      return { state: s };
    }
    if (action.type === "strike") {
      if (!isOneEyed(card)) return { state: s, error: "Only a one-eyed jack can strike." };
      const cell = Number(action.cell);
      if (!Number.isInteger(cell) || cell < 0 || cell >= BOARD_CELLS) return { state: s, error: "Choose a chip." };
      const owner = s.chips[cell];
      if (owner === null || owner === seat) return { state: s, error: "Strike an opponent chip." };
      if (s.locked[cell]) return { state: s, error: "That chip is part of a completed sequence." };
      s.chips[cell] = null;
      s.hands[seat] = hand.filter((c) => c.id !== card.id);
      s.discard.push(card);
      s.log.push(`#${seat} strikes #${owner} off the board with a one-eyed jack.`);
      s.idle = 0;
      drawCard(s, rand);
      s.turn = nextSeat3(s.seats, seat);
      return { state: s };
    }
    if (action.type === "play") {
      const cell = Number(action.cell);
      if (!Number.isInteger(cell) || cell < 0 || cell >= BOARD_CELLS) return { state: s, error: "Choose a space." };
      if (isWildCell(cell)) return { state: s, error: "Corners are already free spaces." };
      if (s.chips[cell] !== null) return { state: s, error: "That space is taken." };
      if (isOneEyed(card)) return { state: s, error: "A one-eyed jack strikes a chip \u2014 use the strike action." };
      if (!isTwoEyed(card) && s.board[cell] !== boardCode(card)) return { state: s, error: "That card does not match this space." };
      s.chips[cell] = seat;
      s.idle = 0;
      s.hands[seat] = hand.filter((c) => c.id !== card.id);
      s.discard.push(card);
      s.lastPlaced = { seat, cell };
      const sequences = findSequences(s, seat, cell);
      if (sequences.length > 0) {
        for (const window of sequences) {
          s.sequences[seat] += 1;
          for (const index of window) if (s.chips[index] === seat) s.locked[index] = true;
        }
        s.log.push(`Sequence! #${seat} links five and is on ${s.sequences[seat]}/${s.sequencesToWin}.`);
      }
      if (s.sequences[seat] >= s.sequencesToWin) {
        finish5(s, seat);
        return { state: s };
      }
      drawCard(s, rand);
      s.turn = nextSeat3(s.seats, seat);
      return { state: s };
    }
    if (action.type === "pass") {
      s.log.push(`#${seat} has no play and draws.`);
      drawCard(s, rand);
      s.turn = nextSeat3(s.seats, seat);
      noteIdle(s);
      return { state: s };
    }
    return { state: s, error: "Unknown action." };
  },
  bot(state, seat, difficulty) {
    const s = state;
    const rand = rng((s.seed ^ s.discard.length * 2246822519 ^ seat * 3266489917) >>> 0);
    const moves = movesFor(s, seat);
    const places = moves.filter((m) => m.kind === "place" && m.cells.length > 0);
    if (places.length === 0) {
      const strike = moves.find((m) => m.kind === "strike" && m.cells.length > 0);
      if (strike) {
        const scored2 = strike.cells.map((cell) => ({ cell, value: threatValue(s, seat, cell) + (s.locked[cell] ? 0 : 0) })).sort((a, b) => b.value - a.value);
        return { type: "strike", cardId: strike.cardId, cell: scored2[0].cell };
      }
      const dead = moves.find((m) => m.kind === "dead");
      if (dead) return { type: "dead", cardId: dead.cardId };
      return { type: "pass" };
    }
    const noise = difficulty === "easy" ? 0.5 : difficulty === "normal" ? 0.18 : difficulty === "hard" ? 0.06 : 0;
    if (rand() < noise) {
      const move = places[Math.floor(rand() * places.length)];
      return { type: "play", cardId: move.cardId, cell: move.cells[Math.floor(rand() * move.cells.length)] };
    }
    const scored = [];
    for (const move of places) {
      const twoEyed = s.hands[seat].find((c) => c.id === move.cardId);
      const isJack = twoEyed ? isTwoEyed(twoEyed) : false;
      for (const cell of move.cells) {
        let value = placementValue(s, seat, cell);
        if (isJack) value = value * 0.9 + 12;
        scored.push({ cardId: move.cardId, cell, value });
      }
    }
    scored.sort((a, b) => b.value - a.value);
    const window = scored.slice(0, difficulty === "expert" ? 1 : 2);
    const pick = window[Math.floor(rand() * window.length)];
    return { type: "play", cardId: pick.cardId, cell: pick.cell };
  }
};

// src/games/registry.ts
var ENGINES = {
  uno: unoEngine,
  bluff: bluffEngine,
  teenpatti: teenPattiEngine,
  trumps: trumpsEngine,
  sequence: sequenceEngine
};
function engineFor(id) {
  return ENGINES[id] ?? null;
}
function isGameId(id) {
  return Object.prototype.hasOwnProperty.call(ENGINES, id);
}

// src/lib/elo.ts
var TIERS = [
  "Iron",
  "Bronze",
  "Silver",
  "Gold",
  "Platinum",
  "Diamond",
  "Ascendant",
  "Immortal"
];
var DIVISION = 100;
var TIER_WIDTH = 300;
var IMMORTAL_FLOOR = TIER_WIDTH * 7;
function rankFromRating(rating) {
  const ratingSafe = Math.max(0, Math.round(Number.isFinite(rating) ? rating : 0));
  const tierIndex = Math.min(TIERS.length - 1, Math.floor(ratingSafe / TIER_WIDTH));
  const tier = TIERS[tierIndex];
  let division;
  let floor;
  let ceiling;
  if (tierIndex === TIERS.length - 1) {
    division = Math.min(3, Math.floor((ratingSafe - IMMORTAL_FLOOR) / DIVISION) + 1);
    floor = IMMORTAL_FLOOR + (division - 1) * DIVISION;
    ceiling = floor + DIVISION;
  } else {
    division = Math.floor(ratingSafe % TIER_WIDTH / DIVISION) + 1;
    floor = tierIndex * TIER_WIDTH + (division - 1) * DIVISION;
    ceiling = floor + DIVISION;
  }
  const band = ratingSafe < 900 ? "low" : ratingSafe < 1800 ? "mid" : "high";
  return {
    rating: ratingSafe,
    tier,
    division,
    label: `${tier} ${division}`,
    tierIndex,
    band,
    divisionFloor: floor,
    divisionCeiling: ceiling,
    progress: Math.max(0, Math.min(1, (ratingSafe - floor) / DIVISION))
  };
}
function botDifficultyFor(rating) {
  const rank = rankFromRating(rating);
  if (rank.band === "low") return rank.division === 3 ? "normal" : "easy";
  if (rank.band === "mid") return rank.division === 3 ? "hard" : "normal";
  return rank.division === 1 ? "hard" : "expert";
}
function opponentRatingFor(difficulty) {
  switch (difficulty) {
    case "easy":
      return 450;
    case "normal":
      return 1050;
    case "hard":
      return 1650;
    default:
      return 2150;
  }
}
function eloDelta(playerRating, opponentRating, score, k = 32) {
  const expected = 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
  return Math.round(k * (score - expected));
}
function placementScore(seat, standings) {
  if (standings.length === 0) return 0;
  if (standings[0] === seat) return 1;
  if (standings.indexOf(seat) < Math.ceil(standings.length / 2)) return 0.5;
  return 0;
}

// server/app.ts
var SESSION_COOKIE = "cmx_session";
var PROFILE_COOKIE = "cmx_profile";
var SESSION_TTL = 1e3 * 60 * 60 * 24 * 30;
var BOT_PACE = 650;
var MAX_SEATS = 7;
var MIN_SEATS = 2;
var OPEN_MATCH_LIMIT = 12;
var STALE_MATCH_MS = 1e3 * 60 * 60 * 12;
var ATTEMPT_LIMIT = 12;
var ATTEMPT_WINDOW_MS = 15 * 60 * 1e3;
var BODY_LIMIT = 24e3;
var BOT_NAMES = [
  "Vesper",
  "Kairo",
  "Lumen",
  "Sable",
  "Onyx",
  "Quill",
  "Nyx",
  "Zephyr",
  "Rune",
  "Halo",
  "Enigma",
  "Mirage",
  "Cinder",
  "Atlas"
];
var DIFFICULTY_VALUES = ["easy", "normal", "hard", "expert"];
var PREVIEW_SUFFIXES = [".freebuff.site", ".agent37.app", ".vercel.app"];
var HttpError = class extends Error {
  status;
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers }
  });
}
function withCookies(payload, cookies, status = 200) {
  const response = json(payload, status);
  for (const value of cookies) response.headers.append("Set-Cookie", value);
  return response;
}
function noStore(response) {
  const copy = new Response(response.body, response);
  copy.headers.set("Cache-Control", "no-store, max-age=0");
  copy.headers.set("X-Content-Type-Options", "nosniff");
  copy.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return copy;
}
function hostOf(origin) {
  try {
    return new URL(origin).host.toLowerCase();
  } catch {
    return "";
  }
}
function isLoopback(host) {
  return /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
}
function allowedOrigins(env) {
  return (env.ALLOWED_ORIGINS ?? "").split(/[\s,]+/).map((value) => value.trim().toLowerCase()).filter(Boolean);
}
function resolveOrigin(request, url, env) {
  const header = request.headers.get("Origin");
  if (!header || header === "null") return { origin: null, allowed: header !== "null" };
  const origin = header.toLowerCase();
  const originHost = hostOf(origin);
  if (!originHost) return { origin: null, allowed: false };
  const forwarded = request.headers.get("X-Forwarded-Host") ?? request.headers.get("Host");
  const host = (forwarded ? forwarded.split(",")[0].trim() : url.host).toLowerCase();
  const protocol = (request.headers.get("X-Forwarded-Proto") ?? url.protocol.replace(":", "")).toLowerCase();
  const allowed = origin === url.origin.toLowerCase() || origin === `${protocol}://${host}` || origin === `https://${host}` || origin === `http://${host}` || allowedOrigins(env).includes(origin) || isLoopback(originHost) || PREVIEW_SUFFIXES.some((suffix) => originHost.endsWith(suffix));
  return { origin: allowed ? header : null, allowed };
}
function applyCors(response, origin) {
  const existing = response.headers.get("Vary");
  response.headers.set("Vary", existing ? `${existing}, Origin` : "Origin");
  if (origin) {
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Access-Control-Allow-Credentials", "true");
    response.headers.set("Access-Control-Expose-Headers", "Content-Type");
  }
  return response;
}
function preflight() {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "600",
      Vary: "Origin"
    }
  });
}
function randomToken(bytes = 32) {
  const buffer = new Uint8Array(bytes);
  crypto.getRandomValues(buffer);
  return [...buffer].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomSeed() {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return buffer[0] >>> 1;
}
function hex(buffer) {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(value) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveBits"
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: 1e5, hash: "SHA-256" },
    key,
    256
  );
  return hex(bits);
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function parseCookies(request) {
  const header = request.headers.get("Cookie") ?? "";
  const out = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    out[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return out;
}
function cookie(ctx, name, value, maxAge) {
  const bits = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `SameSite=${ctx.sameSite}`,
    `Max-Age=${maxAge}`
  ];
  if (ctx.secure || ctx.sameSite === "None") bits.push("Secure");
  if (ctx.sameSite === "None") bits.push("Partitioned");
  return bits.join("; ");
}
async function readBody(request) {
  const text = await request.text();
  if (text.length > BODY_LIMIT) throw new HttpError(413, "Request body too large.");
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("shape");
    return parsed;
  } catch {
    throw new HttpError(400, "Invalid JSON body.");
  }
}
function cleanName(value) {
  const name = String(value ?? "").trim().replace(/\s+/g, " ");
  if (!/^[A-Za-z0-9][A-Za-z0-9 _.'-]{2,15}$/.test(name)) {
    throw new HttpError(400, "Name must be 3-16 characters: letters, numbers, spaces, _ . ' -");
  }
  return name;
}
function cleanPassword(value) {
  const password = String(value ?? "");
  if (password.length < 8 || password.length > 128) throw new HttpError(400, "Password must be 8-128 characters.");
  return password;
}
function cleanDifficulty(value, fallback) {
  return DIFFICULTY_VALUES.includes(value) ? value : fallback;
}
function clampSeats(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 4;
  return Math.max(MIN_SEATS, Math.min(MAX_SEATS, n));
}
function numeric(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
function isUniqueViolation(error) {
  if (!error || typeof error !== "object") return false;
  const code = error.code;
  if (code === "23505" || code === 2067 || code === 1555) return true;
  const message = String(error.message ?? "");
  return /unique constraint|duplicate key/i.test(message);
}
async function rateLimited(ctx) {
  const since = Date.now() - ATTEMPT_WINDOW_MS;
  const row = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM auth_attempts WHERE ip = ? AND ts > ?").bind(ctx.ip, since).first();
  return numeric(row?.n) >= ATTEMPT_LIMIT;
}
async function noteFailure(ctx) {
  await ctx.env.DB.prepare("INSERT INTO auth_attempts (ip, ts) VALUES (?, ?)").bind(ctx.ip, Date.now()).run();
}
async function currentUser(ctx, request) {
  const token = parseCookies(request)[SESSION_COOKIE];
  if (!token || token.length < 32) return null;
  const tokenHash = await sha256(token);
  const row = await ctx.env.DB.prepare(
    "SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?"
  ).bind(tokenHash).first();
  if (!row) return null;
  if (numeric(row.expires_at) < Date.now()) {
    await ctx.env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return row;
}
async function startSession(ctx, userId) {
  const token = randomToken();
  const tokenHash = await sha256(token);
  const now = Date.now();
  await ctx.env.DB.prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(tokenHash, userId, now, now + SESSION_TTL).run();
  return [cookie(ctx, SESSION_COOKIE, token, SESSION_TTL / 1e3)];
}
function profileCookie(ctx, user) {
  const rank = rankFromRating(user.rating);
  return cookie(
    ctx,
    PROFILE_COOKIE,
    JSON.stringify({ n: user.name, r: user.rating, t: rank.label, d: user.deck }),
    60 * 60 * 24 * 30
  );
}
async function userPayload(env, user) {
  const progress = await env.DB.prepare(
    "SELECT game_id AS gameId, played, wins, best_finish AS bestFinish FROM progress WHERE user_id = ?"
  ).bind(user.id).all();
  const rank = rankFromRating(user.rating);
  return {
    user: {
      id: user.id,
      name: user.name,
      rating: numeric(user.rating),
      rank,
      wins: numeric(user.wins),
      losses: numeric(user.losses),
      played: numeric(user.played),
      streak: numeric(user.streak),
      bestStreak: numeric(user.best_streak),
      deck: user.deck,
      isGuest: numeric(user.is_guest) === 1
    },
    progress: (progress.results ?? []).map((row) => ({
      gameId: row.gameId,
      played: numeric(row.played),
      wins: numeric(row.wins),
      bestFinish: numeric(row.bestFinish)
    }))
  };
}
function validateVariant(gameId, variant) {
  const meta = CATALOG.find((game) => game.id === gameId);
  if (!meta) throw new HttpError(400, "Unknown game.");
  const requested = String(variant ?? "");
  return meta.variants.some((v) => v.id === requested) ? requested : meta.variants[0].id;
}
function botsFor(players, seats) {
  const out = [...players];
  for (let seat = players.length; seat < seats; seat++) {
    out.push({
      seat,
      userId: null,
      name: BOT_NAMES[(seat * 3 + players.length) % BOT_NAMES.length],
      bot: true,
      ready: true
    });
  }
  return out;
}
async function loadMatch(env, id) {
  const row = await env.DB.prepare("SELECT * FROM matches WHERE id = ?").bind(id).first();
  if (!row) throw new HttpError(404, "Table not found.");
  return row;
}
function saveMatch(env, match) {
  return env.DB.prepare("UPDATE matches SET state = ?, players = ?, status = ?, settled = ?, updated_at = ? WHERE id = ?").bind(match.state, match.players, match.status, match.settled, match.updated_at, match.id).run();
}
async function settleRanked(env, match) {
  if (!match.ranked || match.settled) return null;
  const engine = engineFor(match.game_id);
  if (!engine) return null;
  const state = JSON.parse(match.state);
  if (!engine.over(state)) return null;
  const players = JSON.parse(match.players);
  const human = players.find((p) => !p.bot && p.userId);
  if (!human?.userId) return null;
  const claim = await env.DB.prepare("UPDATE matches SET settled = 1 WHERE id = ? AND settled = 0").bind(match.id).run();
  if (!claim.meta?.changes) return null;
  const user = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(human.userId).first();
  if (!user) return null;
  const standings = engine.standings(state);
  const score = placementScore(human.seat, standings);
  const before = numeric(user.rating);
  const delta = eloDelta(before, opponentRatingFor(match.difficulty), score);
  const after = Math.max(0, before + delta);
  const won = standings[0] === human.seat;
  const streak = won ? numeric(user.streak) + 1 : 0;
  await env.DB.prepare(
    "UPDATE users SET rating = ?, played = played + 1, wins = wins + ?, losses = losses + ?, streak = ?, best_streak = ?, last_seen = ? WHERE id = ?"
  ).bind(after, won ? 1 : 0, won ? 0 : 1, streak, Math.max(numeric(user.best_streak), streak), Date.now(), user.id).run();
  const bestFinish = standings.indexOf(human.seat) + 1;
  const previous = await env.DB.prepare("SELECT played, wins, best_finish FROM progress WHERE user_id = ? AND game_id = ?").bind(user.id, match.game_id).first();
  if (previous) {
    const keptBest = numeric(previous.best_finish) === 0 ? bestFinish : Math.min(numeric(previous.best_finish), bestFinish);
    await env.DB.prepare("UPDATE progress SET played = ?, wins = ?, best_finish = ? WHERE user_id = ? AND game_id = ?").bind(numeric(previous.played) + 1, numeric(previous.wins) + (won ? 1 : 0), keptBest, user.id, match.game_id).run();
  } else {
    await env.DB.prepare("INSERT INTO progress (user_id, game_id, played, wins, best_finish) VALUES (?, ?, 1, ?, ?)").bind(user.id, match.game_id, won ? 1 : 0, bestFinish).run();
  }
  const rank = rankFromRating(after);
  return { before, after, delta, label: rank.label, tier: rank.tier, division: rank.division };
}
async function snapshot(env, match, user, rating = null) {
  const engine = engineFor(match.game_id);
  if (!engine) throw new HttpError(500, "Engine unavailable.");
  const players = JSON.parse(match.players);
  const seat = players.find((p) => p.userId === user.id)?.seat;
  if (match.status !== "lobby" && seat === void 0) throw new HttpError(403, "You are not seated at this table.");
  const state = JSON.parse(match.state);
  const view = match.status === "lobby" ? null : engine.view(state, seat ?? 0, players.map((p) => p.name));
  return {
    id: match.id,
    code: match.code,
    gameId: match.game_id,
    variant: match.variant,
    seats: numeric(match.seats),
    ranked: numeric(match.ranked) === 1,
    difficulty: match.difficulty,
    status: match.status,
    you: seat ?? null,
    isOwner: match.owner === user.id,
    players,
    view,
    rating
  };
}
async function tick(env, match) {
  if (match.status !== "playing") return;
  const engine = engineFor(match.game_id);
  if (!engine) return;
  const state = JSON.parse(match.state);
  if (engine.over(state)) {
    match.status = "over";
    await saveMatch(env, match);
    return;
  }
  if (Date.now() - numeric(match.updated_at) < BOT_PACE) return;
  const actor = engine.actor(state);
  if (actor === null) return;
  const players = JSON.parse(match.players);
  const player = players.find((p) => p.seat === actor);
  if (!player?.bot) return;
  const names = players.map((p) => p.name);
  const candidates = [
    engine.bot(state, actor, match.difficulty),
    ...engine.view(state, actor, names).actions.slice(0, 6)
  ];
  let applied = null;
  let lastError = "";
  for (const candidate of candidates) {
    const attempt = engine.act(state, actor, candidate);
    if (!attempt.error) {
      applied = attempt;
      break;
    }
    lastError = attempt.error;
  }
  if (!applied) {
    console.error("bot action rejected", match.game_id, lastError, JSON.stringify(candidates[0]));
    return;
  }
  match.state = JSON.stringify(applied.state);
  match.updated_at = Date.now();
  if (engine.over(applied.state)) match.status = "over";
  await saveMatch(env, match);
}
async function createMatch(ctx, user, options) {
  const engine = engineFor(options.gameId);
  if (!engine) throw new HttpError(500, "Engine unavailable.");
  const now = Date.now();
  const active = await ctx.env.DB.prepare("SELECT COUNT(*) AS n FROM matches WHERE owner = ? AND status != 'over'").bind(user.id).first();
  if (numeric(active?.n) >= OPEN_MATCH_LIMIT) throw new HttpError(429, "Finish a few open tables first.");
  await ctx.env.DB.prepare("DELETE FROM matches WHERE updated_at < ?").bind(now - STALE_MATCH_MS).run();
  const players = botsFor([{ seat: 0, userId: user.id, name: user.name, bot: false, ready: true }], options.seats);
  const state = engine.create({ seats: options.seats, seed: randomSeed(), variant: options.variant });
  const id = `${options.ranked ? "m" : "c"}_${crypto.randomUUID()}`;
  await ctx.env.DB.prepare(
    `INSERT INTO matches (id, code, game_id, variant, seats, state, players, status, ranked, difficulty, owner, settled, updated_at, created_at)
     VALUES (?, NULL, ?, ?, ?, ?, ?, 'playing', ?, ?, ?, 0, ?, ?)`
  ).bind(
    id,
    options.gameId,
    options.variant,
    options.seats,
    JSON.stringify(state),
    JSON.stringify(players),
    options.ranked ? 1 : 0,
    options.difficulty,
    user.id,
    now,
    now
  ).run();
  return loadMatch(ctx.env, id);
}
var COMMUNITY_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS chat_messages (
    id TEXT PRIMARY KEY,
    match_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    text TEXT NOT NULL,
    created_at BIGINT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_chat_match ON chat_messages(match_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS friendships (
    pair_low TEXT NOT NULL,
    pair_high TEXT NOT NULL,
    status TEXT NOT NULL,
    requested_by TEXT NOT NULL,
    created_at BIGINT NOT NULL,
    PRIMARY KEY (pair_low, pair_high)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_friendships_high ON friendships(pair_high)`
];
var schemaReady = /* @__PURE__ */ new WeakMap();
function ensureCommunitySchema(env) {
  const key = env.DB;
  let pending = schemaReady.get(key);
  if (!pending) {
    pending = (async () => {
      for (const sql of COMMUNITY_SCHEMA) await env.DB.prepare(sql).run();
    })();
    pending.catch(() => schemaReady.delete(key));
    schemaReady.set(key, pending);
  }
  return pending;
}
function cleanChat(value) {
  const text = String(value ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) throw new HttpError(400, "Type a message first.");
  if (text.length > 240) throw new HttpError(400, "Keep messages under 240 characters.");
  return text;
}
function nickname(value) {
  const name = String(value ?? "").trim();
  if (!name) throw new HttpError(400, "Enter a name.");
  if (name.length > 16) throw new HttpError(400, "Names stop at 16 characters.");
  return name.toLowerCase();
}
function friendEntry(row) {
  const rating = numeric(row.rating);
  return { id: row.id, name: row.name, rating, label: rankFromRating(rating).label };
}
async function pairRow(env, low, high) {
  return env.DB.prepare("SELECT * FROM friendships WHERE pair_low = ? AND pair_high = ?").bind(low, high).first();
}
function pairOf(a, b) {
  return a < b ? [a, b] : [b, a];
}
function requireSeat(match, userId) {
  const players = JSON.parse(match.players);
  if (!players.some((p) => p.userId === userId)) {
    throw new HttpError(403, "You are not seated at this table.");
  }
}
async function handleRoute(ctx, request) {
  const { env, url } = ctx;
  const parts = url.pathname.split("/").filter(Boolean);
  const method = request.method;
  if (parts[1] === "health" && parts.length === 2 && method === "GET") {
    return json({
      ok: true,
      app: env.APP_NAME ?? "CardMaxxin",
      games: CATALOG.map((game) => game.id),
      now: Date.now()
    });
  }
  if (parts[1] === "session" && parts[2] === "guest" && method === "POST") {
    const body = await readBody(request);
    const name = cleanName(body.name);
    const id = `u_${crypto.randomUUID()}`;
    const now = Date.now();
    await env.DB.prepare(
      `INSERT INTO users (id, name, name_key, is_guest, rating, deck, created_at, last_seen)
       VALUES (?, ?, ?, 1, 0, 'ivory', ?, ?)`
    ).bind(id, name, `g:${id}`, now, now).run();
    const user2 = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
    const cookies = [...await startSession(ctx, id), profileCookie(ctx, user2)];
    return withCookies(await userPayload(env, user2), cookies);
  }
  if (parts[1] === "auth" && parts[2] === "signup" && method === "POST") {
    if (await rateLimited(ctx)) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
    const body = await readBody(request);
    const name = cleanName(body.name);
    const password = cleanPassword(body.password);
    const nameKey = name.toLowerCase();
    const existingSession = await currentUser(ctx, request);
    const clash = await env.DB.prepare("SELECT id FROM users WHERE name_key = ?").bind(nameKey).first();
    if (clash && clash.id !== existingSession?.id) throw new HttpError(409, "That name is already taken.");
    const salt = randomToken(16);
    const hash = await hashPassword(password, salt);
    const now = Date.now();
    let userId;
    try {
      if (existingSession && numeric(existingSession.is_guest) === 1) {
        userId = existingSession.id;
        await env.DB.prepare(
          "UPDATE users SET name = ?, name_key = ?, pass_hash = ?, pass_salt = ?, is_guest = 0, last_seen = ? WHERE id = ?"
        ).bind(name, nameKey, hash, salt, now, userId).run();
      } else {
        userId = `u_${crypto.randomUUID()}`;
        await env.DB.prepare(
          `INSERT INTO users (id, name, name_key, pass_hash, pass_salt, is_guest, rating, deck, created_at, last_seen)
           VALUES (?, ?, ?, ?, ?, 0, ?, 'ivory', ?, ?)`
        ).bind(userId, name, nameKey, hash, salt, 0, now, now).run();
      }
    } catch (error) {
      if (isUniqueViolation(error)) {
        await noteFailure(ctx);
        throw new HttpError(409, "That name is already taken.");
      }
      throw error;
    }
    const user2 = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first();
    const cookies = [...await startSession(ctx, userId), profileCookie(ctx, user2)];
    return withCookies(await userPayload(env, user2), cookies);
  }
  if (parts[1] === "auth" && parts[2] === "login" && method === "POST") {
    if (await rateLimited(ctx)) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
    const body = await readBody(request);
    const name = cleanName(body.name);
    const password = cleanPassword(body.password);
    const user2 = await env.DB.prepare("SELECT * FROM users WHERE name_key = ? AND is_guest = 0").bind(name.toLowerCase()).first();
    const salt = user2?.pass_salt ?? "missing-account-salt";
    const hash = await hashPassword(password, salt);
    if (!user2 || !user2.pass_hash || !safeEqual(hash, user2.pass_hash)) {
      await noteFailure(ctx);
      throw new HttpError(401, "Name or password is incorrect.");
    }
    await env.DB.prepare("UPDATE users SET last_seen = ? WHERE id = ?").bind(Date.now(), user2.id).run();
    const cookies = [...await startSession(ctx, user2.id), profileCookie(ctx, user2)];
    return withCookies(await userPayload(env, user2), cookies);
  }
  if (parts[1] === "auth" && parts[2] === "logout" && method === "POST") {
    const token = parseCookies(request)[SESSION_COOKIE];
    if (token) {
      const tokenHash = await sha256(token);
      await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    }
    return withCookies({ ok: true }, [
      cookie(ctx, SESSION_COOKIE, "", 0),
      cookie(ctx, PROFILE_COOKIE, "", 0)
    ]);
  }
  const user = await currentUser(ctx, request);
  if (!user) throw new HttpError(401, "Sign in to continue.");
  if (parts[1] === "me" && parts.length === 2 && method === "GET") {
    const response = json(await userPayload(env, user));
    response.headers.append("Set-Cookie", profileCookie(ctx, user));
    return response;
  }
  if (parts[1] === "me" && parts[2] === "settings" && method === "POST") {
    const body = await readBody(request);
    const deck = String(body.deck ?? "");
    if (!isDeckTheme(deck)) throw new HttpError(400, "Unknown deck theme.");
    await env.DB.prepare("UPDATE users SET deck = ? WHERE id = ?").bind(deck, user.id).run();
    const fresh = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
    const response = json({ ok: true, deck });
    response.headers.append("Set-Cookie", profileCookie(ctx, fresh));
    return response;
  }
  if (parts[1] === "me" && parts[2] === "name" && method === "POST") {
    if (numeric(user.is_guest) !== 1) throw new HttpError(400, "Accounts keep the name chosen at signup.");
    const body = await readBody(request);
    const name = cleanName(body.name);
    const clash = await env.DB.prepare("SELECT id FROM users WHERE name_key = ? AND is_guest = 0").bind(name.toLowerCase()).first();
    if (clash) throw new HttpError(409, "That name belongs to an account.");
    await env.DB.prepare("UPDATE users SET name = ?, last_seen = ? WHERE id = ?").bind(name, Date.now(), user.id).run();
    const fresh = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(user.id).first();
    const response = json(await userPayload(env, fresh));
    response.headers.append("Set-Cookie", profileCookie(ctx, fresh));
    return response;
  }
  if (parts[1] === "leaderboard" && method === "GET") {
    const rows = await env.DB.prepare(
      "SELECT name, rating, wins, played FROM users WHERE is_guest = 0 ORDER BY rating DESC LIMIT 20"
    ).all();
    return json({
      entries: (rows.results ?? []).map((row, index) => ({
        position: index + 1,
        name: row.name,
        rating: numeric(row.rating),
        wins: numeric(row.wins),
        played: numeric(row.played),
        label: rankFromRating(numeric(row.rating)).label
      }))
    });
  }
  if (parts[1] === "matches" && parts.length === 2 && method === "POST") {
    const body = await readBody(request);
    const gameId = String(body.gameId ?? "");
    if (!isGameId(gameId)) throw new HttpError(400, "Unknown game.");
    const ranked = body.mode !== "casual";
    const variant = validateVariant(gameId, body.variant);
    const seats = clampSeats(body.seats);
    const difficulty = ranked ? botDifficultyFor(numeric(user.rating)) : cleanDifficulty(body.difficulty, "normal");
    const match = await createMatch(ctx, user, { gameId, variant, seats, ranked, difficulty });
    return json(await snapshot(env, match, user));
  }
  if (parts[1] === "matches" && parts.length === 3 && method === "GET") {
    const match = await loadMatch(env, parts[2]);
    await tick(env, match);
    const fresh = await loadMatch(env, match.id);
    const rating = fresh.status === "over" ? await settleRanked(env, fresh) : null;
    return json(await snapshot(env, fresh, user, rating));
  }
  if (parts[1] === "matches" && parts[3] === "action" && parts.length === 4 && method === "POST") {
    const match = await loadMatch(env, parts[2]);
    if (match.status !== "playing") throw new HttpError(409, "That hand is not live.");
    const players = JSON.parse(match.players);
    const player = players.find((p) => p.userId === user.id);
    if (!player) throw new HttpError(403, "You are not seated at this table.");
    const engine = engineFor(match.game_id);
    if (!engine) throw new HttpError(500, "Engine unavailable.");
    const state = JSON.parse(match.state);
    if (engine.over(state)) throw new HttpError(409, "That hand is finished.");
    const body = await readBody(request);
    const action = body.action;
    if (!action || typeof action !== "object" || typeof action.type !== "string") {
      throw new HttpError(400, "Missing action.");
    }
    const result = engine.act(state, player.seat, action);
    if (result.error) throw new HttpError(400, result.error);
    match.state = JSON.stringify(result.state);
    match.updated_at = Date.now();
    if (engine.over(result.state)) match.status = "over";
    await saveMatch(env, match);
    const fresh = await loadMatch(env, match.id);
    await tick(env, fresh);
    const dealt = await loadMatch(env, match.id);
    const rating = dealt.status === "over" ? await settleRanked(env, dealt) : null;
    return json(await snapshot(env, dealt, user, rating));
  }
  if (parts[1] === "matches" && parts[3] === "rematch" && parts.length === 4 && method === "POST") {
    const match = await loadMatch(env, parts[2]);
    const players = JSON.parse(match.players);
    if (!players.some((p) => p.userId === user.id)) throw new HttpError(403, "You are not seated at this table.");
    if (match.code) throw new HttpError(400, "Party tables restart from the rooms page.");
    const gameId = match.game_id;
    if (!isGameId(gameId)) throw new HttpError(500, "Unknown game.");
    const next = await createMatch(ctx, user, {
      gameId,
      variant: match.variant,
      seats: clampSeats(match.seats),
      ranked: numeric(match.ranked) === 1,
      difficulty: cleanDifficulty(match.difficulty, botDifficultyFor(numeric(user.rating)))
    });
    return json(await snapshot(env, next, user));
  }
  if (parts[1] === "rooms" && parts.length === 2 && method === "POST") {
    const body = await readBody(request);
    const gameId = String(body.gameId ?? "");
    if (!isGameId(gameId)) throw new HttpError(400, "Unknown game.");
    const variant = validateVariant(gameId, body.variant);
    const seats = clampSeats(body.seats);
    const difficulty = cleanDifficulty(body.difficulty, "normal");
    const id = `r_${crypto.randomUUID()}`;
    let code = "";
    for (let attempt = 0; attempt < 8; attempt++) {
      code = Array.from(crypto.getRandomValues(new Uint8Array(6))).map((n) => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[n % 32]).join("");
      const clash = await env.DB.prepare("SELECT id FROM matches WHERE code = ?").bind(code).first();
      if (!clash) break;
    }
    const players = [{ seat: 0, userId: user.id, name: user.name, bot: false, ready: true }];
    const now = Date.now();
    await env.DB.prepare("DELETE FROM matches WHERE updated_at < ?").bind(now - STALE_MATCH_MS).run();
    await env.DB.prepare(
      `INSERT INTO matches (id, code, game_id, variant, seats, state, players, status, ranked, difficulty, owner, settled, updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, '{}', ?, 'lobby', 0, ?, ?, 0, ?, ?)`
    ).bind(id, code, gameId, variant, seats, JSON.stringify(players), difficulty, user.id, now, now).run();
    const match = await loadMatch(env, id);
    return json(await snapshot(env, match, user));
  }
  if (parts[1] === "rooms" && parts[2] === "join" && method === "POST") {
    const body = await readBody(request);
    const code = String(body.code ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9]{4,8}$/.test(code)) throw new HttpError(400, "Enter the 6-character party code.");
    const match = await env.DB.prepare("SELECT * FROM matches WHERE code = ?").bind(code).first();
    if (!match) throw new HttpError(404, "No table with that code.");
    if (match.status !== "lobby") throw new HttpError(409, "That table has already started.");
    const players = JSON.parse(match.players);
    if (!players.some((p) => p.userId === user.id)) {
      if (players.length >= numeric(match.seats)) throw new HttpError(409, "That table is full.");
      players.push({ seat: players.length, userId: user.id, name: user.name, bot: false, ready: true });
      match.players = JSON.stringify(players);
      await env.DB.prepare("UPDATE matches SET players = ?, updated_at = ? WHERE id = ?").bind(match.players, Date.now(), match.id).run();
    }
    return json(await snapshot(env, match, user));
  }
  if (parts[1] === "rooms" && parts[3] === "start" && parts.length === 4 && method === "POST") {
    const match = await loadMatch(env, parts[2]);
    if (match.owner !== user.id) throw new HttpError(403, "Only the host can start.");
    if (match.status !== "lobby") throw new HttpError(409, "Already started.");
    const engine = engineFor(match.game_id);
    if (!engine) throw new HttpError(500, "Engine unavailable.");
    const humans = JSON.parse(match.players);
    const players = botsFor(
      humans.map((p, index) => ({ ...p, seat: index })),
      numeric(match.seats)
    );
    const state = engine.create({ seats: numeric(match.seats), seed: randomSeed(), variant: match.variant });
    match.players = JSON.stringify(players);
    match.state = JSON.stringify(state);
    match.status = "playing";
    match.updated_at = Date.now();
    await env.DB.prepare(
      "UPDATE matches SET players = ?, state = ?, status = 'playing', updated_at = ? WHERE id = ?"
    ).bind(match.players, match.state, match.updated_at, match.id).run();
    return json(await snapshot(env, match, user));
  }
  if (parts[1] === "rooms" && parts[3] === "leave" && parts.length === 4 && method === "POST") {
    const match = await loadMatch(env, parts[2]);
    if (match.status !== "lobby") throw new HttpError(409, "You cannot leave a live hand.");
    const players = JSON.parse(match.players);
    if (match.owner === user.id) {
      await env.DB.prepare("DELETE FROM matches WHERE id = ?").bind(match.id).run();
      return json({ ok: true, closed: true });
    }
    const remaining = players.filter((p) => p.userId !== user.id).map((p, index) => ({ ...p, seat: index }));
    await env.DB.prepare("UPDATE matches SET players = ?, updated_at = ? WHERE id = ?").bind(JSON.stringify(remaining), Date.now(), match.id).run();
    return json({ ok: true, closed: false });
  }
  if (parts[1] === "matches" && parts[3] === "chat" && parts.length === 4) {
    const match = await loadMatch(env, parts[2]);
    requireSeat(match, user.id);
    await ensureCommunitySchema(env);
    if (method === "GET") {
      const after = numeric(url.searchParams.get("after"), 0);
      const rows = after > 0 ? await env.DB.prepare(
        "SELECT id, user_id, name, text, created_at FROM chat_messages WHERE match_id = ? AND created_at > ? ORDER BY created_at ASC LIMIT 100"
      ).bind(match.id, after).all() : await env.DB.prepare(
        "SELECT id, user_id, name, text, created_at FROM chat_messages WHERE match_id = ? ORDER BY created_at DESC LIMIT 60"
      ).bind(match.id).all();
      const list = (rows.results ?? []).slice();
      if (after <= 0) list.reverse();
      return json({
        messages: list.map((row) => ({
          id: row.id,
          userId: row.user_id,
          name: row.name,
          text: row.text,
          at: numeric(row.created_at)
        }))
      });
    }
    if (method === "POST") {
      const body = await readBody(request);
      const text = cleanChat(body.text);
      const message = { id: `msg_${crypto.randomUUID()}`, userId: user.id, name: user.name, text, at: Date.now() };
      await env.DB.prepare(
        "INSERT INTO chat_messages (id, match_id, user_id, name, text, created_at) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(message.id, match.id, user.id, user.name, text, message.at).run();
      return json({ message });
    }
  }
  if (parts[1] === "friends" && parts.length === 2 && method === "GET") {
    await ensureCommunitySchema(env);
    const rows = await env.DB.prepare(
      `SELECT u.id AS id, u.name AS name, u.rating AS rating, f.status AS status, f.requested_by AS requested_by
       FROM friendships f
       JOIN users u ON u.id = CASE WHEN f.pair_low = ? THEN f.pair_high ELSE f.pair_low END
       WHERE f.pair_low = ? OR f.pair_high = ?`
    ).bind(user.id, user.id, user.id).all();
    const friends = [];
    const incoming = [];
    const outgoing = [];
    for (const row of rows.results ?? []) {
      if (row.status === "accepted") friends.push(row);
      else if (row.requested_by === user.id) outgoing.push(row);
      else incoming.push(row);
    }
    return json({
      friends: friends.map(friendEntry),
      incoming: incoming.map(friendEntry),
      outgoing: outgoing.map(friendEntry)
    });
  }
  if (parts[1] === "friends" && parts[2] === "request" && method === "POST") {
    await ensureCommunitySchema(env);
    const body = await readBody(request);
    let target = null;
    if (body.userId) {
      target = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(String(body.userId)).first();
    } else if (body.name) {
      target = await env.DB.prepare("SELECT * FROM users WHERE LOWER(name) = ? ORDER BY created_at ASC LIMIT 1").bind(nickname(body.name)).first();
    }
    if (!target) throw new HttpError(404, "No player with that name.");
    if (target.id === user.id) throw new HttpError(400, "You cannot add yourself.");
    const [low, high] = pairOf(user.id, target.id);
    const existing = await pairRow(env, low, high);
    if (existing) {
      if (existing.status === "accepted") throw new HttpError(409, "You are already friends.");
      if (existing.requested_by === user.id) return json({ ok: true, status: "pending" });
      await env.DB.prepare("UPDATE friendships SET status = 'accepted' WHERE pair_low = ? AND pair_high = ?").bind(low, high).run();
      return json({ ok: true, status: "accepted" });
    }
    await env.DB.prepare(
      "INSERT INTO friendships (pair_low, pair_high, status, requested_by, created_at) VALUES (?, ?, 'pending', ?, ?)"
    ).bind(low, high, user.id, Date.now()).run();
    return json({ ok: true, status: "pending" });
  }
  if (parts[1] === "friends" && parts[2] === "accept" && method === "POST") {
    await ensureCommunitySchema(env);
    const body = await readBody(request);
    const other = String(body.userId ?? "");
    if (!other) throw new HttpError(400, "Missing player.");
    const [low, high] = pairOf(user.id, other);
    const existing = await pairRow(env, low, high);
    if (!existing) throw new HttpError(404, "No request from that player.");
    if (existing.status === "accepted") return json({ ok: true, status: "accepted" });
    if (existing.requested_by === user.id) throw new HttpError(400, "That request is yours to wait on.");
    await env.DB.prepare("UPDATE friendships SET status = 'accepted' WHERE pair_low = ? AND pair_high = ?").bind(low, high).run();
    return json({ ok: true, status: "accepted" });
  }
  if (parts[1] === "friends" && parts[2] === "remove" && method === "POST") {
    await ensureCommunitySchema(env);
    const body = await readBody(request);
    const other = String(body.userId ?? "");
    if (!other) throw new HttpError(400, "Missing player.");
    const [low, high] = pairOf(user.id, other);
    await env.DB.prepare("DELETE FROM friendships WHERE pair_low = ? AND pair_high = ?").bind(low, high).run();
    return json({ ok: true });
  }
  throw new HttpError(404, "Unknown endpoint.");
}
function clientIp(request) {
  const forwarded = request.headers.get("X-Forwarded-For") ?? "";
  return (request.headers.get("CF-Connecting-IP") ?? forwarded.split(",")[0].trim() ?? request.headers.get("X-Real-IP") ?? "local") || "local";
}
async function handleApi(request, env) {
  const url = new URL(request.url);
  const cors = resolveOrigin(request, url, env);
  if (request.method === "OPTIONS") {
    if (!cors.allowed) return applyCors(new Response(null, { status: 403 }), null);
    return applyCors(preflight(), cors.origin);
  }
  const forwardedProto = request.headers.get("X-Forwarded-Proto");
  const ctx = {
    env,
    url,
    secure: url.protocol === "https:" || forwardedProto === "https",
    sameSite: env.CROSS_SITE_COOKIES === "1" ? "None" : "Lax",
    ip: clientIp(request)
  };
  try {
    if (request.method !== "GET" && request.method !== "HEAD" && !cors.allowed) {
      throw new HttpError(403, "Cross-origin request blocked.");
    }
    if (request.method === "POST") {
      const contentType = request.headers.get("Content-Type") ?? "";
      if (!contentType.includes("application/json")) throw new HttpError(415, "Expected JSON.");
    }
    const response = noStore(await handleRoute(ctx, request));
    return applyCors(response, cors.origin);
  } catch (error) {
    if (error instanceof HttpError) {
      return applyCors(noStore(json({ error: error.message }, error.status)), cors.origin);
    }
    console.error("api failure", error);
    return applyCors(noStore(json({ error: "Something went wrong on the table." }, 500)), cors.origin);
  }
}

// worker/index.ts
var MIGRATION_SQL = `CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  pass_hash TEXT,
  pass_salt TEXT,
  is_guest INTEGER NOT NULL DEFAULT 0,
  rating INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  played INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  deck TEXT NOT NULL DEFAULT 'ivory',
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS progress (
  user_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  played INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  best_finish INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, game_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  code TEXT,
  game_id TEXT NOT NULL,
  variant TEXT NOT NULL,
  seats INTEGER NOT NULL,
  state TEXT NOT NULL,
  players TEXT NOT NULL,
  status TEXT NOT NULL,
  ranked INTEGER NOT NULL DEFAULT 0,
  difficulty TEXT NOT NULL DEFAULT 'normal',
  owner TEXT NOT NULL,
  settled INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_code ON matches(code);
CREATE INDEX IF NOT EXISTS idx_matches_owner ON matches(owner, created_at);
CREATE INDEX IF NOT EXISTS idx_matches_updated ON matches(updated_at);

CREATE TABLE IF NOT EXISTS auth_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  ts INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attempts_ip ON auth_attempts(ip, ts);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY,
  match_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_chat_match ON chat_messages(match_id, created_at);

CREATE TABLE IF NOT EXISTS friendships (
  pair_low TEXT NOT NULL,
  pair_high TEXT NOT NULL,
  status TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (pair_low, pair_high)
);

CREATE INDEX IF NOT EXISTS idx_friendships_high ON friendships(pair_high);`;
var migrated = null;
function ensureSchema(env) {
  if (!migrated) {
    const statements = MIGRATION_SQL.split(";").map((s) => s.trim()).filter((s) => s.length > 0);
    migrated = (async () => {
      for (const s of statements) {
        try {
          await env.DB.prepare(s).run();
        } catch (e) {
          console.error("MIGRATION FAIL:", s.slice(0, 80).replace(/\n/g, " "), "->", String(e));
          throw e;
        }
      }
    })();
    migrated.catch(() => {
      migrated = null;
    });
  }
  return migrated;
}
function withSecurity(response) {
  const copy = new Response(response.body, response);
  copy.headers.set("X-Content-Type-Options", "nosniff");
  copy.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  copy.headers.set("Permissions-Policy", "geolocation=(), camera=(), microphone=(), payment=()");
  copy.headers.set("Cross-Origin-Opener-Policy", "same-origin");
  copy.headers.set(
    "Content-Security-Policy",
    "default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'self' https://*.freebuff.site https://*.agent37.app; form-action 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; font-src 'self'"
  );
  return copy;
}
var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      return withSecurity(await env.ASSETS.fetch(request));
    }
    await ensureSchema(env);
    return handleApi(request, env);
  }
};
export {
  index_default as default
};
