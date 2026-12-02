export const ANIM_FPS = 30;
export const animDuration = (visual) =>
  ANIM_FPS * (6 + Math.max(2, visual?.items?.length ?? 2) * 1.2);
