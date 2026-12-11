import { useState, type ReactNode } from 'react';
import { DECOR, ITEMS, PAINTS, RECIPES, UPGRADES, WEAPONS, itemDef } from '../game/data';
import { RARITY_COLOR } from '../game/types';
import { useGame } from './store';

export function Modal({ title, icon, onClose, children, wide }: { title: string; icon?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="absolute inset-0 z-40 grid place-items-center bg-black/55 p-2 backdrop-blur-[2px]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`panel-big pointer-events-auto flex max-h-[94vh] w-full flex-col overflow-hidden ${wide ? 'max-w-[860px]' : 'max-w-[640px]'}`}>
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5">
          <div className="flex items-center gap-2 text-[15px] font-black uppercase tracking-[0.14em] text-[var(--accent)]">
            <span className="text-xl">{icon}</span>
            {title}
          </div>
          <button className="btn-ico panel" onPointerDown={onClose} aria-label="close">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3">{children}</div>
      </div>
    </div>
  );
}

function Cost({ cost }: { cost: Record<string, number> }) {
  const g = useGame();
  return (
    <div className="flex flex-wrap gap-1">
      {Object.entries(cost).map(([k, v]) => {
        const have = g.inv[k] || 0;
        const ok = have >= v;
        return (
          <span key={k} className={`rounded px-1.5 py-0.5 font-mono text-[11px] ring-1 ${ok ? 'bg-emerald-900/40 text-emerald-200 ring-emerald-400/30' : 'bg-red-950/50 text-red-300 ring-red-400/30'}`}>
            {ITEMS[k].icon} {have}/{v}
          </span>
        );
      })}
    </div>
  );
}

export function Workbench() {
  const g = useGame();
  const [tab, setTab] = useState<'up' | 'craft' | 'rig'>('up');
  const mats = ['scrap', 'parts', 'electronics'];
  return (
    <Modal title="Workbench" icon="🛠️" onClose={() => g.closePanel()} wide>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {mats.map((m) => (
          <span key={m} className="chip">
            {ITEMS[m].icon} {ITEMS[m].name} <b className="ml-1 text-white">{g.inv[m] || 0}</b>
          </span>
        ))}
        <div className="ml-auto flex gap-1">
          {(['up', 'craft', 'rig'] as const).map((t) => (
            <button key={t} className={`tab ${tab === t ? 'tab-on' : ''}`} onPointerDown={() => setTab(t)}>
              {t === 'up' ? 'Upgrades' : t === 'craft' ? 'Craft' : 'RV Care'}
            </button>
          ))}
        </div>
      </div>
      {tab === 'up' && (
        <div className="grid gap-2 sm:grid-cols-2">
          {UPGRADES.map((u) => {
            const lvl = g.upgrades[u.id] || 0;
            const has = g.blueprints.has(u.bp);
            const maxed = lvl >= u.max;
            const cost = !maxed ? u.cost(lvl + 1) : {};
            const afford = !maxed && g.canAfford(cost);
            return (
              <div key={u.id} className={`card ${has ? '' : 'opacity-60'}`}>
                <div className="flex items-start gap-2">
                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-black/40 text-2xl ring-1 ring-white/10">{has ? u.icon : '🔒'}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <b className="text-[13px] uppercase tracking-wide">{u.name}</b>
                      <div className="flex gap-0.5">
                        {Array.from({ length: u.max }).map((_, i) => (
                          <span key={i} className={`h-2 w-3.5 rounded-sm ${i < lvl ? 'bg-[var(--accent)]' : 'bg-white/15'}`} />
                        ))}
                      </div>
                    </div>
                    <div className="text-[11.5px] leading-snug text-white/60">{u.desc}</div>
                    <div className="mt-0.5 text-[11.5px] text-emerald-300/90">{maxed ? `✔ ${u.effect(lvl)}` : `Next: ${u.effect(lvl + 1)}`}</div>
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  {!has ? (
                    <span className="text-[11px] text-amber-300/90">📜 Blueprint missing — search safes & red toolboxes</span>
                  ) : maxed ? (
                    <span className="text-[11px] font-bold text-emerald-300">MAX LEVEL</span>
                  ) : (
                    <Cost cost={cost} />
                  )}
                  {has && !maxed && (
                    <button className={`btn-act ${afford ? '' : 'opacity-40'}`} onPointerDown={() => g.buildUpgrade(u.id)}>
                      BUILD
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {tab === 'craft' && (
        <div className="grid gap-2 sm:grid-cols-2">
          {RECIPES.map((r) => (
            <div key={r.id} className="card flex items-center gap-2">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-black/40 text-2xl ring-1 ring-white/10">{r.icon}</div>
              <div className="min-w-0 flex-1">
                <b className="text-[13px]">
                  {r.name} <span className="text-white/50">×{r.qty}</span>
                </b>
                <Cost cost={r.cost} />
              </div>
              <button className={`btn-act ${g.canAfford(r.cost) ? '' : 'opacity-40'}`} onPointerDown={() => g.craft(r.id)}>
                MAKE
              </button>
            </div>
          ))}
        </div>
      )}
      {tab === 'rig' && (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="card">
              <b>🔧 Patch the hull</b>
              <div className="my-1 text-[12px] text-white/60">
                RV HP {Math.ceil(g.rv.hp)}/{g.rv.maxHp}. Costs 3 scrap for +25 HP.
              </div>
              <button className="btn-act" onPointerDown={() => g.repairRv()}>
                REPAIR
              </button>
            </div>
            <div className="card">
              <b>⛽ Refuel</b>
              <div className="my-1 text-[12px] text-white/60">
                Tank {Math.ceil(g.rv.fuel)}/{g.rv.maxFuel} · {g.inv.fuel || 0} can(s). Cans are also used automatically.
              </div>
              <button className="btn-act" onPointerDown={() => g.refuelManual()}>
                POUR A CAN
              </button>
            </div>
          </div>
          <div className="card">
            <b>🎨 Paint job</b> <span className="text-[12px] text-white/50">(1 Spray Can, have {g.inv.spray_can || 0})</span>
            <div className="mt-2 flex flex-wrap gap-2">
              {PAINTS.map((c) => (
                <button key={c} className={`h-9 w-9 rounded-lg ring-2 transition-transform hover:scale-110 ${g.rv.paint === c ? 'ring-white' : 'ring-white/20'}`} style={{ background: c }} onPointerDown={() => g.paintRv(c)} />
              ))}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function StatBar({ v, max, label }: { v: number; max: number; label: string }) {
  return (
    <div className="flex items-center gap-1.5 text-[10px] text-white/60">
      <span className="w-9">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded bg-black/50">
        <div className="h-full bg-[var(--accent)]" style={{ width: `${Math.min(100, (v / max) * 100)}%` }} />
      </div>
    </div>
  );
}

export function Rack() {
  const g = useGame();
  return (
    <Modal title="Gun Rack — Loadout" icon="🔫" onClose={() => g.closePanel()}>
      <div className="mb-2 text-[12px] text-white/60">Carry up to 4 weapons. Switch with 1-4, Q or the mouse wheel.</div>
      <div className="mb-3 flex gap-2">
        {Array.from({ length: 4 }).map((_, i) => {
          const id = g.loadout[i];
          return (
            <div key={i} className={`card grid h-14 flex-1 place-items-center text-2xl ${id ? '' : 'opacity-40'}`}>
              {id ? WEAPONS[id].icon : <span className="text-xs">empty</span>}
            </div>
          );
        })}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {g.owned.map((id) => {
          const w = WEAPONS[id];
          const eq = g.loadout.includes(id);
          return (
            <div key={id} className="card" style={{ borderColor: eq ? 'var(--accent)' : undefined }}>
              <div className="flex items-center gap-2">
                <span className="text-2xl">{w.icon}</span>
                <div className="flex-1">
                  <b className="text-[13px]" style={{ color: RARITY_COLOR[w.rarity] }}>
                    {w.name}
                  </b>
                  <div className="text-[11px] text-white/50">{w.desc}</div>
                </div>
                <button className="btn-act" onPointerDown={() => g.toggleLoadout(id)}>
                  {eq ? 'UNEQUIP' : 'EQUIP'}
                </button>
              </div>
              <div className="mt-1.5 grid grid-cols-3 gap-2">
                <StatBar label="DMG" v={w.dmg * w.pellets * (w.kind === 'flame' ? 6 : 1)} max={110} />
                <StatBar label="RATE" v={w.rate} max={14} />
                <StatBar label="RANGE" v={w.range} max={900} />
              </div>
              {w.ammo && (
                <div className="mt-1 text-[11px] text-white/50">
                  Ammo: {itemDef(w.ammo).icon} {itemDef(w.ammo).name} — reserve <b className="text-white">{g.inv[w.ammo] || 0}</b>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

export function Supplies() {
  const g = useGame();
  const cats: { id: string; name: string }[] = [
    { id: 'med', name: 'Medical & Food' },
    { id: 'ammo', name: 'Ammunition' },
    { id: 'throw', name: 'Throwables' },
    { id: 'material', name: 'Materials' },
    { id: 'fuel', name: 'Fuel' },
    { id: 'key', name: 'Keys' },
  ];
  const have = Object.entries(g.inv).filter(([, v]) => v > 0);
  return (
    <Modal title="Supplies" icon="🎒" onClose={() => g.closePanel()}>
      {have.length === 0 && <div className="py-6 text-center text-white/50">Your pockets are empty. Go search something!</div>}
      {cats.map((c) => {
        const list = have.filter(([k]) => ITEMS[k]?.cat === c.id);
        if (!list.length) return null;
        return (
          <div key={c.id} className="mb-3">
            <div className="mb-1 text-[10px] font-black uppercase tracking-[0.2em] text-white/40">{c.name}</div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {list.map(([k, v]) => {
                const d = ITEMS[k];
                return (
                  <div key={k} className="card flex items-center gap-2 !py-1.5">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-black/40 text-xl ring-2" style={{ ['--tw-ring-color' as any]: RARITY_COLOR[d.rarity] }}>
                      {d.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12.5px] font-bold" style={{ color: RARITY_COLOR[d.rarity] }}>
                        {d.name} <span className="text-white">×{v}</span>
                      </div>
                      <div className="truncate text-[10.5px] text-white/50">{d.desc}</div>
                    </div>
                    {d.cat === 'med' && (
                      <button className="btn-act" onPointerDown={() => g.useItem(k)}>
                        USE
                      </button>
                    )}
                    {d.cat === 'throw' && (
                      <button className={`btn-act ${g.throwSel === k ? '!bg-[var(--accent)] !text-black' : ''}`} onPointerDown={() => ((g.throwSel = k), g.emit())}>
                        {g.throwSel === k ? 'READY' : 'SELECT'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
      <div className="mb-1 text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Blueprints ({g.blueprints.size}/7)</div>
      <div className="flex flex-wrap gap-1.5">
        {[...g.blueprints].map((b) => (
          <span key={b} className="chip text-amber-200">
            📜 {ITEMS[b].name.replace('Blueprint: ', '')}
          </span>
        ))}
        {g.blueprints.size === 0 && <span className="text-[12px] text-white/40">None yet — look for safes and red toolboxes.</span>}
      </div>
      <div className="mt-3 text-[11px] text-white/45">Decor items: {Object.values(g.stock).reduce((a, b) => a + b, 0)} in storage · Tags sprayed: {g.stats.tags || 0}</div>
    </Modal>
  );
}

export function ArrangeBar() {
  const g = useGame();
  const items = Object.entries(g.stock).filter(([, v]) => v > 0);
  const held = g.int.held;
  return (
    <>
      <div className="pointer-events-none absolute left-1/2 top-3 z-30 -translate-x-1/2 text-center">
        <div className="panel inline-block px-4 py-1.5 text-[13px] font-black uppercase tracking-[0.2em] text-[var(--accent)]">🪑 Arrange mode</div>
        <div className="mt-1 text-[11.5px] font-semibold text-[#ffe9c8] drop-shadow">{held ? `Holding ${DECOR[held.id].name} — tap a cell to place it` : 'Tap furniture to pick it up · pick from storage below'}</div>
      </div>
      <div className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 border-t border-[#ffcf99]/30 bg-[#1c110a]/92 px-2 pb-2 pt-2 backdrop-blur">
        <div className="mx-auto flex max-w-[980px] items-center gap-2">
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1">
            {items.length === 0 && <div className="px-2 py-3 text-[12px] text-white/50">No decor in storage. Search containers (suitcases, wardrobes, dumpsters...) for interior items!</div>}
            {items.map(([id, n]) => {
              const d = DECOR[id];
              return (
                <button key={id} className="card flex w-[92px] shrink-0 flex-col items-center !p-1.5 active:scale-95" style={{ borderColor: held?.id === id ? 'var(--accent)' : RARITY_COLOR[d.rarity] + '66' }} onPointerDown={() => g.selectDecor(id)}>
                  <span className="text-2xl">{d.icon}</span>
                  <span className="w-full truncate text-center text-[10px] font-bold" style={{ color: RARITY_COLOR[d.rarity] }}>
                    {d.name}
                  </span>
                  <span className="font-mono text-[10px] text-white/60">
                    ×{n} · {d.kind}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex shrink-0 flex-col gap-1.5">
            <button className="btn-act" disabled={!held} onPointerDown={() => g.rotateHeld()}>
              ⟳ ROTATE <span className="font-mono text-[9px] opacity-60">R</span>
            </button>
            <button className="btn-act" disabled={!held} onPointerDown={() => g.storeHeld()}>
              ⬇ STORE
            </button>
            <button className="btn-act !bg-[var(--accent)] !text-black" onPointerDown={() => g.toggleArrange(false)}>
              ✔ DONE
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
