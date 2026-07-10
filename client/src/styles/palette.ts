// Art direction for the 3D scenes, derived from the "Bounce on it!" reference:
// a near-monochrome blue world of matte concrete slabs floating in haze.
//
// The defining rule is that nothing emits light. Depth is carried entirely by
// fog and by value contrast between the three concrete tones. The single
// saturated colour in the whole scene is ACCENT_START, reserved for the
// starting platform — it is a wayfinding signal, not decoration.

export const SKY_TOP = '#a8c0d6';
export const SKY_HAZE = '#7f9fbe';
export const VOID_BLUE = '#40679a';
export const FOG = '#6c8fb3';

export const CONCRETE_LIGHT = '#dfe3e6';
export const CONCRETE = '#9aa3ab';
export const CONCRETE_DARK = '#5a626b';

export const BALL = '#1c1e21';
export const ACCENT_START = '#35b34a';

// Ghosts have no counterpart in the reference (it has no enemies), so they are
// read as weathered stone: four values, no hue, still distinguishable at a
// glance against the blue haze.
export const GHOST_STONE = ['#c9cfd4', '#aeb6bd', '#949ca4', '#7c848c'];

// Fog engulfs geometry by the far bound; platforms should fade rather than pop.
export const FOG_NEAR = 8;
export const FOG_FAR = 30;

// Matte everywhere. Any emissive/emissiveIntensity in a 3D scene is a bug.
export const SURFACE_ROUGHNESS = 0.9;
export const BALL_ROUGHNESS = 0.75;
