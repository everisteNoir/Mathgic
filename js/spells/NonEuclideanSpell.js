import * as THREE from 'three';
import { fxState } from '../core/FXState.js?v=23';
import { renderMathInElementSafe } from '../core/MathRenderer.js?v=26';

const shouldAnimateIntro = () => fxState.enabled;

/**
 * NonEuclideanSpell.js — Mathgic 4: Non-Euclidean Space & Gaussian Curvature Portal
 * Morphs space continuously between:
 * - Hyperbolic Geometry (K < 0): Lobachevskian saddle manifold & Poincaré hyperbolic geodesics (triangle angles < 180°)
 * - Flat Euclidean Geometry (K = 0): Standard zero-curvature space (triangle angles = 180°)
 * - Spherical / Elliptic Geometry (K > 0): Riemannian positive curvature dome where parallels converge (triangle angles > 180°)
 */
export const NonEuclideanSpell = {
  id: 'non-euclidean',
  name: 'Non-Euclidean Space (Curvature K)',
  isolateStage: true,
  hasLiveReadout: true,
  initialReadout: String.raw`HYPERBOLIC \(K=-0.80\) • Triangle \(\sum\theta<180^\circ\) • Parallels diverge`,
  description:
    String.raw`Warps the fabric of space between Hyperbolic saddle geometry \((K<0)\), flat Euclidean space \((K=0)\), and Riemannian spherical curvature \((K>0)\).`,
  controls: [
    {
      id: 'curvature',
      label: String.raw`Gaussian Curvature \((K)\)`,
      min: -1.0,
      max: 1.0,
      step: 0.02,
      default: -0.8,
      format: (v) => String.raw`\(${v > 0 ? '+' : ''}${v.toFixed(2)}\,K\)`
    },
    {
      id: 'waveSpeed',
      label: 'Geodesic metric pulse',
      min: 0,
      max: 2.5,
      step: 0.05,
      default: 1.0,
      format: (v) => String.raw`\(${v.toFixed(2)}\times\)`
    },
    {
      id: 'size',
      label: 'Triangle size',
      min: 0.4,
      max: 1.3,
      step: 0.02,
      default: 1,
      format: (v) => String.raw`\(${Math.round(v * 100)}\%\)`
    },
    {
      id: 'reroll',
      type: 'action',
      label: 'Try another triangle',
      buttonLabel: 'Throw the corners somewhere new'
    },
    {
      id: 'rays',
      type: 'toggle',
      label: 'Two initially parallel rays',
      default: true
    }
  ],

  group: null,
  manifoldMesh: null,
  wireMesh: null,
  geodesicTriangle: null,
  geodesicVertices: null,
  geodesicTracers: null,
  _triangleCorners: null,
  wavefronts: null,
  basePositions: null,
  _introT: 1,
  _baseCorners: null,
  _rays: null,
  _colorRegime: null,

  onActivate(engine) {
    this.engine = engine;
    this.group = new THREE.Group();
    this._introT = shouldAnimateIntro() ? 0 : 1;
    this.group.scale.setScalar(this._introT < 1 ? 0.82 : 1);
    this.group.rotation.y = this._introT < 1 ? -0.12 : 0;
    this.group.position.y = this._introT < 1 ? -0.12 : 0;

    // Polar disc mesh with high radial & angular resolution for smooth curvature deformation
    const radialSegs = 36;
    const angularSegs = 72;
    const geo = new THREE.RingGeometry(0.02, 1.55, angularSegs, radialSegs);
    geo.rotateX(-Math.PI / 2);

    this.basePositions = Float32Array.from(geo.attributes.position.array);

    const mat = new THREE.MeshBasicMaterial({
      color: '#0ea5e9',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.manifoldMesh = new THREE.Mesh(geo, mat);

    const wireMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      wireframe: true,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.wireMesh = new THREE.Mesh(geo, wireMat);

    // Highlighted Non-Euclidean Geodesic Triangle on the surface
    const triGeo = new THREE.BufferGeometry();
    triGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(96 * 3), 3));
    const triMat = new THREE.LineBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.98
    });
    this.geodesicTriangle = new THREE.LineLoop(triGeo, triMat);

    const corners = [
      new THREE.Vector2(0, -0.95),
      new THREE.Vector2(0.92, 0.58),
      new THREE.Vector2(-0.92, 0.58)
    ];
    this._triangleCorners = corners;
    this._baseCorners = corners.map((c) => c.clone());

    // Two rays that start parallel; curvature decides whether they drift apart, stay put or meet.
    this._rays = [-1, 1].map((side) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(64 * 3), 3));
      const ray = new THREE.Line(geometry, new THREE.LineBasicMaterial({
        color: side < 0 ? '#f0abfc' : '#86efac', transparent: true, opacity: 0.95, depthWrite: false
      }));
      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.04, 12, 10),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false })
      );
      this.group.add(ray, head);
      return { side, ray, head, count: 0 };
    });
    this.geodesicVertices = corners.map(() => {
      const marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 12, 10),
        new THREE.MeshBasicMaterial({ color: '#fff0b0', transparent: true, opacity: 0.95, depthWrite: false })
      );
      this.group.add(marker);
      return marker;
    });
    this.geodesicTracers = corners.map((_, index) => {
      const tracer = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 12, 10),
        new THREE.MeshBasicMaterial({
          color: ['#7dd3fc', '#c4b5fd', '#fde68a'][index],
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      this.group.add(tracer);
      return tracer;
    });

    this.wavefronts = Array.from({ length: 3 }, (_, i) => {
      const geometry = new THREE.RingGeometry(0.96, 1, 96);
      geometry.rotateX(-Math.PI / 2);
      const material = new THREE.MeshBasicMaterial({
        color: i % 2 ? '#c084fc' : '#38bdf8',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const wavefront = new THREE.Mesh(geometry, material);
      wavefront.scale.setScalar(0.1);
      this.group.add(wavefront);
      return wavefront;
    });

    // Poincaré boundary horizon ring
    const horizonGeo = new THREE.RingGeometry(1.53, 1.56, 96);
    horizonGeo.rotateX(-Math.PI / 2);
    const horizonMat = new THREE.MeshBasicMaterial({
      color: '#c084fc',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending
    });
    this.horizonRing = new THREE.Mesh(horizonGeo, horizonMat);

    this.group.add(this.manifoldMesh, this.wireMesh, this.geodesicTriangle, this.horizonRing);
    this.group.rotation.x = 0.42;
    this.engine.spellLayer.add(this.group);

    this._deformManifold(0);
  },

  /** Gauss–Bonnet for a small geodesic triangle: angle sum = 180° + K·Area (illustrative scale). */
  _triangleArea() {
    const c = this._baseCorners;
    if (!c) return 0;
    const size = this.params.size ?? 1;
    const area = 0.5 * Math.abs(
      (c[1].x - c[0].x) * (c[2].y - c[0].y) - (c[2].x - c[0].x) * (c[1].y - c[0].y)
    ) * size * size;
    return area;
  },

  _updateReadout() {
    if (!this._readoutEl) return;
    const K = this.params.curvature ?? -0.8;
    const sum = Math.max(0, 180 + (K * this._triangleArea() * 180) / Math.PI);
    const sumText = `${sum.toFixed(0)}^\\circ`;
    if (K < -0.05) {
      this._readoutEl.textContent = String.raw`HYPERBOLIC \(K=${K.toFixed(2)}\) • Triangle \(\sum\theta\approx${sumText}<180^\circ\) • Parallels diverge`;
    } else if (K > 0.05) {
      this._readoutEl.textContent = String.raw`SPHERICAL \(K=+${K.toFixed(2)}\) • Triangle \(\sum\theta\approx${sumText}>180^\circ\) • Parallels converge`;
    } else {
      this._readoutEl.textContent = String.raw`EUCLIDEAN \(K=0.00\) • Triangle \(\sum\theta=180^\circ\) • Flat space`;
    }
    renderMathInElementSafe(this._readoutEl);
  },

  onParamChange(id) {
    if (id === 'curvature' || id === 'size') this._updateReadout();
  },

  onAction(id) {
    if (id !== 'reroll' || !this._baseCorners) return;
    // Three corners at random angles around the centre, spread so the triangle never collapses.
    const start = Math.random() * Math.PI * 2;
    this._baseCorners.forEach((corner, i) => {
      const angle = start + (i * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.9;
      const radius = 0.7 + Math.random() * 0.3;
      corner.set(Math.cos(angle) * radius, Math.sin(angle) * radius);
    });
    this._updateReadout();
  },

  /** Rays that start parallel: spread by cosh(√−K·s) when K<0, converge by cos(√K·s) when K>0. */
  _updateRays(K, elapsed, speed) {
    if (!this._rays) return;
    const show = this.params.rays !== false;
    const root = Math.sqrt(Math.abs(K)) * 1.25;
    this._rays.forEach(({ side, ray, head }, index) => {
      ray.visible = show;
      head.visible = show;
      if (!show) return;
      const attr = ray.geometry.attributes.position;
      const total = attr.count;
      let shown = 0;
      for (let i = 0; i < total; i++) {
        const s = (i / (total - 1)) * 2.6;
        let spread = 1;
        if (K < -0.05) spread = Math.cosh(root * s);
        else if (K > 0.05) spread = Math.cos(root * s);
        const x = side * 0.3 * spread;
        const z = -1.3 + s;
        if (Math.hypot(x, z) > 1.5 || (K > 0.05 && spread < -0.02)) break;
        attr.array[i * 3] = x;
        attr.array[i * 3 + 1] = this._evalSurface(x, z, K, elapsed, speed) + 0.045;
        attr.array[i * 3 + 2] = z;
        shown++;
      }
      attr.needsUpdate = true;
      ray.geometry.setDrawRange(0, shown);
      if (shown > 1) {
        const t = (elapsed * 0.22 * Math.max(0.4, speed) + index * 0.0) % 1;
        const at = Math.min(shown - 1, Math.floor(t * (shown - 1)));
        head.position.set(attr.array[at * 3], attr.array[at * 3 + 1] + 0.02, attr.array[at * 3 + 2]);
        head.scale.setScalar(1 + 0.25 * Math.sin(elapsed * 5));
      } else head.visible = false;
    });
  },

  _evalSurface(x, z, K, elapsed, speed) {
    const r = Math.hypot(x, z);
    const theta = Math.atan2(z, x);
    const wave = Math.sin(r * 6.0 - elapsed * 2.2 * speed) * 0.03 * Math.abs(K);

    if (K < 0) {
      // Hyperbolic Saddle + Poincaré exponential flare (Lobachevskian geometry)
      const saddle = (-K) * 0.55 * (x * x - z * z);
      const flare = (-K) * 0.16 * Math.pow(r, 3) * Math.cos(3.0 * theta + elapsed * 0.5 * speed);
      return saddle + flare + wave;
    } else {
      // Spherical / Riemannian positive curvature dome
      const dome = K * (0.75 - 0.48 * r * r) - K * 0.35;
      return dome + wave;
    }
  },

  _deformManifold(elapsed) {
    if (!this.manifoldMesh) return;
    const K = this.params.curvature ?? -0.8;
    const speed = this.params.waveSpeed ?? 1.0;

    // Color shift: Cyan-Violet for Hyperbolic, Emerald-Gold for Spherical
    const regime = K < -0.05 ? 'h' : K > 0.05 ? 's' : 'e';
    if (regime !== this._colorRegime) {
      this._colorRegime = regime;
      const [wire, fill] = regime === 'h' ? ['#38bdf8', '#7e22ce'] : regime === 's' ? ['#34d399', '#0284c7'] : ['#94a3b8', '#334155'];
      this.wireMesh.material.color.set(wire);
      this.manifoldMesh.material.color.set(fill);
    }

    const pos = this.manifoldMesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bx = this.basePositions[i * 3];
      const bz = this.basePositions[i * 3 + 2];
      pos.array[i * 3 + 1] = this._evalSurface(bx, bz, K, elapsed, speed);
    }
    pos.needsUpdate = true;

    // Deform horizon ring height
    this.horizonRing.position.y = K > 0 ? -0.4 * K : 0;
    this._updateRays(K, elapsed, speed);

    // Update curved geodesic triangle vertices on the manifold
    const triCorners = this._triangleCorners;
    const triAttr = this.geodesicTriangle.geometry.attributes.position;
    let ptr = 0;
    const segsPerSide = 32;

    for (let side = 0; side < 3; side++) {
      const A = triCorners[side];
      const B = triCorners[(side + 1) % 3];
      for (let s = 0; s < segsPerSide; s++) {
        const t = s / segsPerSide;
        // Pull midpoints inward for Hyperbolic geodesics (K < 0) or outward for Spherical geodesics (K > 0)
        const pinch = Math.sin(t * Math.PI) * (-K * 0.28);
        const lx = THREE.MathUtils.lerp(A.x, B.x, t) * (1 - pinch);
        const lz = THREE.MathUtils.lerp(A.y, B.y, t) * (1 - pinch);
        const ly = this._evalSurface(lx, lz, K, elapsed, speed) + 0.025;

        triAttr.array[ptr++] = lx;
        triAttr.array[ptr++] = ly;
        triAttr.array[ptr++] = lz;
      }
    }
    triAttr.needsUpdate = true;

    this.geodesicVertices?.forEach((marker, index) => {
      const corner = triCorners[index];
      marker.position.set(
        corner.x,
        this._evalSurface(corner.x, corner.y, K, elapsed, speed) + 0.035,
        corner.y
      );
      marker.material.color.set(K < -0.05 ? '#c4b5fd' : K > 0.05 ? '#fde68a' : '#e2e8f0');
    });

    this.geodesicTracers?.forEach((tracer, index) => {
      const start = triCorners[index];
      const end = triCorners[(index + 1) % triCorners.length];
      const t = (elapsed * speed * 0.16 + index / triCorners.length) % 1;
      const pinch = Math.sin(t * Math.PI) * (-K * 0.28);
      const x = THREE.MathUtils.lerp(start.x, end.x, t) * (1 - pinch);
      const z = THREE.MathUtils.lerp(start.y, end.y, t) * (1 - pinch);
      tracer.position.set(x, this._evalSurface(x, z, K, elapsed, speed) + 0.06, z);
      tracer.scale.setScalar(1 + 0.2 * Math.sin(elapsed * 3 + index));
    });

    this.wavefronts?.forEach((wavefront, index) => {
      const phase = (elapsed * speed * 0.17 + index / this.wavefronts.length) % 1;
      wavefront.scale.setScalar(0.08 + phase * 1.48);
      wavefront.position.y = this._evalSurface(0, 0, K, elapsed, speed) + 0.035 + index * 0.008;
      wavefront.material.opacity = (1 - phase) * 0.52;
      wavefront.material.color.set(K < -0.05 ? '#38bdf8' : K > 0.05 ? '#34d399' : '#cbd5e1');
    });
  },

  onUpdate(elapsed, delta) {
    if (this._baseCorners && this._triangleCorners) {
      // Corners glide to their targets (instantly with FX off) so a re-roll or resize never pops.
      const size = this.params.size ?? 1;
      const follow = shouldAnimateIntro() ? 1 - Math.exp(-delta * 6) : 1;
      this._triangleCorners.forEach((corner, i) => {
        const target = this._baseCorners[i];
        corner.x += (target.x * size - corner.x) * follow;
        corner.y += (target.y * size - corner.y) * follow;
      });
    }
    this._deformManifold(shouldAnimateIntro() ? elapsed : 0);
    if (this._introT < 1 && this.group) {
      if (!shouldAnimateIntro()) this._introT = 1;
      else this._introT = Math.min(1, this._introT + delta / 1.05);
      const eased = this._introT * this._introT * (3 - 2 * this._introT);
      this.group.scale.setScalar(0.82 + eased * 0.18);
      this.group.rotation.y = (1 - eased) * -0.12;
      this.group.position.y = (1 - eased) * -0.12;
    }
  },

  onDeactivate() {
    if (this.group) {
      this.group.traverse((obj) => {
        obj.geometry?.dispose();
        obj.material?.dispose();
      });
      this.engine.spellLayer.remove(this.group);
      this.group = null;
      this.manifoldMesh = null;
      this.wireMesh = null;
      this.geodesicTriangle = null;
      this.geodesicVertices = null;
      this.geodesicTracers = null;
      this._triangleCorners = null;
      this._baseCorners = null;
      this._rays = null;
      this.wavefronts = null;
      this._introT = 1;
      this._colorRegime = null;
    }
  }
};
