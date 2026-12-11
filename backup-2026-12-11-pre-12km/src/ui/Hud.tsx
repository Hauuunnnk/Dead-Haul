import type { ReactNode } from 'react';
import { GOAL_M, WEAPONS } from '../game/data';
import { audio } from '../game/audio';
import { fmtClock } from '../game/util';
import { game, useGame } from './store';

export function Bar({ v, max, color, icon, thin, warn }: { v: number; max: number; color: string; icon?: ReactNode; thin?: boolean; warn?: boolean }) {
  const pct = Math.max(0, Math.min(100, (v / max) * 100));
  return (
    <div className="flex items-center gap-1.5">
      {icon && <span className="w-4 text-center text-[13px] leading-none">{icon}</span>}
      <div className={`relative flex-1 overflow-hidden rounded-[3px] bg-black/55 ring-1 ring-white/10 ${thin ? 'h-1.5' : 'h-3'} ${warn ? 'animate-pulse' : ''}`}>
        <div className="absolute inset-y-0 left-0 transition-[width] duration-150" style={{ width: `${pct}%`, background: color, boxShadow: `0 0 8px ${color}88` }} />
        {!thin && <div className="absolute inset-0 bg-gradient-to-b from-white/25 to-transparent" />}
      </div>
      {!thin && <span className="hidden w-9 text-right font-mono text-[10px] text-white/80 sm:inline">{Math.ceil(v)}</span>}
    </div>
  );
}

function Track() {
  const g = useGame();
  const h = g.hud;
  const pct = Math.min(100, (h.distM / GOAL_M) * 100);
  return (
    <div className="panel pointer-events-none mx-auto w-full px-2 py-1 sm:w-[min(520px,50vw)] sm:px-3 sm:py-1.5">
      <div className="mb-1 flex items-center justify-between font-mono text-[10px] tracking-wider text-white/70">
        <span>🏁 START</span>
        <span className="text-[11px] font-bold text-[var(--accent)]">
          {h.distM.toLocaleString()} m <span className="text-white/40">/ {GOAL_M.toLocaleString()} m</span>
        </span>
        <span>🏙 HAVEN</span>
      </div>
      <div className="relative h-2.5 rounded-full bg-black/60 ring-1 ring-white/10">
        <div className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#3b7a9e] to-[var(--accent)]" style={{ width: `${pct}%` }} />
        {h.stops.map((s) => (
          <div key={s.m} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[10px]" style={{ left: `${(s.m / GOAL_M) * 100}%` }}>
            {s.cleared ? <span className="text-emerald-300">◆</span> : <span className="text-red-400">▲</span>}
          </div>
        ))}
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 text-[15px] drop-shadow" style={{ left: `${pct}%` }}>
          🚐
        </div>
      </div>
    </div>
  );
}

function RadioBar() {
  const r = useGame().hud.radio;
  if (!r) return null;
  return (
    <div className="pointer-events-none absolute left-1/2 top-[54px] w-[min(700px,86vw)] -translate-x-1/2 sm:top-[56px]">
      <div className="panel px-3 py-2 shadow-[0_0_24px_rgba(120,200,255,0.22)]">
        <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.26em] text-[var(--accent)]">
          <span className="truncate">📻 {r.src}</span>
          <span className="flex items-end gap-[2px]">
            {[4, 7, 10, 13].map((h, i) => (
              <i key={i} className="block w-[3px] rounded-sm bg-[var(--accent)]" style={{ height: h, opacity: i < 3 ? 1 : 0.35 }} />
            ))}
            <span className="ml-1.5 text-white/45">98.7 FM</span>
          </span>
        </div>
        <div className="mt-1 min-h-[30px] text-[12.5px] leading-snug text-white/90">
          {r.text}
          <span className="animate-pulse text-[var(--accent)]">▌</span>
        </div>
        <div className="mt-1 h-[3px] overflow-hidden rounded bg-black/50">
          <div className="h-full bg-[var(--accent)]" style={{ width: `${r.pct * 100}%` }} />
        </div>
      </div>
    </div>
  );
}

function Toasts() {
  const g = useGame();
  return (
    <div className="pointer-events-none absolute left-1/2 top-[178px] flex w-[min(640px,94vw)] -translate-x-1/2 flex-col items-center gap-1.5 sm:top-[136px] sm:w-[min(560px,56vw)] md:top-[140px] md:w-[min(640px,60vw)]">
      {g.hud.toasts.slice(g.input.isTouch ? -2 : -4).map((t) => {
        const a = Math.min(1, t.t / 0.18, (t.dur - t.t) / 0.5);
        return (
          <div key={t.id} className="panel max-w-full px-3 py-1 text-center text-[11.5px] font-semibold leading-snug sm:py-1.5 sm:text-[12.5px] md:text-[13.5px]" style={{ opacity: Math.max(0, a), color: t.color, transform: `translateY(${(1 - Math.min(1, a)) * -8}px)`, borderColor: t.color + '66' }}>
            {t.text}
          </div>
        );
      })}
    </div>
  );
}

function WeaponCard() {
  const g = useGame();
  const h = g.hud;
  const w = h.weapon;
  const melee = w.kind === 'melee';
  const low = !melee && w.mag === 0;
  return (
    <div className="pointer-events-auto flex flex-col gap-1.5">
      <div className="panel flex items-center gap-2.5 px-3 py-2">
        <div className="grid h-10 w-10 place-items-center rounded-md bg-black/40 text-2xl ring-1 ring-white/10">{w.icon}</div>
        <div className="min-w-[96px]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-white/90">{w.name}</div>
          {melee ? (
            <div className="font-mono text-sm text-white/60">∞ melee</div>
          ) : (
            <div className={`font-mono text-lg font-bold leading-none ${low ? 'text-red-400' : 'text-white'}`}>
              {w.mag}
              <span className="text-xs font-normal text-white/50"> / {w.reserve}</span>
            </div>
          )}
          {w.reload > 0 && (
            <div className="mt-1 h-1 w-full overflow-hidden rounded bg-black/60">
              <div className="h-full bg-[var(--accent)]" style={{ width: `${w.reload * 100}%` }} />
            </div>
          )}
        </div>
      </div>
      <div className="flex gap-1.5">
        {h.hotbar.map((s, i) => (
          <button
            key={s.id}
            onPointerDown={(e) => {
              e.stopPropagation();
              game.setWeapon(i);
            }}
            className={`panel pointer-events-auto relative grid h-9 w-9 place-items-center text-lg transition-transform ${s.active ? 'scale-110 !border-[var(--accent)] shadow-[0_0_12px_var(--accent)]' : 'opacity-70'}`}
            title={s.name}
          >
            {s.icon}
            <span className="absolute left-0.5 top-0 font-mono text-[8px] text-white/60">{i + 1}</span>
          </button>
        ))}
        <button onPointerDown={() => game.cycleThrow()} className="panel pointer-events-auto relative ml-1 flex h-9 items-center gap-1 px-2 text-base" title="Throwable (G throw, T cycle)">
          {h.throwIcon}
          <span className={`font-mono text-xs ${h.throwCount ? 'text-white' : 'text-red-400'}`}>×{h.throwCount}</span>
        </button>
        <button onPointerDown={() => game.useHeal()} className="panel pointer-events-auto relative flex h-9 items-center gap-1 px-2 text-base" title="Heal (H)">
          🩹<span className="font-mono text-xs">×{h.medCount}</span>
        </button>
      </div>
    </div>
  );
}

function Speedo() {
  const g = useGame();
  const h = g.hud;
  return (
    <div className="panel pointer-events-none flex items-center gap-3 px-4 py-2">
      <div className="text-center">
        <div className="font-mono text-3xl font-black leading-none text-white">{h.speed}</div>
        <div className="font-mono text-[9px] tracking-widest text-white/50">KM/H</div>
      </div>
      <div className="w-px self-stretch bg-white/15" />
      <div className="w-28 space-y-1">
        <Bar icon="⛽" v={h.fuel} max={h.fuelMax} color="#f0a030" warn={h.fuel < h.fuelMax * 0.15} />
        <div className="flex items-center gap-1.5 text-[10px] text-white/70">
          <span>🚀</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded bg-black/60">
            <div className="h-full" style={{ width: `${h.boost * 100}%`, background: h.boost >= 1 ? '#7fe8ff' : '#456' }} />
          </div>
          <span className="font-mono">SPACE</span>
        </div>
      </div>
    </div>
  );
}

export function Hud() {
  const g = useGame();
  const h = g.hud;
  const touch = g.input.isTouch;
  const interior = h.mode === 'interior';
  const mult = 1 + Math.min(4, Math.floor((h.combo - 1) / 3));
  const stamina = h.mode === 'foot';
  return (
    <div className="pointer-events-none absolute inset-0 z-10 font-sans">
      {/* VCR OSD / warm label */}
      {!interior ? (
        <div className="vcr-text absolute left-3 top-1.5 text-[15px] tracking-[0.2em] md:text-[18px]">
          ▶ PLAY<span className="ml-3 text-[11px] opacity-70">SP</span>
          {touch && (
            <span className="ml-3 text-[10px] opacity-80 sm:text-[12px]">
              D{String(h.day).padStart(2, '0')} {fmtClock(h.hours)} {h.weatherIcon}
            </span>
          )}
        </div>
      ) : (
        <div className="absolute left-3 top-1.5 text-[13px] font-semibold tracking-[0.18em] text-[#ffd9a0] drop-shadow md:text-[15px]">🏠 HOME SWEET RV</div>
      )}
      {/* status */}
      <div className={`absolute left-2 top-[60px] w-[150px] sm:left-3 sm:top-8 sm:w-[184px] md:top-10 md:w-[230px] ${h.arrange ? 'hidden' : ''}`}>
        <div className="panel space-y-1.5 px-2.5 py-2">
          <Bar icon="❤️" v={h.hp} max={h.maxHp} color={h.hp < 30 ? '#ff3b3b' : '#e5484d'} warn={h.hp < 30} />
          {stamina && <Bar icon="⚡" v={h.stamina} max={100} color="#e8c547" thin />}
          <div className="my-1 h-px bg-white/10" />
          <Bar icon="🚐" v={h.rvHp} max={h.rvMax} color="#7fa6c8" warn={h.rvHp < h.rvMax * 0.25} />
          <Bar icon="⛽" v={h.fuel} max={h.fuelMax} color="#f0a030" warn={h.fuel < h.fuelMax * 0.15} />
          {h.fuelCans > 0 && <div className="text-right font-mono text-[10px] text-amber-200/80">+{h.fuelCans} fuel can{h.fuelCans > 1 ? 's' : ''} in reserve</div>}
        </div>
        {interior && (
          <div className="mt-1.5 flex flex-wrap gap-1 text-[10.5px] font-bold">
            <span className={`chip ${h.outAtk > 0 ? 'text-orange-300' : h.outNear > 0 ? 'text-amber-200' : 'text-emerald-300'}`}>
              🔒 {h.outAtk > 0 ? `${h.outAtk} at the door` : h.outNear > 0 ? `${h.outNear} nearby` : 'Secure'}
            </span>
            {h.resting && <span className="chip text-rose-200">♥ resting</span>}
            {h.cozy > 0 && <span className="chip text-orange-200">🍲 cozy {h.cozy}s</span>}
            {h.saved && <span className="chip text-sky-200">💾 saved</span>}
          </div>
        )}
        {h.combo > 1 && (
          <div className="mt-2 flex items-center gap-2" key={h.combo}>
            <div className="animate-[pop_0.25s_ease-out] font-black italic tracking-tight text-[var(--accent)] drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]" style={{ fontSize: 20 + mult * 3 }}>
              {h.combo} HIT{h.combo > 1 ? 'S' : ''} <span className="text-white">x{mult}</span>
            </div>
            <div className="h-1.5 w-16 overflow-hidden rounded bg-black/60">
              <div className="h-full bg-[var(--accent)]" style={{ width: `${h.comboT * 100}%` }} />
            </div>
          </div>
        )}
      </div>
      {/* track */}
      <div className={`absolute left-2 right-[128px] top-2 sm:inset-x-0 sm:px-2 md:top-3 ${h.arrange ? 'hidden' : ''}`}>
        <Track />
        {h.objective && !interior && !h.radio && <div className="mx-auto mt-1 line-clamp-2 max-w-full text-center text-[10px] font-semibold leading-tight text-[var(--accent)] drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] sm:max-w-[min(560px,44vw)] sm:text-[11px] md:text-[12.5px]">{h.objective}</div>}
      </div>
      {h.radio && <RadioBar />}
      {!h.arrange && <Toasts />}
      {/* top-right */}
      <div className="absolute right-3 top-2 flex flex-col items-end gap-1.5 md:top-3">
        <div className="pointer-events-auto flex gap-1.5">
          <button className="panel btn-ico" onPointerDown={() => game.openPanel('supplies')} title="Backpack (Tab)">
            🎒
          </button>
          <button
            className="panel btn-ico"
            onPointerDown={() => {
              audio.unlock();
              audio.toggleMute();
              game.emit();
            }}
            title="Mute (M)"
          >
            {audio.muted ? '🔇' : '🔊'}
          </button>
          <button className="panel btn-ico" onPointerDown={() => game.pause()} title="Pause (Esc)">
            ⏸
          </button>
        </div>
        <div className="panel px-3 py-1 text-right">
          <div className="font-mono text-[9px] tracking-[0.25em] text-white/50">SCORE</div>
          <div className="font-mono text-xl font-black leading-none text-white md:text-2xl">{h.score.toLocaleString()}</div>
          <div className="mt-0.5 font-mono text-[10px] text-white/50">☠ {h.kills}</div>
        </div>
      </div>
      {/* bottom-left weapon */}
      {h.mode === 'foot' && (
        <div className={`absolute bottom-2 left-2 origin-bottom-left sm:bottom-3 sm:left-3 ${touch ? 'scale-[0.82]' : ''}`}>
          <WeaponCard />
        </div>
      )}
      {h.mode === 'drive' && (
        <div className={`absolute bottom-2 left-2 origin-bottom-left sm:bottom-3 sm:left-3 ${touch ? 'scale-[0.85]' : ''}`}>
          <Speedo />
        </div>
      )}
      {/* bottom-right: VCR timestamp */}
      <div className={`absolute bottom-2 right-3 text-right ${touch ? 'hidden' : ''}`}>
        {!interior ? (
          <div className="vcr-text text-[12px] leading-tight md:text-[15px]">
            <div>
              <span className="animate-pulse text-red-500">●</span> REC
            </div>
            <div>
              DAY {String(h.day).padStart(2, '0')} {fmtClock(h.hours)}
            </div>
            <div className="text-[10px] opacity-80">
              {h.weatherIcon} {h.weatherName.toUpperCase()}
            </div>
          </div>
        ) : (
          <div className="text-[12px] font-semibold leading-tight text-[#ffd9a0] drop-shadow md:text-[14px]">
            <div>
              Day {h.day} · {fmtClock(h.hours)}
            </div>
            <div className="text-[10px] opacity-80">
              {h.weatherIcon} {h.weatherName}
            </div>
          </div>
        )}
      </div>
      {/* prompt */}
      {h.prompt && !h.searching && (
        <div className={`absolute ${touch ? 'bottom-[206px] right-3' : 'bottom-6 left-1/2 -translate-x-1/2'}`}>
          <div className="panel flex items-center gap-2 px-3.5 py-1.5 text-[13px] font-semibold text-white shadow-[0_0_18px_rgba(255,200,120,0.25)]">
            {!touch && <kbd className="rounded bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[11px] font-black text-black">E</kbd>}
            {h.prompt}
          </div>
        </div>
      )}
      {interior && !h.arrange && !h.sleeping && (
        <button
          className="pointer-events-auto absolute z-20 border border-white/20 bg-transparent"
          style={{ left: 10, bottom: 10, width: h.pipBig ? 'clamp(250px,50vw,560px)' : 'clamp(140px,30vw,290px)', aspectRatio: '0.64' }}
          onPointerDown={() => g.togglePip()}
          title="扩大/收起车外画面"
          aria-label="toggle outside camera"
        >
          <span className="absolute right-1 top-0.5 rounded bg-black/55 px-1 font-mono text-[11px] leading-4 text-white/85">⛶</span>
        </button>
      )}
      {!touch && h.mode === 'drive' && (
        <div className="absolute bottom-[70px] left-1/2 hidden -translate-x-1/2 font-mono text-[10px] tracking-widest text-white/40 md:block">W/S gas+brake · A/D steer · SPACE boost · C horn · E park</div>
      )}
      {!touch && h.mode === 'foot' && (
        <div className="absolute bottom-1 left-1/2 hidden -translate-x-1/2 font-mono text-[10px] tracking-widest text-white/35 md:block">WASD move · MOUSE aim/fire · SHIFT sprint · SPACE roll · E use · R reload · Q swap · G throw · F tag · V route</div>
      )}
      {h.mode === 'interior' && !h.arrange && !touch && <div className="absolute bottom-1 left-1/2 -translate-x-1/2 font-mono text-[10px] tracking-widest text-[#ffd9a0]/60">WASD walk · E use · B arrange decor · TAB supplies</div>}
      {h.mode === 'interior' && !h.arrange && !touch && !h.radio && (
        <div className="pointer-events-auto absolute left-1/2 top-[64px] -translate-x-1/2">
          <button className="panel btn-wide" onPointerDown={() => game.toggleArrange(true)}>
            🪑 Arrange decor <span className="font-mono text-[10px] opacity-60">B</span>
          </button>
        </div>
      )}
      {WEAPONS && null}
    </div>
  );
}
