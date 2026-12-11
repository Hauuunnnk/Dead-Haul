import { useEffect, useState } from 'react';
import { audio } from '../game/audio';
import { DIFFS, DIFF_ORDER, GOAL_M } from '../game/data';
import { loadScores } from '../game/save';
import type { ScoreEntry } from '../game/types';
import { Modal } from './Panels';
import { game, useGame } from './store';

export function ScoreTable({ list, highlight }: { list: ScoreEntry[]; highlight?: number }) {
  if (!list.length) return <div className="py-4 text-center text-sm text-white/50">No runs recorded yet. Survive the road!</div>;
  return (
    <table className="w-full font-mono text-[12px]">
      <thead>
        <tr className="text-left text-[10px] uppercase tracking-widest text-white/40">
          <th className="py-1">#</th>
          <th>Distance</th>
          <th>Score</th>
          <th>Kills</th>
          <th>Days</th>
          <th className="hidden sm:table-cell">Result</th>
        </tr>
      </thead>
      <tbody>
        {list.map((s, i) => (
          <tr key={s.date + '-' + i} className={`border-t border-white/10 ${i === highlight ? 'bg-[color-mix(in_srgb,var(--accent)_22%,transparent)] font-bold text-white' : 'text-white/80'}`}>
            <td className="py-1 pl-1">{i + 1}</td>
            <td>{s.dist.toLocaleString()} m</td>
            <td>{s.score.toLocaleString()}</td>
            <td>{s.kills}</td>
            <td>{s.days}</td>
            <td className="hidden max-w-[160px] truncate sm:table-cell">{s.win ? '🏙 Reached Haven' : s.cause}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function HowTo({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Quick guide" icon="📼" onClose={onClose}>
      <div className="space-y-3 text-[13px] leading-relaxed text-white/85">
        <p>
          Drive the RV <b className="text-[var(--accent)]">{GOAL_M.toLocaleString()} m</b> north to Haven City. Roadblocks and fuel will stop you: <b>park (E)</b>, scavenge, come back, upgrade, drive on.
        </p>
        <ul className="list-disc space-y-1 pl-5 text-[12.5px]">
          <li>
            <b>Search</b> crates &amp; cars with E — tap E again in the <span className="text-yellow-300">gold zone</span> for bonus loot.
          </li>
          <li>
            <b>Roadblocks:</b> blow up wrecks (grenade, spray can, red barrels) — or find the 🔑 keycard for gates.
          </li>
          <li>
            <b>In the RV:</b> workbench = upgrades · bed = sleep &amp; save · B = decorate. The corner window shows what&apos;s outside.
          </li>
          <li>
            <kbd>V</kbd> / 🧭 shows a route line back to the RV (or to the keycard).
          </li>
        </ul>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="card text-[12px] text-white/75">
            <b className="text-[var(--accent)]">⌨ Keys</b>
            <div className="mt-1 leading-6">
              <kbd>WASD</kbd> move · <kbd>Mouse</kbd> aim/fire · <kbd>Shift</kbd> sprint · <kbd>Space</kbd> roll/boost · <kbd>E</kbd> use · <kbd>R</kbd> reload · <kbd>Q</kbd> swap · <kbd>G</kbd> throw · <kbd>F</kbd> tag · <kbd>H</kbd> heal · <kbd>B</kbd> decor · <kbd>Esc</kbd> pause
            </div>
          </div>
          <div className="card text-[12px] text-white/75">
            <b className="text-[var(--accent)]">📱 Touch</b>
            <div className="mt-1 leading-6">Left stick: move / steer. Right stick: aim (auto-fires). Buttons: ✋ use, 💨 roll, ↻ reload, 🔁 swap, 💣 throw, 🏷 tag, 🩹 heal, 🧭 route.</div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function StartScreen() {
  const g = useGame();
  const [view, setView] = useState<'main' | 'scores' | 'help' | 'new'>('main');
  const best = g.bestDist;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (view !== 'main') return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        audio.unlock();
        audio.uiOk();
        if (game.hasSave) game.continueGame();
        else setView('new');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view]);
  return (
    <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-gradient-to-b from-black/55 via-black/25 to-black/70 px-4">
      <div className="mb-2 font-mono text-[11px] uppercase tracking-[0.5em] text-cyan-200/70">▶ PLAY — CH 03</div>
      <h1 className="glitch-title select-none text-center font-black uppercase leading-[0.85] tracking-tight" data-text="DEADHAUL">
        DEADHAUL
      </h1>
      <div className="mt-2 text-center text-[13px] font-semibold uppercase tracking-[0.35em] text-[var(--accent)] md:text-[15px]">last road to haven city</div>
      <div className="mt-5 flex w-[min(340px,86vw)] flex-col gap-2.5">
        {g.hasSave && (
          <button
            className="btn-main !border-[var(--accent)] !bg-[color-mix(in_srgb,var(--accent)_30%,transparent)]"
            onPointerDown={() => {
              audio.unlock();
              audio.uiOk();
              g.continueGame();
            }}
          >
            ▶ CONTINUE RUN
          </button>
        )}
        <button
          className="btn-main"
          autoFocus
          onPointerDown={() => {
            audio.unlock();
            audio.uiOk();
            setView('new');
          }}
        >
          {g.hasSave ? '✚ NEW RUN (erases save)' : '▶ START THE JOURNEY'}
        </button>
        <div className="grid grid-cols-2 gap-2.5">
          <button className="btn-main !text-[13px]" onPointerDown={() => (audio.unlock(), audio.ui(), setView('scores'))}>
            🏆 HIGH DISTANCE
          </button>
          <button className="btn-main !text-[13px]" onPointerDown={() => (audio.unlock(), audio.ui(), setView('help'))}>
            📼 HOW TO PLAY
          </button>
        </div>
        <button
          className="btn-main !py-1.5 !text-[12px] opacity-80"
          onPointerDown={() => {
            audio.unlock();
            audio.toggleMute();
            g.emit();
          }}
        >
          {audio.muted ? '🔇 Sound off' : '🔊 Sound on'}
        </button>
      </div>
      <div className="mt-5 font-mono text-[11px] text-white/50">{best > 0 ? `Best distance: ${best.toLocaleString()} m` : 'No runs yet — the road is waiting.'}</div>
      {view === 'new' && (
        <Modal title="New Run" icon="🚐" onClose={() => setView('main')}>
          <div className="space-y-3">
            <p className="text-[12.5px] leading-relaxed text-white/70">
              {g.hasSave ? 'Choose a difficulty. Starting a new run erases your current save.' : 'Choose a difficulty.'}
            </p>
            <div className="flex flex-col gap-2">
              {DIFF_ORDER.map((id) => {
                const d = DIFFS[id];
                const on = g.diff === id;
                return (
                  <button
                    key={id}
                    aria-pressed={on}
                    onClick={() => (audio.unlock(), audio.ui(), g.setDiff(id))}
                    className={`btn-main ${on ? '' : 'opacity-70'}`}
                    style={on ? { borderColor: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 28%, transparent)' } : undefined}
                  >
                    {on ? '● ' : ''}{d.name}
                  </button>
                );
              })}
            </div>
            <button
              className="btn-main w-full"
              onClick={() => {
                audio.unlock();
                audio.uiOk();
                g.newGame();
              }}
            >
              ▶ START RUN
            </button>
          </div>
        </Modal>
      )}
      {view === 'scores' && (
        <Modal title="High Distance" icon="🏆" onClose={() => setView('main')}>
          <ScoreTable list={loadScores()} />
        </Modal>
      )}
      {view === 'help' && <HowTo onClose={() => setView('main')} />}
    </div>
  );
}

export function PauseMenu() {
  const g = useGame();
  const [help, setHelp] = useState(false);
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/60 backdrop-blur-[3px]">
      <div className="panel-big w-[min(360px,90vw)] p-5 text-center">
        <div className="vcr-text mb-1 text-[22px] tracking-[0.3em]">❚❚ PAUSE</div>
        <div className="mb-1 text-[11px] text-white/70">{DIFFS[g.diff].icon} {DIFFS[g.diff].name}</div>
        <div className="mb-4 text-[11px] text-white/40">Progress is saved automatically.</div>
        <div className="flex flex-col gap-2">
          <button className="btn-main" onPointerDown={() => g.resume()}>
            ▶ RESUME
          </button>
          <button className="btn-main" onPointerDown={() => setHelp(true)}>
            📼 CONTROLS
          </button>
          <button
            className="btn-main"
            onPointerDown={() => {
              audio.toggleMute();
              g.emit();
            }}
          >
            {audio.muted ? '🔇 Sound: off' : '🔊 Sound: on'}
          </button>
          <button className="btn-main" onPointerDown={() => g.newGame()}>
            ↺ RESTART RUN
          </button>
          <button className="btn-main" onPointerDown={() => g.toMenu()}>
            ⌂ SAVE & QUIT TO MENU
          </button>
        </div>
      </div>
      {help && <HowTo onClose={() => setHelp(false)} />}
    </div>
  );
}

export function EndScreen() {
  const g = useGame();
  const win = g.state === 'win';
  const over = g.over;
  const list = loadScores();
  const ready = g.deadT > 0.8;
  const stat = (label: string, v: string | number) => (
    <div className="rounded bg-black/35 px-2 py-1.5 text-center ring-1 ring-white/10">
      <div className="font-mono text-[9px] uppercase tracking-widest text-white/45">{label}</div>
      <div className="font-mono text-[15px] font-bold text-white">{v}</div>
    </div>
  );
  return (
    <div className={`absolute inset-0 z-40 flex items-center justify-center overflow-y-auto p-3 ${win ? 'bg-emerald-950/55' : 'bg-red-950/60'} backdrop-blur-[2px]`}>
      <div className="panel-big w-[min(560px,96vw)] p-4 text-center">
        <div className="vcr-text mb-1 text-[11px] tracking-[0.4em]">{win ? '▶ END OF TAPE' : '■ STOP — NO SIGNAL'}</div>
        <h2 className={`glitch-title !text-[40px] md:!text-[52px] ${win ? 'win' : ''}`} data-text={win ? 'HAVEN REACHED' : 'SIGNAL LOST'}>
          {win ? 'HAVEN REACHED' : 'SIGNAL LOST'}
        </h2>
        <div className="mb-1 mt-1 font-mono text-[10px] uppercase tracking-[0.28em] text-white/45">{DIFFS[g.diff].icon} {DIFFS[g.diff].name}</div>
        <div className="mb-3 mt-1 text-[13px] text-white/70">{win ? 'The gates open. Warm light spills onto the road. You made it.' : over?.cause}</div>
        {over && over.rank === 0 && <div className="mb-2 animate-pulse text-[14px] font-black tracking-widest text-[var(--accent)]">★ NEW HIGH DISTANCE ★</div>}
        <div className="mb-3 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
          {stat('Distance', `${Math.floor(g.maxDist).toLocaleString()} m`)}
          {stat('Score', Math.floor(g.score).toLocaleString())}
          {stat('Kills', g.kills)}
          {stat('Days', g.day)}
          {stat('Items', g.stats.items || 0)}
          {stat('Searched', g.stats.searched || 0)}
          {stat('Upgrades', g.stats.upgrades || 0)}
          {stat('Best combo', g.bestCombo)}
        </div>
        <div className="mb-3 max-h-[190px] overflow-y-auto rounded bg-black/30 p-2 text-left">
          <div className="mb-1 text-center text-[10px] font-black uppercase tracking-[0.25em] text-white/45">High distance</div>
          <ScoreTable list={list} highlight={over && over.rank >= 0 ? over.rank : undefined} />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button className={`btn-main flex-1 !border-[var(--accent)] ${ready ? 'animate-pulse' : ''}`} onPointerDown={() => ready && g.newGame()}>
            ↺ INSTANT RESTART <span className="font-mono text-[10px] opacity-60">R</span>
          </button>
          <button className="btn-main flex-1" onPointerDown={() => g.toMenu()}>
            ⌂ MENU
          </button>
        </div>
      </div>
    </div>
  );
}
