/** The ids of simulated people (demo.ts) start with this, so no real one can be taken for one of them. */
export const DEMO_PREFIX = "demo-";
export const isDemo = (id: string): boolean => id.startsWith(DEMO_PREFIX);
