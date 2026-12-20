// The look of the first PlayStation, for a game generator's three.js scene (three-host.js): three's
// own Lambert and Basic materials, patched as they compile, so skinning, morphs, vertex colours,
// fog and lights all keep working, with what that console did differently on top:
//   snap    each vertex lands on a pixel grid (the console had no sub-pixel precision): the
//           wobble of polygons as the camera moves; the uniform is the grid's cell in pixels, 0 off
//   affine  textures mapped without perspective correction: the swim and bend on big triangles
//           near the camera (GLSL ES 3.00 has no `noperspective`, so the uv goes over multiplied
//           by w and is divided again per pixel); 0 correct, 1 fully affine
//   dither  the colour cut to 15 bits through a 4x4 Bayer pattern, as the console's output was
// and textures sampled nearest, without mipmaps. The picture is drawn small (the host sizes the
// canvas to a few hundred lines) and the deck scales it up without smoothing.
//
// createPs1(THREE) -> { uniforms, material(opts), texture(tex), apply(object) }. One per view: its
// uniforms are shared by every material it makes, so the host sets them once a frame.

export function createPs1(THREE) {
  const uniforms = {
    ps1Res: { value: new THREE.Vector2(320, 240) },
    ps1Snap: { value: 1 },
    ps1Affine: { value: 1 },
    ps1Dither: { value: 1 },
  };
  const VERT_PARS = `uniform vec2 ps1Res;
uniform float ps1Snap;
#ifdef USE_MAP
varying vec2 vPs1Uv;
varying float vPs1W;
#endif
`;
  const FRAG_PARS = `uniform float ps1Affine, ps1Dither;
#ifdef USE_MAP
varying vec2 vPs1Uv;
varying float vPs1W;
#endif
float ps1Bayer(vec2 p) {
  ivec2 i = ivec2(mod(p, 4.0));
  const float m[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return m[i.x + i.y * 4] / 16.0 - 0.469;
}
`;
  function patch(shader) {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + VERT_PARS)
      .replace('#include <project_vertex>', `#include <project_vertex>
  if (ps1Snap > 0.0 && gl_Position.w > 0.0) {
    vec2 grid = ps1Res * 0.5 / ps1Snap;
    gl_Position.xy = floor(gl_Position.xy / gl_Position.w * grid + 0.5) / grid * gl_Position.w;
  }`)
      .replace('#include <fog_vertex>', `#include <fog_vertex>
  #ifdef USE_MAP
    vPs1W = gl_Position.w; vPs1Uv = vMapUv * vPs1W;
  #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <map_fragment>', `#ifdef USE_MAP
    vec4 sampledDiffuseColor = texture2D(map, mix(vMapUv, vPs1Uv / vPs1W, ps1Affine));
    diffuseColor *= sampledDiffuseColor;
  #endif`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
  if (ps1Dither > 0.5) gl_FragColor.rgb = clamp(floor(gl_FragColor.rgb * 31.0 + 0.5 + ps1Bayer(gl_FragCoord.xy)) / 31.0, 0.0, 1.0);`);
  }
  function ps1ify(m) {
    m.onBeforeCompile = patch;
    m.customProgramCacheKey = () => 'ps1';
    m.userData.ps1 = true;
    if (m.map) texture(m.map);
    return m;
  }
  // opts: those of MeshLambertMaterial (lit) or, with basic: true, MeshBasicMaterial (unlit, for glowing things)
  function material(opts = {}) {
    const { basic, ...rest } = opts;
    return ps1ify(new (basic ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial)(rest));
  }
  function texture(t) {
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
    t.needsUpdate = true;
    return t;
  }
  // A loaded glTF's materials (whatever kind, PBR as Blender writes them) made PS1 ones, keeping
  // their texture, colour, vertex colours, transparency and sidedness; the unlit extension stays unlit.
  function apply(object) {
    object.traverse((o) => {
      if (!o.isMesh) return;
      const one = (m) => {
        if (m.userData.ps1) return m;
        const n = material({ basic: m.isMeshBasicMaterial, map: m.map || null, color: m.color ? m.color.clone() : 0xffffff, vertexColors: !!m.vertexColors,
          transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side, name: m.name });
        if (m.emissive && n.emissive) { n.emissive.copy(m.emissive); if (m.emissiveMap) n.emissiveMap = texture(m.emissiveMap); }
        m.dispose();
        return n;
      };
      o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
    });
    return object;
  }
  return { uniforms, material, texture, apply };
}
