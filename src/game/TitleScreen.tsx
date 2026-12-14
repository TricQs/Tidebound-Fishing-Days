import { useState } from "react";
import { BookOpen, Compass, Play, Settings } from "lucide-react";

export interface TitleScreenProps {
  loaded: boolean;
  hasSave: boolean;
  level: number;
  coins: number;
  discoveredCount: number;
  totalSpecies: number;
  dayPeriod: "Dawn" | "Day" | "Dusk" | "Night";
  isNight: boolean;
  daySpeed: number;
  modalOpen: boolean;
  onPlay: () => void;
  onNewGame: () => void;
  onOpenJournal: () => void;
  onOpenSettings: () => void;
  onSignTap: () => void;
}

const SPARKLES = [
  { id: 0, left: "12%", top: "-10px", delay: "0s" },
  { id: 1, left: "86%", top: "-8px", delay: "0.12s" },
  { id: 2, left: "24%", top: "92%", delay: "0.06s" },
  { id: 3, left: "76%", top: "94%", delay: "0.18s" },
  { id: 4, left: "50%", top: "-14px", delay: "0.09s" },
];

export function TitleScreen({
  loaded,
  hasSave,
  level,
  coins,
  discoveredCount,
  totalSpecies,
  dayPeriod,
  isNight,
  daySpeed,
  modalOpen,
  onPlay,
  onNewGame,
  onOpenJournal,
  onOpenSettings,
  onSignTap,
}: TitleScreenProps) {
  const [signBurst, setSignBurst] = useState(0);

  const handleSignClick = () => {
    setSignBurst((n) => n + 1);
    onSignTap();
  };

  return (
    <div className={`tb-sv-screen ${modalOpen ? "tb-sv-screen-dim" : ""}`} aria-hidden={modalOpen}>
      {/* Brief warm intro curtain that fades away every time the site opens */}
      <div className="tb-sv-curtain" aria-hidden="true" />

      {/* Decorative drifting pixel clouds & tiny soaring birds across the upper sky */}
      <div className="tb-sv-sky-deco" aria-hidden="true">
        <svg
          className="tb-sv-bird tb-sv-bird-1"
          viewBox="0 0 12 6"
          width="28"
          height="14"
          shapeRendering="crispEdges"
        >
          <rect x="0" y="1" width="2" height="1" fill="#2c2017" />
          <rect x="2" y="2" width="2" height="1" fill="#2c2017" />
          <rect x="4" y="3" width="4" height="1" fill="#2c2017" />
          <rect x="8" y="2" width="2" height="1" fill="#2c2017" />
          <rect x="10" y="1" width="2" height="1" fill="#2c2017" />
        </svg>
        <svg
          className="tb-sv-bird tb-sv-bird-2"
          viewBox="0 0 12 6"
          width="22"
          height="11"
          shapeRendering="crispEdges"
        >
          <rect x="1" y="2" width="2" height="1" fill="#3a2b20" />
          <rect x="3" y="3" width="6" height="1" fill="#3a2b20" />
          <rect x="9" y="2" width="2" height="1" fill="#3a2b20" />
        </svg>
      </div>

      {/* Carved Stardew-style Wooden Signboard Header */}
      <div className="tb-sv-header">
        <button
          type="button"
          key={signBurst}
          className={`tb-sv-sign ${signBurst > 0 ? "tb-sv-sign-boing" : ""}`}
          onClick={handleSignClick}
          title="Tidebound: Little Fishing Days"
        >
          {/* Decorative pixel leaf sprigs tucked into the corners */}
          <svg
            className="tb-sv-vine tb-sv-vine-left"
            viewBox="0 0 16 16"
            width="36"
            height="36"
            aria-hidden="true"
            shapeRendering="crispEdges"
          >
            <rect x="2" y="9" width="4" height="3" fill="#2d6a3e" />
            <rect x="3" y="8" width="3" height="2" fill="#4fa653" />
            <rect x="5" y="4" width="5" height="4" fill="#2d6a3e" />
            <rect x="6" y="4" width="3" height="2" fill="#6cc45e" />
            <rect x="9" y="2" width="4" height="3" fill="#4fa653" />
            <rect x="10" y="2" width="2" height="1" fill="#9de070" />
            <rect x="7" y="9" width="2" height="2" fill="#e65a4f" />
            <rect x="7" y="9" width="1" height="1" fill="#ff9f87" />
          </svg>
          <svg
            className="tb-sv-vine tb-sv-vine-right"
            viewBox="0 0 16 16"
            width="36"
            height="36"
            aria-hidden="true"
            shapeRendering="crispEdges"
          >
            <rect x="10" y="9" width="4" height="3" fill="#2d6a3e" />
            <rect x="10" y="8" width="3" height="2" fill="#4fa653" />
            <rect x="6" y="4" width="5" height="4" fill="#2d6a3e" />
            <rect x="7" y="4" width="3" height="2" fill="#6cc45e" />
            <rect x="3" y="2" width="4" height="3" fill="#4fa653" />
            <rect x="4" y="2" width="2" height="1" fill="#9de070" />
            <rect x="8" y="8" width="2" height="2" fill="#ffd166" />
          </svg>

          {/* Hanging pixel bobber charm on the right corner */}
          <svg
            className="tb-sv-bobber-charm"
            viewBox="0 0 10 18"
            width="22"
            height="40"
            aria-hidden="true"
            shapeRendering="crispEdges"
          >
            <rect x="4" y="0" width="2" height="5" fill="#d9c6a3" />
            <rect x="3" y="5" width="4" height="2" fill="#26140b" />
            <rect x="2" y="7" width="6" height="4" fill="#d9453b" />
            <rect x="3" y="8" width="2" height="2" fill="#ff7a70" />
            <rect x="2" y="11" width="6" height="4" fill="#fdf3d7" />
            <rect x="3" y="15" width="4" height="2" fill="#26140b" />
          </svg>

          {/* Corner iron bolts */}
          <span className="tb-sv-bolt tb-sv-bolt-tl" aria-hidden="true" />
          <span className="tb-sv-bolt tb-sv-bolt-tr" aria-hidden="true" />
          <span className="tb-sv-bolt tb-sv-bolt-bl" aria-hidden="true" />
          <span className="tb-sv-bolt tb-sv-bolt-br" aria-hidden="true" />

          {/* Pixel fish emblem crest */}
          <div className="tb-sv-crest" aria-hidden="true">
            <svg viewBox="0 0 22 10" width="46" height="21" shapeRendering="crispEdges">
              <rect x="1" y="2" width="2" height="6" fill="#ffcf6b" />
              <rect x="3" y="3" width="2" height="4" fill="#e69a37" />
              <rect x="5" y="2" width="11" height="6" fill="#52b6c2" />
              <rect x="7" y="1" width="7" height="8" fill="#6ad1db" />
              <rect x="8" y="2" width="5" height="2" fill="#a8f0f5" />
              <rect x="16" y="3" width="3" height="4" fill="#52b6c2" />
              <rect x="19" y="4" width="2" height="2" fill="#3a8a99" />
              <rect x="14" y="3" width="2" height="2" fill="#182230" />
              <rect x="14" y="3" width="1" height="1" fill="#fff7dc" />
            </svg>
          </div>

          <h1 className="tb-sv-title">TIDEBOUND</h1>

          <div className="tb-sv-ribbon">
            <span className="tb-sv-ribbon-star" aria-hidden="true">
              ✦
            </span>
            <span>LITTLE FISHING DAYS</span>
            <span className="tb-sv-ribbon-star" aria-hidden="true">
              ✦
            </span>
          </div>

          {signBurst > 0 && (
            <div className="tb-sv-sparkles" aria-hidden="true">
              {SPARKLES.map((sp) => (
                <span
                  key={`${signBurst}-${sp.id}`}
                  className="tb-sv-sparkle"
                  style={{ left: sp.left, top: sp.top, animationDelay: sp.delay }}
                >
                  ✦
                </span>
              ))}
            </div>
          )}
        </button>
      </div>

      {/* Stardew-style bottom horizontal row of wooden-framed parchment menu tiles */}
      <nav className="tb-sv-menu" aria-label="Main menu">
        <button
          type="button"
          className="tb-sv-tile tb-sv-tile-primary"
          style={{ animationDelay: "0.18s" }}
          onClick={onPlay}
          disabled={!loaded}
        >
          <span className="tb-sv-tile-inner">
            <span className="tb-sv-tile-icon">
              <Play size={26} fill="currentColor" strokeWidth={2.2} />
            </span>
            <span className="tb-sv-tile-label">{hasSave ? "Continue" : "Set Sail"}</span>
            <span className="tb-sv-tile-sub">
              {hasSave ? `Lv ${level} · ${coins}¢` : "Start Fishing"}
            </span>
          </span>
        </button>

        {hasSave && (
          <button
            type="button"
            className="tb-sv-tile"
            style={{ animationDelay: "0.26s" }}
            onClick={onNewGame}
            disabled={!loaded}
          >
            <span className="tb-sv-tile-inner">
              <span className="tb-sv-tile-icon">
                <Compass size={26} strokeWidth={2.2} />
              </span>
              <span className="tb-sv-tile-label">New</span>
              <span className="tb-sv-tile-sub">Fresh Lake</span>
            </span>
          </button>
        )}

        <button
          type="button"
          className="tb-sv-tile"
          style={{ animationDelay: hasSave ? "0.34s" : "0.26s" }}
          onClick={onOpenJournal}
          disabled={!loaded}
        >
          <span className="tb-sv-tile-inner">
            <span className="tb-sv-tile-icon">
              <BookOpen size={26} strokeWidth={2.2} />
            </span>
            <span className="tb-sv-tile-label">Journal</span>
            <span className="tb-sv-tile-sub">
              {discoveredCount}/{totalSpecies} Fish
            </span>
          </span>
        </button>

        <button
          type="button"
          className="tb-sv-tile"
          style={{ animationDelay: hasSave ? "0.42s" : "0.34s" }}
          onClick={onOpenSettings}
          disabled={!loaded}
        >
          <span className="tb-sv-tile-inner">
            <span className="tb-sv-tile-icon">
              <Settings size={26} strokeWidth={2.2} />
            </span>
            <span className="tb-sv-tile-label">Settings</span>
            <span className="tb-sv-tile-sub">{daySpeed}x Cycle</span>
          </span>
        </button>
      </nav>

      {/* Cozy bottom-right time-of-day badge (click to tweak cycle speed) */}
      <button
        type="button"
        className="tb-sv-clock-badge"
        onClick={onOpenSettings}
        title="Click to adjust Day Cycle Speed & Audio Settings"
      >
        <span>{isNight ? "☾" : "☀"}</span>
        <span>{dayPeriod}</span>
        <span className="tb-sv-clock-sep">·</span>
        <span>{daySpeed}x</span>
      </button>
    </div>
  );
}
