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
    resetMouseVelocity?: () => void;
    setHuePhase?: (phase: number) => void;
    setDarkMode?: (dark: number) => void;
    setPageOffset?: (offset: number) => void;
    triggerSwirl?: (strength: number) => void;
    addScroll?: (dx: number, dy: number) => void;
    setAudio?: (bass: number, mid: number, high: number, pulse: number) => void;
    setReducedMotion?: (reduced: number) => void;
    setPalette?: (
      r0: number, g0: number, b0: number,
      r1: number, g1: number, b1: number,
      r2: number, g2: number, b2: number,
      r3: number, g3: number, b3: number
    ) => void;
    setModalFocus?: (active: boolean) => void;
    resizeGLCanvas?: () => void;
    setBgPaused?: (paused: boolean) => void;
    setBgTargetFps?: (fps: number) => void;
    __wasmReady?: boolean;
    __sitePreloader?: {
      markStage: (stage: 'dom' | 'fonts' | 'bg' | 'app') => void;
      setTarget: (pct: number) => void;
      isDone: () => boolean;
    };
    __musicPerf?: () => Record<string, unknown>;
  }
}

export { };
