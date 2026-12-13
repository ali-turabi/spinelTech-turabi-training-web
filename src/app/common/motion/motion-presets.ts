export const motion = {
  duration: { press: 0.16, feedback: 0.35, enter: 0.52, hero: 0.82 },
  stagger: 0.055,
  ease: 'power3.out',
} as const;

export type MotionPreset = 'rise' | 'hero' | 'card' | 'row' | 'feedback';
