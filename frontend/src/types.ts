export type CharState = 'IDLE' | 'FREEZE' | 'SCRAMBLE';

export interface CharCell {
  state: CharState;
  freezeProgress: number;
  scrambleTimer: number;
  glitchCooldown: number;
  char: string;
  color: string;
}

export interface ScrambleQueueItem {
  from: string;
  to: string;
  start: number;
  end: number;
  char: string;
}

declare global {
  interface Window {
    setDistortion?: (value: number) => void;
    setMouse?: (x: number, y: number) => void;
    setHuePhase?: (phase: number) => void;
    setDarkMode?: (dark: number) => void;
    setPageOffset?: (offset: number) => void;
    triggerSwirl?: (strength: number) => void;
    addScroll?: (dx: number, dy: number) => void;
    setPalette?: (
      r0: number, g0: number, b0: number,
      r1: number, g1: number, b1: number,
      r2: number, g2: number, b2: number,
      r3: number, g3: number, b3: number
    ) => void;
  }
}

export { };
