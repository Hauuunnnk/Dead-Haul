import { useEffect, useRef, useState } from 'react';
import { game, useGame } from './ui/store';
import { Hud } from './ui/Hud';
import { TouchControls } from './ui/Touch';
import { ArrangeBar, Rack, Supplies, Workbench } from './ui/Panels';
import { EndScreen, PauseMenu, StartScreen } from './ui/Screens';

export default function App() {
  const g = useGame();
  const ref = useRef<HTMLCanvasElement>(null);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    const c = ref.current!;
    if (!game.canvas) game.attach(c);
    const onResize = () => game.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
    onResize();
    window.addEventListener('resize', onResize);
    game.input.onTouchMode = setTouch;
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) game.input.setTouch(true);
    setTouch(game.input.isTouch);
    return () => {
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const h = g.hud;
  const interior = h?.mode === 'interior' && !h.attract;
  const playing = h && (h.state === 'playing' || h.state === 'paused');
  return (
    <div className={`fixed inset-0 select-none overflow-hidden bg-black ${interior ? 'theme-warm' : 'theme-cold'}`} style={{ touchAction: 'none' }}>
      <canvas ref={ref} className="absolute inset-0 h-full w-full touch-none" />
      {h && playing && <Hud />}
      {h && h.state === 'playing' && touch && <TouchControls />}
      {h && h.state === 'playing' && h.arrange && <ArrangeBar />}
      {h && h.state === 'playing' && h.panel === 'bench' && <Workbench />}
      {h && h.state === 'playing' && h.panel === 'rack' && <Rack />}
      {h && h.state === 'playing' && h.panel === 'supplies' && <Supplies />}
      {h && h.state === 'paused' && <PauseMenu />}
      {h && (h.state === 'dead' || h.state === 'win') && <EndScreen />}
      {(!h || h.state === 'menu') && <StartScreen />}
    </div>
  );
}
