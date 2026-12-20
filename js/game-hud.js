// A game's lettering (games.js): a canvas a few hundred lines high on a plane that fills the camera's
// view, drawn over everything, unsmoothed, like the console's 2D layer. Every game's view makes one;
// its opacity is the game's `hud` slider (HUD_EXTRA, under every game's own settings), apart from
// any environment or sky slider, so the lettering can go while the scene stays, or stay alone.
//
//   const hud = createHud(THREE, scene, camera)
//   per frame:  if (hud.begin(key, camera, p)) { ...draw with hud.c, hud.text, hud.W, hud.H...; hud.end(); }
// begin redraws only when key (anything the lettering shows) or the view's shape has changed, and
// returns false while there is nothing new to draw (or the slider is at 0).

export const HUD_LINES = 180;

export function createHud(THREE, scene, camera) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false, fog: false }));
  mesh.renderOrder = 10; mesh.position.z = -1; mesh.frustumCulled = false;
  camera.add(mesh);
  if (!camera.parent) scene.add(camera);
  let key = null;
  const hud = {
    c, canvas, mesh, W: 0, H: HUD_LINES,
    // the shadowed letters every game uses
    text(str, x, y, size, col, align = 'left', font = '"Arial Black", Impact, sans-serif') {
      c.font = `900 ${size}px ${font}`; c.textAlign = align; c.textBaseline = 'alphabetic';
      c.fillStyle = '#000'; c.fillText(str, x + 1.5, y + 1.5);
      c.fillStyle = col; c.fillText(str, x, y);
    },
    begin(k, cam, p) {
      const op = Math.min(1, Math.max(0, p && p.g_hud != null ? Number(p.g_hud) : 1));
      mesh.visible = op > 0.004; mesh.material.opacity = op;
      const h = 2 * Math.tan((cam.fov * Math.PI) / 360);
      mesh.scale.set(h * cam.aspect, h, 1);
      if (!mesh.visible) return false;
      const W = Math.round(HUD_LINES * cam.aspect), full = W + '|' + k;
      if (full === key) return false;
      key = full;
      if (canvas.width !== W || canvas.height !== HUD_LINES) { canvas.width = W; canvas.height = HUD_LINES; }
      hud.W = W; hud.H = HUD_LINES;
      c.clearRect(0, 0, W, HUD_LINES);
      return true;
    },
    end() { tex.needsUpdate = true; },
    dispose() { tex.dispose(); },
  };
  return hud;
}
