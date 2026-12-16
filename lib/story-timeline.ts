export const STORY_TIMELINE = {
  /** Scene 1 holds until here, then crossfades into scene 2. */
  hold1End: 0.2,
  fade1End: 0.27,
  /** Scene 2 gets the biggest share of the scroll so the scan has room to breathe. */
  hold2End: 0.64,
  fade2End: 0.71,
} as const;

export function clamp01(v: number) {
  return Math.min(1, Math.max(0, v));
}

export function smoothstep(t: number) {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

export type SceneWeights = [number, number, number];

/** Opacity weight of each scene for a given scroll progress (0–1). */
export function sceneWeights(p: number): SceneWeights {
  const { hold1End, fade1End, hold2End, fade2End } = STORY_TIMELINE;
  const intoSecond = smoothstep((p - hold1End) / (fade1End - hold1End));
  const intoThird = smoothstep((p - hold2End) / (fade2End - hold2End));
  return [1 - intoSecond, intoSecond * (1 - intoThird), intoThird];
}

/** Local progress of each scene's own animation (0–1). */
export function sceneLocalProgress(p: number): SceneWeights {
  const { hold1End, hold2End } = STORY_TIMELINE;
  return [
    clamp01(p / hold1End),
    clamp01((p - hold1End) / (hold2End - hold1End)),
    clamp01((p - hold2End) / (1 - hold2End)),
  ];
}

/** Scroll progress to jump to when a step is clicked. */
export const STEP_TARGETS = [0.12, 0.5, 0.95] as const;
