import * as THREE from 'three';
import { fxState } from '../core/FXState.js?v=23';
import { renderMathInElementSafe } from '../core/MathRenderer.js?v=26';

const shouldAnimate = () => fxState.enabled;
const OPACITY_SCOPES = ['sceneOpacity', 'pageOpacity', 'morphOpacity', 'guideOpacity'];
const ease = (t) => t * t * (3 - 2 * t);
const eachMaterial = (root, callback) => {
  root.traverse((object) => {
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.filter(Boolean).forEach(callback);
  });
};
const rememberOpacity = (root) => (root.traverse((o) => { o.userData.opacityCache = null; }), eachMaterial(root, (material) => {
  material.userData.baseOpacity = material.opacity ?? 1;
  material.userData.baseTransparent = material.transparent;
  material.userData.baseDepthWrite = material.depthWrite;
  material.userData.sceneOpacity = 1;
  material.userData.pageOpacity = 1;
  material.userData.morphOpacity = 1;
}));
const opacityUnchanged = (root, scope, value) => {
  const cache = root.userData.opacityCache ?? (root.userData.opacityCache = {});
  if (cache[scope] === value) return true;
  cache[scope] = value;
  return false;
};
const setOpacity = (root, opacity, scope = 'pageOpacity') => opacityUnchanged(root, scope, opacity) || eachMaterial(root, (material) => {
  material.userData[scope] = opacity;
  let effective = material.userData.baseOpacity;
  for (const key of OPACITY_SCOPES) effective *= material.userData[key] ?? 1;
  material.opacity = effective;
  material.transparent = material.userData.baseTransparent || effective < 1;
  material.depthWrite = effective < 1 ? false : material.userData.baseDepthWrite;
});
const line = (group, points, color, opacity = 0.8, width = 1) => {
  const geometry = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
  const material = new THREE.LineBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false, linewidth: width });
  const object = new THREE.Line(geometry, material);
  group.add(object);
  return object;
};
const dot = (group, position, color, radius = 0.04, opacity = 0.95) => {
  const object = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 12, 10),
    new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false })
  );
  object.position.set(...position);
  group.add(object);
  return object;
};
const addChoice = (id, label, defaultValue, options, extra = {}) => ({
  id, type: 'choice', label, default: defaultValue, options, ...extra
});
const addSlider = (id, label, min, max, step, defaultValue, format, extra = {}) => ({
  id, label, min, max, step, default: defaultValue, format, ...extra
});
const option = (value, label, legend, formula, note) => ({ value, label, legend, formula, note });
const viewControl = (views, defaultValue) => addChoice(
  'view',
  'Study',
  defaultValue,
  views.map(({ value, label, legend, formula, note }) => ({ value, label, legend, formula, note }))
);

// Bernoulli coefficients B_2k/(2k)! for the Euler–Maclaurin tail correction.
const ZETA_BERNOULLI_TERMS = [
  1 / 12,
  -1 / 720,
  1 / 30240,
  -1 / 1209600,
  1 / 47900160,
  -691 / 1307674368000,
  7 / 523069747200,
  -3617 / 10670622842880000
];
const zetaOnCriticalLine = (t) => {
  const terms = 80;
  const logTerms = Math.log(terms);
  let real = 0;
  let imaginary = 0;

  for (let n = 1; n < terms; n++) {
    const angle = -t * Math.log(n);
    const magnitude = 1 / Math.sqrt(n);
    real += magnitude * Math.cos(angle);
    imaginary += magnitude * Math.sin(angle);
  }

  const denominatorReal = -0.5;
  const denominatorImaginary = t;
  const denominatorMagnitude = denominatorReal ** 2 + denominatorImaginary ** 2;
  const tailMagnitude = Math.sqrt(terms);
  const tailAngle = -t * logTerms;
  const tailReal = tailMagnitude * Math.cos(tailAngle);
  const tailImaginary = tailMagnitude * Math.sin(tailAngle);
  real += (tailReal * denominatorReal + tailImaginary * denominatorImaginary) / denominatorMagnitude;
  imaginary += (tailImaginary * denominatorReal - tailReal * denominatorImaginary) / denominatorMagnitude;

  const halfMagnitude = 0.5 / Math.sqrt(terms);
  real += halfMagnitude * Math.cos(tailAngle);
  imaginary += halfMagnitude * Math.sin(tailAngle);

  for (let k = 1; k <= ZETA_BERNOULLI_TERMS.length; k++) {
    let risingReal = 1;
    let risingImaginary = 0;
    for (let j = 0; j < 2 * k - 1; j++) {
      const nextReal = risingReal * (0.5 + j) - risingImaginary * t;
      const nextImaginary = risingReal * t + risingImaginary * (0.5 + j);
      risingReal = nextReal;
      risingImaginary = nextImaginary;
    }

    const magnitude = ZETA_BERNOULLI_TERMS[k - 1] * terms ** (0.5 - 2 * k);
    const correctionReal = magnitude * Math.cos(tailAngle);
    const correctionImaginary = magnitude * Math.sin(tailAngle);
    real += risingReal * correctionReal - risingImaginary * correctionImaginary;
    imaginary += risingReal * correctionImaginary + risingImaginary * correctionReal;
  }

  return [real, imaginary];
};

const riemannViews = [
  option('phase-portrait', 'Phase Portrait', String.raw`As \(t\) increases, trace \(\zeta(\frac12+it)\) through the complex plane. Each known non-trivial zero returns the path to the origin.`, String.raw`\zeta\left(\frac12+it\right)\in\mathbb{C}`, 'The red path is drawn progressively; its returns to the origin mark known zeros. This numerical illustration is not a proof.'),
  option('zeta-curve', 'Components', String.raw`Follow the real and imaginary parts of \(\zeta(s)\) as \(s=\frac12+it\) moves up the critical line. Both components approach zero at a non-trivial zero.`, String.raw`s=\frac12+it,\qquad \zeta(s)=\operatorname{Re}\zeta(s)+i\operatorname{Im}\zeta(s)`, 'Violet is the real part; cyan is the imaginary part. Gold marks the first ten known zero ordinates. This numerical plot is an illustration, not a proof.'),
  option('critical-line', 'Critical Line', String.raw`The critical strip is \(0<\operatorname{Re}(s)<1\). Every non-trivial zero checked so far lies on the critical line \(\operatorname{Re}(s)=\frac12\), but this is not a proof for all zeros.`, String.raw`\zeta(s)=0,\qquad \operatorname{Re}(s)=\frac12`, 'The plotted points represent the first known zero ordinates; the diagram is illustrative, not a proof.'),
  option('zero-spacing', 'Zero Spacing', String.raw`The imaginary parts \(\gamma_n\) of the non-trivial zeros have irregular spacings. Examine a finite sample along the critical line.`, String.raw`s_n=\frac12+i\gamma_n`, 'The Riemann Hypothesis remains open.'),
];
const riemann = {
  id: 'riemann-hypothesis',
  name: 'Riemann Hypothesis',
  accent: '#a78bfa',
  secondary: '#f0abfc',
  hasLiveReadout: true,
  initialReadout: String.raw`OPEN • The non-trivial zeros of \(\zeta(s)\) are conjectured to lie on \(\operatorname{Re}(s)=\frac12\).`,
  description: String.raw`Explore the critical strip of the Riemann zeta function and the observed ordinates of its non-trivial zeros.`,
  views: riemannViews,
  controls: [
    viewControl(riemannViews, 'phase-portrait'),
    addSlider('zeros', 'Zeros to reveal', 4, 10, 1, 8, (v) => `${v} zeros`),
    {
      id: 'autoTrace', type: 'toggle', label: 'Trace automatically', default: true,
      showWhen: (p) => p.view === 'phase-portrait' || p.view === 'zeta-curve'
    },
    addSlider('scrub', 'Climb the critical line', 0, 1, 0.002, 0, (v) => `t = ${(v * 49.7738).toFixed(1)}`,
      { showWhen: (p) => p.autoTrace === false && (p.view === 'phase-portrait' || p.view === 'zeta-curve') }),
    {
      id: 'nextZero', type: 'action', label: 'Zero hunter', buttonLabel: 'Jump to the next zero',
      showWhen: (p) => p.view === 'phase-portrait' || p.view === 'zeta-curve'
    }
  ],
  action(spell, id) {
    if (id !== 'nextZero' || !spell._ordinates) return;
    const ordinates = spell._ordinates;
    const top = ordinates[ordinates.length - 1];
    const count = spell.params.zeros ?? 8;
    const current = (spell._scrubVis ?? 0) * top;
    const next = ordinates.slice(0, count).find((value) => value > current + 0.3);
    spell.params.autoTrace = false;
    spell.params.scrub = next === undefined ? 0 : next / top;
  },
  paramChange(spell, id) {
    if (id === 'autoTrace' && spell.params.autoTrace === false) {
      // Take over from wherever the automatic trace currently is.
      const plot = spell._phasePortrait;
      const top = spell._ordinates?.[spell._ordinates.length - 1] ?? 1;
      if (plot && spell._activeView === 'phase-portrait') {
        spell.params.scrub = Math.min(1, plot.drawTime / 9);
      } else {
        spell.params.scrub = Math.min(1, spell._scrubVis ?? 0);
      }
      spell._scrubVis = spell.params.scrub;
      void top;
    }
  },
  build(spell) {
    const ordinates = [14.1347251417, 21.0220396388, 25.0108575801, 30.4248761259, 32.9350615877, 37.5861781588, 40.9187190121, 43.3270732809, 48.0051508812, 49.7738324777];
    const critical = new THREE.Group();
    for (let i = 0; i <= 10; i++) {
      const x = -1.18 + i * 0.236;
      line(critical, [[x, -1.35, -0.35], [x, 1.35, -0.35]], '#776f9c', 0.16);
    }
    for (let i = 0; i <= 10; i++) {
      const y = -1.35 + i * 0.27;
      line(critical, [[-1.18, y, -0.35], [1.18, y, -0.35]], '#776f9c', 0.16);
    }
    line(critical, [[-1.2, -1.4, -0.3], [1.2, -1.4, -0.3]], '#d8d0eb', 0.65);
    line(critical, [[0, -1.42, -0.25], [0, 1.4, -0.25]], '#a78bfa', 0.95, 2);
    const zeroMarks = ordinates.map((height, index) => {
      const y = -1.18 + (height - ordinates[0]) / (ordinates[ordinates.length - 1] - ordinates[0]) * 2.32;
      line(critical, [[-0.09, y, -0.24], [0.09, y, -0.24]], '#fde68a', 0.42);
      const marker = dot(critical, [0, y, -0.12], '#fff0b0', 0.052);
      marker.userData.zeroIndex = index;
      return marker;
    });
    const zeroScanner = line(critical, [[-1.12, -1.25, -0.08], [1.12, -1.25, -0.08]], '#a78bfa', 0.8, 2);

    const spacing = new THREE.Group();
    line(spacing, [[-0.9, -1.35, 0], [-0.9, 1.35, 0]], '#a78bfa', 0.82, 2);
    const gaps = ordinates.slice(1).map((value, i) => value - ordinates[i]);
    const gapMarks = gaps.map((gap, i) => {
      const y = 1.16 - i * 0.27;
      const length = 0.18 + gap / 2.7;
      line(spacing, [[-0.9, y, 0.02], [-0.9 + length, y, 0.02]], i % 2 ? '#f0abfc' : '#fde68a', 0.8, 2);
      return dot(spacing, [-0.9 + length, y, 0.04], '#fff0b0', 0.035);
    });

    const zetaCurve = new THREE.Group();
    const curveLeft = -1.2;
    const curveRight = 1.2;
    const curveBottom = -1.05;
    const curveTop = 1.05;
    const curveDepth = 0.04;
    for (let i = 0; i <= 6; i++) {
      const x = curveLeft + (curveRight - curveLeft) * i / 6;
      line(zetaCurve, [[x, curveBottom, 0], [x, curveTop, 0]], '#776f9c', 0.13);
    }
    for (let i = 0; i <= 6; i++) {
      const y = curveBottom + (curveTop - curveBottom) * i / 6;
      line(zetaCurve, [[curveLeft, y, 0], [curveRight, y, 0]], '#776f9c', 0.13);
    }
    line(zetaCurve, [[curveLeft, 0, 0.01], [curveRight, 0, 0.01]], '#fde68a', 0.36);
    line(zetaCurve, [[curveLeft, curveBottom, 0.01], [curveRight, curveBottom, 0.01]], '#d8d0eb', 0.62);
    line(zetaCurve, [[curveLeft, curveBottom, 0.01], [curveLeft, curveTop, 0.01]], '#d8d0eb', 0.62);

    const sampleCount = 720;
    const sampleTimes = new Set(ordinates);
    for (let i = 0; i <= sampleCount; i++) {
      sampleTimes.add(i / sampleCount * ordinates[ordinates.length - 1]);
    }
    const zetaSamples = [...sampleTimes].sort((a, b) => a - b)
      .map((t) => ({ t, value: zetaOnCriticalLine(t) }));
    const realCurvePoints = [];
    const imaginaryCurvePoints = [];
    zetaSamples.filter(({ t }) => t >= ordinates[0]).forEach(({ t, value }) => {
      const progress = (t - ordinates[0]) / (ordinates[ordinates.length - 1] - ordinates[0]);
      const [real, imaginary] = value;
      const x = curveLeft + progress * (curveRight - curveLeft);
      realCurvePoints.push(new THREE.Vector3(x, real * 0.25, curveDepth));
      imaginaryCurvePoints.push(new THREE.Vector3(x, imaginary * 0.25, -curveDepth));
    });
    const asPoints = (points) => points.map(({ x, y, z }) => [x, y, z]);
    line(zetaCurve, asPoints(realCurvePoints), '#f0abfc', 0.22, 4);
    line(zetaCurve, asPoints(imaginaryCurvePoints), '#67e8f9', 0.22, 4);
    line(zetaCurve, asPoints(realCurvePoints), '#f0abfc', 0.94);
    line(zetaCurve, asPoints(imaginaryCurvePoints), '#67e8f9', 0.94);

    const curveZeros = ordinates.map((height, index) => {
      const x = curveLeft + (height - ordinates[0]) / (ordinates[ordinates.length - 1] - ordinates[0]) * (curveRight - curveLeft);
      const tick = line(zetaCurve, [[x, -0.07, 0.1], [x, 0.07, 0.1]], '#fff0b0', 0.68, 2);
      const marker = dot(zetaCurve, [x, 0, 0.12], '#fff0b0', 0.04, 0.95);
      marker.userData.zeroIndex = index;
      return { marker, tick };
    });
    const realCursor = dot(zetaCurve, realCurvePoints[0].toArray(), '#fff0b0', 0.048, 0.96);
    const imaginaryCursor = dot(zetaCurve, imaginaryCurvePoints[0].toArray(), '#ffffff', 0.038, 0.94);

    const phasePortrait = new THREE.Group();
    const phaseRadii = zetaSamples.map(({ value }) => Math.hypot(value[0], value[1]));
    const phaseScale = 1.14 / Math.max(...phaseRadii);
    const phasePoints = zetaSamples.map(({ value }) =>
      new THREE.Vector3(value[0] * phaseScale, value[1] * phaseScale, 0)
    );
    const phasePointArrays = asPoints(phasePoints);
    const phaseGlow = line(phasePortrait, phasePointArrays, '#ff173b', 0.2, 4);
    const phaseTrace = line(phasePortrait, phasePointArrays, '#ff4054', 0.96);
    phaseGlow.geometry.setDrawRange(0, 0);
    phaseTrace.geometry.setDrawRange(0, 0);
    const phaseOrigin = dot(phasePortrait, [0, 0, 0.04], '#ff9aa5', 0.025, 0.62);
    const phaseHead = dot(phasePortrait, phasePoints[0].toArray(), '#ff7584', 0.032, 0.96);
    phaseHead.visible = false;
    const phaseZeroIndices = ordinates.map((height) => zetaSamples.findIndex(({ t }) => t === height));

    spell._ordinates = ordinates;
    spell._scrubVis = 0;
    spell._zetaProbe = null;
    spell._zeroMarks = zeroMarks;
    spell._gapMarks = gapMarks;
    spell._zeroScanner = zeroScanner;
    spell._zetaCurve = { realCurvePoints, imaginaryCurvePoints, curveZeros, realCursor, imaginaryCursor };
    spell._phasePortrait = {
      group: phasePortrait,
      points: phasePoints,
      traces: [phaseGlow, phaseTrace],
      radii: phaseRadii,
      times: zetaSamples.map(({ t }) => t),
      caught: false,
      zeroIndices: phaseZeroIndices,
      origin: phaseOrigin,
      head: phaseHead,
      drawTime: 0
    };
    return {
      'phase-portrait': phasePortrait,
      'zeta-curve': zetaCurve,
      'critical-line': critical,
      'zero-spacing': spacing
    };
  },
  update(spell, elapsed, delta = 0) {
    const count = spell.params.zeros ?? 8;
    const scannerY = -1.25 + ((elapsed * 0.28) % 1) * 2.5;
    if (spell._zeroScanner) spell._zeroScanner.position.y = scannerY;
    spell._zeroMarks?.forEach((marker) => {
      marker.visible = marker.userData.zeroIndex < count;
      const proximity = Math.exp(-Math.abs(scannerY - marker.position.y) * 5);
      marker.scale.setScalar(1 + 0.6 * proximity + 0.08 * Math.sin(elapsed * 2.4 - marker.userData.zeroIndex * 0.45));
      marker.material.opacity = 0.48 + 0.47 * proximity;
    });
    spell._gapMarks?.forEach((marker, index) => {
      marker.visible = index < count - 1;
      marker.scale.setScalar(0.9 + 0.25 * (0.5 + 0.5 * Math.sin(elapsed * 2 + index * 0.6)));
    });
    spell._zetaCurve?.curveZeros.forEach(({ marker, tick }) => {
      const visible = marker.userData.zeroIndex < count;
      marker.visible = visible;
      tick.visible = visible;
      marker.scale.setScalar(1 + 0.24 * (0.5 + 0.5 * Math.sin(elapsed * 2.8 - marker.userData.zeroIndex * 0.5)));
    });
    const moveCursor = (marker, points, progress) => {
      const position = progress * (points.length - 1);
      const index = Math.floor(position);
      marker.position.lerpVectors(points[index], points[Math.min(index + 1, points.length - 1)], position - index);
      marker.scale.setScalar(1 + 0.3 * Math.sin(elapsed * 3) ** 2);
    };
    const manual = spell.params.autoTrace === false;
    const ordinatesList = spell._ordinates;
    const topOrdinate = ordinatesList ? ordinatesList[ordinatesList.length - 1] : 1;
    if (manual) {
      // The scrub value is the user's; the visual value glides toward it.
      const target = spell.params.scrub ?? 0;
      const follow = shouldAnimate() ? 1 - Math.exp(-delta * 5) : 1;
      spell._scrubVis += (target - spell._scrubVis) * follow;
    }
    if (spell._zetaCurve) {
      if (manual) {
        const o0 = ordinatesList[0];
        const progress = THREE.MathUtils.clamp((spell._scrubVis * topOrdinate - o0) / (topOrdinate - o0), 0, 1);
        moveCursor(spell._zetaCurve.realCursor, spell._zetaCurve.realCurvePoints, progress);
        moveCursor(spell._zetaCurve.imaginaryCursor, spell._zetaCurve.imaginaryCurvePoints, progress);
      } else {
        const phase = ((elapsed * 0.075) % 1 + 1) % 1;
        moveCursor(spell._zetaCurve.realCursor, spell._zetaCurve.realCurvePoints, phase);
        moveCursor(spell._zetaCurve.imaginaryCursor, spell._zetaCurve.imaginaryCurvePoints, (phase + 0.5) % 1);
      }
    }
    if (spell._phasePortrait) {
      const plot = spell._phasePortrait;
      const parentQuaternion = new THREE.Quaternion();
      const cameraQuaternion = new THREE.Quaternion();
      plot.group.parent?.getWorldQuaternion(parentQuaternion);
      spell.engine.camera.getWorldQuaternion(cameraQuaternion);
      plot.group.quaternion.copy(parentQuaternion.invert().multiply(cameraQuaternion));

      const targetSampleCount = plot.zeroIndices[count - 1] + 1;
      const drawDuration = 9;
      if (spell._activeView === 'phase-portrait') {
        plot.drawTime = shouldAnimate()
          ? Math.min(drawDuration, plot.drawTime + delta)
          : drawDuration;
      }
      const drawProgress = shouldAnimate() ? Math.min(1, plot.drawTime / drawDuration) : 1;
      const drawnCount = manual
        ? Math.min(targetSampleCount, Math.max(1, Math.round(spell._scrubVis * (plot.points.length - 1)) + 1))
        : Math.min(targetSampleCount, Math.floor(targetSampleCount * drawProgress));
      plot.traces.forEach((trace) => trace.geometry.setDrawRange(0, drawnCount));
      plot.head.visible = drawnCount > 0;
      if (drawnCount > 0) plot.head.position.copy(plot.points[drawnCount - 1]);
      plot.head.scale.setScalar(1 + 0.28 * Math.sin(elapsed * 3) ** 2);
      plot.origin.scale.setScalar(1 + 0.18 * Math.sin(elapsed * 2.4) ** 2);
      if (manual && drawnCount > 0) {
        // Close to the origin means close to a zero: celebrate it.
        const idx = drawnCount - 1;
        const magnitude = plot.radii[idx];
        const t = plot.times[idx];
        const near = magnitude < 0.28 && ordinatesList.some((value) => Math.abs(value - t) < 0.45);
        plot.head.material.color.set(near ? '#fde68a' : '#ff7584');
        if (near) {
          plot.head.scale.setScalar(1.7 + 0.5 * Math.sin(elapsed * 9) ** 2);
          plot.origin.scale.setScalar(2 + 0.9 * Math.sin(elapsed * 9) ** 2);
        }
        const previous = spell._zetaProbe;
        const changed = !previous || near !== previous.near || Math.abs(t - previous.t) > 0.4;
        spell._zetaProbe = { t, magnitude, near, zero: near ? ordinatesList.findIndex((v) => Math.abs(v - t) < 0.45) + 1 : 0 };
        if (changed) spell._updateReadout();
      } else if (!manual) {
        plot.head.material.color.set('#ff7584');
        spell._zetaProbe = null;
      }
    }
  },
  readout(spell) {
    const probe = spell._zetaProbe;
    if (spell.params.autoTrace === false && probe && spell.params.view === 'phase-portrait') {
      return probe.near
        ? String.raw`ZERO CAUGHT • At \(t\approx${probe.t.toFixed(2)}\) the path touches the origin: \(\lvert\zeta\rvert\approx${probe.magnitude.toFixed(2)}\). That is non-trivial zero #${probe.zero}, and it sits on \(\operatorname{Re}(s)=\frac12\).`
        : String.raw`HUNTING • At \(t=${probe.t.toFixed(2)}\) the distance to the origin is \(\lvert\zeta\rvert\approx${probe.magnitude.toFixed(2)}\). Climb until the red head returns to the centre.`;
    }
    if (spell.params.view === 'phase-portrait') {
      return String.raw`PHASE PORTRAIT • The red path traces \(\zeta(\frac12+it)\) through the complex plane. Known zeros return it to the origin; the gradual trace is numerical, not a proof.`;
    }
    if (spell.params.view === 'zeta-curve') {
      return String.raw`NUMERICAL PLOT • The real and imaginary parts of \(\zeta(\frac12+it)\) trace two curves. Gold marks show ${spell.params.zeros ?? 8} known zero ordinates; the plot is not a proof.`;
    }
    return String.raw`OPEN • \(\zeta(s)\) has ${spell.params.zeros ?? 8} plotted non-trivial zero ordinates. The conjecture says every one lies on \(\operatorname{Re}(s)=\frac12\).`;
  }
};

const pVsNpViews = [
  option('search', 'Search Tree', String.raw`A naive search over \(n\) binary choices has \(2^n\) possible assignments. This tree illustrates a brute-force strategy, not an optimal algorithm for every problem.`, String.raw`2^n\ \text{candidate assignments}`, 'P vs NP asks whether every efficiently verifiable decision problem can also be solved efficiently.'),
  option('verifier', 'Certificate', String.raw`For an NP problem, a proposed certificate can be checked in polynomial time. Efficient checking does not by itself provide an efficient way to find the certificate.`, String.raw`\text{find }y\ ?\qquad \text{verify }(x,y)\text{ in polynomial time}`, 'No proof is known that P = NP or P ≠ NP.'),
];
const pVsNp = {
  id: 'p-vs-np',
  name: 'P vs NP',
  accent: '#22d3ee',
  secondary: '#fbbf24',
  hasLiveReadout: true,
  initialReadout: String.raw`OPEN • Does every problem whose solution can be checked quickly also have a solution that can be found quickly?`,
  description: 'Compare an exponential search tree with a compact certificate checked by a verifier.',
  views: pVsNpViews,
  controls: [
    viewControl(pVsNpViews, 'search'),
    addSlider('variables', 'Binary choices', 2, 7, 1, 5, (v) => `n = ${v} · ${2 ** v} candidates`),
    {
      id: 'plant', type: 'action', label: 'Hidden answer',
      buttonLabel: (spell) => spell._secret == null ? 'Hide a secret answer and search for it' : 'Hide a different secret answer'
    },
    {
      id: 'verify', type: 'action', label: 'Verifier',
      buttonLabel: 'Check the answer in one step',
      disabled: (spell) => spell._secret == null
    }
  ],
  action(spell, id) {
    const count = 2 ** (spell.params.variables ?? 5);
    if (id === 'plant') {
      let secret = Math.floor(Math.random() * count);
      if (secret === spell._secret) secret = (secret + 1 + Math.floor(Math.random() * (count - 1))) % count;
      spell._secret = secret;
      spell._scan = 0;
      spell._found = false;
      spell._verifyFlash = 0;
      if (!shouldAnimate()) {
        spell._scan = secret;
        spell._found = true;
      }
    } else if (id === 'verify' && spell._secret != null) {
      spell._verifyFlash = 1;
      spell._verified = true;
    }
  },
  paramChange(spell, id) {
    if (id === 'variables') {
      spell._secret = null;
      spell._found = false;
      spell._scan = 0;
      spell._verified = false;
    }
  },
  build(spell) {
    const search = new THREE.Group();
    const levels = [];
    const transform = new THREE.Object3D();
    for (let depth = 0; depth <= 7; depth++) {
      const count = 2 ** depth;
      const markers = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.045, 10, 8),
        new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: 0.92, depthWrite: false }),
        count
      );
      markers.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count - 0.5) * 3.25;
        const y = 1.18 - depth * 0.35;
        transform.position.set(x, y, 0);
        transform.scale.setScalar(1 - depth * 0.075);
        transform.updateMatrix();
        markers.setMatrixAt(i, transform.matrix);
        markers.setColorAt(i, i === 0 ? new THREE.Color('#fde68a') : new THREE.Color('#67e8f9'));
      }
      markers.instanceMatrix.needsUpdate = true;
      markers.instanceColor.needsUpdate = true;
      search.add(markers);

      let edges = null;
      if (depth > 0) {
        const segments = [];
        const parentCount = count / 2;
        for (let i = 0; i < count; i++) {
          const x = ((i + 0.5) / count - 0.5) * 3.25;
          const parentX = ((Math.floor(i / 2) + 0.5) / parentCount - 0.5) * 3.25;
          const y = 1.18 - depth * 0.35;
          segments.push(parentX, y + 0.35, -0.02, x, y + 0.045, -0.02);
        }
        const edgeGeometry = new THREE.BufferGeometry();
        edgeGeometry.setAttribute('position', new THREE.Float32BufferAttribute(segments, 3));
        edges = new THREE.LineSegments(
          edgeGeometry,
          new THREE.LineBasicMaterial({ color: '#67e8f9', transparent: true, opacity: 0.19, depthWrite: false })
        );
        search.add(edges);
      }
      levels.push({ depth, markers, edges });
    }

    const traceGeometry = new THREE.BufferGeometry();
    traceGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 3), 3));
    traceGeometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
    const searchTrace = new THREE.Line(
      traceGeometry,
      new THREE.LineBasicMaterial({
        color: '#fde68a',
        transparent: true,
        opacity: 0.96,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    searchTrace.geometry.setDrawRange(0, 0);
    search.add(searchTrace);
    const searchHead = dot(search, [0, 1.18, 0.08], '#fff0b0', 0.055);
    const searchPathNodes = Array.from({ length: 8 }, () => new THREE.Vector3());
    const searchPathHead = new THREE.Vector3();

    const verifier = new THREE.Group();
    const variableNodes = [];
    const verifierCore = dot(verifier, [0.72, 0, 0], '#a5f3fc', 0.24, 0.75);
    verifierCore.userData.core = true;
    dot(verifier, [-1.05, 0.45, 0], '#67e8f9', 0.17);
    dot(verifier, [-1.05, -0.45, 0], '#fde68a', 0.17);
    line(verifier, [[-0.87, 0.45, 0], [0.5, 0.08, 0]], '#67e8f9', 0.62, 2);
    line(verifier, [[-0.87, -0.45, 0], [0.5, -0.08, 0]], '#fde68a', 0.62, 2);
    for (let i = 0; i < 7; i++) {
      const marker = dot(verifier, [-0.25 + (i % 4) * 0.21, 0.58 - Math.floor(i / 4) * 0.22, 0.02], '#4ade80', 0.045);
      marker.userData.variableIndex = i;
      variableNodes.push(marker);
    }
    const secretMarker = dot(search, [0, 0, 0.12], '#fb7185', 0.07, 0.98);
    secretMarker.visible = false;
    spell._secret = null;
    spell._scan = 0;
    spell._found = false;
    spell._verified = false;
    spell._verifyFlash = 0;
    spell._secretMarker = secretMarker;
    spell._searchLevels = levels;
    spell._searchTrace = searchTrace;
    spell._searchHead = searchHead;
    spell._searchPathNodes = searchPathNodes;
    spell._searchPathHead = searchPathHead;
    spell._certificateNodes = variableNodes;
    spell._verifierCore = verifierCore;
    return { search, verifier };
  },
  update(spell, elapsed, delta = 0) {
    const depth = spell.params.variables ?? 5;
    const candidateCount = 2 ** depth;
    let candidateProgress = (elapsed * 0.42) % candidateCount;
    if (spell._secret != null) {
      // Brute force: check one leaf after another until the hidden answer is hit.
      if (!spell._found) {
        const speed = 3 + candidateCount / 10;
        spell._scan = Math.min(spell._secret, spell._scan + delta * speed);
        if (spell._scan >= spell._secret) {
          spell._found = true;
          spell._updateReadout();
        } else if (elapsed - (spell._lastReadoutAt ?? 0) > 0.2) {
          spell._lastReadoutAt = elapsed;
          spell._updateReadout();
        }
      }
      candidateProgress = spell._found ? spell._secret + 0.9999 : spell._scan;
    }
    spell._verifyFlash = Math.max(0, (spell._verifyFlash ?? 0) - delta * 1.2);
    if (spell._secretMarker) {
      const revealed = spell._secret != null && (spell._found || spell._verifyFlash > 0 || spell._verified);
      spell._secretMarker.visible = revealed;
      if (revealed) {
        spell._secretMarker.position.set(
          ((spell._secret + 0.5) / candidateCount - 0.5) * 3.25,
          1.18 - depth * 0.35,
          0.12
        );
        spell._secretMarker.scale.setScalar(1.2 + 0.5 * Math.sin(elapsed * 6) ** 2 + spell._verifyFlash * 1.2);
      }
    }
    const candidate = Math.floor(candidateProgress);
    const pathProgress = candidateProgress - candidate;
    const depthProgress = pathProgress * depth;
    const currentSegment = Math.min(depth - 1, Math.floor(depthProgress));
    const edgeProgress = depthProgress - currentSegment;
    const pathNodes = spell._searchPathNodes;
    const tracePositions = spell._searchTrace?.geometry.attributes.position;
    if (pathNodes && tracePositions) {
      for (let level = 0; level <= depth; level++) {
        const prefix = candidate >> (depth - level);
        pathNodes[level].set(
          ((prefix + 0.5) / (2 ** level) - 0.5) * 3.25,
          1.18 - level * 0.35,
          0.08
        );
      }
      const head = spell._searchPathHead
        .copy(pathNodes[currentSegment])
        .lerp(pathNodes[currentSegment + 1], edgeProgress);
      for (let level = 0; level <= currentSegment; level++) {
        tracePositions.setXYZ(level, pathNodes[level].x, pathNodes[level].y, pathNodes[level].z);
      }
      tracePositions.setXYZ(currentSegment + 1, head.x, head.y, head.z);
      tracePositions.needsUpdate = true;
      spell._searchTrace.geometry.setDrawRange(0, currentSegment + 2);
      spell._searchHead.position.copy(head);
      spell._searchHead.scale.setScalar(1 + 0.22 * Math.sin(elapsed * 4) ** 2);
    }
    spell._searchLevels?.forEach((level) => {
      level.markers.visible = level.depth <= depth;
      if (level.edges) level.edges.visible = level.depth <= depth;
      const activeFrontier = level.depth === depth;
      level.markers.scale.setScalar(activeFrontier
        ? 1 + 0.1 * (0.5 + 0.5 * Math.sin(elapsed * 4))
        : 1);
      if (level.edges) level.edges.scale.setScalar(activeFrontier
        ? 1 + 0.035 * Math.sin(elapsed * 4)
        : 1);
    });
    const checkingIndex = Math.floor(elapsed * 1.4) % depth;
    spell._certificateNodes?.forEach((node) => {
      node.visible = node.userData.variableIndex < depth;
      node.scale.setScalar(node.visible && node.userData.variableIndex === checkingIndex ? 1.6 : 1);
    });
    if (spell._verifierCore) {
      spell._verifierCore.scale.setScalar(1 + 0.14 * (0.5 + 0.5 * Math.sin(elapsed * 3)) + (spell._verifyFlash ?? 0) * 1.4);
      spell._verifierCore.material.color.set(spell._verifyFlash > 0 ? '#86efac' : '#a5f3fc');
    }
  },
  readout(spell) {
    const n = spell.params.variables ?? 5;
    if (spell._secret != null) {
      const total = 2 ** n;
      if (spell._found) {
        return String.raw`FOUND • Brute force needed \(${spell._secret + 1}\) of \(${total}\) checks to find the hidden answer. Checking that answer takes \(1\) step. Finding is the hard part.`;
      }
      return String.raw`SEARCHING • \(${Math.floor(spell._scan) + 1}\) of \(2^{${n}}=${total}\) candidates checked so far… Press “Check the answer” to see how fast verifying is.`;
    }
    return spell.params.view === 'verifier'
      ? String.raw`OPEN • A verifier can check a proposed certificate for an \(n=${n}\)-bit input in polynomial time; finding one efficiently is the open question.`
      : String.raw`OPEN • The displayed search tree has \(2^{${n}}=${2 ** n}\) candidate assignments.`;
  }
};

const navierStokesViews = [
  option('flow', 'Vortex Flow & Vectors', String.raw`Switch between flowing particles and velocity vectors. They share the same trajectories, so particles morph into tangent vectors instead of changing to a separate scene.`, String.raw`\partial_t u+(u\cdot\nabla)u=-\nabla p+\nu\Delta u,\qquad \nabla\cdot u=0`, 'This is an illustrative flow, not a numerical solution of the Navier–Stokes equations.'),
];
const navierStokes = {
  id: 'navier-stokes',
  name: 'Navier–Stokes',
  accent: '#38bdf8',
  secondary: '#34d399',
  hasLiveReadout: true,
  initialReadout: String.raw`OPEN • For 3D incompressible flow, existence and smoothness of solutions for all time remain unresolved.`,
  description: 'Switch one shared vortex flow between moving particles and velocity vectors; this is a visualization, not a numerical solution.',
  views: navierStokesViews,
  controls: [
    addChoice('representation', 'Representation', 'particles', [
      { value: 'particles', label: 'Flow particles' },
      { value: 'vectors', label: 'Vector field' }
    ]),
    addChoice('motion', 'Motion', 'dynamic', [
      { value: 'dynamic', label: 'Dynamic' },
      { value: 'still', label: 'Still' }
    ]),
    addChoice('streamlines', 'Circular guides', 'on', [
      { value: 'on', label: 'On' },
      { value: 'off', label: 'Off' }
    ], { showWhen: (p) => p.representation === 'vectors' }),
    addSlider('viscosity', 'Viscosity', 0.1, 1, 0.05, 0.45, (v) => `ν = ${v.toFixed(2)}`),
    addSlider('flowSpeed', 'Flow speed', 0.2, 1.6, 0.05, 0.8, (v) => `${v.toFixed(2)}×`)
  ],
  build(spell) {
    const scene = new THREE.Group();
    scene.rotation.x = Math.PI / 2 - 0.38;
    scene.position.y = -0.72;
    const ringCount = 8;
    const arrowsPerRing = 20;
    const fieldSamples = [];
    for (let ringIndex = 0; ringIndex < ringCount; ringIndex++) {
      const radius = 0.2 + ringIndex * 0.16;
      const angularOffset = (ringIndex % 2) * Math.PI / arrowsPerRing;
      for (let spokeIndex = 0; spokeIndex < arrowsPerRing; spokeIndex++) {
        const angle = (spokeIndex / arrowsPerRing) * Math.PI * 2 + angularOffset;
        fieldSamples.push({
          radius,
          angle,
          phase: ringIndex * 0.7 + (spokeIndex % (arrowsPerRing / 2)) * 0.11
        });
      }
    }

    const flow = new THREE.Group();
    const flowDetails = new THREE.Group();
    const vortexRings = [];
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.36 + i * 0.28, 0.012, 8, 64),
        new THREE.MeshBasicMaterial({
          color: i === 1 ? '#34d399' : '#67e8f9',
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      ring.rotation.x = (i - 1) * 0.13;
      flowDetails.add(ring);
      vortexRings.push(ring);
    }
    const vortexGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 20, 16),
      new THREE.MeshBasicMaterial({
        color: '#34d399',
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    flowDetails.add(vortexGlow);
    const vortexCore = dot(flowDetails, [0, 0, 0.02], '#d1fae5', 0.075, 0.88);
    const particleCount = fieldSamples.length;
    const trailSegments = 6;
    const positions = new Float32Array(particleCount * 3);
    const base = fieldSamples;
    const trailVertexCount = particleCount * trailSegments * 2;
    const trailGeometry = new THREE.BufferGeometry();
    const trailPositions = new Float32Array(trailVertexCount * 3);
    const trailColors = new Float32Array(trailVertexCount * 3);
    const tailColor = new THREE.Color('#0e7490');
    const headColor = new THREE.Color('#a5f3fc');
    for (let i = 0; i < particleCount; i++) {
      for (let segment = 0; segment < trailSegments; segment++) {
        for (let endpoint = 0; endpoint < 2; endpoint++) {
          const age = (segment + endpoint) / trailSegments;
          const color = tailColor.clone().lerp(headColor, 1 - age);
          const offset = ((i * trailSegments + segment) * 2 + endpoint) * 3;
          trailColors[offset] = color.r;
          trailColors[offset + 1] = color.g;
          trailColors[offset + 2] = color.b;
        }
      }
    }
    trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeometry.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    const trails = new THREE.LineSegments(
      trailGeometry,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    flow.add(trails);
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particles = new THREE.Points(
      particleGeometry,
      new THREE.PointsMaterial({ color: '#67e8f9', size: 0.035, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    flow.add(flowDetails, trails, particles);
    spell._flowParticles = particles;
    spell._flowVisuals = flow;
    spell._flowBase = base;
    spell._vortexRings = vortexRings;
    spell._vortexCore = vortexCore;
    spell._vortexGlow = vortexGlow;
    spell._flowTrailSegments = trailSegments;
    spell._flowTrails = trails;

    const vorticity = new THREE.Group();
    const vorticityArrows = [];
    for (const { radius, angle, phase } of fieldSamples) {
      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const length = Math.min(0.24, radius * 0.55);
      const direction = new THREE.Vector3(-Math.sin(angle), Math.cos(angle), 0);
      const arrow = new THREE.ArrowHelper(
        direction,
        new THREE.Vector3(x, y, 0),
        length,
        '#34d399',
        length * 0.28,
        length * 0.2
      );
      arrow.line.material.transparent = true;
      arrow.line.material.opacity = 0.72;
      arrow.line.material.depthWrite = false;
      arrow.cone.material.transparent = true;
      arrow.cone.material.opacity = 0.92;
      arrow.cone.material.depthWrite = false;
      vorticity.add(arrow);
      vorticityArrows.push({ arrow, radius, angle, length, direction, phase });
    }
    const streamlines = new THREE.Group();
    const streamlineRings = [];
    const streamlineArcs = [];
    for (let ringIndex = 0; ringIndex < ringCount; ringIndex++) {
      const radius = 0.2 + ringIndex * 0.16;
      const angularOffset = (ringIndex % 2) * Math.PI / arrowsPerRing;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, 0.005, 5, 96),
        new THREE.MeshBasicMaterial({
          color: '#2dd4bf',
          transparent: true,
          opacity: 0.24,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      ring.position.z = -0.02;
      streamlines.add(ring);
      streamlineRings.push({ ring, phase: ringIndex * 0.7 });
      for (let arcIndex = 0; arcIndex < 2; arcIndex++) {
        const angle = angularOffset + arcIndex * Math.PI;
        const arcSegments = 12;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          'position',
          new THREE.BufferAttribute(new Float32Array((arcSegments + 1) * 3), 3)
        );
        const arc = new THREE.Line(
          geometry,
          new THREE.LineBasicMaterial({
            color: '#d1fae5',
            transparent: true,
            opacity: 0.78,
            depthWrite: false,
            blending: THREE.AdditiveBlending
          })
        );
        streamlines.add(arc);
        streamlineArcs.push({ arc, radius, angle, phase: ringIndex * 0.7 });
      }
    }
    vorticity.add(streamlines);
    scene.add(flow, vorticity);
    spell._flowVisuals = flow;
    spell._vorticityVisuals = vorticity;
    spell._vorticityArrows = vorticityArrows;
    spell._vorticityStreamlines = streamlines;
    spell._vorticityStreamlineRings = streamlineRings;
    spell._vorticityStreamlineArcs = streamlineArcs;
    spell._representationBlend = spell.params.representation === 'vectors' ? 1 : 0;
    spell._streamlineBlend = spell.params.streamlines === 'off' ? 0 : 1;
    return { flow: scene };
  },
  update(spell, elapsed, delta = 0) {
    const attribute = spell._flowParticles?.geometry.attributes.position;
    if (!attribute) return;
    const speed = spell.params.flowSpeed ?? 0.8;
    const viscosity = spell.params.viscosity ?? 0.45;
    const turbulence = Math.max(0, Math.min(1, (speed / 1.6) * (1 - viscosity)));
    const zAmplitude = 0.16 * turbulence;
    const flowHeight = (angle, phase) => zAmplitude * Math.sin(2 * angle + phase);
    const angularSpeedAtRadius = (radius) => speed * (1.05 - viscosity * 0.32) / (0.4 + radius * radius);
    const trailDuration = 0.16 + (1 - viscosity) * 0.36 + speed * 0.06;
    const targetBlend = spell.params.representation === 'vectors' ? 1 : 0;
    const currentBlend = spell._representationBlend ?? targetBlend;
    if (shouldAnimate() && spell.params.motion !== 'still') {
      const step = Math.min(Math.abs(targetBlend - currentBlend), Math.max(0, delta) / 0.72);
      spell._representationBlend = currentBlend + Math.sign(targetBlend - currentBlend) * step;
    } else {
      spell._representationBlend = targetBlend;
    }
    const blend = spell._representationBlend;
    setOpacity(spell._flowVisuals, 1 - blend, 'morphOpacity');
    setOpacity(spell._vorticityVisuals, blend, 'morphOpacity');
    spell._flowParticles.material.size = 0.035 * (1 - blend * 0.24);

    const trailAttribute = spell._flowTrails.geometry.attributes.position;
    spell._flowBase.forEach(({ radius, angle, phase }, i) => {
      const angularSpeed = angularSpeedAtRadius(radius);
      const a = angle + elapsed * angularSpeed;
      attribute.array[i * 3] = Math.cos(a) * radius;
      attribute.array[i * 3 + 1] = Math.sin(a) * radius;
      attribute.array[i * 3 + 2] = flowHeight(a, phase);
      for (let segment = 0; segment < spell._flowTrailSegments; segment++) {
        for (let endpoint = 0; endpoint < 2; endpoint++) {
          const age = (segment + endpoint) / spell._flowTrailSegments;
          const trailAngle = a - angularSpeed * trailDuration * age;
          const eddy = turbulence * 0.045 * age * Math.sin(phase + elapsed * 2.2 - age * 5);
          const trailRadius = radius * (1 + eddy);
          const offset = ((i * spell._flowTrailSegments + segment) * 2 + endpoint) * 3;
          trailAttribute.array[offset] = Math.cos(trailAngle) * trailRadius;
          trailAttribute.array[offset + 1] = Math.sin(trailAngle) * trailRadius;
          trailAttribute.array[offset + 2] = flowHeight(trailAngle, phase);
        }
      }
    });
    attribute.needsUpdate = true;
    trailAttribute.needsUpdate = true;
    spell._vortexRings?.forEach((ring, index) => {
      const pulse = 1 + (0.035 + turbulence * 0.035) * Math.sin(elapsed * (1.2 + speed) + index * 1.5);
      ring.scale.setScalar(pulse * (1.08 - viscosity * 0.12));
      ring.rotation.z = elapsed * speed * (index % 2 ? -0.18 : 0.18);
    });
    if (spell._vortexCore) {
      const pulse = 1 + (0.28 + turbulence * 0.12) * Math.sin(elapsed * (1.5 + speed));
      spell._vortexCore.scale.setScalar(pulse);
    }
    if (spell._vortexGlow) {
      const pulse = 1 + 0.35 * Math.sin(elapsed * (1.2 + speed));
      spell._vortexGlow.scale.setScalar(pulse * (1 + turbulence * 0.22));
    }
    if (spell._vorticityStreamlines) {
      const targetGuideBlend = spell.params.streamlines === 'off' ? 0 : 1;
      const currentGuideBlend = spell._streamlineBlend ?? targetGuideBlend;
      if (shouldAnimate() && spell.params.motion !== 'still') {
        const step = Math.min(Math.abs(targetGuideBlend - currentGuideBlend), Math.max(0, delta) / 0.55);
        spell._streamlineBlend = currentGuideBlend + Math.sign(targetGuideBlend - currentGuideBlend) * step;
      } else {
        spell._streamlineBlend = targetGuideBlend;
      }
      spell._vorticityStreamlines.visible = spell._streamlineBlend > 0 || targetGuideBlend > 0;
      setOpacity(spell._vorticityStreamlines, spell._streamlineBlend, 'guideOpacity');
    }
    spell._vorticityStreamlineRings?.forEach(({ ring, phase }) => {
      ring.scale.setScalar(1 + 0.012 * Math.sin(elapsed * 1.4 + phase));
    });
    spell._vorticityStreamlineArcs?.forEach(({ arc, radius, angle, phase }) => {
      const positions = arc.geometry.attributes.position;
      const currentRadius = radius * (1 + 0.012 * Math.sin(elapsed * 1.4 + phase));
      const currentAngle = angle + elapsed * angularSpeedAtRadius(radius);
      const arcSweep = 0.38;
      for (let i = 0; i <= 12; i++) {
        const arcAngle = currentAngle - arcSweep * i / 12;
        positions.array[i * 3] = Math.cos(arcAngle) * currentRadius;
        positions.array[i * 3 + 1] = Math.sin(arcAngle) * currentRadius;
        positions.array[i * 3 + 2] = 0.006;
      }
      positions.needsUpdate = true;
    });
    spell._vorticityArrows?.forEach(({ arrow, radius, angle, length, direction, phase }) => {
      const currentAngle = angle + elapsed * angularSpeedAtRadius(radius);
      const x = Math.cos(currentAngle) * radius;
      const y = Math.sin(currentAngle) * radius;
      const pulse = 0.88 + turbulence * 0.18 * (0.5 + 0.5 * Math.sin(elapsed * 2.4 + phase));
      const arrowLength = length * pulse * blend;
      arrow.position.set(x, y, flowHeight(currentAngle, phase));
      direction.set(
        -Math.sin(currentAngle),
        Math.cos(currentAngle),
        (2 * zAmplitude / radius) * Math.cos(2 * currentAngle + phase)
      ).normalize();
      arrow.setDirection(direction);
      arrow.setLength(arrowLength, arrowLength * 0.28, arrowLength * 0.2);
    });
  },
  readout(spell) {
    const representation = spell.params.representation === 'vectors' ? 'Velocity vectors' : 'Flow particles';
    return String.raw`OPEN • ${representation}: \(\nu=${(spell.params.viscosity ?? 0.45).toFixed(2)}\), speed \(${(spell.params.flowSpeed ?? 0.8).toFixed(2)}\times\). Not a PDE solver.`;
  }
};

const hodgeViews = [
  option('cycles', 'Algebraic Cycles', String.raw`A complex torus provides a visual setting for cycles. In the conjecture, the claim concerns rational Hodge classes on smooth projective varieties, not every drawn curve.`, String.raw`H^{2p}(X,\mathbb{Q})\cap H^{p,p}(X)`, 'This torus is a teaching model; it does not establish that a class is algebraic.'),
  option('cohomology', 'Cohomology', String.raw`Cohomology records global features of a space. The Hodge conjecture predicts that rational classes of type \((p,p)\) come from algebraic cycles with rational coefficients.`, String.raw`\mathrm{cl}: \mathrm{CH}^p(X)_{\mathbb{Q}}\longrightarrow H^{2p}(X,\mathbb{Q})`, 'The conjecture is open for general smooth projective varieties.'),
];
const hodge = {
  id: 'hodge-conjecture',
  name: 'Hodge Conjecture',
  accent: '#fb7185',
  secondary: '#c084fc',
  hasLiveReadout: true,
  initialReadout: String.raw`OPEN • Certain rational cohomology classes of type \((p,p)\) are conjectured to be algebraic.`,
  description: String.raw`Relate geometric cycles on a complex torus to its cohomology; the conjecture is known in some cases, not in general.`,
  views: hodgeViews,
  controls: [
    viewControl(hodgeViews, 'cycles'),
    addChoice('cycle', 'Highlighted cycle', 'a', [
      { value: 'a', label: 'A-cycle' }, { value: 'b', label: 'B-cycle' }, { value: 'both', label: 'Both cycles' }, { value: 'mix', label: 'Mix pA+qB' }
    ], { showWhen: (p) => p.view === 'cycles' }),
    addSlider('windA', 'Turns around the ring (p)', 0, 4, 1, 2, (v) => `p = ${v}`, { showWhen: (p) => p.view === 'cycles' && p.cycle === 'mix' }),
    addSlider('windB', 'Turns around the tube (q)', 0, 4, 1, 3, (v) => `q = ${v}`, { showWhen: (p) => p.view === 'cycles' && p.cycle === 'mix' }),
    addSlider('degree', 'Classes in view', 1, 4, 1, 2, (v) => `${v * 2} markers`, { showWhen: (p) => p.view === 'cohomology' })
  ],
  build(spell) {
    const cycles = new THREE.Group();
    const torusGeometry = new THREE.TorusGeometry(0.83, 0.3, 18, 72);
    const surface = new THREE.Mesh(
      torusGeometry,
      new THREE.MeshBasicMaterial({ color: '#4c1d95', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    const wire = new THREE.Mesh(
      torusGeometry.clone(),
      new THREE.MeshBasicMaterial({ color: '#fda4af', wireframe: true, transparent: true, opacity: 0.46, depthWrite: false })
    );
    cycles.add(surface, wire);
    const aCycle = line(cycles, Array.from({ length: 97 }, (_, i) => {
      const t = i / 96 * Math.PI * 2;
      return [1.13 * Math.cos(t), 1.13 * Math.sin(t), 0.025];
    }), '#fde68a', 0.95, 2);
    const bCycle = line(cycles, Array.from({ length: 97 }, (_, i) => {
      const t = i / 96 * Math.PI * 2;
      return [0.83 + 0.3 * Math.cos(t), 0, 0.3 * Math.sin(t)];
    }), '#67e8f9', 0.95, 2);
    const cycleMarkers = [
      dot(cycles, [1.13, 0, 0.04], '#fff0b0', 0.06),
      dot(cycles, [1.13, 0, 0.04], '#bae6fd', 0.06)
    ];
    const intersectionPulse = dot(cycles, [1.13, 0, 0.045], '#ffffff', 0.038, 0.92);
    const mixGeometry = new THREE.BufferGeometry();
    mixGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(321 * 3), 3));
    const mixCurve = new THREE.Line(mixGeometry, new THREE.LineBasicMaterial({
      color: '#f0abfc', transparent: true, opacity: 0.98, depthWrite: false
    }));
    mixCurve.visible = false;
    cycles.add(mixCurve);
    const mixRider = dot(cycles, [1.13, 0, 0.04], '#ffffff', 0.05, 0.98);
    mixRider.visible = false;
    spell._mixCurve = mixCurve;
    spell._mixRider = mixRider;
    spell._mixKey = '';
    spell._cycleA = aCycle;
    spell._cycleB = bCycle;
    spell._cycleMarkers = cycleMarkers;
    spell._cycleIntersection = intersectionPulse;

    const cohomology = new THREE.Group();
    const cohomologySurface = surface.clone();
    cohomologySurface.geometry = surface.geometry.clone();
    cohomologySurface.material = surface.material.clone();
    const cohomologyWire = wire.clone();
    cohomologyWire.geometry = wire.geometry.clone();
    cohomologyWire.material = wire.material.clone();
    cohomology.add(cohomologySurface, cohomologyWire);
    const lattice = [];
    for (let i = 0; i < 8; i++) {
      const t = i / 8 * Math.PI * 2;
      const marker = dot(cohomology, [1.13 * Math.cos(t), 1.13 * Math.sin(t), 0.05], i % 2 ? '#67e8f9' : '#fde68a', 0.043);
      marker.userData.index = i;
      lattice.push(marker);
    }
    spell._hodgeMarkers = lattice;
    return { cycles, cohomology };
  },
  update(spell, elapsed) {
    const cycle = spell.params.cycle ?? 'a';
    if (spell._cycleA) spell._cycleA.visible = cycle === 'a' || cycle === 'both';
    if (spell._cycleB) spell._cycleB.visible = cycle === 'b' || cycle === 'both';
    if (spell._mixCurve) {
      // A (p,q) curve winds p times around the ring while winding q times around the tube.
      const p = spell.params.windA ?? 2;
      const q = spell.params.windB ?? 3;
      const mixOn = cycle === 'mix' && p + q > 0;
      spell._mixCurve.visible = mixOn;
      spell._mixRider.visible = mixOn;
      const key = `${p}/${q}`;
      if (mixOn && key !== spell._mixKey) {
        spell._mixKey = key;
        const attr = spell._mixCurve.geometry.attributes.position;
        for (let i = 0; i < attr.count; i++) {
          const t = (i / (attr.count - 1)) * Math.PI * 2;
          const ring = 0.83 + 0.3 * Math.cos(q * t);
          attr.array[i * 3] = ring * Math.cos(p * t);
          attr.array[i * 3 + 1] = ring * Math.sin(p * t);
          attr.array[i * 3 + 2] = 0.3 * Math.sin(q * t) + 0.02;
        }
        attr.needsUpdate = true;
      }
      if (mixOn) {
        const t = (elapsed * 0.18) % 1 * Math.PI * 2;
        const ring = 0.83 + 0.3 * Math.cos(q * t);
        spell._mixRider.position.set(ring * Math.cos(p * t), ring * Math.sin(p * t), 0.3 * Math.sin(q * t) + 0.04);
        spell._mixRider.scale.setScalar(1 + 0.3 * Math.sin(elapsed * 4) ** 2);
      }
    }
    const aPhase = elapsed * 0.75;
    const bPhase = elapsed * 0.55 + Math.PI / 3;
    if (spell._cycleMarkers?.[0]) {
      spell._cycleMarkers[0].visible = cycle === 'a' || cycle === 'both';
      spell._cycleMarkers[0].position.set(1.13 * Math.cos(aPhase), 1.13 * Math.sin(aPhase), 0.04);
    }
    if (spell._cycleMarkers?.[1]) {
      spell._cycleMarkers[1].visible = cycle === 'b' || cycle === 'both';
      spell._cycleMarkers[1].position.set(0.83 + 0.3 * Math.cos(bPhase), 0, 0.3 * Math.sin(bPhase));
    }
    if (spell._cycleIntersection) {
      const cyclesMeet = cycle === 'both';
      spell._cycleIntersection.visible = cyclesMeet;
      spell._cycleIntersection.scale.setScalar(
        cyclesMeet ? 1 + 0.7 * (0.5 + 0.5 * Math.sin(aPhase - bPhase)) : 1
      );
    }
    spell._hodgeMarkers?.forEach((marker) => {
      marker.visible = marker.userData.index < (spell.params.degree ?? 2) * 2;
      marker.scale.setScalar(1 + 0.22 * (0.5 + 0.5 * Math.sin(elapsed * 2.2 + marker.userData.index * 0.9)));
    });
  },
  readout(spell) {
    if (spell.params.view === 'cohomology') {
      return String.raw`OPEN • ${2 * (spell.params.degree ?? 2)} sample markers illustrate cohomology data; the conjecture concerns rational \((p,p)\)-classes.`;
    }
    const cycle = spell.params.cycle ?? 'a';
    if (cycle === 'mix') {
      const p = spell.params.windA ?? 2;
      const q = spell.params.windB ?? 3;
      if (p + q === 0) return String.raw`OPEN • With \(p=q=0\) the curve shrinks to nothing: the zero class. Add turns to build a class \(pA+qB\).`;
      return String.raw`OPEN • The curve is the class \(${p}A+${q}B\): it winds \(${p}\) times around the ring and \(${q}\) times around the tube, so it crosses a fixed tube-circle \(${p}\) times and a fixed ring-circle \(${q}\) times.`;
    }
    return String.raw`OPEN • ${cycle === 'both' ? 'Two' : 'One'} illustrative cycle${cycle === 'both' ? 's' : ''} shown. The conjecture concerns rational \((p,p)\)-classes in general projective varieties.`;
  }
};

const poincareViews = [
  option('loop', 'Loop Contraction', String.raw`The theorem says every closed, simply connected 3-manifold is homeomorphic to the 3-sphere. A loop contracting on this spherical analogue is an intuition, not the proof.`, String.raw`M^3\text{ closed and simply connected}\ \Longrightarrow\ M^3\cong S^3`, 'Solved by Grigori Perelman using Ricci flow with surgery.'),
  option('sphere', 'The 3-Sphere', String.raw`The 3-sphere \(S^3\) lives naturally in four dimensions. This wireframe sphere is a 3D analogue; it cannot display the full 4D geometry.`, String.raw`S^3=\{x\in\mathbb{R}^4:\lVert x\rVert=1\}`, 'Perelman’s proof completed the geometrization program for this case.'),
];
const poincare = {
  id: 'poincare-conjecture',
  name: 'Poincaré Conjecture',
  accent: '#fbbf24',
  secondary: '#e879f9',
  hasLiveReadout: true,
  initialReadout: String.raw`SOLVED • Grigori Perelman proved the Poincaré conjecture in 2002–2003 using Ricci flow.`,
  description: 'Study a loop contracting on a spherical model and the topology behind the solved Poincaré conjecture.',
  views: poincareViews,
  controls: [
    viewControl(poincareViews, 'loop'),
    addChoice('surface', 'Surface the loop lives on', 'sphere', [
      { value: 'sphere', label: 'Sphere' }, { value: 'torus', label: 'Donut' }
    ], { showWhen: (p) => p.view === 'loop' }),
    {
      id: 'tighten', type: 'action', label: 'Pull the string',
      buttonLabel: (spell) => (spell.params.contraction ?? 0) > 0.5 ? 'Let the loop go loose again' : 'Pull the loop tight on its own',
      showWhen: (p) => p.view === 'loop'
    },
    addSlider('contraction', 'Contract the loop', 0, 1, 0.01, 0.15, (v) => `${Math.round(v * 100)}%`, { showWhen: (p) => p.view === 'loop' }),
    addSlider('ricciFlow', 'Illustrative Ricci flow', 0, 1, 0.01, 0, (v) => `${Math.round(v * 100)}%`, { showWhen: (p) => p.view === 'sphere' }),
    addSlider('spin', 'Spherical model spin', 0, 1.5, 0.05, 0.25, (v) => `${v.toFixed(2)}×`)
  ],
  action(spell, id) {
    if (id !== 'tighten') return;
    spell.params.contraction = (spell.params.contraction ?? 0) > 0.5 ? 0 : 1;
  },
  paramChange(spell, id) {
    if (id === 'surface' && shouldAnimate()) spell._surfacePop = 0.78;
  },
  build(spell) {
    const loop = new THREE.Group();
    const sphereGeometry = new THREE.SphereGeometry(0.96, 28, 20);
    const sphereGroup = new THREE.Group();
    sphereGroup.add(new THREE.Mesh(
      sphereGeometry,
      new THREE.MeshBasicMaterial({ color: '#4c1d95', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
    ));
    sphereGroup.add(new THREE.Mesh(
      sphereGeometry.clone(),
      new THREE.MeshBasicMaterial({ color: '#c4b5fd', wireframe: true, transparent: true, opacity: 0.38, depthWrite: false })
    ));
    loop.add(sphereGroup);
    // A donut for contrast: its loops cannot all shrink to a point because of the hole.
    const torusGroup = new THREE.Group();
    const donutGeometry = new THREE.TorusGeometry(0.7, 0.3, 20, 64);
    donutGeometry.rotateX(-Math.PI / 2);
    torusGroup.add(new THREE.Mesh(
      donutGeometry,
      new THREE.MeshBasicMaterial({ color: '#4c1d95', transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false })
    ));
    torusGroup.add(new THREE.Mesh(
      donutGeometry.clone(),
      new THREE.MeshBasicMaterial({ color: '#fda4af', wireframe: true, transparent: true, opacity: 0.34, depthWrite: false })
    ));
    torusGroup.visible = false;
    loop.add(torusGroup);
    spell._sphereGroup = sphereGroup;
    spell._torusGroup = torusGroup;
    spell._contractVis = spell.params.contraction ?? 0.15;
    spell._surfacePop = 1;
    spell._loopStuck = false;
    const loopGeometry = new THREE.BufferGeometry();
    loopGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(128 * 3), 3));
    const loopCurve = new THREE.LineLoop(
      loopGeometry,
      new THREE.LineBasicMaterial({ color: '#fde68a', transparent: true, opacity: 0.96, depthWrite: false })
    );
    loop.add(loopCurve);
    spell._loopPulse = dot(loop, [0, 0.96, 0], '#fff0b0', 0.06);
    spell._contractingLoop = loopCurve;

    const sphere = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(0.92, 24, 18),
      new THREE.MeshBasicMaterial({ color: '#6b21a8', wireframe: true, transparent: true, opacity: 0.5, depthWrite: false })
    );
    sphere.add(shell);
    const ricciBands = [];
    for (let latitude = -2; latitude <= 2; latitude++) {
      const y = latitude * 0.32;
      const radius = Math.sqrt(Math.max(0.02, 0.92 * 0.92 - y * y));
      const points = Array.from({ length: 81 }, (_, i) => {
        const t = i / 80 * Math.PI * 2;
        return [radius * Math.cos(t), y, radius * Math.sin(t)];
      });
      line(sphere, points, latitude === 0 ? '#fde68a' : '#67e8f9', 0.72);
      if (latitude % 2 === 0) {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(radius, 0.012, 8, 64),
          new THREE.MeshBasicMaterial({ color: '#c4b5fd', transparent: true, opacity: 0.34, depthWrite: false })
        );
        band.position.y = y;
        sphere.add(band);
        ricciBands.push(band);
      }
    }
    spell._ricciBands = ricciBands;
    return { loop, sphere };
  },
  update(spell, elapsed, delta = 0) {
    const attribute = spell._contractingLoop?.geometry.attributes.position;
    const onTorus = spell.params.surface === 'torus';
    if (spell._sphereGroup) {
      // Quick pop when the surface is swapped, so the change is noticed.
      const follow = shouldAnimate() ? 1 - Math.exp(-delta * 9) : 1;
      spell._surfacePop += (1 - spell._surfacePop) * follow;
      spell._sphereGroup.visible = !onTorus;
      spell._torusGroup.visible = onTorus;
      (onTorus ? spell._torusGroup : spell._sphereGroup).scale.setScalar(spell._surfacePop);
    }
    if (attribute) {
      const target = spell.params.contraction ?? 0.15;
      const glide = shouldAnimate() ? 1 - Math.exp(-delta * 4) : 1;
      spell._contractVis += (target - spell._contractVis) * glide;
      const contraction = spell._contractVis;
      let radius;
      let y;
      let ringRadius = 0;
      if (onTorus) {
        // Slide from the outer equator over the top and down to the inner equator, then it is stuck.
        ringRadius = 1.0 - 0.6 * contraction;
        radius = ringRadius;
        y = Math.sqrt(Math.max(0, 0.3 * 0.3 - (ringRadius - 0.7) ** 2));
      } else {
        radius = 0.82 * (1 - contraction * 0.96);
        y = Math.sqrt(Math.max(0, 0.96 * 0.96 - radius * radius));
      }
      for (let i = 0; i < attribute.count; i++) {
        const t = i / attribute.count * Math.PI * 2;
        attribute.array[i * 3] = radius * Math.cos(t);
        attribute.array[i * 3 + 1] = y;
        attribute.array[i * 3 + 2] = radius * Math.sin(t);
      }
      attribute.needsUpdate = true;
      const stuck = onTorus && contraction > 0.93;
      if (stuck !== spell._loopStuck) {
        spell._loopStuck = stuck;
        spell._contractingLoop.material.color.set(stuck ? '#fb7185' : '#fde68a');
      }
      if (!onTorus && spell._loopStuck) {
        spell._loopStuck = false;
        spell._contractingLoop.material.color.set('#fde68a');
      }
      const pulseAngle = elapsed * 0.9;
      const pulse = spell._loopPulse;
      if (pulse) {
        pulse.position.set(radius * Math.cos(pulseAngle), y, radius * Math.sin(pulseAngle));
        pulse.scale.setScalar(1 + 0.32 * Math.sin(elapsed * 3) + (stuck ? 0.5 * Math.sin(elapsed * 11) ** 2 : 0));
      }
    }
    const spin = spell.params.spin ?? 0.25;
    spell.layers.loop.rotation.y = elapsed * spin * 0.15;
    spell.layers.loop.rotation.x += ((onTorus ? 0.5 : 0) - spell.layers.loop.rotation.x) * (shouldAnimate() ? 1 - Math.exp(-delta * 6) : 1);
    const ricciFlow = spell.params.ricciFlow ?? 0;
    const sphereBreath = 1 + 0.012 * Math.sin(elapsed * 1.6);
    spell.layers.sphere.scale.setScalar((1 - ricciFlow * 0.62) * sphereBreath);
    spell.layers.sphere.rotation.y = -elapsed * spin * 0.1;
    spell._ricciBands?.forEach((band, index) => {
      band.scale.setScalar(1 + 0.035 * Math.sin(elapsed * 1.8 + index * 1.2));
    });
  },
  readout(spell) {
    if (spell.params.view === 'sphere') {
      return String.raw`SOLVED • Perelman proved the conjecture using Ricci flow. The \(S^3\) model is a 3D analogy; its illustrative contraction is not a Ricci-flow simulation.`;
    }
    if (spell.params.surface === 'torus') {
      return (spell.params.contraction ?? 0) > 0.93
        ? String.raw`STUCK • On a donut the loop jams around the hole and can never shrink to a point. Spheres have no such hole, which is why the conjecture is about simply connected spaces.`
        : String.raw`DONUT • Pull the loop tight: it slides over the top toward the hole. Watch what happens at the end.`;
    }
    return String.raw`SOLVED • Perelman proved the conjecture in 2002–2003. On a sphere every loop shrinks to a point; \(S^3\) itself is four-dimensional.`;
  }
};

const definitions = [riemann, pVsNp, navierStokes, hodge, poincare];

function createOpenProblemSpell(definition) {
  return {
    id: definition.id,
    name: definition.name,
    description: definition.description,
    isolateStage: true,
    hasLiveReadout: definition.hasLiveReadout,
    initialReadout: definition.initialReadout,
    controls: definition.controls,
    layers: null,
    root: null,
    _introT: 1,
    _outroT: 1,
    _elapsed: 0,
    _activeView: null,
    _viewTransition: null,

    get outroDuration() {
      return shouldAnimate() ? 0.72 : 0;
    },

    onActivate(engine) {
      this.engine = engine;
      this.root = new THREE.Group();
      this.root.name = `OpenProblem_${definition.id}`;
      this.layers = definition.build(this);
      Object.entries(this.layers).forEach(([key, layer]) => {
        layer.visible = false;
        this.root.add(layer);
      });
      this._activeView = this.layers[this.params.view] ? this.params.view : definition.views[0].value;
      this.params.view = this._activeView;
      if (this.layers[this._activeView]) this.layers[this._activeView].visible = true;
      rememberOpacity(this.root);
      this._elapsed = 0;
      if (definition.id === 'navier-stokes') definition.update?.(this, 0, 0);
      this._introT = shouldAnimate() ? 0 : 1;
      this._outroT = 1;
      this.root.scale.setScalar(this._introT < 1 ? 0.78 : 1);
      this.root.position.y = this._introT < 1 ? -0.18 : 0;
      this.root.rotation.y = this._introT < 1 ? -0.12 : 0;
      setOpacity(this.root, this._introT < 1 ? 0.02 : 1, 'sceneOpacity');
      this.engine.spellLayer.add(this.root);
      this._updateReadout();
    },

    onAction(id) {
      definition.action?.(this, id);
      this._updateReadout();
    },

    onParamChange(id) {
      definition.paramChange?.(this, id);
      if (id === 'view' && this.root) this._transitionView(this.params.view);
      if (id === 'zeros' && this._phasePortrait) this._phasePortrait.drawTime = 0;
      const updateElapsed = definition.id === 'navier-stokes'
        && shouldAnimate()
        && this.params.motion !== 'still'
        ? this._elapsed : 0;
      definition.update?.(this, updateElapsed, 0);
      this._updateReadout();
    },

    _transitionView(nextView) {
      if (nextView === this._activeView || !this.layers[nextView]) return;
      if (this._viewTransition) this._finishViewTransition();
      const from = this._activeView;
      this._activeView = nextView;
      if (!shouldAnimate()) {
        Object.entries(this.layers).forEach(([key, layer]) => {
          layer.visible = key === nextView;
          layer.position.x = 0;
          layer.scale.setScalar(1);
          setOpacity(layer, 1);
        });
        return;
      }
      const outgoing = this.layers[from];
      const incoming = this.layers[nextView];
      outgoing.visible = true;
      incoming.visible = true;
      incoming.scale.setScalar(0.82);
      incoming.position.x = 0.22;
      setOpacity(incoming, 0);
      this._viewTransition = { from, to: nextView, t: 0 };
    },

    _finishViewTransition() {
      if (!this._viewTransition) return;
      const { from, to } = this._viewTransition;
      Object.entries(this.layers).forEach(([key, layer]) => {
        layer.visible = key === to;
        layer.position.x = 0;
        layer.scale.setScalar(1);
        setOpacity(layer, 1);
      });
      this.layers[from].visible = false;
      this._viewTransition = null;
    },

    onOutro() {
      this._outroT = 0;
    },

    onUpdate(elapsed, delta) {
      if (!this.root) return;
      this._elapsed = elapsed;
      if (shouldAnimate()) {
        if (this._introT < 1) this._introT = Math.min(1, this._introT + delta / 0.92);
        if (this._outroT < 1) this._outroT = Math.min(1, this._outroT + delta / 0.72);
      } else {
        this._introT = 1;
        this._outroT = 1;
        this._finishViewTransition();
      }
      const intro = ease(this._introT);
      const outro = this._outroT < 1 ? ease(this._outroT) : 0;
      this.root.scale.setScalar((0.78 + intro * 0.22) * (1 - outro * 0.16));
      this.root.position.y = -0.18 * (1 - intro) - outro * 0.12;
      this.root.rotation.y = -0.12 * (1 - intro) + outro * 0.1;
      setOpacity(this.root, (0.02 + intro * 0.98) * (1 - outro), 'sceneOpacity');

      const transition = this._viewTransition;
      if (transition) {
        transition.t = Math.min(1, transition.t + delta / 0.72);
        const progress = ease(transition.t);
        const outgoing = this.layers[transition.from];
        const incoming = this.layers[transition.to];
        outgoing.position.x = -progress * 0.22;
        outgoing.scale.setScalar(1 - progress * 0.12);
        setOpacity(outgoing, 1 - progress);
        incoming.position.x = (1 - progress) * 0.22;
        incoming.scale.setScalar(0.82 + progress * 0.18);
        setOpacity(incoming, progress);
        if (transition.t >= 1) this._finishViewTransition();
      }
      const animateDefinition = shouldAnimate()
        && (definition.id !== 'navier-stokes' || this.params.motion !== 'still');
      definition.update?.(this, animateDefinition ? elapsed : 0, animateDefinition ? delta : 0);
    },

    _updateReadout() {
      if (!this._readoutEl) return;
      this._readoutEl.textContent = definition.readout?.(this) || definition.initialReadout;
      renderMathInElementSafe(this._readoutEl);
    },

    onDeactivate() {
      if (!this.root) return;
      const geometries = new Set();
      const uniqueMaterials = new Set();
      this.root.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.filter(Boolean).forEach((material) => uniqueMaterials.add(material));
      });
      geometries.forEach((geometry) => geometry.dispose());
      uniqueMaterials.forEach((material) => material.dispose());
      this.engine.spellLayer.remove(this.root);
      this.root = null;
      this.layers = null;
      this._viewTransition = null;
      this._introT = 1;
      this._outroT = 1;
      this._elapsed = 0;
      this.engine = null;
    }
  };
}

export const OpenProblemsSpells = definitions.map(createOpenProblemSpell);
