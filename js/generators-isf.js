// Written by tools/import_isf.py from the shader files in isf/. Do not edit: change the tool or the files and run it again.
//
// The shaders are from the ISF collection (github.com/Vidvox/ISF-Files) and are used under its licence:
//
// MIT License
//
// Copyright (c) 2018 
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

export const ISF_GENERATORS = [
 {
  "id": "isf-truchet-tile",
  "title": "Truchet tiles",
  "sub": "quarter circles joined at random into winding paths (ISF, pjkarlik)",
  "params": [],
  "extra": [
   {
    "key": "tSize",
    "label": "size",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.1
   },
   {
    "key": "nSeed",
    "label": "seed",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.35
   },
   {
    "key": "lineMode",
    "label": "line mode",
    "type": "bool",
    "default": 0
   },
   {
    "key": "color2",
    "label": "colour 2",
    "type": "color",
    "default": "#000000",
    "group": "colour"
   },
   {
    "key": "color1",
    "label": "colour 1",
    "type": "color",
    "default": "#ffffff",
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float tSize;\nuniform float nSeed;\nuniform vec4 color1;\nuniform vec4 color2;\nuniform bool lineMode;\n#define main isfMain\n//\tadapted from https://github.com/pjkarlik/TruchetTiles/blob/master/src/shader/truchet/fragmentShader.js\n\n\n#define PI 3.14159265358979323846264\n\nvec2 hash2(vec2 p) {\n  vec2 o = (p+0.5)/256.0;\n  return o;\n}\nfloat goldNoise(vec2 coord, float seed){\n  float phi = 1.61803398874989484820459 * 00000.1;\n  float pi2 = PI * 00000.1;\n  float sq2 = 1.41421356237309504880169 * 10000.0;\n  float temp = fract(\n    sin(\n      dot(\n        coord*(seed+phi), vec2(phi, pi2)\n      )\n    ) * sq2\n  );\n  return temp;\n}\nvec3 pattern(vec2 uv) {\n  vec2 grid = floor(uv);\n  vec2 subuv = fract(uv);\n  float mult = 0.5;\n  float dnoise = goldNoise(grid, nSeed);\n  vec2 rand = hash2(grid);\n  float shade = 0.;\n  float df;\n  float check = dnoise;\n  if( check <= .25 ) {\n    df = subuv.x - subuv.y; // tl\n  } else if( check <= .5 ) {\n    df = 1. - subuv.y - subuv.x;\n  } else if( check <= .75 ) {\n    df = subuv.y - subuv.x;\n  } else if( check <= 1. ) {\n    df = subuv.y - 1. + subuv.x;\n  }\n  shade = smoothstep(.0, -.02, df);\n  if (lineMode)\n\tshade += smoothstep(.02, .04, df);\n  return vec3( shade );\n}\nvoid main() {\n  float fScale = (tSize == 0.0) ? max(RENDERSIZE.x,RENDERSIZE.y) : 1.0 / tSize;\n  vec2 uv = (gl_FragCoord.xy - 0.5 * RENDERSIZE.xy) / min(RENDERSIZE.y, RENDERSIZE.x);\n  uv *= fScale;\n  vec3 colour = pattern(uv);\n  vec4 returnMe = (colour.r == 1.0) ? color1 : color2;\n  gl_FragColor = returnMe;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Truchet Tile.fs"
 },
 {
  "id": "isf-worley-cells",
  "title": "Cells",
  "sub": "drifting cells with dark seams (ISF, VIDVOX)",
  "params": [],
  "extra": [
   {
    "key": "borderWidth",
    "label": "border width",
    "type": "float",
    "min": 0.0,
    "max": 0.5,
    "default": 0.05
   },
   {
    "key": "density",
    "label": "density",
    "type": "float",
    "min": 1.0,
    "max": 50.0,
    "default": 10.0
   },
   {
    "key": "seed",
    "label": "seed",
    "type": "float",
    "min": 0.0,
    "max": 100.0,
    "default": 0.0
   },
   {
    "key": "speed",
    "label": "speed",
    "type": "float",
    "min": 0.0,
    "max": 2.0,
    "default": 0.0
   },
   {
    "key": "jitter",
    "label": "jitter",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 1.0
   },
   {
    "key": "metric",
    "label": "distance metric",
    "type": "long",
    "values": [
     0,
     1,
     2
    ],
    "labels": [
     "euclidean (round)",
     "manhattan (diamond)",
     "chebyshev (square)"
    ],
    "default": 0
   },
   {
    "key": "cellColor1",
    "label": "colour 1",
    "type": "color",
    "default": "#1a66cc",
    "group": "colour"
   },
   {
    "key": "cellColor2",
    "label": "colour 2",
    "type": "color",
    "default": "#e6b233",
    "group": "colour"
   },
   {
    "key": "colorMode",
    "label": "colour mode",
    "type": "long",
    "values": [
     0,
     1,
     2
    ],
    "labels": [
     "random per cell",
     "distance gradient",
     "f1 grayscale"
    ],
    "default": 0,
    "group": "colour"
   },
   {
    "key": "borderColor",
    "label": "border colour",
    "type": "color",
    "default": "#000000",
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float density;\nuniform float jitter;\nuniform float speed;\nuniform int metric;\nuniform int colorMode;\nuniform vec4 cellColor1;\nuniform vec4 cellColor2;\nuniform float borderWidth;\nuniform vec4 borderColor;\nuniform float seed;\n#define main isfMain\n#define TAU 6.28318530717958647692\n\n\n//\t2D hash returning (0..1, 0..1) per input vec2. Standard 'iq' sin-based hash.\nvec2 hash2(vec2 p)\t{\n\tp = vec2(dot(p, vec2(127.1, 311.7)),\n\t\t\t dot(p, vec2(269.5, 183.3)));\n\treturn fract(sin(p) * 43758.5453);\n}\n\n//\t1D hash for per-cell color lookup.\nfloat hash1(vec2 p)\t{\n\treturn fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);\n}\n\n//\tDistance under the selected metric.\n//\t0 = Euclidean (round cells)\n//\t1 = Manhattan (diamond cells)\n//\t2 = Chebyshev (square cells)\nfloat distMetric(vec2 d)\t{\n\tif (metric == 1) return abs(d.x) + abs(d.y);\n\tif (metric == 2) return max(abs(d.x), abs(d.y));\n\treturn length(d);\n}\n\n\nvoid main()\t{\n\tvec2 uv = isf_FragNormCoord;\n\t\n\t//\tCell-space coordinate, aspect-corrected so cells render visually square\n\t//\tregardless of frame aspect.\n\tfloat aspect = RENDERSIZE.x / RENDERSIZE.y;\n\tvec2  cellSpace = vec2(uv.x * aspect, uv.y) * density;\n\tvec2  cell = floor(cellSpace);\n\t\n\t//\tTrack the closest (F1) and second-closest (F2) feature-point distances.\n\t//\tTheir difference (F2 - F1) is the standard Worley edge function.\n\tfloat F1 = 1e10;\n\tfloat F2 = 1e10;\n\tvec2  winnerCell = cell;\n\t\n\t//\t3x3 neighborhood scan — sufficient with jitter clamped to <=1.\n\tfor (int dy = -1; dy <= 1; ++dy)\t{\n\t\tfor (int dx = -1; dx <= 1; ++dx)\t{\n\t\t\tvec2 neighbor = cell + vec2(float(dx), float(dy));\n\t\t\tvec2 h = hash2(neighbor + seed);\n\t\n\t\t\t//\tDeterministic jittered base position within the neighbor cell.\n\t\t\tvec2 basePos = vec2(0.5) + (h - 0.5) * jitter;\n\t\n\t\t\t//\tOptional sinusoidal drift when speed > 0. Each feature point\n\t\t\t//\tgets its own phase via the cell hash, so the field evolves\n\t\t\t//\tcontinuously without any sudden re-shuffling.\n\t\t\tvec2 anim = speed * 0.3 * vec2(\n\t\t\t\tsin(TIME * speed + h.x * TAU),\n\t\t\t\tcos(TIME * speed + h.y * TAU)\n\t\t\t);\n\t\n\t\t\tvec2  fpPos = neighbor + basePos + anim;\n\t\t\tfloat d = distMetric(cellSpace - fpPos);\n\t\n\t\t\tif (d < F1)\t{\n\t\t\t\tF2 = F1;\n\t\t\t\tF1 = d;\n\t\t\t\twinnerCell = neighbor;\n\t\t\t}\n\t\t\telse if (d < F2)\t{\n\t\t\t\tF2 = d;\n\t\t\t}\n\t\t}\n\t}\n\t\n\t//\t===== Cell fill =====\n\tvec3 fill;\n\tif (colorMode == 0)\t{\n\t\t//\tRandom Per Cell — hash the winning cell's coordinate to pick a\n\t\t//\tcolor mix factor between Color 1 and Color 2.\n\t\tfloat cellHash = hash1(winnerCell + seed + 17.3);\n\t\tfill = mix(cellColor1.rgb, cellColor2.rgb, cellHash);\n\t}\n\telse if (colorMode == 1)\t{\n\t\t//\tDistance Gradient — Color 1 at the feature point, Color 2 at the edge.\n\t\tfloat t = clamp(F1, 0.0, 1.0);\n\t\tfill = mix(cellColor1.rgb, cellColor2.rgb, t);\n\t}\n\telse\t{\n\t\t//\tF1 Grayscale — raw nearest-distance value, useful as a luminance source.\n\t\tfill = vec3(clamp(F1, 0.0, 1.0));\n\t}\n\t\n\t//\t===== Cell border =====\n\t//\t(F2 - F1) is the distance to the boundary between this cell and its\n\t//\tnearest neighbor. Small = near border, large = deep in the cell.\n\tfloat edgeDist = F2 - F1;\n\tfloat borderAmount = 1.0 - smoothstep(borderWidth * 0.5, borderWidth, edgeDist);\n\t\n\tvec3 finalColor = mix(fill, borderColor.rgb, borderAmount * borderColor.a);\n\t\n\tgl_FragColor = vec4(finalColor, 1.0);\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Worley Cells.fs"
 },
 {
  "id": "isf-simplex-noise",
  "title": "Simplex noise",
  "sub": "soft clouds rolling over (ISF, VIDVOX (simplex by Ashima Arts / Stefan Gustavson))",
  "params": [],
  "extra": [
   {
    "key": "contrast",
    "label": "contrast",
    "type": "float",
    "min": 0.0,
    "max": 3.0,
    "default": 1.0
   },
   {
    "key": "speed",
    "label": "speed",
    "type": "float",
    "min": 0.0,
    "max": 2.0,
    "default": 0.0
   },
   {
    "key": "scale",
    "label": "scale",
    "type": "float",
    "min": 1.0,
    "max": 50.0,
    "default": 8.0
   },
   {
    "key": "seed",
    "label": "seed",
    "type": "float",
    "min": 0.0,
    "max": 100.0,
    "default": 0.0
   },
   {
    "key": "octaves",
    "label": "octaves",
    "type": "long",
    "values": [
     1,
     2,
     3,
     4,
     5,
     6
    ],
    "labels": [
     "1",
     "2",
     "3",
     "4",
     "5",
     "6"
    ],
    "default": 4
   },
   {
    "key": "persistence",
    "label": "persistence",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.5
   },
   {
    "key": "lacunarity",
    "label": "lacunarity",
    "type": "float",
    "min": 1.0,
    "max": 4.0,
    "default": 2.0
   },
   {
    "key": "colorHigh",
    "label": "high colour",
    "type": "color",
    "default": "#ffffff",
    "group": "colour"
   },
   {
    "key": "colorLow",
    "label": "low colour",
    "type": "color",
    "default": "#000000",
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float scale;\nuniform int octaves;\nuniform float persistence;\nuniform float lacunarity;\nuniform float speed;\nuniform float contrast;\nuniform float seed;\nuniform vec4 colorLow;\nuniform vec4 colorHigh;\n#define main isfMain\n//\t2D simplex noise. Output range approximately [-1, 1].\n//\tStandard Ashima Arts / Stefan Gustavson implementation:\n//\t  https://github.com/ashima/webgl-noise (MIT)\nvec3 permute(vec3 x)\t{\n    return mod(((x * 34.0) + 1.0) * x, 289.0);\n}\n\nfloat snoise(vec2 v)\t{\n    const vec4 C = vec4( 0.211324865405187,\n                         0.366025403784439,\n                        -0.577350269189626,\n                         0.024390243902439);\n\n    //\tSkew the input space to find which simplex cell we're in.\n    vec2 i  = floor(v + dot(v, C.yy));\n    vec2 x0 = v - i + dot(i, C.xx);\n\n    //\tDetermine which of the two triangles within the cell.\n    vec2 i1  = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);\n    vec4 x12 = x0.xyxy + C.xxzz;\n    x12.xy  -= i1;\n\n    //\tHash the three simplex vertices.\n    i = mod(i, 289.0);\n    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))\n                   + i.x + vec3(0.0, i1.x, 1.0));\n\n    //\tPer-vertex falloff (smooth bumps that vanish at the simplex boundary).\n    vec3 m = max(0.5 - vec3(dot(x0,    x0),\n                            dot(x12.xy, x12.xy),\n                            dot(x12.zw, x12.zw)), 0.0);\n    m = m * m;\n    m = m * m;\n\n    //\tPick a pseudo-random gradient from the hash and dot it with the\n    //\tdistance vector at each vertex.\n    vec3 x  = 2.0 * fract(p * C.www) - 1.0;\n    vec3 h  = abs(x) - 0.5;\n    vec3 ox = floor(x + 0.5);\n    vec3 a0 = x - ox;\n    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);\n\n    vec3 g;\n    g.x  = a0.x  * x0.x  + h.x  * x0.y;\n    g.yz = a0.yz * x12.xz + h.yz * x12.yw;\n    return 130.0 * dot(m, g);\n}\n\n\n//\tDirection vector for a given octave — each octave scrolls along its own\n//\theading so summed octaves \"boil\" rather than scrolling as a single block.\nvec2 octaveDir(int oct)\t{\n    float a = float(oct) * 1.61803398875 + seed * 0.1;\n    return vec2(cos(a), sin(a));\n}\n\n\nvoid main()\t{\n    vec2 uv = isf_FragNormCoord;\n\n    //\tAspect-correct so noise features are visually round, not stretched.\n    float aspect = RENDERSIZE.x / RENDERSIZE.y;\n    vec2  pos    = vec2(uv.x * aspect, uv.y);\n\n    //\tStable per-shader offset from the seed so different seeds give\n    //\tcompletely different patterns rather than just translated ones.\n    vec2 seedOffset = vec2(seed * 3.14159, seed * 2.71828);\n\n    //\tfBM octave summation.\n    float total      = 0.0;\n    float amplitude  = 1.0;\n    float frequency  = scale;\n    float maxAmp     = 0.0;          //\tfor normalization at the end\n\n    //\tGLSL/SPIR-V wants a constant loop bound; iterate the max and break.\n    for (int i = 0; i < 6; ++i)\t{\n        if (i >= octaves) break;\n\n        vec2 samplePos = pos * frequency\n                       + seedOffset\n                       + octaveDir(i) * TIME * speed;\n\n        total     += snoise(samplePos) * amplitude;\n        maxAmp    += amplitude;\n        amplitude *= persistence;\n        frequency *= lacunarity;\n    }\n\n    //\tNormalize to roughly [-1, 1] regardless of octave count / persistence.\n    total /= max(maxAmp, 0.000001);\n\n    //\tRemap [-1, 1] -> [0, 1].\n    float t = total * 0.5 + 0.5;\n\n    //\tApply contrast around the mid value.\n    t = (t - 0.5) * contrast + 0.5;\n    t = clamp(t, 0.0, 1.0);\n\n    vec3 rgb = mix(colorLow.rgb, colorHigh.rgb, t);\n    float a  = mix(colorLow.a,   colorHigh.a,   t);\n\n    gl_FragColor = vec4(rgb, a);\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Simplex Noise.fs"
 },
 {
  "id": "isf-spiral",
  "title": "Spiral",
  "sub": "two-coloured spiral arms (ISF, VIDVOX)",
  "params": [],
  "extra": [
   {
    "key": "rotation",
    "label": "rotation",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.0
   },
   {
    "key": "count",
    "label": "count",
    "type": "float",
    "min": 0.1,
    "max": 50.0,
    "default": 2.0
   },
   {
    "key": "width",
    "label": "width",
    "type": "float",
    "min": 0.0,
    "max": 0.25,
    "default": 0.125
   },
   {
    "key": "softness",
    "label": "softness",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.25
   },
   {
    "key": "color1",
    "label": "colour 1",
    "type": "color",
    "default": "#000000",
    "group": "colour"
   },
   {
    "key": "color2",
    "label": "colour 2",
    "type": "color",
    "default": "#ffffff",
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float rotation;\nuniform float count;\nuniform float width;\nuniform float softness;\nuniform vec4 color1;\nuniform vec4 color2;\n#define main isfMain\nconst float pi = 3.14159265359;\n\n\nvoid main() {\n\t//\tdetermine if we are on an even or odd line\n\t//\tmath goes like..\n\t//\tr = a + b*theta\n\t//\tChanging the parameter 'a' will turn the spiral, while 'b' controls the distance between successive turnings.\n\t\n\t\n\tvec4 out_color = color1;\n\t\n\t//\tconvert to polar coordinates\n\tvec2 loc = vec2(isf_FragNormCoord[0],isf_FragNormCoord[1]);\n\tloc.y = (loc.y - 0.5) * RENDERSIZE.y / RENDERSIZE.x + 0.5;\n\tfloat r = 2.0 * count * distance(vec2(0.5,0.5), loc) + width;\n\tfloat theta = atan ((loc.y-0.5),(loc.x-0.5));\n\n\tloc.y = r * sin(theta + 2.0 * pi * rotation) + 0.5;\n\n\tif (loc.y < 0.5)\t{\n\t\ttheta = theta + 2.0 * pi;\n\t\ttheta = mod(theta + rotation * 2.0 * pi, 2.0 * pi);\n\t\ttheta = (theta + 2.0 * pi * floor(r - width));\n\t}\n\telse\t{\n\t\ttheta = mod(theta + rotation * 2.0 * pi, 2.0 * pi);\n\t\ttheta = (theta + 2.0 * pi * floor(r + width));\n\t}\n\t\n\tif (width == 0.0)\t{\n\t\tout_color = color1;\n\t}\n\telse \t{\n\t\tfloat dist = abs(r - theta/(2.0*pi));\n\t\tif (dist < width)\t{\n\t\t\tif (dist > width * (1.0-softness))\t{\n\t\t\t\tout_color = mix(color2, color1, (dist - width * (1.0-softness))/(width - width * (1.0-softness)));\n\t\t\t}\n\t\t\telse\t{\n\t\t\t\tout_color = color2;\n\t\t\t}\n\t\t}\n\t}\n\t\n\tgl_FragColor = out_color;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Spiral.fs"
 },
 {
  "id": "isf-sine-warp-gradient",
  "title": "Sine warp",
  "sub": "bands of two colours bent by sine waves (ISF, VIDVOX)",
  "params": [],
  "extra": [
   {
    "key": "rotation",
    "label": "rotation",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.0
   },
   {
    "key": "angle",
    "label": "angle",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.0
   },
   {
    "key": "shift",
    "label": "shift",
    "type": "point",
    "min": [
     0.0,
     0.0
    ],
    "max": [
     1.0,
     1.0
    ],
    "default": [
     0.0,
     0.0
    ]
   },
   {
    "key": "size",
    "label": "size",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.5
   },
   {
    "key": "ycolor",
    "label": "y colour",
    "type": "color",
    "default": "#0080ff",
    "group": "colour"
   },
   {
    "key": "background",
    "label": "background",
    "type": "color",
    "default": "#000000",
    "group": "colour"
   },
   {
    "key": "xcolor",
    "label": "x colour",
    "type": "color",
    "default": "#ff8000",
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float size;\nuniform float rotation;\nuniform float angle;\nuniform vec2 shift;\nuniform vec4 xcolor;\nuniform vec4 ycolor;\nuniform vec4 background;\n#define main isfMain\n//\tBasically just uses the same gradient as the Sine Warp Tile but uses the x/y values as the mix amounts for our colors\n\n\nconst float tau = 6.28318530718;\n\n\nvec2 pattern() {\n\tfloat s = sin(tau * rotation * 0.5);\n\tfloat c = cos(tau * rotation * 0.5);\n\tvec2 tex = isf_FragNormCoord;\n\tfloat scale = 1.0 / max(size,0.001);\n\tvec2 point = vec2( c * tex.x - s * tex.y, s * tex.x + c * tex.y ) * scale;\n\tpoint = point - scale * shift;\n\t//\tdo the sine distort\n\tpoint = 0.5 + 0.5 * vec2( sin(scale * point.x), sin(scale * point.y));\n\t\n\t//\tnow do a rotation\n\tvec2 center = vec2(0.5,0.5);\n\tfloat r = distance(center, point);\n\tfloat a = atan ((point.y-center.y),(point.x-center.x));\n\t\n\ts = sin(a + tau * angle);\n\tc = cos(a + tau * angle);\n\t\n\tfloat zoom = max(abs(s),abs(c))*RENDERSIZE.x / RENDERSIZE.y;\n\t\n\tpoint.x = (r * c)/zoom + 0.5;\n\tpoint.y = (r * s)/zoom + 0.5;\n\n\treturn point;\n}\n\n\nvoid main() {\n\n\tvec2 pat = pattern();\n\n\tgl_FragColor = background + pat.x * xcolor + pat.y * ycolor;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Sine Warp Gradient.fs"
 },
 {
  "id": "isf-random-lines",
  "title": "Random lines",
  "sub": "a scribble of coloured lines (ISF, VIDVOX)",
  "params": [],
  "extra": [
   {
    "key": "lineCount",
    "label": "line count",
    "type": "float",
    "min": 1.0,
    "max": 60.0,
    "default": 15.0
   },
   {
    "key": "randomSeed",
    "label": "seed",
    "type": "float",
    "min": 0.01,
    "max": 1.0,
    "default": 0.25
   },
   {
    "key": "lineWidth",
    "label": "line width",
    "type": "float",
    "min": 0.0,
    "max": 0.25,
    "default": 0.025
   },
   {
    "key": "randomizeAllPoints",
    "label": "randomize points",
    "type": "bool",
    "default": 0
   },
   {
    "key": "wobbleAmount",
    "label": "wobble",
    "type": "float",
    "min": 0.0,
    "max": 0.1,
    "default": 0.0
   },
   {
    "key": "randomizeWidth",
    "label": "randomize width",
    "type": "bool",
    "default": 0
   },
   {
    "key": "colorSaturation",
    "label": "saturation",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 1.0,
    "group": "colour"
   },
   {
    "key": "hueRange",
    "label": "hue range",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.2,
    "group": "colour"
   },
   {
    "key": "randomizeBrightness",
    "label": "randomize brightness",
    "type": "bool",
    "default": 1,
    "group": "colour"
   },
   {
    "key": "randomizeAlpha",
    "label": "randomize alpha",
    "type": "bool",
    "default": 0,
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float lineCount;\nuniform float lineWidth;\nuniform float randomSeed;\nuniform float wobbleAmount;\nuniform float hueRange;\nuniform float colorSaturation;\nuniform bool randomizeBrightness;\nuniform bool randomizeWidth;\nuniform bool randomizeAllPoints;\nuniform bool randomizeAlpha;\n#define main isfMain\nvec3 rgb2hsv(vec3 c)\t{\n\tvec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);\n\t//vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));\n\t//vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));\n\tvec4 p = c.g < c.b ? vec4(c.bg, K.wz) : vec4(c.gb, K.xy);\n\tvec4 q = c.r < p.x ? vec4(p.xyw, c.r) : vec4(c.r, p.yzx);\n\t\n\tfloat d = q.x - min(q.w, q.y);\n\tfloat e = 1.0e-10;\n\treturn vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);\n}\n\nvec3 hsv2rgb(vec3 c)\t{\n\tvec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);\n\tvec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);\n\treturn c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);\n}\n\nfloat rand(vec2 co){\n    return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);\n}\n\nbool is_point_above_line(vec2 pt, float slope, float intercept)\t{\n\tbool returnMe = false;\n\tfloat y = slope * pt.x + intercept;\n\tif (y < pt.y)\n\t\treturnMe = true;\n\treturn returnMe;\n}\n\n//\treturns two values – distrance from the line and the percentage of the way on the line\nfloat distance_from_point_to_line(vec2 pt, vec2 l1, vec2 l2){\n\tfloat returnMe = 0.0;\n\tfloat a = (l2.y - l1.y);\n\tfloat b = (l2.x - l1.x);\n\tfloat c = 0.0;\n\t\n\t//\tif b is zero, this is a vertical line!\n\t//\tin which case distance is based on x distance alone\n\tif (b == 0.0)\t{\n\t\tfloat minY = min(l1.y, l2.y);\n\t\tfloat maxY = max(l1.y, l2.y);\n\t\t\n\t\t//\tif we're between the two points distrance is straight up x diff\n\t\tif ((pt.y > minY) && (pt.y < maxY))\t{\n\t\t\treturnMe = abs(pt.x-l1.x);\n\t\t}\n\t\telse\t{\n\t\t\t//returnMe = min(distance(pt, l1), distance(pt, l2));\n\t\t\treturnMe = -1.0;\n\t\t}\n\t}\n\t//\tif a is zero, this is a horizontal line\n\telse if (a == 0.0)\t{\n\t\tfloat minX = min(l1.x, l2.x);\n\t\tfloat maxX = max(l1.x, l2.x);\n\t\t\n\t\t//\tif we're between the two points distrance is straight up y diff\n\t\tif ((pt.x > minX) && (pt.x < maxX))\t{\n\t\t\treturnMe = abs(pt.y - l1.y);\n\t\t}\n\t\telse\t{\n\t\t\t//returnMe = min(distance(pt, l1), distance(pt, l2));\n\t\t\treturnMe = -1.0;\n\t\t}\n\t}\n\t//\tif b isn't 0, solve for c now that we know a, b, and either l1 or l2\n\telse\t{\t\t\n\t\t//\there's the tricky bit-\n\t\t//\tif pt is beyond l1 and l2, we should switch to distance from those points\n\t\t//\tin order to determine this we need to use the perpendicular lines to the segment l1|l2 that pass through l1 & l2\n\t\t//\tthe slope of the perp line will be -1.0 / slope of original line\n\t\tfloat m = a / b;\n\t\tfloat perpm = -b / a;\n\t\tvec2 left_line_pt = l1;\n\t\tvec2 right_line_pt = l2;\n\t\tif (l1.x > l2.x)\t{\n\t\t\tleft_line_pt = l2;\n\t\t\tright_line_pt = l1;\n\t\t}\n\t\t\n\t\tfloat perp_intercept1 = left_line_pt.y - perpm * left_line_pt.x;\n\t\tfloat perp_intercept2 = right_line_pt.y - perpm * right_line_pt.x;\n\t\t\n\t\tif (m > 0.0)\t{\n\t\t\t/*\n\t\t\tif (is_point_above_line(pt, perpm, perp_intercept1)==false)\t{\n\t\t\t\t//returnMe = distance(pt, left_line_pt);\n\t\t\t\treturnMe = -1.0;\n\t\t\t}\n\t\t\telse if (is_point_above_line(pt, perpm, perp_intercept2)==true)\t{\n\t\t\t\t//returnMe = distance(pt, right_line_pt);\n\t\t\t\treturnMe = -1.0;\n\t\t\t}\n\t\t\telse\t{\n\t\t\t\treturnMe = abs(a * pt.x - b * pt.y + l2.x * l1.y - l2.y * l1.x) / sqrt(a*a + b*b);\n\t\t\t}\n\t\t\t*/\n\t\t\treturnMe = abs(a * pt.x - b * pt.y + l2.x * l1.y - l2.y * l1.x) / sqrt(a*a + b*b);\n\t\t}\n\t\telse\t{\n\t\t\t/*\n\t\t\tif (is_point_above_line(pt, perpm, perp_intercept1)==true)\t{\n\t\t\t\t//returnMe = distance(pt, left_line_pt);\n\t\t\t\treturnMe = -1.0;\n\t\t\t}\n\t\t\telse if (is_point_above_line(pt, perpm, perp_intercept2)==false)\t{\n\t\t\t\t//returnMe = distance(pt, right_line_pt);\n\t\t\t\treturnMe = -1.0;\n\t\t\t}\n\t\t\telse\t{\n\t\t\t\treturnMe = abs(a * pt.x - b * pt.y + l2.x * l1.y - l2.y * l1.x) / sqrt(a*a + b*b);\n\t\t\t}\n\t\t\t*/\n\t\t\treturnMe = abs(a * pt.x - b * pt.y + l2.x * l1.y - l2.y * l1.x) / sqrt(a*a + b*b);\n\t\t}\n\t}\n\t \n    return returnMe;\n}\n\nvoid main()\t{\n\tfloat\t\tmaxWidth = lineWidth;\n\tfloat\t\tminWidth = 1.0 / min(RENDERSIZE.x, RENDERSIZE.y);\n\tif (maxWidth < minWidth)\n\t\tmaxWidth = minWidth;\n\t\n\tvec4\t\tresult = vec4(0.0);\n\tvec2\t\tthisPoint = isf_FragNormCoord;\n\tvec3\t\tcolorHSL;\n\tvec2\t\tpt1, pt2;\n\tfloat\t\tbaseHue = rand(vec2(floor(lineCount), 1.0));\n\t\n\tcolorHSL.x = baseHue;\n\tcolorHSL.y = colorSaturation;\n\tcolorHSL.z = 1.0;\n\tif (randomizeBrightness)\t{\n\t\tcolorHSL.z = rand(vec2(floor(lineCount)+randomSeed * 3.72, randomSeed + lineCount * 0.649));\n\t}\n\t\n\tvec2 wobbleVector = vec2(0.0);\n\t\n\tpt1 = vec2(rand(vec2(floor(lineCount)+randomSeed*1.123,randomSeed*1.321)),rand(vec2(randomSeed*2.123,randomSeed*3.325)));\n\tpt2 = vec2(rand(vec2(floor(lineCount)+randomSeed*0.317,randomSeed*2.591)),rand(vec2(randomSeed*1.833,randomSeed*4.916)));\n\t\n\tif (wobbleAmount > 0.0)\t{\n\t\twobbleVector = wobbleAmount * vec2(rand(vec2(TIME*1.123,TIME*3.239)),rand(vec2(TIME*3.321,TIME*2.131))) - vec2(wobbleAmount / 2.0);\n\t\tpt1 = pt1 + wobbleVector;\n\t\t\n\t\twobbleVector = wobbleAmount * vec2(rand(vec2(TIME*6.423,TIME*1.833)),rand(vec2(TIME*2.436,TIME*7.532))) - vec2(wobbleAmount / 2.0);\n\t\tpt2 = pt2 + wobbleVector;\n\t}\n\t\n\tfloat\t\trandomWidth = maxWidth;\n\t\n\tif (randomizeWidth)\t{\n\t\trandomWidth = clamp(maxWidth * rand(vec2(1.0 + randomSeed * 4.672, randomSeed * lineCount * 2.523)), minWidth, maxWidth);\n\t}\n\t\n\tif (distance_from_point_to_line(thisPoint, pt1, pt2) < randomWidth)\t{\n\t\tfloat newAlpha = 1.0;\n\t\t\n\t\tif (randomizeAlpha)\t{\n\t\t\tnewAlpha = 0.25 + 0.5 * rand(vec2(1.0 + floor(lineCount)+randomSeed * 1.938, randomSeed * lineCount * 1.541));\n\t\t}\n\t\t\n\t\tresult.rgb = hsv2rgb(colorHSL);\n\t\tresult.a = result.a + newAlpha;\n\t}\n\t\n\tfor (float i = 0.0; i < 60.0; ++i)\t{\n\t\tif (result.a > 0.75)\n\t\t\tbreak;\n\t\tif (i >= lineCount - 1.0)\n\t\t\tbreak;\n\t\tif (randomizeAllPoints)\t{\n\t\t\tpt1 = vec2(rand(vec2(i+randomSeed*1.123,floor(lineCount)+randomSeed*1.321)),rand(vec2((1.0+i)*floor(lineCount)+randomSeed*2.123,i+randomSeed*1.325)));\n\t\t\t\n\t\t\tif (wobbleAmount > 0.0)\t{\n\t\t\t\twobbleVector = wobbleAmount * vec2(rand(vec2(i*floor(lineCount)+TIME*3.123,i*floor(lineCount)+TIME*3.239)),rand(vec2(i*floor(lineCount)+TIME*3.321,i*floor(lineCount)+TIME*2.131))) - vec2(wobbleAmount / 2.0);\n\t\t\t\tpt1 = pt1 + wobbleVector;\n\t\t\t}\n\t\t}\n\t\telse\t{\n\t\t\tpt1 = pt2;\n\t\t}\n\t\tpt2 = vec2(rand(vec2(i*floor(lineCount)+randomSeed*3.573,i+randomSeed*6.273)),rand(vec2(i+randomSeed*9.253,i+randomSeed*7.782)));\n\t\t\n\t\tif (wobbleAmount > 0.0)\t{\n\t\t\twobbleVector = wobbleAmount * vec2(rand(vec2(i*floor(lineCount)+TIME*3.573,i+randomSeed*6.273)),rand(vec2(i+TIME*9.253,i+TIME*7.782))) - vec2(wobbleAmount / 2.0);\n\t\t\tpt2 = pt2 + wobbleVector;\n\t\t}\n\t\t\n\t\tif (randomizeWidth)\t{\n\t\t\trandomWidth = clamp(maxWidth * rand(vec2(i + randomSeed * 4.672, 1.673 + i * randomSeed * 2.523)), minWidth, maxWidth);\n\t\t}\n\t\t\n\t\tif (distance_from_point_to_line(thisPoint, pt1, pt2) < randomWidth)\t{\n\t\t\t//result = vec4(1.0);\n\t\t\tfloat newAlpha = 1.0;\n\t\t\t\n\t\t\tif (randomizeAlpha)\t{\n\t\t\t\tnewAlpha = 0.25 + 0.25 * rand(vec2(i + floor(lineCount)+randomSeed * 1.938, randomSeed * lineCount * 1.541));\n\t\t\t}\n\t\t\t\n\t\t\tcolorHSL.x = mod(baseHue + hueRange * rand(vec2(floor(lineCount)+randomSeed, i)), 1.0);\n\t\t\tif (randomizeBrightness)\t{\n\t\t\t\tcolorHSL.z = 0.15 + 0.85 * rand(vec2(i + floor(lineCount)+randomSeed * 2.78, randomSeed + lineCount * 0.249));\n\t\t\t}\n\t\t\tresult.rgb = result.rgb + hsv2rgb(colorHSL) * newAlpha;\n\t\t\tresult.a = result.a + newAlpha;\n\t\t}\n\t}\n\t\n\tgl_FragColor = result;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Random Lines.fs"
 },
 {
  "id": "isf-poly-star",
  "title": "Star",
  "sub": "a star with as many points as asked (ISF)",
  "params": [],
  "extra": [
   {
    "key": "pointRadiusInside",
    "label": "radius inside",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.1
   },
   {
    "key": "pointRadiusOutside",
    "label": "radius outside",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.1
   },
   {
    "key": "buldge",
    "label": "bulge",
    "type": "float",
    "min": 0.0,
    "max": 10.0,
    "default": 5.0
   },
   {
    "key": "pointRotation",
    "label": "rotation",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.0
   },
   {
    "key": "pointCount",
    "label": "point count",
    "type": "float",
    "min": 3.0,
    "max": 20.0,
    "default": 5.0
   },
   {
    "key": "starColor",
    "label": "star colour",
    "type": "color",
    "default": "#ffffff",
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float pointCount;\nuniform float buldge;\nuniform float pointRadiusInside;\nuniform float pointRadiusOutside;\nuniform float pointRotation;\nuniform vec4 starColor;\n#define main isfMain\nfloat rand(vec2 co){\n    return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);\n}\n\nconst float pi = 3.14159265359;\n\nvoid main()\t{\n\tvec4 inputPixelColor = vec4(0.0);\n\tfloat angleInc = 1.0 / pointCount;\n\t\n\tvec2 loc = RENDERSIZE * isf_FragNormCoord;\n\t//\t'r' is the radius- the distance in pixels from 'loc' to the center of the rendering space\n\tfloat r = distance(RENDERSIZE/2.0, loc);\n\tr /= max(RENDERSIZE.x,RENDERSIZE.y);\n\t//\t'a' is the angle of the line segment from the center to loc is rotated\n\tfloat a = atan ((loc.y-RENDERSIZE.y/2.0),(loc.x-RENDERSIZE.x/2.0));\n\ta += pi;\n\ta /= 2.0*pi;\n\ta += pointRotation;\n\t//\t'at' is the angle time\n\tfloat at = mod(a,angleInc) / angleInc;\n\t//\t'rd' is the radius at this angle for the shape \n\tfloat starness = 10.0 - buldge;\n\tfloat rd = pointRadiusOutside * pow(at,starness) + pointRadiusInside;\n\tinputPixelColor = (r < rd) ? starColor : vec4(0.0);\n\tat = 1.0 - at;\n\trd = pointRadiusOutside * pow(at,starness) + pointRadiusInside;\n\tinputPixelColor = (r < rd) ? starColor : inputPixelColor;\n\t\n\tgl_FragColor = inputPixelColor;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Poly Star.fs"
 },
 {
  "id": "isf-lines",
  "title": "Lines",
  "sub": "parallel lines at any angle (ISF, VIDVOX)",
  "params": [],
  "extra": [
   {
    "key": "line_width",
    "label": "line width",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.05
   },
   {
    "key": "shift",
    "label": "shift",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.0
   },
   {
    "key": "angle",
    "label": "angle",
    "type": "float",
    "min": -1.0,
    "max": 1.0,
    "default": 0.25
   },
   {
    "key": "spacing",
    "label": "spacing",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.5
   },
   {
    "key": "color2",
    "label": "colour 2",
    "type": "color",
    "default": "#000000",
    "group": "colour"
   },
   {
    "key": "color1",
    "label": "colour 1",
    "type": "color",
    "default": "#ffffff",
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float spacing;\nuniform float line_width;\nuniform float angle;\nuniform float shift;\nuniform vec4 color1;\nuniform vec4 color2;\n#define main isfMain\nconst float pi = 3.14159265359;\n\n\nfloat pattern() {\n\tfloat s = sin(angle * pi);\n\tfloat c = cos(angle * pi);\n\tvec2 tex = isf_FragNormCoord * RENDERSIZE;\n\tfloat spaced = RENDERSIZE.y * spacing;\n\tvec2 point = vec2( c * tex.x - s * tex.y, s * tex.x + c * tex.y ) * max(1.0/spaced,0.001);\n\tfloat d = point.y;\n\tfloat w = line_width;\n\tif (w > spacing)\t{\n\t\tw = 0.99*spacing;\t\n\t}\n\treturn ( mod(d + shift*spacing + w * 0.5,spacing) );\n}\n\n\nvoid main() {\n\t//\tdetermine if we are on a line\n\t//\tmath goes something like, figure out distance to the closest line, then draw color2 if we're within range\n\t//\ty = m*x + b\n\t//\tm = (y1-y0)/(x1-x0) = tan(angle)\n\t\n\tvec4 out_color = color2;\n\tfloat w = line_width;\n\tif (w > spacing)\t{\n\t\tw = 0.99*spacing;\t\n\t}\n\tfloat pat = pattern();\n\tif ((pat > 0.0)&&(pat <= w))\t{\n\t\tfloat percent = (1.0-abs(w-2.0*pat)/w);\n\t\tpercent = clamp(percent,0.0,1.0);\n\t\tout_color = mix(color2,color1,percent);\n\t}\n\t\n\tgl_FragColor = out_color;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Lines.fs"
 },
 {
  "id": "isf-noise",
  "title": "Static",
  "sub": "blocks of random noise (ISF, VIDVOX)",
  "params": [],
  "extra": [
   {
    "key": "threshold",
    "label": "threshold",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.0
   },
   {
    "key": "cell_size",
    "label": "cell size",
    "type": "float",
    "min": 0.0,
    "max": 0.5,
    "default": 0.125
   },
   {
    "key": "seed",
    "label": "seed",
    "type": "float",
    "min": 0.01,
    "max": 1.0,
    "default": 0.5
   },
   {
    "key": "use_time",
    "label": "animated",
    "type": "bool",
    "default": 1
   },
   {
    "key": "color_mode",
    "label": "colour mode",
    "type": "long",
    "values": [
     0,
     1,
     2,
     3
    ],
    "labels": [
     "b&w",
     "alpha",
     "rgb",
     "rgba"
    ],
    "default": 2,
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float seed;\nuniform float cell_size;\nuniform float threshold;\nuniform bool use_time;\nuniform int color_mode;\n#define main isfMain\nfloat rand(vec2 co){\n    return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);\n}\n\nvoid main()\n{\n// CALCULATE EDGES OF CURRENT CELL\n\tfloat tmpSeed = seed;\n\tif (use_time)\t{\n\t\ttmpSeed = max(mod(tmpSeed * TIME,1.0),0.01);\n\t}\n\t\n\t//\tif the size is 0.0 do this for every pixel\n\tif (cell_size == 0.0)\t{\n\t\tvec4 outColor = vec4(0.0);\n\t\tfloat translated = RENDERSIZE.x * isf_FragNormCoord[0] + isf_FragNormCoord[1];\n\t\tfloat val = rand(vec2(translated, tmpSeed));\n\t\tif (val >= threshold)\t{\n\t\t\t//\tb&w\n\t\t\tif (color_mode == 0)\t{\n\t\t\t\toutColor = vec4(1.0);\n\t\t\t}\n\t\t\t//\tgrayscale, use the alpha\n\t\t\telse if (color_mode == 1)\t{\n\t\t\t\toutColor = vec4(1.0, 1.0, 1.0, val);\n\t\t\t}\n\t\t\t//\tRGB\n\t\t\telse if (color_mode == 2)\t{\n\t\t\t\tfloat rRand = rand(vec2(translated + 0.1542, tmpSeed));\n\t\t\t\tfloat gRand = rand(vec2(translated + 0.0835, tmpSeed));\n\t\t\t\tfloat bRand = rand(vec2(translated + 0.2547, tmpSeed));\n\t\t\t\toutColor = vec4(rRand, gRand, bRand, 1.0);\n\t\t\t}\n\t\t\t//\tRGBA\n\t\t\telse if (color_mode == 3)\t{\n\t\t\t\tfloat rRand = rand(vec2(translated + 0.1542, tmpSeed));\n\t\t\t\tfloat gRand = rand(vec2(translated + 0.0835, tmpSeed));\n\t\t\t\tfloat bRand = rand(vec2(translated + 0.2547, tmpSeed));\n\t\t\t\toutColor = vec4(rRand, gRand, bRand, val);\n\t\t\t}\n\t\t}\n\t\tgl_FragColor = outColor;\n\t}\n\telse\t{\n\t\t// Position of current pixel\n\t\tvec2 xy; \n\t\txy.x = isf_FragNormCoord[0];\n\t\txy.y = isf_FragNormCoord[1];\n\n\n\t\t// Left and right of tile\n\t\tfloat CellWidth = cell_size;\n\t\tfloat CellHeight = cell_size;\n\t\t\n\t\t\n\t\t//\tdivide 1 by the cell width and cell height to determine the count\n\t\tfloat rows = floor(1.0/CellHeight);\n\t\tfloat cols = floor(1.0/CellWidth);\n\t\tfloat count = floor(rows * cols);\n\t\t\n\t\t//\tfigure out the ID # of the region\n\t\tfloat region = cols*floor(xy.x / CellWidth) + floor(xy.y / CellHeight);\n\n\t\t//\tuse this to draw the gradient of the regions as gray colors..\n\t\t//gl_FragColor = vec4(vec3(region/count),1.0);\n\t\t\n\t\t//\tnow translate this region to another random region using our seed and region\n\t\tfloat translated = clamp(rand(vec2(region/count, tmpSeed)),0.0,1.0);\n\t\t//translated = region/count;\n\t\t//gl_FragColor = vec4(vec3(translated),1.0);\n\t\t\n\t\t//\tquantize the translated!\n\t\ttranslated = floor(count * translated);\n\t\t//gl_FragColor = vec4(vec3(translated),1.0);\n\t\t//\tnow convert the translated region back to an xy location\n\t\t//\tget the relative position within the original block and then add on the translated amount\n\t\txy.x = (xy.x - floor(xy.x / CellWidth)*CellWidth) + CellWidth * floor(translated / rows);\n\t\t//xy.x = (xy.x - floor(xy.x / CellWidth)*CellWidth);\n\t\txy.y = xy.y - floor(xy.y / CellHeight)*CellHeight + CellHeight * floor(mod(translated , cols));\n\t\t\n\t\tfloat val = rand(vec2(translated, tmpSeed));\n\t\t\n\t\tvec4 outColor = vec4(0.0);\n\t\t\n\t\tif (val >= threshold)\t{\n\t\t\t//\tb&w\n\t\t\tif (color_mode == 0)\t{\n\t\t\t\toutColor = vec4(1.0);\n\t\t\t}\n\t\t\t//\tgrayscale, use the alpha\n\t\t\telse if (color_mode == 1)\t{\n\t\t\t\toutColor = vec4(1.0, 1.0, 1.0, val);\n\t\t\t}\n\t\t\t//\tRGB\n\t\t\telse if (color_mode == 2)\t{\n\t\t\t\tfloat rRand = rand(vec2(translated + 0.1542, tmpSeed));\n\t\t\t\tfloat gRand = rand(vec2(translated + 0.0835, tmpSeed));\n\t\t\t\tfloat bRand = rand(vec2(translated + 0.2547, tmpSeed));\n\t\t\t\toutColor = vec4(rRand, gRand, bRand, 1.0);\n\t\t\t}\n\t\t\t//\tRGBA\n\t\t\telse if (color_mode == 3)\t{\n\t\t\t\tfloat rRand = rand(vec2(translated + 0.1542, tmpSeed));\n\t\t\t\tfloat gRand = rand(vec2(translated + 0.0835, tmpSeed));\n\t\t\t\tfloat bRand = rand(vec2(translated + 0.2547, tmpSeed));\n\t\t\t\toutColor = vec4(rRand, gRand, bRand, val);\n\t\t\t}\n\t\t}\n\t\t\n\t\tgl_FragColor = outColor;\n\t\t\n\t}\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Noise.fs"
 },
 {
  "id": "isf-random-checkerboard",
  "title": "Random checks",
  "sub": "a chequerboard with every square its own shade (ISF, VIDVOX)",
  "params": [],
  "extra": [
   {
    "key": "offset",
    "label": "offset",
    "type": "point",
    "min": [
     0.0,
     0.0
    ],
    "max": [
     1.0,
     1.0
    ],
    "default": [
     0.0,
     0.0
    ]
   },
   {
    "key": "rSeed",
    "label": "seed",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.71
   },
   {
    "key": "width",
    "label": "width",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.25
   },
   {
    "key": "brightness",
    "label": "brightness",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.95,
    "group": "colour"
   },
   {
    "key": "hue",
    "label": "hue",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.0,
    "group": "colour"
   },
   {
    "key": "randAlpha",
    "label": "random alpha",
    "type": "bool",
    "default": 0,
    "group": "colour"
   },
   {
    "key": "randBright",
    "label": "random brightness",
    "type": "bool",
    "default": 0,
    "group": "colour"
   },
   {
    "key": "randHue",
    "label": "random hue",
    "type": "bool",
    "default": 1,
    "group": "colour"
   },
   {
    "key": "saturation",
    "label": "saturation",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.5,
    "group": "colour"
   },
   {
    "key": "randSaturation",
    "label": "random saturation",
    "type": "bool",
    "default": 0,
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float width;\nuniform vec2 offset;\nuniform float hue;\nuniform float saturation;\nuniform float brightness;\nuniform bool randHue;\nuniform bool randSaturation;\nuniform bool randBright;\nuniform bool randAlpha;\nuniform float rSeed;\n#define main isfMain\nfloat rand(vec2 co){\n    return fract(sin(dot(co.xy ,vec2(12.9898,78.233))) * 43758.5453);\n}\n\nvec4 rand4(vec4 co)\t{\n\tvec4\treturnMe = vec4(0.0);\n\treturnMe.r = rand(co.rg);\n\treturnMe.g = rand(co.gb);\n\treturnMe.b = rand(co.ba);\n\treturnMe.a = rand(co.rb);\n\treturn returnMe;\n}\n\nvec3 hsv2rgb(vec3 c)\t{\n\tvec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);\n\tvec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);\n\treturn c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);\n}\n\nvoid main() {\n\n\tvec4 out_color = vec4(0.0);\n\tvec2 coord = isf_FragNormCoord;\n\tvec4 hsv = vec4(hue, saturation, brightness, 1.0);\n\tfloat minW = max(width,1.0/RENDERSIZE.y);\n\tvec2 indexes = floor((coord+offset) / minW);\n\tfloat index = indexes.x + indexes.y/minW;\n\t\n\thsv.r = (randHue) ? mod(hsv.r + rand(vec2(index, rSeed + 0.34219)),1.0) : hsv.r;\n\thsv.g = (randSaturation) ? mod(hsv.g + rand(vec2(index, rSeed + 0.57731)),1.0) : hsv.g;\n\thsv.b = (randBright) ? mod(hsv.b + rand(vec2(index, rSeed + 0.79436)),1.0) : hsv.b;\n\thsv.a = (randAlpha) ? rand(vec2(hsv.a + index, rSeed + 1.37665)) : hsv.a;\n\t\n\tout_color.rgb = hsv2rgb(hsv.rgb);\n\tout_color.a = hsv.a;\n\t\n\tgl_FragColor = out_color;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Random Checkerboard.fs"
 },
 {
  "id": "isf-brick-pattern",
  "title": "Bricks",
  "sub": "a brick wall (ISF, patriciogv)",
  "params": [],
  "extra": [
   {
    "key": "fillSize",
    "label": "fill size",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.9
   },
   {
    "key": "brickSize",
    "label": "brick size",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.2
   },
   {
    "key": "brickOffset",
    "label": "brick offset",
    "type": "point",
    "min": [
     0.0,
     0.0
    ],
    "max": [
     1.0,
     1.0
    ],
    "default": [
     0.0,
     0.0
    ]
   },
   {
    "key": "brickColor",
    "label": "brick colour",
    "type": "color",
    "default": "#ffffff",
    "group": "colour"
   },
   {
    "key": "fillColor",
    "label": "fill colour",
    "type": "color",
    "default": "#000000",
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float brickSize;\nuniform float fillSize;\nuniform vec2 brickOffset;\nuniform vec4 fillColor;\nuniform vec4 brickColor;\n#define main isfMain\n// Based on Brick example from https://thebookofshaders.com/09/\n// Author @patriciogv ( patriciogonzalezvivo.com ) - 2015\n\n\n\nvec2 brickTile(vec2 _st, float _zoom){\n    _st *= _zoom;\n\n    // Here is where the offset is happening\n    _st.x += step(1., mod(_st.y,2.0)) * 0.5;\n\n    return fract(_st);\n}\n\nfloat box(vec2 _st, vec2 _size){\n    _size = vec2(0.5)-_size*0.5;\n    vec2 uv = smoothstep(_size,_size+vec2(1e-4),_st);\n    uv *= smoothstep(_size,_size+vec2(1e-4),vec2(1.0)-_st);\n    return uv.x*uv.y;\n}\n\nvoid main(void){\n    vec2 st = isf_FragNormCoord;\n    vec4 color = fillColor;\n    float brickCount = (brickSize == 0.0) ? max(RENDERSIZE.x,RENDERSIZE.y) : 1.0 / brickSize;\n    //\tApply the offset\n    st += brickOffset;\n    // Apply the brick tiling\n    st = brickTile(st,brickCount);\n\n\tfloat val = box(st,vec2(fillSize));\n    color = mix(fillColor,brickColor,val);\n\n    // Uncomment to see the space coordinates\n    //color.rgb = vec3(st,0.0);\n\n    gl_FragColor = color;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Brick Pattern.fs"
 },
 {
  "id": "isf-grid-warp",
  "title": "Warped grid",
  "sub": "graph paper bulging round a point (ISF, VIDVOX)",
  "params": [],
  "extra": [
   {
    "key": "radius",
    "label": "radius",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.25
   },
   {
    "key": "majorDivisions",
    "label": "major divisions",
    "type": "long",
    "values": [
     0,
     1,
     2,
     3,
     4,
     5,
     6,
     7,
     8,
     9,
     10,
     11,
     12,
     13,
     14,
     15,
     16
    ],
    "labels": [
     "0",
     "1",
     "2",
     "3",
     "4",
     "5",
     "6",
     "7",
     "8",
     "9",
     "10",
     "11",
     "12",
     "13",
     "14",
     "15",
     "16"
    ],
    "default": 6
   },
   {
    "key": "majorDivisionLineWidth",
    "label": "major division line width",
    "type": "float",
    "min": 1.0,
    "max": 5.0,
    "default": 3.0
   },
   {
    "key": "square",
    "label": "square",
    "type": "bool",
    "default": 1
   },
   {
    "key": "minorHDivisions",
    "label": "minor h divisions",
    "type": "long",
    "values": [
     0,
     1,
     2,
     3,
     4,
     5,
     6,
     7,
     8
    ],
    "labels": [
     "0",
     "1",
     "2",
     "3",
     "4",
     "5",
     "6",
     "7",
     "8"
    ],
    "default": 2
   },
   {
    "key": "minorVDivisions",
    "label": "minor v divisions",
    "type": "long",
    "values": [
     0,
     1,
     2,
     3,
     4,
     5,
     6,
     7,
     8
    ],
    "labels": [
     "0",
     "1",
     "2",
     "3",
     "4",
     "5",
     "6",
     "7",
     "8"
    ],
    "default": 1
   },
   {
    "key": "level",
    "label": "level",
    "type": "float",
    "min": -1.0,
    "max": 1.0,
    "default": -0.5
   },
   {
    "key": "center",
    "label": "centre",
    "type": "point",
    "min": [
     0.0,
     0.0
    ],
    "max": [
     1.0,
     1.0
    ],
    "default": [
     0.5,
     0.5
    ]
   },
   {
    "key": "bgColor",
    "label": "background colour",
    "type": "color",
    "default": "#000000",
    "group": "colour"
   },
   {
    "key": "lineColor",
    "label": "line colour",
    "type": "color",
    "default": "#f18f00",
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float level;\nuniform float radius;\nuniform vec2 center;\nuniform vec4 bgColor;\nuniform vec4 lineColor;\nuniform int majorDivisions;\nuniform int minorHDivisions;\nuniform int minorVDivisions;\nuniform float majorDivisionLineWidth;\nuniform bool square;\n#define main isfMain\nconst float minorDivisionLineWidth = 1.0;\nconst float pi = 3.14159265359;\n\n#ifndef GL_ES\nfloat distance (vec2 center, vec2 pt)\n{\n\tfloat tmp = pow(center.x-pt.x,2.0)+pow(center.y-pt.y,2.0);\n\treturn pow(tmp,0.5);\n}\n#endif\n\nvoid main() {\n\tvec2 uv = vec2(isf_FragNormCoord[0],isf_FragNormCoord[1]);\n\tvec2 texSize = RENDERSIZE;\n\tvec2 tc = uv * texSize;\n\tvec2 modifiedCenter = center * RENDERSIZE;\n\tfloat r = distance(modifiedCenter, tc);\n\tfloat a = atan ((tc.y-modifiedCenter.y),(tc.x-modifiedCenter.x));\n\tfloat radius_sized = radius * length(RENDERSIZE);\n\tvec4 inputPixelColor = bgColor;\n\t\n\ttc -= modifiedCenter;\n\n\tif (r < radius_sized) \t{\n\t\tfloat percent = 1.0-(radius_sized - r) / radius_sized;\n\t\tif (level>=0.0)\t{\n\t\t\tpercent = percent * percent;\n\t\t\ttc.x = r*pow(percent,level) * cos(a);\n\t\t\ttc.y = r*pow(percent,level) * sin(a);\n\t\t}\n\t\telse\t{\n\t\t\tfloat adjustedLevel = level/2.0;\n\t\t\ttc.x = r*pow(percent,adjustedLevel) * cos(a);\n\t\t\ttc.y = r*pow(percent,adjustedLevel) * sin(a);\t\t\n\t\t}\n\t}\n\ttc += modifiedCenter;\n\t\n\tvec2 loc = tc;\n\tvec2 divisionSize = (square) ? vec2(max(RENDERSIZE.x,RENDERSIZE.y)) : RENDERSIZE;\n\tdivisionSize = (divisionSize - majorDivisionLineWidth) / (1.0 + float(majorDivisions));\n\tvec2 modLoc = mod(loc,divisionSize);\n\tif ((modLoc.x < majorDivisionLineWidth)||(modLoc.y < majorDivisionLineWidth))\t{\n\t\tinputPixelColor = lineColor;\n\t}\n\tif (minorHDivisions > 0)\t{\n\t\tvec2\tlocDivisionSize = (divisionSize) / (1.0+float(minorHDivisions));\n\t\tmodLoc = mod(loc,locDivisionSize);\n\t\tif (modLoc.x < minorDivisionLineWidth)\t{\n\t\t\tinputPixelColor = lineColor;\n\t\t}\n\t}\n\tif (minorVDivisions > 0)\t{\n\t\tvec2\tlocDivisionSize = (divisionSize) / (1.0+float(minorVDivisions));\n\t\tmodLoc = mod(loc,locDivisionSize);\n\t\tif (modLoc.y < minorDivisionLineWidth)\t{\n\t\t\tinputPixelColor = lineColor;\n\t\t}\n\t}\n\t\n\tgl_FragColor = inputPixelColor;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Grid Warp.fs"
 },
 {
  "id": "isf-color-bars",
  "title": "ISF colour bars",
  "sub": "plain test bars (ISF, VIDVOX)",
  "params": [],
  "extra": [
   {
    "key": "colorShift",
    "label": "colour shift",
    "type": "float",
    "min": 0.0,
    "max": 1.0,
    "default": 0.0,
    "group": "colour"
   }
  ],
  "source": "#version 300 es\nprecision highp float;\nin vec2 vUv; out vec4 vjOut;\nuniform float vjTime; uniform vec2 vjSize;\n#define TIME vjTime\n#define RENDERSIZE vjSize\n#define isf_FragNormCoord vUv\n#define vv_FragNormCoord vUv\n#define gl_FragColor vjOut\n#define TIMEDELTA 0.016667\n#define FRAMEINDEX int(vjTime * 60.0)\n#define PASSINDEX 0\n#define DATE vec4(2026.0, 1.0, 1.0, vjTime)\nuniform float colorShift;\n#define main isfMain\nconst vec4 topColorsArray[9]= vec4[9](\n\tvec4(0.412, 0.412, 0.412, 1.0),\n\tvec4(0.757, 0.757, 0.757, 1.0),\n\tvec4(0.757, 0.757, 0.000, 1.0),\n\tvec4(0.000, 0.757, 0.757, 1.0),\n\tvec4(0.000, 0.757, 0.000, 1.0),\n\tvec4(0.757, 0.000, 0.757, 1.0),\n\tvec4(0.757, 0.000, 0.000, 1.0),\n\tvec4(0.000, 0.000, 0.757, 1.0),\n\tvec4(0.412, 0.412, 0.412, 1.0)\n);\n\nconst vec4 bottomColorsArray[9] = vec4[9](\n\tvec4(0.169, 0.169, 0.169, 1.0),\n\tvec4(0.019, 0.019, 0.019, 1.0),\n\tvec4(1.000, 1.000, 1.000, 1.0),\n\tvec4(1.000, 1.000, 1.000, 1.0),\n\tvec4(0.019, 0.019, 0.019, 1.0),\n\tvec4(0.000, 0.000, 0.000, 1.0),\n\tvec4(0.019, 0.019, 0.019, 1.0),\n\tvec4(0.038, 0.038, 0.038, 1.0),\n\tvec4(0.169, 0.169, 0.169, 1.0)\n);\n\n\n\nvoid main()\t{\n\tvec4\t\toutputPixelColor = vec4(0.0);\n\tvec2\t\tloc = isf_FragNormCoord.xy;\n\t\n\t//\tfigure out if we are in the top, middle or bottom sections\n\t//\tthese are broken into the ratios 3/4, 1/8, 1/8\n\t\n\t//\tif we are in the top section figure out which of the 9 colors to use\n\tif (loc.y > 0.25)\t{\n\t\t\n\t\tint\t\tcolorIndex = int((9.0 * mod(loc.x + colorShift, 1.0)));\n\t\t\n\t\toutputPixelColor = topColorsArray[colorIndex];\n\t}\n\t//\tin the 'middle section we draw the black to white image\n\telse if (loc.y > 0.125)\t{\n\t\toutputPixelColor.rgb = vec3(loc.x);\n\t\toutputPixelColor.a = 1.0;\n\t}\n\telse\t{\n\t\t\n\t\tint\t\tcolorIndex = int((9.0 * loc.x));\n\t\t\n\t\toutputPixelColor = bottomColorsArray[colorIndex];\t\t\n\t}\n\t\n\tgl_FragColor = outputPixelColor;\n}\n#undef main\nvoid main() { vjOut = vec4(0.0); isfMain(); vjOut = vec4(clamp(vjOut.rgb, 0.0, 1.0) * clamp(vjOut.a, 0.0, 1.0), 1.0); }\n",
  "file": "Color Bars.fs"
 }
];
