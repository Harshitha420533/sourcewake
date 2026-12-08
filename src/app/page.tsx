"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../lib/supabase/client";

const SourceWakeMap = dynamic(
  () => import("../components/SourceWakeMap"),
  {
    ssr: false,
  }
);

type Vessel = {
  rank: number;
  name: string;
  score: number;
  origin: boolean;
  drift: boolean;
  time: boolean;
  ais: boolean;
};

const vessels: Vessel[] = [
  {
    rank: 1,
    name: "MT ALTAIR",
    score: 91,
    origin: true,
    drift: true,
    time: true,
    ais: true,
  },
  {
    rank: 2,
    name: "CS SALVOR",
    score: 74,
    origin: true,
    drift: true,
    time: false,
    ais: false,
  },
  {
    rank: 3,
    name: "MV OCEANIC",
    score: 58,
    origin: true,
    drift: false,
    time: false,
    ais: false,
  },
];

function Evidence({
  label,
  active,
}: {
  label: string;
  active: boolean;
}) {
  return (
    <div className={`evidence-item ${active ? "positive" : "negative"}`}>
      <span className="evidence-icon">
        {active ? "✓" : "×"}
      </span>

      <span>{label}</span>
    </div>
  );
}

function LayerToggle({
  label,
  enabled,
  orange = false,
  onClick,
}: {
  label: string;
  enabled: boolean;
  orange?: boolean;
  onClick: () => void;
}) {
  return (
    <button className="layer-row" onClick={onClick}>
      <span>{label}</span>

      <span
        className={`toggle ${enabled ? "enabled" : ""} ${
          orange ? "orange" : ""
        }`}
      >
        <span />
      </span>
    </button>
  );
}

export default function Home() {
  const router = useRouter();

  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("");

  useEffect(() => {
    const checkUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace("/auth");
        return;
      }

      setUserEmail(user.email ?? "");

      const name = user.user_metadata?.full_name;

      if (name) {
        setUserName(name);
      }
    };

    checkUser();
  }, [router]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.replace("/auth");
    router.refresh();
  };

 const [activeLayer, setActiveLayer] = useState({
  satellite: false,
  currents: false,
  wind: false,
  ais: false,
  origin: false,
  simulation: false,
});

const [analysisStarted, setAnalysisStarted] = useState(false);

  const [selectedVessel, setSelectedVessel] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(58);

  useEffect(() => {
    if (!playing) return;

    const interval = setInterval(() => {
      setTime((previous) => {
        if (previous >= 100) {
          setPlaying(false);
          return 100;
        }

        return previous + 1;
      });
    }, 100);

    return () => clearInterval(interval);
  }, [playing]);

  const toggleLayer = (
    layer: keyof typeof activeLayer
  ) => {
    setActiveLayer((previous) => ({
      ...previous,
      [layer]: !previous[layer],
    }));
  };

  return (
    <main className="app">

      {/* ================= TOP BAR ================= */}

      <header className="topbar">

        <div className="brand">

          <div className="brand-logo">
            <span>≈</span>
            <span>≈</span>
            <span>≈</span>
          </div>

          <div>
            <div className="brand-name">
              SOURCEWAKE
            </div>

            <div className="brand-tagline">
              Every spill leaves a wake.
            </div>
          </div>

        </div>

        <div className="top-actions">

          <div className="notification">
            <span className="notification-dot"></span>
            ♧
          </div>

          <div className="profile">

            <div className="profile-avatar">
              {userName
                ? userName.charAt(0).toUpperCase()
                : "I"}
            </div>

            <div className="profile-info">
              <span>
                {userName || "Investigator"}
              </span>

              {userEmail && (
                <small>
                  {userEmail}
                </small>
              )}
            </div>

            <button
              className="logout-button"
              onClick={handleLogout}
            >
              Logout
            </button>

          </div>

        </div>

      </header>


      {/* ================= LEFT NAVIGATION ================= */}

      <aside className="navigation">

        <button className="nav-button active">
          <span>▦</span>
        </button>

        <button className="nav-button">
          <span>△</span>
        </button>

        <button className="nav-button">
          <span>☷</span>
        </button>

        <button className="nav-button">
          <span>⚙</span>
        </button>

        <div className="nav-bottom">

          <button className="nav-button">
            <span>?</span>
          </button>

          <button
            className="nav-button"
            onClick={handleLogout}
            title="Logout"
          >
            <span>↪</span>
          </button>

        </div>

      </aside>


      {/* ================= MAIN MAP ================= */}

      <section className="map-section">
{!analysisStarted && (
  <button
    className="run-analysis-button"
    onClick={() => {
      setAnalysisStarted(true);

      setActiveLayer((previous) => ({
        ...previous,
        satellite: true,
      }));
    }}
  >
    <span className="run-analysis-dot" />
    RUN SAR ANALYSIS
  </button>
)}
        <SourceWakeMap
  activeLayer={activeLayer}
  analysisStarted={analysisStarted}
/>

        {/* ================= CASE PANEL ================= */}

        <div className="case-panel">

          <div className="case-header">

            <div>

              <div className="case-label">
                INVESTIGATION
              </div>

              <div className="case-number">
                CASE #SW-2026-0012
              </div>

            </div>

            <div className="source-select">
              ALL SOURCES <span>⌄</span>
            </div>

          </div>


          <div className="candidate-title">
            TOP VESSEL CANDIDATES
          </div>


          {vessels.map((vessel, index) => (

            <button
              key={vessel.name}
              className={`candidate ${
                selectedVessel === index
                  ? "selected"
                  : ""
              }`}
              onClick={() =>
                setSelectedVessel(index)
              }
            >

              <div className="candidate-top">

                <div className="rank">
                  {vessel.rank}
                  <sup>
                    {vessel.rank === 1
                      ? "st"
                      : vessel.rank === 2
                      ? "nd"
                      : "rd"}
                  </sup>
                </div>

                <div className="vessel-name">

                  <span className="ship-icon">
                    ▰
                  </span>

                  {vessel.name}

                </div>

                <div className="score">

                  {vessel.score}

                  <small>
                    /100
                  </small>

                </div>

              </div>


              <div className="priority">

                {vessel.rank === 1
                  ? "HIGH PRIORITY"
                  : vessel.rank === 2
                  ? "REVIEW"
                  : "LOWER PRIORITY"}

              </div>


              <div className="evidence-title">
                EVIDENCE CHAIN
              </div>


              <div className="evidence-grid">

                <Evidence
                  label="Origin proximity"
                  active={vessel.origin}
                />

                <Evidence
                  label="Time match"
                  active={vessel.time}
                />

                <Evidence
                  label="Drift consistency"
                  active={vessel.drift}
                />

                <Evidence
                  label="AIS anomaly"
                  active={vessel.ais}
                />

              </div>

            </button>

          ))}

        </div>


        {/* ================= LAYER CONTROL ================= */}

        <div className="layer-panel">

          <LayerToggle
            label="Satellite"
            enabled={activeLayer.satellite}
            onClick={() =>
              toggleLayer("satellite")
            }
          />

          <LayerToggle
            label="Currents"
            enabled={activeLayer.currents}
            onClick={() =>
              toggleLayer("currents")
            }
          />

          <LayerToggle
            label="Wind"
            enabled={activeLayer.wind}
            onClick={() =>
              toggleLayer("wind")
            }
          />

          <LayerToggle
            label="AIS Tracks"
            enabled={activeLayer.ais}
            onClick={() =>
              toggleLayer("ais")
            }
          />

          <LayerToggle
            label="Origin Zone"
            enabled={activeLayer.origin}
            orange
            onClick={() =>
              toggleLayer("origin")
            }
          />

          <LayerToggle
            label="Simulated Spill"
            enabled={activeLayer.simulation}
            onClick={() =>
              toggleLayer("simulation")
            }
          />

        </div>
        {/* ================= ORIGIN LABEL ================= */}

        <div className="origin-label">

          <div className="origin-dot"></div>

          <div>

            <strong>
              POSSIBLE ORIGIN
            </strong>

            <span>
              Confidence zone
            </span>

          </div>

        </div>


        {/* ================= PLAY INCIDENT ================= */}

        <button
          className={`play-button ${
            playing ? "playing" : ""
          }`}
          onClick={() => {

            if (time >= 100) {
              setTime(0);
            }

            setPlaying(
              (previous) => !previous
            );

          }}
        >

          <span>
            {playing ? "Ⅱ" : "▶"}
          </span>

          {playing
            ? "PAUSE INCIDENT"
            : "PLAY INCIDENT"}

        </button>


        {/* ================= MAP COORDINATES ================= */}

        <div className="coordinates">

          <div>
            12°15′ N
          </div>

          <div>
            80°15′ E
          </div>

        </div>


        {/* ================= LIVE DATA ================= */}

        <div className="map-status">

          <span className="live-dot"></span>

          LIVE DATA

        </div>


        {/* ================= TIMELINE ================= */}

        <div className="timeline">

          <div className="timeline-title left">
            TIMELINE
          </div>

          <div className="timeline-line">

            <div
              className="timeline-progress"
              style={{
                width: `${time}%`,
              }}
            ></div>

            <div
              className="timeline-point point-one"
              style={{
                left: "28%",
              }}
            ></div>

            <div
              className="timeline-point point-two"
              style={{
                left: "52%",
              }}
            ></div>

            <div
              className="timeline-point point-three"
              style={{
                left: "80%",
              }}
            ></div>

          </div>

          <div className="timeline-labels">

            <span>
              Possible release
            </span>

            <span>
              Origin reconstructed
            </span>

            <span>
              Satellite detection
            </span>

          </div>

          <div className="timeline-title right">
            INCIDENT
          </div>

        </div>

      </section>


      {/* ================================================= */}
      {/* ================= GLOBAL CSS ==================== */}
      {/* ================================================= */}

      <style>{`

        * {
          box-sizing: border-box;
        }

        html,
        body {
          margin: 0;
          padding: 0;

          width: 100%;
          height: 100%;

          overflow: hidden;

          background: #06111a;

          color: #dcecf3;

          font-family:
            Inter,
            ui-sans-serif,
            system-ui,
            -apple-system,
            BlinkMacSystemFont,
            "Segoe UI",
            sans-serif;
        }

        button {
          font-family: inherit;
        }


        /* ================= APP ================= */

        .app {
          width: 100vw;
          height: 100vh;

          overflow: hidden;

          background: #06111a;
        }


        /* ================= TOP BAR ================= */

        .topbar {
          position: fixed;

          z-index: 1000;

          top: 0;
          left: 0;
          right: 0;

          height: 72px;

          display: flex;

          align-items: center;

          justify-content: space-between;

          padding:
            0 28px 0 20px;

          background:
            linear-gradient(
              180deg,
              rgba(5, 17, 27, 0.98),
              rgba(5, 17, 27, 0.92)
            );

          border-bottom:
            1px solid
            rgba(55, 213, 235, 0.14);
        }


        /* ================= BRAND ================= */

        .brand {
          display: flex;

          align-items: center;

          gap: 13px;
        }

        .brand-logo {
          width: 31px;
          height: 31px;

          display: flex;

          flex-direction: column;

          justify-content: center;

          color: #39d9ed;

          font-size: 20px;

          line-height: 7px;

          transform:
            rotate(-5deg);
        }

        .brand-name {
          font-size: 19px;

          font-weight: 650;

          letter-spacing: 2.4px;

          color: #dcecf3;
        }

        .brand-tagline {
          margin-top: 2px;

          color: #718b98;

          font-size: 10px;

          letter-spacing: 0.5px;
        }


        /* ================= TOP ACTIONS ================= */

        .top-actions {
          display: flex;

          align-items: center;

          gap: 28px;
        }

        .notification {
          position: relative;

          color: #9aabb3;

          font-size: 20px;
        }

        .notification-dot {
          position: absolute;

          width: 6px;
          height: 6px;

          top: -2px;
          right: -1px;

          border-radius: 50%;

          background: #ff694b;

          box-shadow:
            0 0 12px #ff694b;
        }

        .profile {
          display: flex;

          align-items: center;

          gap: 9px;

          color: #9aaab2;

          font-size: 11px;
        }

        .profile-avatar {
          width: 26px;
          height: 26px;

          display: grid;

          place-items: center;

          border-radius: 50%;

          border:
            1px solid
            rgba(65, 220, 238, 0.4);

          color: #55e4f1;

          font-size: 11px;
        }

        .profile-info {
          display: flex;

          flex-direction: column;

          gap: 2px;

          min-width: 90px;
        }

        .profile-info span {
          color: #b5c9d0;

          font-size: 11px;
        }

        .profile-info small {
          max-width: 150px;

          overflow: hidden;

          text-overflow: ellipsis;

          white-space: nowrap;

          color: #637f89;

          font-size: 8px;
        }

        .logout-button {
          padding:
            6px 10px;

          border:
            1px solid
            rgba(255, 104, 73, 0.35);

          border-radius: 5px;

          background:
            rgba(255, 104, 73, 0.06);

          color: #b47b70;

          font-size: 8px;

          letter-spacing: 0.7px;

          cursor: pointer;

          transition:
            background 0.2s ease,
            color 0.2s ease,
            border 0.2s ease;
        }

        .logout-button:hover {
          background:
            rgba(255, 104, 73, 0.15);

          color: #ff927d;

          border-color:
            rgba(255, 104, 73, 0.65);
        }


        /* ================= LEFT NAVIGATION ================= */

        .navigation {
          position: fixed;

          z-index: 1100;

          top: 72px;
          bottom: 0;
          left: 0;

          width: 54px;

          display: flex;

          flex-direction: column;

          align-items: center;

          padding-top: 12px;

          background:
            rgba(5, 16, 25, 0.96);

          border-right:
            1px solid
            rgba(50, 204, 228, 0.13);
        }

        .nav-button {
          position: relative;

          width: 54px;
          height: 56px;

          border: 0;

          background: transparent;

          color: #6e8792;

          font-size: 19px;

          cursor: pointer;

          transition:
            color 0.2s ease,
            background 0.2s ease;
        }

        .nav-button:hover {
          color: #42ddeb;

          background:
            rgba(40, 191, 213, 0.06);
        }

        .nav-button.active {
          color: #44e1f0;

          background:
            linear-gradient(
              90deg,
              rgba(36, 207, 230, 0.13),
              transparent
            );
        }

        .nav-button.active::before {
          content: "";

          position: absolute;

          left: 0;
          top: 0;
          bottom: 0;

          width: 3px;

          background: #40dcec;

          box-shadow:
            0 0 15px #40dcec;
        }

        .nav-bottom {
          margin-top: auto;

          padding-bottom: 10px;
        }


        /* ================= MAP ================= */

        .map-section {
          position: absolute;

          top: 72px;
          left: 54px;
          right: 0;
          bottom: 0;

          overflow: hidden;
        }

        .map {
          position: absolute;

          inset: 0;

          width: 100%;
          height: 100%;

          background: #071922;
        }

        .leaflet-container {
          background: #071922;

          font-family: inherit;
        }

        .leaflet-control-attribution {
          background:
            rgba(3, 15, 22, 0.65) !important;

          color: #718792 !important;

          font-size: 9px !important;
        }

        .leaflet-control-attribution a {
          color: #8ba8b3 !important;
        }

        .leaflet-popup-content-wrapper,
        .leaflet-popup-tip {
          background: #091923;

          color: #d9edf3;

          border:
            1px solid
            rgba(65, 215, 235, 0.3);
        }


        /* ================= CASE PANEL ================= */

        .case-panel {
          position: absolute;

          z-index: 500;

          left: 26px;
          top: 25px;

          width: 335px;

          max-height:
            calc(100% - 105px);

          padding:
            20px 14px 16px;

          overflow-y: auto;

          border:
            1px solid
            rgba(67, 211, 231, 0.4);

          border-radius: 10px;

          background:
            linear-gradient(
              145deg,
              rgba(8, 25, 36, 0.95),
              rgba(5, 16, 25, 0.92)
            );

          backdrop-filter:
            blur(18px);

          box-shadow:
            0 20px 50px
            rgba(0, 0, 0, 0.45),

            inset 0 1px 0
            rgba(255, 255, 255, 0.025);
        }

        .case-panel::-webkit-scrollbar {
          width: 3px;
        }

        .case-panel::-webkit-scrollbar-thumb {
          background: #1b5563;
        }

        .case-header {
          display: flex;

          align-items: flex-start;

          justify-content: space-between;

          padding:
            0 5px 17px;
        }

        .case-label {
          font-size: 10px;

          letter-spacing: 1.5px;

          color: #71909b;
        }

        .case-number {
          margin-top: 5px;

          color: #e2f0f4;

          font-size: 20px;

          letter-spacing: 0.3px;

          font-weight: 500;
        }

        .source-select {
          margin-top: 18px;

          color: #718d98;

          font-size: 9px;

          letter-spacing: 0.7px;
        }

        .source-select span {
          margin-left: 4px;
        }

        .candidate-title {
          padding:
            0 6px 9px;

          color: #66818c;

          font-size: 10px;

          letter-spacing: 1.2px;
        }


        /* ================= CANDIDATES ================= */

        .candidate {
          width: 100%;

          margin-bottom: 10px;

          padding:
            14px 12px 13px;

          border:
            1px solid
            rgba(84, 132, 145, 0.28);

          border-radius: 9px;

          background:
            linear-gradient(
              145deg,
              rgba(18, 39, 51, 0.92),
              rgba(8, 23, 32, 0.94)
            );

          color: #dcecf3;

          text-align: left;

          cursor: pointer;

          transition:
            transform 0.2s ease,
            border 0.2s ease,
            box-shadow 0.2s ease;
        }

        .candidate:hover {
          transform:
            translateY(-1px);

          border-color:
            rgba(56, 219, 239, 0.5);
        }

        .candidate.selected {
          border-color:
            rgba(64, 222, 239, 0.8);

          box-shadow:
            0 0 22px
            rgba(38, 207, 230, 0.12),

            inset 0 0 20px
            rgba(26, 194, 218, 0.04);
        }

        .candidate-top {
          display: grid;

          grid-template-columns:
            48px 1fr auto;

          align-items: center;

          gap: 7px;
        }

        .rank {
          color: #a9c0c9;

          font-size: 21px;

          font-weight: 500;
        }

        .rank sup {
          font-size: 9px;

          margin-left: 1px;
        }

        .vessel-name {
          color: #dbeaf0;

          font-size: 14px;

          font-weight: 600;

          white-space: nowrap;
        }

        .ship-icon {
          color: #76aab8;

          margin-right: 6px;

          font-size: 11px;
        }

        .score {
          color: #55e4ef;

          font-size: 23px;

          font-weight: 500;
        }

        .score small {
          color: #66818d;

          font-size: 9px;

          margin-left: 2px;
        }

        .priority {
          margin-top: 5px;

          margin-left: 55px;

          color: #68848e;

          font-size: 8px;

          letter-spacing: 1.1px;
        }

        .candidate:first-of-type
          .priority {
          color: #ff775a;
        }

        .evidence-title {
          margin-top: 13px;

          color: #65808b;

          font-size: 8px;

          letter-spacing: 1.1px;
        }

        .evidence-grid {
          display: grid;

          grid-template-columns:
            1fr 1fr;

          gap: 7px 9px;

          margin-top: 7px;
        }

        .evidence-item {
          display: flex;

          align-items: center;

          gap: 5px;

          color: #8299a2;

          font-size: 9px;
        }

        .evidence-icon {
          width: 14px;
          height: 14px;

          display: grid;

          place-items: center;

          border-radius: 3px;

          font-size: 10px;

          font-weight: 700;
        }

        .evidence-item.positive
          .evidence-icon {
          color: #081d16;

          background: #50d98b;
        }

        .evidence-item.negative
          .evidence-icon {
          color: #28100c;

          background: #e45c4f;
        }

        .evidence-item.positive {
          color: #9db7bf;
        }

        .evidence-item.negative {
          color: #738890;
        }
          /* ================= LAYER PANEL ================= */

        .layer-panel {
          position: absolute;

          z-index: 600;

          top: 25px;
          right: 25px;

          width: 190px;

          padding: 10px;

          border:
            1px solid
            rgba(67, 211, 231, 0.32);

          border-radius: 9px;

          background:
            rgba(5, 18, 27, 0.91);

          backdrop-filter:
            blur(16px);

          box-shadow:
            0 18px 40px
            rgba(0, 0, 0, 0.35);
        }

        .layer-row {
          width: 100%;

          display: flex;

          align-items: center;

          justify-content: space-between;

          padding: 8px 7px;

          border: 0;

          background: transparent;

          color: #8fa8b1;

          font-size: 10px;

          text-align: left;

          cursor: pointer;

          transition:
            color 0.2s ease,
            background 0.2s ease;
        }

        .layer-row:hover {
          color: #d8eef3;

          background:
            rgba(40, 190, 214, 0.07);
        }

        .toggle {
          position: relative;

          width: 29px;
          height: 15px;

          display: inline-block;

          border-radius: 20px;

          background: #253842;

          border:
            1px solid
            rgba(125, 161, 172, 0.2);

          transition:
            background 0.2s ease;
        }

        .toggle span {
          position: absolute;

          top: 2px;
          left: 2px;

          width: 9px;
          height: 9px;

          border-radius: 50%;

          background: #657b84;

          transition:
            left 0.2s ease,
            background 0.2s ease;
        }

        .toggle.enabled {
          background:
            rgba(35, 196, 220, 0.25);

          border-color:
            rgba(57, 218, 237, 0.45);
        }

        .toggle.enabled span {
          left: 16px;

          background: #3cdae9;

          box-shadow:
            0 0 8px
            rgba(60, 218, 233, 0.8);
        }

        .toggle.orange.enabled {
          background:
            rgba(255, 100, 65, 0.2);

          border-color:
            rgba(255, 109, 76, 0.5);
        }

        .toggle.orange.enabled span {
          background: #ff7050;

          box-shadow:
            0 0 8px
            rgba(255, 112, 80, 0.8);
        }


        /* ================= ORIGIN LABEL ================= */

        .origin-label {
          position: absolute;

          z-index: 500;

          left: 395px;
          top: 43%;

          display: flex;

          align-items: center;

          gap: 9px;

          padding:
            8px 11px;

          border:
            1px solid
            rgba(255, 104, 73, 0.32);

          border-radius: 6px;

          background:
            rgba(7, 20, 28, 0.83);

          backdrop-filter:
            blur(8px);

          pointer-events: none;
        }

        .origin-dot {
          width: 9px;
          height: 9px;

          border-radius: 50%;

          background: #ff6849;

          box-shadow:
            0 0 13px
            rgba(255, 104, 73, 0.8);
        }

        .origin-label strong {
          display: block;

          color: #ff846a;

          font-size: 9px;

          letter-spacing: 1px;
        }

        .origin-label span {
          display: block;

          margin-top: 2px;

          color: #8199a2;

          font-size: 8px;
        }


        /* ================= PLAY BUTTON ================= */

        .play-button {
          position: absolute;

          z-index: 700;

          left: 50%;

          bottom: 87px;

          transform:
            translateX(-50%);

          min-width: 180px;

          height: 40px;

          padding:
            0 18px;

          display: flex;

          align-items: center;

          justify-content: center;

          gap: 9px;

          border:
            1px solid
            rgba(63, 221, 238, 0.55);

          border-radius: 6px;

          background:
            rgba(5, 22, 31, 0.92);

          color: #bfe8ef;

          font-size: 10px;

          font-weight: 600;

          letter-spacing: 1px;

          cursor: pointer;

          box-shadow:
            0 8px 25px
            rgba(0, 0, 0, 0.35),

            0 0 20px
            rgba(39, 209, 230, 0.07);

          transition:
            background 0.2s ease,
            border 0.2s ease,
            transform 0.2s ease;
        }

        .play-button:hover {
          background:
            rgba(18, 51, 64, 0.95);

          border-color:
            rgba(66, 225, 240, 0.9);

          transform:
            translateX(-50%)
            translateY(-1px);
        }

        .play-button.playing {
          border-color:
            rgba(255, 108, 77, 0.7);

          color: #ffd1c6;
        }

        .play-button span {
          font-size: 13px;
        }


        /* ================= COORDINATES ================= */

        .coordinates {
          position: absolute;

          z-index: 500;

          right: 25px;

          bottom: 94px;

          padding:
            7px 10px;

          border:
            1px solid
            rgba(91, 137, 148, 0.3);

          border-radius: 5px;

          background:
            rgba(5, 18, 26, 0.78);

          color: #708993;

          font-size: 8px;

          line-height: 1.8;

          letter-spacing: 0.7px;

          text-align: right;
        }


        /* ================= MAP STATUS ================= */

        .map-status {
          position: absolute;

          z-index: 500;

          right: 25px;

          bottom: 62px;

          display: flex;

          align-items: center;

          gap: 6px;

          color: #71919b;

          font-size: 8px;

          letter-spacing: 1px;
        }

        .live-dot {
          width: 6px;
          height: 6px;

          border-radius: 50%;

          background: #48d6a0;

          box-shadow:
            0 0 9px
            rgba(72, 214, 160, 0.9);
        }


        /* ================= TIMELINE ================= */

        .timeline {
          position: absolute;

          z-index: 500;

          left: 380px;
          right: 25px;

          bottom: 22px;

          height: 35px;
        }

        .timeline-line {
          position: absolute;

          left: 82px;
          right: 70px;

          top: 8px;

          height: 2px;

          background:
            rgba(103, 133, 142, 0.3);
        }

        .timeline-progress {
          position: absolute;

          left: 0;
          top: 0;

          height: 2px;

          background:
            #35d4e8;

          box-shadow:
            0 0 9px
            rgba(53, 212, 232, 0.7);
        }

        .timeline-point {
          position: absolute;

          top: -3px;

          width: 8px;
          height: 8px;

          border-radius: 50%;

          background: #183642;

          border:
            1px solid
            #4d7380;

          transform:
            translateX(-50%);
        }

        .timeline-labels {
          position: absolute;

          left: 82px;
          right: 70px;

          top: 14px;

          display: flex;

          justify-content: space-between;

          color: #607b85;

          font-size: 7px;

          letter-spacing: 0.2px;
        }

        .timeline-title {
          position: absolute;

          top: 2px;

          color: #647e87;

          font-size: 8px;

          letter-spacing: 1.2px;
        }

        .timeline-title.left {
          left: 0;
        }

        .timeline-title.right {
          right: 0;
        }


        /* ================= VESSEL MARKERS ================= */

        .vessel-marker {
          background: transparent;

          border: 0;
        }

        .vessel-marker-inner {
          width: 26px;
          height: 26px;

          display: grid;

          place-items: center;

          border:
            1px solid
            rgba(58, 220, 239, 0.6);

          border-radius: 50%;

          background:
            rgba(4, 29, 39, 0.86);

          color: #44dceb;

          font-size: 11px;

          box-shadow:
            0 0 14px
            rgba(44, 213, 232, 0.32);
        }

        .vessel-marker-inner span {
          transform:
            rotate(0deg);
        }


        /* ================= ORIGIN MARKER ================= */

        .origin-marker {
          background: transparent;

          border: 0;
        }

        .origin-pulse {
          width: 44px;
          height: 44px;

          display: grid;

          place-items: center;

          border-radius: 50%;

          background:
            rgba(255, 93, 62, 0.08);

          border:
            1px solid
            rgba(255, 101, 70, 0.55);

          animation:
            originPulse 2s
            infinite ease-in-out;
        }

        .origin-core {
          width: 10px;
          height: 10px;

          border-radius: 50%;

          background: #ff694a;

          box-shadow:
            0 0 15px
            #ff694a;
        }

        @keyframes originPulse {

          0% {
            transform: scale(0.85);

            opacity: 0.7;
          }

          50% {
            transform: scale(1.08);

            opacity: 1;
          }

          100% {
            transform: scale(0.85);

            opacity: 0.7;
          }

        }


        /* ================= MAP OVERLAY EFFECT ================= */

        .map-section::after {
          content: "";

          position: absolute;

          z-index: 300;

          inset: 0;

          pointer-events: none;

          background:
            radial-gradient(
              circle at 54% 48%,
              transparent 0%,
              rgba(3, 13, 20, 0.05) 45%,
              rgba(2, 9, 14, 0.28) 100%
            );
        }
            /* ================= RESPONSIVE ================= */

        @media (max-width: 1100px) {

          .case-panel {
            width: 310px;
          }

          .origin-label {
            left: 350px;
          }

          .timeline {
            left: 350px;
          }

        }

        @media (max-width: 850px) {

          .case-panel {
            width: 290px;
          }

          .layer-panel {
            width: 160px;
          }

          .origin-label {
            display: none;
          }

          .timeline {
            left: 320px;
          }

          .profile-info {
            display: none;
          }

          .logout-button {
            padding: 5px 7px;
          }

        }
          .run-analysis-button {
  position: absolute;
  top: 82px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 1000;

  display: flex;
  align-items: center;
  gap: 9px;

  padding: 12px 20px;

  border: 1px solid rgba(56, 189, 248, 0.45);
  border-radius: 6px;

  background: rgba(5, 18, 25, 0.94);

  color: #7dd3fc;

  font-size: 10px;
  font-weight: 700;
  letter-spacing: 1.5px;

  cursor: pointer;

  box-shadow:
    0 0 20px rgba(56, 189, 248, 0.08),
    inset 0 0 15px rgba(56, 189, 248, 0.03);

  backdrop-filter: blur(8px);

  transition:
    background 0.2s ease,
    border 0.2s ease,
    color 0.2s ease,
    box-shadow 0.2s ease;
}

.run-analysis-button:hover {
  background: rgba(8, 30, 40, 0.97);
  border-color: rgba(56, 189, 248, 0.8);
  color: #bae6fd;

  box-shadow:
    0 0 25px rgba(56, 189, 248, 0.16),
    inset 0 0 18px rgba(56, 189, 248, 0.05);
}

.run-analysis-dot {
  width: 7px;
  height: 7px;

  border-radius: 50%;

  background: #22d3ee;

  box-shadow:
    0 0 8px rgba(34, 211, 238, 0.8);
}

      `}
      </style>

    </main>
  );
}