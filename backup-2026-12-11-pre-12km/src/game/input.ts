// Unified keyboard / mouse / touch input.
const KEYMAP: Record<string, string> = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint', Space: 'dodge', KeyE: 'interact', Enter: 'interact', KeyR: 'reload', KeyQ: 'swap',
  KeyG: 'throw', KeyT: 'cycle', KeyH: 'heal', KeyF: 'tag', Tab: 'inv', KeyI: 'inv', Escape: 'pause', KeyP: 'pause', KeyM: 'mute',
  Digit1: 'slot0', Digit2: 'slot1', Digit3: 'slot2', Digit4: 'slot3', KeyB: 'arrange', KeyC: 'honk', KeyV: 'guide',
};

export class Input {
  held = new Set<string>();
  hits = new Set<string>();
  mouse = { x: 0, y: 0, down: false, right: false, inside: false };
  isTouch = false;
  stickL = { x: 0, y: 0 };
  stickR = { x: 0, y: 0, on: false };
  wheel = 0;
  onTouchMode: ((t: boolean) => void) | null = null;
  onPointer: ((kind: 'down' | 'move' | 'up', x: number, y: number, right: boolean) => void) | null = null;
  onAnyGesture: (() => void) | null = null;
  enabled = true;

  constructor() {
    window.addEventListener('keydown', (e) => {
      this.onAnyGesture?.();
      const a = KEYMAP[e.code];
      if (!a) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.hits.add(a);
      this.held.add(a);
    });
    window.addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (a) this.held.delete(a);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.mouse.down = false;
    });
    window.addEventListener(
      'wheel',
      (e) => {
        this.wheel += Math.sign(e.deltaY);
      },
      { passive: true }
    );
    window.addEventListener('touchstart', () => this.setTouch(true), { passive: true });
  }

  setTouch(t: boolean) {
    if (t !== this.isTouch) {
      this.isTouch = t;
      this.onTouchMode?.(t);
    }
  }

  attach(canvas: HTMLCanvasElement) {
    const rect = () => canvas.getBoundingClientRect();
    canvas.addEventListener('pointerdown', (e) => {
      this.onAnyGesture?.();
      const r = rect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.mouse.down = true;
        if (e.button === 2) this.mouse.right = true;
        this.setTouch(false);
      }
      this.onPointer?.('down', this.mouse.x, this.mouse.y, e.button === 2);
    });
    canvas.addEventListener('pointermove', (e) => {
      const r = rect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      this.mouse.inside = true;
      this.onPointer?.('move', this.mouse.x, this.mouse.y, false);
    });
    window.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'mouse') {
        if (e.button === 0) this.mouse.down = false;
        if (e.button === 2) this.mouse.right = false;
      }
      const r = rect();
      this.onPointer?.('up', e.clientX - r.left, e.clientY - r.top, e.button === 2);
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerleave', () => (this.mouse.inside = false));
  }

  /** Touch button helpers */
  btn(action: string, down: boolean) {
    if (down) {
      this.held.add(action);
      this.hits.add(action);
    } else this.held.delete(action);
  }

  hit(a: string) {
    return this.hits.has(a);
  }
  down(a: string) {
    return this.held.has(a);
  }
  consume(a: string) {
    const h = this.hits.has(a);
    this.hits.delete(a);
    return h;
  }

  moveVec(): { x: number; y: number } {
    let x = 0,
      y = 0;
    if (this.held.has('left')) x -= 1;
    if (this.held.has('right')) x += 1;
    if (this.held.has('up')) y -= 1;
    if (this.held.has('down')) y += 1;
    if (x || y) {
      const l = Math.hypot(x, y);
      x /= l;
      y /= l;
    }
    x += this.stickL.x;
    y += this.stickL.y;
    const l = Math.hypot(x, y);
    if (l > 1) {
      x /= l;
      y /= l;
    }
    return { x, y };
  }

  endFrame() {
    this.hits.clear();
    this.wheel = 0;
  }

  reset() {
    this.held.clear();
    this.hits.clear();
    this.stickL.x = this.stickL.y = 0;
    this.stickR.x = this.stickR.y = 0;
    this.stickR.on = false;
    this.mouse.down = false;
  }
}
