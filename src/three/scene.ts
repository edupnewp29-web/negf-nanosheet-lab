import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { dims, radius, type Params } from '../physics/params';
import { sdf } from '../physics/section';
import type { DeviceOut } from '../solver/jobs';
import { box, isDark, sampler, seq } from '../ui/views';
/** 可旋轉、剖開的元件圖；電子密度以貼圖顯示在截面與沿通道切面。x 為傳輸方向 */
export class Scene3D {
  private r: THREE.WebGLRenderer | null = null; private s = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(32, 1, 0.1, 1000); private ctl: OrbitControls | null = null; private grp = new THREE.Group(); private dirty = true; private span = 30; private raf = 0; cut = true; pos = 0; private d: DeviceOut | null = null; private key = '';
  constructor(readonly el: HTMLElement) {
    try { this.r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { el.append(Object.assign(document.createElement('p'), { className: 'nogl', textContent: '此瀏覽器無法使用 WebGL，3D 圖不能顯示；其他頁面不受影響。' })); return; }
    this.r.setPixelRatio(Math.min(2, devicePixelRatio)); this.r.localClippingEnabled = true; el.append(this.r.domElement); this.ctl = new OrbitControls(this.cam, this.r.domElement); this.ctl.addEventListener('change', () => this.kick()); this.s.add(this.grp, new THREE.HemisphereLight(0xffffff, 0x667788, 2.6)); const l = new THREE.DirectionalLight(0xffffff, 1.6); l.position.set(-1, 2, 3); this.s.add(l); new ResizeObserver(() => this.kick()).observe(el);
  }
  private kick() { this.dirty = true; if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); }); }
  private render() { if (!this.r || !this.dirty) return; const w = this.el.clientWidth, h = this.el.clientHeight; if (w < 10 || h < 10) return; const s = this.r.getSize(new THREE.Vector2()); if (s.x !== w || s.y !== h) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.span) this.fit(); } this.dirty = false; this.r.render(this.s, this.cam); }
  private fit() { this.cam.updateProjectionMatrix(); }
  reset() { const k = this.span * 2.05 * Math.max(1, 1.25 / this.cam.aspect); this.cam.position.set(-0.48 * k, 0.42 * k, 0.77 * k); this.ctl?.target.set(0, 0, 0); this.ctl?.update(); this.kick(); }
  set(d: DeviceOut | null) {
    this.d = d; this.grp.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const a = m.material as THREE.MeshBasicMaterial | undefined; a?.map?.dispose(); a?.dispose?.(); }); this.grp.clear(); if (!d || !this.r) { this.kick(); return; }
    const p = d.p, { W, H } = dims(p), dg = p.kind === 'dg', w = dg ? 12 : W, L = d.x[d.x.length - 1] - d.x[0], b = box(p), z0 = (b.z0 + b.z1) / 2, clip = this.cut ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), 0)] : []; // 剖開時移除靠觀看者的半邊
    // 場景座標：X = x、Y = z − z0、Z = y
    const shape = (e: number) => { const s = new THREE.Shape(), r = dg ? 0.01 : Math.max(0.01, radius(p) + e), hw = w / 2 + (dg ? 0 : e), lo = p.kind === 'fin' ? 0 : -e, up = H + e; s.moveTo(-hw + (p.kind === 'fin' ? 0 : r), lo); if (p.kind === 'fin') { s.lineTo(hw, lo); } else { s.lineTo(hw - r, lo); s.quadraticCurveTo(hw, lo, hw, lo + r); } s.lineTo(hw, up - r); s.quadraticCurveTo(hw, up, hw - r, up); s.lineTo(-hw + r, up); s.quadraticCurveTo(-hw, up, -hw, up - r); s.lineTo(-hw, lo + (p.kind === 'fin' ? 0 : r)); if (p.kind !== 'fin') s.quadraticCurveTo(-hw, lo, -hw + r, lo); return s; };
    const solid = (s: THREE.Shape, x0: number, x1: number, col: number, op: number) => { const g = new THREE.ExtrudeGeometry(s, { depth: x1 - x0, bevelEnabled: false, curveSegments: 8 }); g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(x1, -z0, 0)); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, transparent: op < 1, opacity: op, side: THREE.DoubleSide, depthWrite: op >= 1, clippingPlanes: clip, roughness: 0.7 })); this.grp.add(m); const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: isDark() ? 0xaab4c0 : 0x55606c, clippingPlanes: clip, transparent: true, opacity: 0.6 })); this.grp.add(e); };
    const g2 = p.lg / 2, X0 = d.x[0], X1 = d.x[d.x.length - 1]; solid(shape(0), X0, -g2, 0x5fa777, 0.3); solid(shape(0), g2, X1, 0x5fa777, 0.3); solid(shape(0), -g2, g2, 0x8aa4c4, 0.14);
    if (dg) for (const s of [-1, 1]) { const plate = (t0: number, t1: number, c: number, o: number) => { const q = new THREE.Shape(); const a = s > 0 ? H + t0 : -t1, e = s > 0 ? H + t1 : -t0; q.moveTo(-6, a); q.lineTo(6, a); q.lineTo(6, e); q.lineTo(-6, e); q.closePath(); solid(q, -g2, g2, c, o); }; plate(0, p.eot, 0xd8c070, 0.45); plate(p.eot, p.eot + 2, 0x8d96a1, 0.55); }
    else { const ring = (a: number, e: number, c: number, o: number) => { const q = shape(e), hole = new THREE.Path(shape(a).getPoints(8)); if (p.kind === 'fin') { const r = shape(a).getPoints(8), out = shape(e).getPoints(8), s = new THREE.Shape(); out.slice(1).forEach((v, i) => (i ? s.lineTo(v.x, v.y) : s.moveTo(v.x, v.y))); s.lineTo(out[0].x, out[0].y); s.lineTo(r[0].x, r[0].y); r.slice(1).reverse().forEach((v) => s.lineTo(v.x, v.y)); s.closePath(); solid(s, -g2, g2, c, o); return; } q.holes.push(hole); solid(q, -g2, g2, c, o); }; ring(0, p.eot, 0xd8c070, 0.45); ring(p.eot, p.eot + 2, 0x8d96a1, 0.5); }
    if (p.kind === 'fin') { const q = new THREE.Shape(); const e = w / 2 + 4; q.moveTo(-e, -3); q.lineTo(e, -3); q.lineTo(e, 0); q.lineTo(-e, 0); q.closePath(); solid(q, X0, X1, 0xc9c3b0, 0.5); }
    // 密度貼圖：沿通道切面 y = 0 與可移動的截面
    const M = d.ny * d.nz, pk = d.n.reduce((a, v) => Math.max(a, v), 0), dx = d.x[1] - d.x[0], tex = (nw: number, nh: number, f: (u: number, v: number) => number | null) => { const c = document.createElement('canvas'); c.width = nw; c.height = nh; const k = c.getContext('2d')!, im = k.createImageData(nw, nh); for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) { const v = f((i + 0.5) / nw, 1 - (j + 0.5) / nh), q = (j * nw + i) * 4; if (v == null) continue; const a = seq(Math.sqrt(Math.max(0, v) / pk)); im.data[q] = a[0]; im.data[q + 1] = a[1]; im.data[q + 2] = a[2]; im.data[q + 3] = 255; } k.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
    const at = (x: number, Y: number, Z: number) => { const t = Math.max(0, Math.min(d.x.length - 1.001, (x - X0) / dx)), i = Math.floor(t); return sampler(d.ny, d.y, d.z, d.n, i * M)(Y, Z) * (1 - t + i) + sampler(d.ny, d.y, d.z, d.n, (i + 1) * M)(Y, Z) * (t - i); };
    const plane = (pw: number, ph: number, t: THREE.Texture) => new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide, transparent: true, alphaTest: 0.5 }));
    const lon = plane(L, H, tex(220, 90, (u, v) => at(X0 + u * L, 0, v * H))); lon.position.set(0, H / 2 - z0, -0.02); this.grp.add(lon);
    const xs = this.pos * g2 * 2, cr = plane(w, H, tex(150, 110, (u, v) => { const Y = (u - 0.5) * w, Z = v * H; return sdf(p, dg ? 0 : Y, Z) > 0 ? null : at(xs, Y, Z); })); cr.rotation.y = -Math.PI / 2; cr.position.set(xs, H / 2 - z0, 0); this.grp.add(cr);
    this.span = Math.hypot(L, w, H + 6); const key = `${p.kind}/${w}/${H}/${p.lg}`; if (key !== this.key) { this.key = key; this.reset(); } this.kick();
  }
  redraw() { this.set(this.d); }
  static note = '色彩為電子密度平方根，source／drain 為綠色、oxide 為黃色、gate 為灰色';
}
export type { Params };
