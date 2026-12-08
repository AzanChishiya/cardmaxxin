import { lazy, Suspense, useEffect } from "react";
import { Link, Navigate, NavLink, Route, Routes } from "react-router-dom";
import { NameGate } from "./components/NameGate";
import { Spinner } from "./components/ui";
import { initials } from "./lib/format";
import { prefetchWhenIdle } from "./lib/prefetch";
import { SessionProvider, useSession } from "./lib/session";

const Home = lazy(() => import("./pages/Home"));
const GamePage = lazy(() => import("./pages/GamePage"));
const RankedPage = lazy(() => import("./pages/RankedPage"));
const RoomsPage = lazy(() => import("./pages/RoomsPage"));
const ProfilePage = lazy(() => import("./pages/ProfilePage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const MatchPage = lazy(() => import("./pages/MatchPage"));
const RoomPage = lazy(() => import("./pages/RoomPage"));

function Header() {
  const { profile } = useSession();
  return (
    <header className="header">
      <div className="header-inner">
        <Link to="/" className="brand" aria-label="CardMaxxin home">
          <span className="brandmark" aria-hidden>
            <i>♠</i>
          </span>
          <span className="brandname">
            Card<span>Maxxin</span>
          </span>
        </Link>
        <nav className="nav" aria-label="Main">
          <NavLink to="/" end>
            Games
          </NavLink>
          <NavLink to="/ranked">Ranked</NavLink>
          <NavLink to="/rooms">Rooms</NavLink>
        </nav>
        <div className="header-right">
          {profile ? (
            <Link to="/profile" className="userchip">
              <span className="avatar small" aria-hidden>
                {initials(profile.user.name)}
              </span>
              <span className="userchip-text">
                <b>{profile.user.name}</b>
                <small>{profile.user.rank.label}</small>
              </span>
            </Link>
          ) : (
            <Link to="/login" className="btn ghost small">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <span className="brandmark small" aria-hidden>
            <i>♠</i>
          </span>
          <div>
            <b>CardMaxxin</b>
            <small>Designed &amp; built by Azan Hussain</small>
          </div>
        </div>
        <div className="footer-links">
          <Link to="/">Games</Link>
          <Link to="/ranked">Ranked</Link>
          <Link to="/rooms">Rooms</Link>
          <Link to="/profile">Profile</Link>
        </div>
        <p className="footer-note">Play money only · no wagering · no ads. CardMaxxin keeps tables on the server.</p>
      </div>
    </footer>
  );
}

export default function App() {
  // Warm the other route chunks once the first screen is interactive.
  useEffect(() => prefetchWhenIdle(), []);

  return (
    <SessionProvider>
      <div className="app">
        <Header />
        <main className="shell">
          <Suspense
            fallback={
              <div className="page">
                <Spinner label="Opening the floor" />
              </div>
            }
          >
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/play/:gameId" element={<GamePage />} />
              <Route path="/ranked" element={<RankedPage />} />
              <Route path="/rooms" element={<RoomsPage />} />
              <Route path="/rooms/join/:code" element={<RoomsPage />} />
              <Route path="/rooms/:id" element={<RoomPage />} />
              <Route path="/match/:id" element={<MatchPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/login" element={<AuthPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </main>
        <Footer />
        <NameGate />
      </div>
    </SessionProvider>
  );
}
