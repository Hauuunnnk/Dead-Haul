import { useRef } from 'react';
import { audio } from '../game/audio';
import { game, useGame } from './store';

const R = 58;

function StickZone({ side }: { side: 'L' | 'R' }) {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const st = useRef({ id: -1, ox: 0, oy: 0 });
  const set = (x: number, y: number, on: boolean) => {
    const s = side === 'L' ? game.input.stickL : game.input.stickR;
    s.x = x;
    s.y = y;
    if (side === 'R') game.input.stickR.on = on;
  };
  const down = (e: React.PointerEvent) => {
    audio.unlock();
    game.input.setTouch(true);
    if (st.current.id !== -1) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    st.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY };
    const b = base.current!;
    b.style.display = 'block';
    b.style.left = `${e.clientX - R}px`;
    b.style.top = `${e.clientY - R}px`;
    knob.current!.style.transform = 'translate(0px,0px)';
    set(0, 0, true);
  };
  const move = (e: React.PointerEvent) => {
    if (e.pointerId !== st.current.id) return;
    let dx = e.clientX - st.current.ox,
      dy = e.clientY - st.current.oy;
    const l = Math.hypot(dx, dy);
    if (l > R) {
      // drag the origin along so the stick never "sticks" at the edge
      const ex = (l - R) / l;
      st.current.ox += dx * ex;
      st.current.oy += dy * ex;
      base.current!.style.left = `${st.current.ox - R}px`;
      base.current!.style.top = `${st.current.oy - R}px`;
      dx -= dx * ex;
      dy -= dy * ex;
    }
    knob.current!.style.transform = `translate(${dx}px,${dy}px)`;
    set(dx / R, dy / R, true);
  };
  const up = (e: React.PointerEvent) => {
    if (e.pointerId !== st.current.id) return;
    st.current.id = -1;
    base.current!.style.display = 'none';
    set(0, 0, false);
  };
  return (
    <>
      <div
        className={`pointer-events-auto absolute bottom-0 z-20 touch-none ${side === 'L' ? 'left-0 w-[46%]' : 'right-0 w-[46%]'} h-[72%]`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      />
      <div ref={base} className="pointer-events-none fixed z-30 hidden rounded-full border-2 border-white/30 bg-white/5" style={{ width: R * 2, height: R * 2 }}>
        <div ref={knob} className={`absolute left-1/2 top-1/2 -ml-6 -mt-6 h-12 w-12 rounded-full border-2 ${side === 'L' ? 'border-sky-200/70 bg-sky-200/25' : 'border-orange-200/80 bg-orange-300/30'}`} />
      </div>
    </>
  );
}

function TBtn({ label, icon, action, size = 52, accent, pulse, hold }: { label?: string; icon: string; action: string; size?: number; accent?: boolean; pulse?: boolean; hold?: boolean }) {
  return (
    <button
      className={`pointer-events-auto relative z-30 grid touch-none select-none place-items-center rounded-full border-2 font-bold text-white backdrop-blur-sm active:scale-90 ${accent ? 'border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_35%,transparent)]' : 'border-white/35 bg-black/45'} ${pulse ? 'animate-pulse shadow-[0_0_18px_var(--accent)]' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      onPointerDown={(e) => {
        e.preventDefault();
        audio.unlock();
        game.input.btn(action, true);
        if (!hold) setTimeout(() => game.input.btn(action, false), 80);
      }}
      onPointerUp={() => hold && game.input.btn(action, false)}
      onPointerLeave={() => hold && game.input.btn(action, false)}
      onPointerCancel={() => hold && game.input.btn(action, false)}
    >
      <span className="leading-none">{icon}</span>
      {label && <span className="absolute -bottom-0.5 text-[8px] font-black tracking-wider opacity-90">{label}</span>}
    </button>
  );
}

export function TouchControls() {
  const g = useGame();
  const h = g.hud;
  if (!h || h.arrange || h.panel || h.sleeping) return null;
  const mode = h.mode;
  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <StickZone side="L" />
      {mode === 'foot' && <StickZone side="R" />}
      <div className="absolute bottom-3 right-3 flex flex-col items-end gap-2">
        {mode === 'foot' && (
          <>
            <div className="flex gap-2">
              <TBtn icon="🧭" label="ROUTE" action="guide" size={44} />
              <TBtn icon="🏷" label="TAG" action="tag" size={44} />
              <TBtn icon="🩹" label="HEAL" action="heal" size={44} />
            </div>
            <div className="flex gap-2">
              <TBtn icon={h.throwIcon} label={`×${h.throwCount}`} action="throw" size={48} />
              <TBtn icon="🔁" label="SWAP" action="swap" size={48} />
              <TBtn icon="↻" label="RELOAD" action="reload" size={48} />
            </div>
            <div className="flex items-end gap-2">
              <TBtn icon="💨" label="ROLL" action="dodge" size={56} />
              <TBtn icon={h.prompt ? '✋' : '·'} label={h.prompt ? 'USE' : ''} action="interact" size={70} accent pulse={!!h.prompt} />
            </div>
          </>
        )}
        {mode === 'drive' && (
          <div className="flex items-end gap-2">
            <TBtn icon="📯" label="HORN" action="honk" size={46} />
            <TBtn icon="🚀" label="BOOST" action="dodge" size={60} />
            <TBtn icon="🅿" label="PARK" action="interact" size={72} accent pulse={h.canPark} />
          </div>
        )}
        {mode === 'interior' && (
          <div className="flex items-end gap-2">
            <TBtn icon="🎒" label="BAG" action="inv" size={48} />
            <TBtn icon="🪑" label="DECOR" action="arrange" size={52} />
            <TBtn icon={h.prompt ? '✋' : '·'} label={h.prompt ? 'USE' : ''} action="interact" size={72} accent pulse={!!h.prompt} />
          </div>
        )}
      </div>
    </div>
  );
}
