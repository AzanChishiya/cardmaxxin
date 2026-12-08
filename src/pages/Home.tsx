import type { CSSProperties } from "react";
import { Link } from "react-router-dom";
import { CATALOG } from "../games/catalog";
import { TIERS } from "../lib/elo";
import { useSession } from "../lib/session";
import { Tag } from "../components/ui";

const FAN = [
  { label: "A", suit: "♠", className: "fc-0" },
  { label: "K", suit: "♥", className: "fc-1" },
  { label: "Q", suit: "♦", className: "fc-2" },
  { label: "J", suit: "♣", className: "fc-3" },
  { label: "10", suit: "♠", className: "fc-4" },
];

export default function Home() {
  const { profile } = useSession();

  return (
    <div className="page home">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="dot" aria-hidden /> Private card rooms · Est. 2026
          </p>
          <h1 className="display">
            Card games,
            <br />
            <em>sharpened.</em>
          </h1>
          <p className="lede">
            Five games. Four to seven seats. Bots that count cards, price every bet and remember how you play — or a
            party code that puts your friends at the same table.
          </p>
          <div className="hero-actions">
            <Link className="btn primary" to="/play/uno">
              Take a seat
            </Link>
            <Link className="btn ghost" to="/ranked">
              Ranked ladder
            </Link>
          </div>
          <div className="hero-meta">
            <div>
              <b>5</b>
              <span>games</span>
            </div>
            <div>
              <b>4–7</b>
              <span>seats</span>
            </div>
            <div>
              <b>24</b>
              <span>divisions</span>
            </div>
            {profile ? (
              <div>
                <b>{profile.user.rank.label}</b>
                <span>{profile.user.rating} rating</span>
              </div>
            ) : null}
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="cardfan">
            {FAN.map((card) => (
              <div key={card.label + card.suit} className={`fan-card ${card.className} ${card.suit === "♥" || card.suit === "♦" ? "red" : ""}`}>
                <span className="fan-rank">{card.label}</span>
                <span className="fan-suit">{card.suit}</span>
                <span className="fan-mark">✦</span>
              </div>
            ))}
          </div>
          <div className="hero-stamp">
            <span>CardMaxxin</span>
            <small>house rules · 2026</small>
          </div>
        </div>
      </section>

      <section className="section" id="games">
        <div className="section-head">
          <div>
            <p className="eyebrow">The floor</p>
            <h2>Five games, five engines.</h2>
          </div>
          <p className="muted section-note">
            Every table runs its own analysis: hypergeometric bluff reads, Monte-Carlo equity, double-dummy rollouts
            and board-window scoring.
          </p>
        </div>

        <div className="games">
          {CATALOG.map((game) => (
            <Link
              key={game.id}
              to={`/play/${game.id}`}
              className="gamecard"
              style={{ "--accent": game.accent } as CSSProperties}
            >
              <div className="gc-head">
                <div>
                  <p className="eyebrow">{game.players}</p>
                  <h3 className="gc-name">{game.name}</h3>
                </div>
                <span className="chipdot" aria-hidden />
              </div>
              <p className="gc-tagline">{game.tagline}</p>
              <p className="gc-blurb">{game.blurb}</p>
              <div className="gc-foot">
                <div className="variantchips">
                  {game.variants.slice(0, 4).map((variant) => (
                    <span key={variant.id}>{variant.name}</span>
                  ))}
                  {game.variants.length > 4 ? <span>+{game.variants.length - 4}</span> : null}
                </div>
                <span className="gc-cta">Play →</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="tri">
          <article className="feature">
            <span className="num">01</span>
            <h3>Engines that read the table</h3>
            <p>
              Each game ships its own bot brain. Bluff bots price lies against the remaining deck. Teen Patti bots run
              hundreds of equity samples per bet. Trumps bots roll out the unseen hands. Sequence bots score every
              five-cell window and block your fourth chip.
            </p>
          </article>
          <article className="feature">
            <span className="num">02</span>
            <h3>Party codes, real seats</h3>
            <p>
              Host a room, pick four to seven seats and share the six-character code. Friends join from any device.
              Empty seats become house bots at the difficulty the host chose, and the server keeps the table honest.
            </p>
          </article>
          <article className="feature">
            <span className="num">03</span>
            <h3>Iron to Immortal</h3>
            <p>
              Eight tiers, three divisions each. The ladder starts at Iron and ends at Immortal. Bots sharpen as you
              climb: loose reads at low elo, full belief modelling at the top.
            </p>
          </article>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <div>
            <p className="eyebrow">Ranked</p>
            <h2>The ladder.</h2>
          </div>
          <Link className="btn ghost small" to="/ranked">
            Enter ranked
          </Link>
        </div>
        <div className="ladderstrip">
          {TIERS.map((tier) => (
            <div key={tier} className={`tier ${profile?.user.rank.tier === tier ? "active" : ""}`}>
              <span>{tier}</span>
              <small>1 · 2 · 3</small>
            </div>
          ))}
        </div>
        <p className="muted small ladder-note">
          Low elo: Iron–Silver. Mid elo: Gold–Diamond. High elo: Ascendant–Immortal. Your rating lives on the server,
          mirrored to a cookie on this device.
        </p>
      </section>

      <section className="cta-band">
        <div>
          <p className="eyebrow">No download · no wagering</p>
          <h2>Sit down in under ten seconds.</h2>
          <p className="muted">Pick a name, take a seat, and the house deals. Progress saves to this device and the server.</p>
        </div>
        <div className="actionrow">
          <Link className="btn primary" to="/play/teenpatti">
            Play Teen Patti
          </Link>
          <Link className="btn ghost" to="/rooms">
            Host a room
          </Link>
        </div>
      </section>

      <div className="tagline-row">
        <Tag tone="gold">Play money only</Tag>
        <Tag tone="neutral">No ads</Tag>
        <Tag tone="green">Server-kept tables</Tag>
      </div>
    </div>
  );
}
