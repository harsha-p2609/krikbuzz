import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { RotateCcw, Sparkles, Pause } from 'lucide-react';
import type { BallEvent } from '../types/cricket';
import { getDeliveryAnimationSpec } from '../lib/ballAnimation';

const MOTION_PREF_KEY = 'krikbuzz.pref.reduced_motion';

interface FrameState {
  progress: number;
  ballX: number;
  ballY: number;
  altitude: number;
  trail: Array<{ x: number; y: number }>;
  bouncePuff: number;
  stumpHit: number;
  batSwing: number;
  ballSpin: number;
}

const RELEASE_X = 112;
const RELEASE_Y = 66;
const GROUND_Y = 122;
const CREASE_BAT_X = 410;
const STUMP_BAT_X = 434;

const SIX_PARTICLES = Array.from({ length: 18 }, (_, i) => ({
  angle: `${(i * 360) / 18}deg`,
  dist: `${95 + (i % 3) * 32}px`,
  delay: `${(i % 4) * 35}ms`,
  size: i % 2 === 0 ? 7 : 5,
  color: i % 3 === 0 ? '#F5F5F2' : '#FF7939',
}));

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

function computeFrame(progress: number, ball: BallEvent): FrameState {
  const spec = getDeliveryAnimationSpec(ball);
  const trail: Array<{ x: number; y: number }> = [];

  const getBallXY = (p: number): { x: number; y: number; alt: number } => {
    const clamped = clamp01(p);
    // Flight from release to bounce (0..0.28)
    if (clamped <= 0.28) {
      const f = clamped / 0.28;
      const x = RELEASE_X + (spec.bounceX - RELEASE_X) * f;
      const base = RELEASE_Y + (GROUND_Y - RELEASE_Y) * f;
      const arc = Math.sin(f * Math.PI) * 18;
      const y = base - arc;
      return { x, y, alt: Math.max(0, GROUND_Y - y) };
    }

    // Bounce to bat/wicket crease (0.28..0.41)
    if (clamped <= 0.41) {
      const f = (clamped - 0.28) / 0.13;
      const endX = spec.disturbsStumps ? STUMP_BAT_X : spec.isWide ? CREASE_BAT_X + 18 : CREASE_BAT_X;
      const x = spec.bounceX + (endX - spec.bounceX) * f;
      const wideDrift = spec.isWide ? Math.sin(f * Math.PI * 0.5) * 14 : 0;
      const bounceLift = spec.isWide ? 16 : 22;
      const y = GROUND_Y - Math.sin(f * Math.PI) * bounceLift + wideDrift * 0.4;
      return { x, y: Math.min(GROUND_Y + 4, y), alt: Math.max(0, GROUND_Y - y) };
    }

    // Ball reaches destination (0.41..0.68), then rests while result graphic shines.
    const f = clamp01((clamped - 0.41) / 0.27);
    if (spec.kind === 'wicket') {
      const x = STUMP_BAT_X + f * 22;
      const y = GROUND_Y - 14 - Math.sin(f * Math.PI) * 14;
      return { x, y, alt: Math.max(0, GROUND_Y - y) };
    }

    if (spec.kind === 'dot' || spec.kind === 'noball') {
      const eased = easeOutCubic(f);
      const x = CREASE_BAT_X + eased * 14;
      const y = GROUND_Y - Math.sin(f * Math.PI) * 7;
      return { x, y, alt: Math.max(0, GROUND_Y - y) };
    }

    if (spec.kind === 'wide') {
      const eased = easeOutCubic(f);
      const x = CREASE_BAT_X + 18 + eased * 58;
      const y = GROUND_Y - 6 + eased * 6;
      return { x, y, alt: Math.max(0, GROUND_Y - y) };
    }

    const eased = easeOutCubic(f);
    const x = CREASE_BAT_X + (spec.targetX - CREASE_BAT_X) * eased;
    let alt = 0;
    if (spec.kind === 'six') {
      alt = Math.sin(f * Math.PI) * spec.shotArcHeight + f * 26;
    } else if (spec.kind === 'four') {
      alt = Math.sin(f * Math.PI * 1.35) * spec.shotArcHeight * (1 - f * 0.65);
    } else {
      alt = Math.sin(f * Math.PI) * spec.shotArcHeight * (1 - f * 0.5);
    }
    alt = Math.max(0, alt);
    return { x, y: GROUND_Y - alt, alt };
  };

  const current = getBallXY(progress);

  for (let i = 1; i <= 14; i += 1) {
    const sampleP = progress - i * 0.012;
    if (sampleP >= 0 && progress <= 0.72) {
      const pt = getBallXY(sampleP);
      trail.push({ x: pt.x, y: pt.y });
    }
  }

  const bouncePuff =
    progress >= 0.27 && progress <= 0.44 ? 1 - (progress - 0.27) / 0.17 : 0;
  const stumpHit =
    spec.disturbsStumps && progress >= 0.4 ? clamp01((progress - 0.4) / 0.16) : 0;
  const batSwing =
    progress >= 0.35 && progress <= 0.55 ? Math.sin(((progress - 0.35) / 0.2) * Math.PI) : 0;

  return {
    progress,
    ballX: current.x,
    ballY: current.y,
    altitude: current.alt,
    trail,
    bouncePuff,
    stumpHit,
    batSwing,
    ballSpin: Math.min(progress, 0.72) * 1150,
  };
}

function readInitialReducedMotion(): boolean {
  try {
    const saved = window.localStorage.getItem(MOTION_PREF_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    // Ignore storage errors.
  }
  return (
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
}

interface LiveBallVisualizerProps {
  latestBall: BallEvent | null;
  liveBallEvent: BallEvent | null;
}

export function LiveBallVisualizer({ latestBall, liveBallEvent }: LiveBallVisualizerProps) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(readInitialReducedMotion);
  const [displayedBall, setDisplayedBall] = useState<BallEvent | null>(latestBall);
  const [progress, setProgress] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [resultCycleId, setResultCycleId] = useState(0);
  const [showOverlay, setShowOverlay] = useState(false);

  const lastAnimatedSeqRef = useRef<number>(latestBall?.seq ?? 0);
  const rafRef = useRef<number | null>(null);
  const overlayShownRef = useRef(false);

  const activeBall = displayedBall || latestBall;
  const spec = useMemo(
    () => (activeBall ? getDeliveryAnimationSpec(activeBall) : null),
    [activeBall],
  );

  const stopAnimation = () => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsPlaying(false);
  };

  const playBallAnimation = (ball: BallEvent) => {
    stopAnimation();
    setDisplayedBall(ball);
    overlayShownRef.current = false;

    if (reducedMotion) {
      setProgress(1);
      setResultCycleId((id) => id + 1);
      setShowOverlay(true);
      return;
    }

    const animSpec = getDeliveryAnimationSpec(ball);
    const triggerAt = animSpec.kind === 'wicket' ? 0.42 : animSpec.kind === 'dot' || animSpec.kind === 'wide' || animSpec.kind === 'noball' ? 0.48 : 0.56;
    const startTime = performance.now();
    setShowOverlay(false);
    setProgress(0);
    setIsPlaying(true);

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const next = Math.min(1, elapsed / animSpec.durationMs);
      setProgress(next);

      if (next >= triggerAt && !overlayShownRef.current) {
        overlayShownRef.current = true;
        setResultCycleId((id) => id + 1);
        setShowOverlay(true);
      }

      if (next < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        setIsPlaying(false);
        setShowOverlay(false);
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);
  };

  // Sync initial / replayed ball calmly without replaying historic balls.
  useEffect(() => {
    if (!latestBall) return;
    if (!displayedBall) {
      setDisplayedBall(latestBall);
      lastAnimatedSeqRef.current = latestBall.seq;
      setProgress(1);
      if (reducedMotion) setShowOverlay(true);
      return;
    }
    if (latestBall.seq < lastAnimatedSeqRef.current) {
      lastAnimatedSeqRef.current = latestBall.seq;
      setDisplayedBall(latestBall);
      setProgress(1);
      setShowOverlay(reducedMotion);
    } else if (!isPlaying && latestBall.seq > displayedBall.seq && !liveBallEvent) {
      setDisplayedBall(latestBall);
      lastAnimatedSeqRef.current = latestBall.seq;
      setProgress(1);
      if (reducedMotion) setShowOverlay(true);
    }
  }, [latestBall, displayedBall, isPlaying, liveBallEvent, reducedMotion]);

  // Animate strictly on fresh incoming live WebSocket ball events (never on replay).
  useEffect(() => {
    if (!liveBallEvent) return;
    if (liveBallEvent.seq <= lastAnimatedSeqRef.current) return;
    lastAnimatedSeqRef.current = liveBallEvent.seq;
    playBallAnimation(liveBallEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveBallEvent, reducedMotion]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  function toggleMotion() {
    setReducedMotion((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(MOTION_PREF_KEY, String(next));
      } catch {
        // Ignore storage errors.
      }
      if (next) {
        stopAnimation();
        setProgress(1);
        setShowOverlay(true);
      } else {
        setShowOverlay(false);
      }
      return next;
    });
  }

  if (!activeBall || !spec) return null;

  const frame = computeFrame(progress, activeBall);
  const shadowScale = Math.max(0.3, 1 - frame.altitude / 120);
  const shadowOpacity = Math.max(0.14, 0.56 - frame.altitude / 145);

  const trailPath =
    frame.trail.length > 1
      ? `M ${frame.ballX.toFixed(1)} ${frame.ballY.toFixed(1)} ` +
        frame.trail.map((p) => `L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ')
      : '';

  const headlineClass =
    spec.kind === 'six'
      ? 'text-[#FF7939] text-[clamp(3.1rem,8vw,6.1rem)]'
      : spec.kind === 'four'
        ? 'text-[#FF7939] text-[clamp(2.85rem,7.2vw,5.4rem)]'
        : spec.kind === 'wicket'
          ? 'text-[#EF4444] text-[clamp(2.7rem,7vw,5.25rem)]'
          : spec.kind === 'wide' || spec.kind === 'noball'
            ? 'text-[#FF7939] text-[clamp(2.1rem,5.4vw,4.1rem)]'
            : spec.kind === 'dot'
              ? 'text-[#D6D6D0] text-[clamp(2.1rem,5.2vw,4rem)]'
              : 'text-[#F5F5F2] text-[clamp(2.4rem,6vw,4.5rem)]';

  const resultAnimClass = reducedMotion
    ? ''
    : spec.kind === 'six'
      ? 'animate-result-six'
      : spec.kind === 'four'
        ? 'animate-result-four'
        : spec.kind === 'wicket'
          ? 'animate-result-wicket'
          : spec.kind === 'dot'
            ? 'animate-result-dot'
            : 'animate-result-run';

  const textShadow =
    spec.kind === 'six'
      ? '0 0 36px rgba(255,121,57,0.72), 0 0 12px rgba(255,121,57,0.5), 0 4px 18px rgba(0,0,0,0.85)'
      : spec.kind === 'four'
        ? '0 0 28px rgba(255,121,57,0.6), 0 4px 16px rgba(0,0,0,0.85)'
        : spec.kind === 'wicket'
          ? '0 0 30px rgba(239,68,68,0.68), 0 0 14px rgba(255,121,57,0.45), 0 4px 18px rgba(0,0,0,0.9)'
          : '0 4px 20px rgba(0,0,0,0.88)';

  return (
    <section
      aria-label="Live ball delivery animation"
      className="overflow-hidden rounded-lg border border-[#2C2C2C] bg-[#1C1C1C]"
    >
      {/* Compact Broadcast Strip Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2C2C2C] px-4 py-2 text-xs">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="truncate font-semibold text-[#F5F5F2]">
            {activeBall.bowler}{' '}
            <span className="font-normal text-[#929292]">to</span>{' '}
            {activeBall.batter}
          </span>
          <span className="hidden text-[#929292] tabular-nums sm:inline">
            {activeBall.over - 1}.{activeBall.ballInOver} · #{activeBall.seq}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => playBallAnimation(activeBall)}
            className="inline-flex items-center gap-1 rounded-md border border-[#2C2C2C] bg-[#242424] px-2.5 py-1 text-[11px] font-medium text-[#F5F5F2] transition-colors hover:border-[#FF7939] hover:text-[#FF7939] cursor-pointer"
            title="Replay the latest delivery and result animation"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>Replay</span>
          </button>
          <button
            type="button"
            onClick={toggleMotion}
            aria-pressed={reducedMotion}
            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
              reducedMotion
                ? 'border-[#593221] bg-[#281B15] text-[#FF7939]'
                : 'border-[#2C2C2C] bg-[#242424] text-[#929292] hover:text-[#F5F5F2]'
            }`}
            title={reducedMotion ? 'Enable delivery motion' : 'Reduce delivery motion'}
          >
            {reducedMotion ? (
              <Pause className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3 w-3" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{reducedMotion ? 'Motion off' : 'Motion on'}</span>
          </button>
        </div>
      </div>

      {/* 2D Broadcast Pitch & Cinematic Result Stage */}
      <div
        className={`relative overflow-hidden bg-[#141414] ${
          !reducedMotion && showOverlay && spec.kind === 'wicket' ? 'animate-stage-shake' : ''
        }`}
      >
        <svg
          viewBox="0 0 720 162"
          className="block h-[168px] w-full sm:h-[205px]"
          role="img"
          aria-label={`Ball delivery: ${spec.headline}`}
        >
          {/* Night stadium sky / backdrop */}
          <rect width="720" height="162" fill="#131313" />

          {/* Subtle warm floodlight glow */}
          <ellipse cx="360" cy="18" rx="340" ry="62" fill="rgba(255,121,57,0.045)" />

          {/* Distant stands silhouette beyond boundary */}
          <path
            d="M 622 120 L 638 56 L 720 46 L 720 128 L 622 128 Z"
            fill="#1D1D1D"
            stroke="#2C2C2C"
            strokeWidth="1"
          />
          <line x1="636" y1="78" x2="720" y2="70" stroke="#282828" strokeWidth="1" />
          <line x1="632" y1="98" x2="720" y2="91" stroke="#282828" strokeWidth="1" />
          <text
            x="676"
            y="38"
            textAnchor="middle"
            fill="#6E6E6E"
            fontSize="8.5"
            fontWeight="600"
            letterSpacing="1.2"
          >
            STANDS
          </text>

          {/* Outfield dark turf strip */}
          <rect x="0" y="120" width="720" height="42" fill="#19281D" />
          {[0, 90, 180, 270, 360, 450, 540].map((x) => (
            <rect key={x} x={x} y="120" width="45" height="42" fill="rgba(255,255,255,0.025)" />
          ))}

          {/* Compacted 22-yard clay pitch */}
          <rect x="92" y="118" width="358" height="13" rx="2" fill="#8C7B5C" />
          <rect x="92" y="118" width="358" height="3" fill="rgba(255,255,255,0.12)" />

          {/* Crease markings */}
          <line x1="104" y1="116" x2="104" y2="133" stroke="#F5F5F2" strokeWidth="1.4" />
          <line x1="130" y1="116" x2="130" y2="133" stroke="#F5F5F2" strokeWidth="1.2" strokeOpacity="0.7" />
          <line x1="412" y1="116" x2="412" y2="133" stroke="#F5F5F2" strokeWidth="1.2" strokeOpacity="0.7" />
          <line x1="434" y1="116" x2="434" y2="133" stroke="#F5F5F2" strokeWidth="1.4" />

          {/* Wide tramline dashed guide */}
          {spec.isWide && (
            <line
              x1="395"
              y1="131"
              x2="452"
              y2="131"
              stroke="#FF7939"
              strokeWidth="1.4"
              strokeDasharray="4 3"
            />
          )}

          {/* No-ball overstep marker at bowling crease */}
          {spec.isNoBall && (
            <circle
              cx="130"
              cy="123"
              r={frame.progress > 0.06 ? 11 : 5}
              fill="rgba(255,121,57,0.25)"
              stroke="#FF7939"
              strokeWidth="1.6"
            />
          )}

          {/* White boundary rope */}
          <line x1="612" y1="114" x2="612" y2="138" stroke="#F5F5F2" strokeWidth="2.6" />
          <text
            x="612"
            y="151"
            textAnchor="middle"
            fill="#929292"
            fontSize="8.5"
            fontWeight="600"
            letterSpacing="1"
          >
            BOUNDARY
          </text>

          {/* Bowler minimal silhouette & release arm */}
          <g transform="translate(88, 120)">
            <circle cx="0" cy="-46" r="5.5" fill="#929292" />
            <line x1="0" y1="-40" x2="0" y2="-18" stroke="#929292" strokeWidth="3.8" strokeLinecap="round" />
            <line x1="0" y1="-18" x2="-6" y2="0" stroke="#767676" strokeWidth="3" strokeLinecap="round" />
            <line x1="0" y1="-18" x2="8" y2="0" stroke="#767676" strokeWidth="3" strokeLinecap="round" />
            <line
              x1="0"
              y1="-37"
              x2={Math.sin(Math.min(1, frame.progress / 0.2) * Math.PI * 1.15 - 0.8) * 20}
              y2={-37 - Math.cos(Math.min(1, frame.progress / 0.2) * Math.PI * 1.15 - 0.8) * 20}
              stroke="#FF7939"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </g>

          {/* Bowler-end stumps */}
          <g transform="translate(104, 120)">
            <rect x="-3" y="-24" width="2" height="24" fill="#D8BD8C" />
            <rect x="0" y="-24" width="2" height="24" fill="#E6CFA1" />
            <rect x="3" y="-24" width="2" height="24" fill="#D8BD8C" />
          </g>

          {/* Striker minimal silhouette & animated bat swing */}
          <g transform="translate(414, 120)">
            <circle cx="0" cy="-46" r="5.5" fill="#F5F5F2" />
            <line x1="0" y1="-40" x2="-2" y2="-18" stroke="#F5F5F2" strokeWidth="3.8" strokeLinecap="round" />
            <line x1="-2" y1="-18" x2="-8" y2="0" stroke="#D8D8D2" strokeWidth="3" strokeLinecap="round" />
            <line x1="-2" y1="-18" x2="6" y2="0" stroke="#D8D8D2" strokeWidth="3" strokeLinecap="round" />
            <g transform={`rotate(${-18 + frame.batSwing * 68}, -1, -33)`}>
              <line x1="-1" y1="-33" x2="-13" y2="-6" stroke="#E0C48F" strokeWidth="3.6" strokeLinecap="round" />
            </g>
          </g>

          {/* Striker-end stumps (broken & flying on wicket) */}
          <g transform="translate(434, 120)">
            <rect
              x="-3"
              y="-24"
              width="2.3"
              height="24"
              fill="#D8BD8C"
              transform={`rotate(${-frame.stumpHit * 44}, -2, 0) translate(${-frame.stumpHit * 4}, ${-frame.stumpHit * 3})`}
            />
            <rect
              x="0"
              y="-24"
              width="2.3"
              height="24"
              fill="#E6CFA1"
              transform={`rotate(${frame.stumpHit * 28}, 1, 0) translate(${frame.stumpHit * 4}, ${-frame.stumpHit * 5})`}
            />
            <rect
              x="3"
              y="-24"
              width="2.3"
              height="24"
              fill="#D8BD8C"
              transform={`rotate(${frame.stumpHit * 68}, 4, 0) translate(${frame.stumpHit * 10}, 0)`}
            />
            <rect
              x={-4 - frame.stumpHit * 20}
              y={-26 - frame.stumpHit * 26}
              width="5.5"
              height="1.8"
              fill="#F5D9A8"
              transform={`rotate(${-frame.stumpHit * 165}, -2, -26)`}
            />
            <rect
              x={1 + frame.stumpHit * 24}
              y={-26 - frame.stumpHit * 32}
              width="5.5"
              height="1.8"
              fill="#F5D9A8"
              transform={`rotate(${frame.stumpHit * 195}, 3, -26)`}
            />
          </g>

          {/* Good-length bounce dust ring */}
          {frame.bouncePuff > 0 && (
            <ellipse
              cx={spec.bounceX}
              cy={GROUND_Y}
              rx={5 + (1 - frame.bouncePuff) * 16}
              ry={2 + (1 - frame.bouncePuff) * 4.5}
              fill="none"
              stroke="#E2CFA6"
              strokeOpacity={frame.bouncePuff * 0.65}
              strokeWidth="1.6"
            />
          )}

          {/* Subtle motion blur tracer path */}
          {trailPath && (
            <path
              d={trailPath}
              fill="none"
              stroke={spec.accentColor}
              strokeWidth={spec.kind === 'six' || spec.kind === 'four' ? 3.5 : 2.2}
              strokeLinecap="round"
              strokeOpacity="0.48"
            />
          )}

          {/* Dynamic ground shadow beneath ball */}
          <ellipse
            cx={frame.ballX}
            cy={GROUND_Y + 2}
            rx={7 * shadowScale}
            ry={2.4 * shadowScale}
            fill="#000000"
            fillOpacity={shadowOpacity}
          />

          {/* Leather cricket ball with seam */}
          <g transform={`translate(${frame.ballX}, ${frame.ballY}) rotate(${frame.ballSpin})`}>
            <circle r="5.8" fill="#DC2626" stroke="#7F1D1D" strokeWidth="0.9" />
            <path
              d="M -4.4 -1.2 Q 0 1.4 4.4 -1.2"
              fill="none"
              stroke="#F5F5F2"
              strokeWidth="1"
              strokeDasharray="1.8 1.2"
            />
          </g>

          <text x="104" y="151" textAnchor="middle" fill="#6E6E6E" fontSize="8" fontWeight="600" letterSpacing="0.8">
            BOWLER
          </text>
          <text x="424" y="151" textAnchor="middle" fill="#6E6E6E" fontSize="8" fontWeight="600" letterSpacing="0.8">
            CREASE
          </text>
        </svg>

        {/* Full-stage broadcast flash effects */}
        {!reducedMotion && showOverlay && spec.kind === 'four' && (
          <div
            key={`sweep-${resultCycleId}`}
            aria-hidden="true"
            className="animate-boundary-sweep pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,121,57,0) 0%, rgba(255,121,57,0.34) 50%, rgba(255,121,57,0) 100%)',
            }}
          />
        )}
        {!reducedMotion && showOverlay && spec.kind === 'wicket' && (
          <div
            key={`wflash-${resultCycleId}`}
            aria-hidden="true"
            className="animate-impact-flash pointer-events-none absolute inset-0 bg-[#EF4444]"
          />
        )}
        {!reducedMotion && showOverlay && spec.kind === 'six' && (
          <div
            key={`sflash-${resultCycleId}`}
            aria-hidden="true"
            className="animate-impact-flash pointer-events-none absolute inset-0 bg-[#FF7939]"
          />
        )}

        {/* Prominent Centered Broadcast Result Overlay */}
        {showOverlay && (
          <div
            key={`result-${activeBall.seq}-${resultCycleId}`}
            aria-live="assertive"
            className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center"
          >
            {/* Celebratory burst particles on SIX! */}
            {!reducedMotion && spec.kind === 'six' && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {SIX_PARTICLES.map((p, idx) => (
                  <span
                    key={idx}
                    className="animate-burst-particle absolute top-1/2 left-1/2 rounded-full"
                    style={
                      {
                        width: p.size,
                        height: p.size,
                        backgroundColor: p.color,
                        animationDelay: p.delay,
                        '--angle': p.angle,
                        '--dist': p.dist,
                      } as CSSProperties
                    }
                  />
                ))}
              </div>
            )}

            <div className={resultAnimClass}>
              <p
                className={`font-black leading-none tracking-[-0.03em] uppercase select-none ${headlineClass}`}
                style={{ textShadow }}
              >
                {spec.headline}
              </p>
              {spec.sublabel && (
                <p
                  className="mt-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#F5F5F2]/90 sm:text-xs"
                  style={{ textShadow: '0 2px 10px rgba(0,0,0,0.9)' }}
                >
                  {spec.sublabel}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
