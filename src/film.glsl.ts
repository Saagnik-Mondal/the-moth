export const FILM = /* glsl */ `
vec3 film(vec3 c) { c *= .95; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
`
