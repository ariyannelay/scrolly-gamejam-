import React, { useEffect, useMemo, useRef, useState } from "react";
import carImg from "./assets/car.png";
import roadImg from "./assets/road.png";

type GameStatus = "IDLE" | "PLAYING" | "GAMEOVER";
type ObType = "OBSTACLE" | "COIN";

type Ob = {
  id: string;
  lane: 0 | 1 | 2;
  y: number; // 0..1 (top->bottom)
  type: ObType;
};

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}
function pick<T>(arr: T[]) {
  return arr[Math.floor(Math.random() * arr.length)];
}
function uid() {
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

export default function Index() {
  const isMobile = useMemo(() => {
    if (typeof navigator === "undefined") return true;
    return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  }, []);

  const [status, setStatus] = useState<GameStatus>("IDLE");
  const [lane, setLane] = useState<0 | 1 | 2>(1);
  const [obs, setObs] = useState<Ob[]>([]);
  const [score, setScore] = useState(0);
  const [coins, setCoins] = useState(0);
  const [best, setBest] = useState<number>(() => {
    const v = localStorage.getItem("runner_best");
    return v ? Number(v) || 0 : 0;
  });

  const [flash, setFlash] = useState<"NONE" | "GOOD" | "BAD">("NONE");
  const [shake, setShake] = useState(false);
  const [pop, setPop] = useState<string | null>(null);

  const rafRef = useRef<number | null>(null);
  const lastT = useRef<number>(0);
  const speedRef = useRef<number>(0.55);
  const spawnRef = useRef<number>(0);
  const aliveRef = useRef<boolean>(false);
  const laneRef = useRef<0 | 1 | 2>(1);
  const roadOffsetRef = useRef<number>(0); // 0..1 (loops)
  const obsRef = useRef<Ob[]>([]);
  const scoreRef = useRef<number>(0);

  const touchStartRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const theme = {
    panel: "rgba(11,16,32,0.92)",
    text: "#e5e7eb",
    dim: "#94a3b8",
    cyan: "#22d3ee",
    pink: "#f472b6",
    blue: "#60a5fa",
    good: "#22c55e",
    bad: "#ef4444",
    roadBorder: "rgba(148,163,184,0.18)",
  };

  function fx(kind: "GOOD" | "BAD", msg?: string) {
    if (kind === "GOOD") {
      if (msg) setPop(msg);
      window.setTimeout(() => {
        setPop(null);
      }, 170);
      return;
    }

    setFlash(kind);
    setShake(true);
    if (msg) setPop(msg);
    window.setTimeout(() => {
      setFlash("NONE");
      setShake(false);
      setPop(null);
    }, 260);
  }

  function startGame() {
    setStatus("PLAYING");
    setLane(1);
    laneRef.current = 1;
    obsRef.current = [];
    setObs([]);
    scoreRef.current = 0;
    setScore(0);
    setCoins(0);
    setFlash("NONE");
    setShake(false);
    setPop(null);

    speedRef.current = 0.62;
    spawnRef.current = 0;
    roadOffsetRef.current = 0;
    aliveRef.current = true;
    lastT.current = performance.now();

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(loop);
  }

  function endGame(reason = "CRASH 💥") {
    aliveRef.current = false;
    setStatus("GAMEOVER");
    fx("BAD", reason);

    const finalScore = scoreRef.current;

    setBest((b) => {
      const nb = Math.max(b, finalScore);
      localStorage.setItem("runner_best", String(nb));
      return nb;
    });

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
  }

  function moveLane(delta: -1 | 1) {
    const next = clamp(laneRef.current + delta, 0, 2) as 0 | 1 | 2;
    laneRef.current = next;
    setLane(next);
  }

  function spawnObstacle() {
    const type: ObType = Math.random() < 0.7 ? "OBSTACLE" : "COIN";
    const l = pick([0, 1, 2]) as 0 | 1 | 2;
    const o: Ob = { id: uid(), lane: l, y: -0.15, type };
    obsRef.current = [...obsRef.current, o];
    setObs(obsRef.current);
  }

  function loop(t: number) {
    const dt = Math.min(0.033, (t - lastT.current) / 1000);
    lastT.current = t;

    if (!aliveRef.current) return;

    speedRef.current = Math.min(1.75, speedRef.current + dt * 0.03);

    // ✅ Keep road motion perfectly stable (no CSS animation resets)
    roadOffsetRef.current = (roadOffsetRef.current + speedRef.current * dt) % 1;

    spawnRef.current += dt;
    const spawnInterval = clamp(0.95 - (speedRef.current - 0.62) * 0.25, 0.35, 0.95);
    if (spawnRef.current >= spawnInterval) {
      spawnRef.current = 0;
      spawnObstacle();
      if (Math.random() < 0.18) spawnObstacle();
    }

    const playerY = 0.86;
    const hitZone = 0.06;
    let coinsCollected = 0;

    const moved: Ob[] = [];
    for (const o of obsRef.current) {
      const ny = o.y + speedRef.current * dt;
      if (ny >= 1.25) continue;
      moved.push({ ...o, y: ny });
    }

    const next: Ob[] = [];
    for (const o of moved) {
      const sameLane = o.lane === laneRef.current;
      const closeY = Math.abs(o.y - playerY) <= hitZone;

      if (sameLane && closeY) {
        if (o.type === "OBSTACLE") {
          window.setTimeout(() => endGame("HIT OBSTACLE 💥"), 0);
          next.push(o);
        } else {
          coinsCollected += 1;
        }
      } else {
        next.push(o);
      }
    }

    obsRef.current = next;
    setObs(next);

    const baseDelta = Math.floor(12 * dt + speedRef.current * 4 * dt);
    const totalDelta = baseDelta + coinsCollected * 25;
    if (totalDelta !== 0) {
      setScore((s) => {
        const ns = s + totalDelta;
        scoreRef.current = ns;
        return ns;
      });
    }

    if (coinsCollected > 0) {
      setCoins((c) => c + coinsCollected);
      fx("GOOD", coinsCollected === 1 ? "+COIN ✨" : `+${coinsCollected} COINS ✨`);
    }

    rafRef.current = requestAnimationFrame(loop);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((status === "IDLE" || status === "GAMEOVER") && (e.key === "Enter" || e.key === " ")) startGame();
      if (status !== "PLAYING") return;
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") moveLane(-1);
      if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") moveLane(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status]);

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY, t: performance.now() };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    if (!start) return;

    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = performance.now() - start.t;

    if (dt > 900) return;
    if (Math.hypot(dx, dy) < 18) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      if (status === "IDLE" || status === "GAMEOVER") startGame();
      else if (status === "PLAYING") moveLane(dx > 0 ? 1 : -1);
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const roadWidth = 360;
  const roadHeight = 540;

  const laneX = (l: 0 | 1 | 2) => {
    const laneW = roadWidth / 3;
    return l * laneW + laneW / 2;
  };

  const roadOffsetPx = roadOffsetRef.current * roadHeight;

  const bg =
    flash === "GOOD"
      ? "radial-gradient(circle at top, #0b2a2a 0%, #020617 60%)"
      : flash === "BAD"
      ? "radial-gradient(circle at top, #2a0b12 0%, #020617 60%)"
      : "radial-gradient(circle at top, #1e293b 0%, #020617 60%)";

  return (
    <div
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        paddingTop: "calc(16px + env(safe-area-inset-top))",
        paddingRight: "calc(16px + env(safe-area-inset-right))",
        paddingBottom: "calc(16px + env(safe-area-inset-bottom))",
        paddingLeft: "calc(16px + env(safe-area-inset-left))",
        color: theme.text,
        fontFamily:
          'ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, "Helvetica Neue", Arial, "Noto Sans", "Liberation Sans", sans-serif',
      }}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <style>{`
        @keyframes laneMove {
          from { transform: translateY(0); }
          to { transform: translateY(36px); }
        }
        @keyframes coinSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes hazardPulse {
          0% { transform: scale(1); }
          50% { transform: scale(1.06); }
          100% { transform: scale(1); }
        }
      `}</style>

      <div style={{ width: "min(480px, 100%)" }}>
        {/* HUD */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 10 }}>
          <div style={{ fontWeight: 950, letterSpacing: 1 }}>
            <span style={{ color: theme.cyan }}>SCROLLY</span> <span style={{ color: theme.pink }}>RUNNER</span>
          </div>
          <div style={{ display: "flex", gap: 12, color: theme.dim, fontWeight: 850 }}>
            <span>
              Score: <span style={{ color: theme.text }}>{score}</span>
            </span>
            <span>
              Best: <span style={{ color: theme.text }}>{best}</span>
            </span>
          </div>
        </div>

        <div
          style={{
            background: theme.panel,
            // backdrop-filter is costly and can cause intermittent jitter on some devices
            backdropFilter: status === "PLAYING" ? "none" : "blur(10px)",
            borderRadius: 22,
            padding: 14,
            border: "1px solid rgba(148,163,184,0.18)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.55)",
            transform: shake ? "translateX(-2px)" : "translateX(0)",
            transition: "transform 120ms ease",
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div style={{ position: "relative" }}>
            <div style={{ display: "flex", justifyContent: "space-between", color: theme.dim, fontWeight: 800, fontSize: 12 }}>
              <span>LEVEL {Math.max(1, Math.floor(score / 200) + 1)}</span>
              <span>Coins: {coins}</span>
            </div>

            <div style={{ marginTop: 10, width: "100%", display: "grid", placeItems: "center" }}>
              <div
                style={{
                  width: "min(100%, 380px)",
                  aspectRatio: `${roadWidth} / ${roadHeight}`,
                  borderRadius: 18,
                  position: "relative",
                  overflow: "hidden",
                  border: `1px solid ${theme.roadBorder}`,
                  background: "#0b1220",
                  contain: "layout paint",
                  transform: "translateZ(0)",
                }}
              >
                {/* ✅ ROAD layer 1 */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    backgroundImage: `url(${roadImg})`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    transform: `translate3d(0, ${roadOffsetPx}px, 0)`,
                    willChange: status === "PLAYING" ? "transform" : "auto",
                    backfaceVisibility: "hidden",
                    filter: "contrast(1.05) saturate(1.05)",
                  }}
                />
                {/* ✅ ROAD layer 2 */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    backgroundImage: `url(${roadImg})`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                    transform: `translate3d(0, ${roadOffsetPx - roadHeight}px, 0)`,
                    willChange: status === "PLAYING" ? "transform" : "auto",
                    backfaceVisibility: "hidden",
                    filter: "contrast(1.05) saturate(1.05)",
                  }}
                />

                {/* Subtle side shading for depth */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background:
                      "linear-gradient(to right, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.00) 14%, rgba(0,0,0,0.00) 86%, rgba(0,0,0,0.28) 100%)",
                    pointerEvents: "none",
                  }}
                />

                {/* Vignette */}
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background:
                      "linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.00) 18%, rgba(0,0,0,0.00) 82%, rgba(0,0,0,0.55) 100%)",
                    pointerEvents: "none",
                  }}
                />

                {/* Obstacles + Coins */}
                {obs.map((o) => {
                  const x = laneX(o.lane);
                  const yPx = o.y * roadHeight;

                  if (o.type === "OBSTACLE") {
                    return (
                      <div
                        key={o.id}
                        style={{
                          position: "absolute",
                          left: `calc(${(x / roadWidth) * 100}% - 18px)`,
                          top: `calc(${(yPx / roadHeight) * 100}% - 18px)`,
                          width: 36,
                          height: 36,
                          borderRadius: 12,
                          background: "linear-gradient(145deg, #ef4444, #7f1d1d)",
                          boxShadow: "0 0 28px rgba(239,68,68,0.6)",
                          border: "1px solid rgba(255,255,255,0.16)",
                          display: "grid",
                          placeItems: "center",
                          fontWeight: 950,
                          animation: "hazardPulse 0.8s ease-in-out infinite",
                        }}
                        title="Obstacle"
                      >
                        🚧
                      </div>
                    );
                  }

                  return (
                    <div
                      key={o.id}
                      style={{
                        position: "absolute",
                        left: `calc(${(x / roadWidth) * 100}% - 16px)`,
                        top: `calc(${(yPx / roadHeight) * 100}% - 16px)`,
                        width: 32,
                        height: 32,
                        borderRadius: 999,
                        background: "radial-gradient(circle at 30% 30%, #fde047, #f59e0b)",
                        boxShadow: "0 0 26px rgba(234,179,8,0.55)",
                        border: "1px solid rgba(255,255,255,0.18)",
                        display: "grid",
                        placeItems: "center",
                        fontWeight: 950,
                        animation: "coinSpin 0.9s linear infinite",
                      }}
                      title="Coin"
                    >
                      💰
                    </div>
                  );
                })}

                {/* Player */}
                <div
                  style={{
                    position: "absolute",
                    left: "50%",
                    top: `calc(${0.86 * 100}% - 26px)`,
                    width: 48,
                    height: 52,
                    pointerEvents: "none",
                    transform: `translate3d(${laneX(lane) - roadWidth / 2}px, 0, 0) translateX(-50%)`,
                    willChange: "transform",
                    transition: "transform 90ms cubic-bezier(0.2, 0.8, 0.2, 1)",
                    filter: "drop-shadow(0 10px 18px rgba(0,0,0,0.55))",
                  }}
                >
                  <img
                    src={carImg}
                    alt="Car"
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "contain",
                      display: "block",
                      background: "transparent",
                      borderRadius: 10,
                    }}
                  />
                </div>

                {/* Bottom hint */}
                <div
                  style={{
                    position: "absolute",
                    left: 10,
                    right: 10,
                    bottom: 10,
                    padding: "8px 10px",
                    borderRadius: 14,
                    background: "rgba(0,0,0,0.28)",
                    border: "1px solid rgba(148,163,184,0.18)",
                    color: theme.dim,
                    fontSize: 12,
                    fontWeight: 850,
                    display: "flex",
                    justifyContent: "space-between",
                  }}
                >
                  <span>{isMobile ? "Swipe ← / → to change lane" : "Arrow keys (←/→) to change lane"}</span>
                  <span>{status === "PLAYING" ? "RUN!" : "READY"}</span>
                </div>

                {pop && (
                  <div style={{ position: "absolute", left: 0, right: 0, top: 16, display: "grid", placeItems: "center", pointerEvents: "none" }}>
                    <div
                      style={{
                        padding: "10px 14px",
                        borderRadius: 999,
                        background: "rgba(0,0,0,0.42)",
                        border: "1px solid rgba(148,163,184,0.24)",
                        color: flash === "BAD" ? theme.bad : theme.good,
                        fontWeight: 950,
                        letterSpacing: 0.6,
                      }}
                    >
                      {pop}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Buttons */}
            <div style={{ marginTop: 12 }}>
              {status !== "PLAYING" ? (
                <button
                  onClick={startGame}
                  style={{
                    width: "100%",
                    padding: "14px 14px",
                    borderRadius: 16,
                    border: "1px solid rgba(148,163,184,0.18)",
                    background: status === "GAMEOVER" ? theme.bad : theme.blue,
                    color: "white",
                    fontSize: 16,
                    fontWeight: 950,
                    cursor: "pointer",
                  }}
                >
                  {status === "IDLE" ? "START" : "RESTART"}
                </button>
              ) : (
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    onClick={() => moveLane(-1)}
                    style={{
                      flex: 1,
                      padding: 14,
                      borderRadius: 16,
                      border: "1px solid rgba(148,163,184,0.18)",
                      background: "rgba(148,163,184,0.10)",
                      color: theme.text,
                      fontWeight: 950,
                      cursor: "pointer",
                    }}
                  >
                    ◀ LEFT
                  </button>
                  <button
                    onClick={() => moveLane(1)}
                    style={{
                      flex: 1,
                      padding: 14,
                      borderRadius: 16,
                      border: "1px solid rgba(148,163,184,0.18)",
                      background: "rgba(148,163,184,0.10)",
                      color: theme.text,
                      fontWeight: 950,
                      cursor: "pointer",
                    }}
                  >
                    RIGHT ▶
                  </button>
                </div>
              )}
            </div>

            <div style={{ marginTop: 10, textAlign: "center", color: theme.dim, fontSize: 12, fontWeight: 800 }}>
              {status === "GAMEOVER" ? "Game Over! Try to beat your best score." : "Tip: Smooth dodges look best in trailer 🔥"}
            </div>
          </div>
        </div>

        <div style={{ marginTop: 10, textAlign: "center", color: theme.dim, fontSize: 12, fontWeight: 800 }}>
          {status === "PLAYING" ? "Avoid 🚧 • Collect 💰" : "Press Enter to start (desktop) • Swipe to play (mobile)"}
        </div>
      </div>
    </div>
  );
}
