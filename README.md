# Mathgic 3D — Build 25: Motion Polish & Smoother Chapters

## Build 25 highlights

### New hands-on interactions (chapters 05–11, except Navier–Stokes)
- **Non-Euclidean:** two initially parallel rays diverge, stay parallel or meet depending on curvature; resize the geodesic triangle or throw its corners somewhere new and read its live angle sum (Gauss–Bonnet, illustrative).
- **Riemann Hypothesis:** switch off the automatic trace, climb the critical line by hand and watch \|ζ\| shrink; the zero hunter jumps to the next zero and celebrates when the path touches the origin.
- **P vs NP:** hide a secret answer, watch brute force scan the leaves one by one, then verify the answer in a single step.
- **Hodge Conjecture:** mix a curve pA + qB on the torus by choosing how many turns it makes around the ring and around the tube.
- **Poincaré Conjecture:** pull a loop tight on a sphere (it shrinks to a point) or on a donut (it jams around the hole), with an automatic pull button.

### Smoother interface motion
- Table-of-contents entries rise in one after another, with a gold underline sweep and a livelier arrow on hover.
- Page-pane swaps use a softer exit and a longer, eased entrance.
- Buttons, choice buttons and slider thumbs give springier press feedback (Firefox slider thumbs included).
- Three `transition: all` rules now list only the properties they animate. All new motion respects the OS reduced-motion preference and FX Off.

### Frame-rate-independent 3D
- Camera zoom and distance, the turn toward a target view, the levelling of a solid while its net unfolds, and the spin inertia of the solid are now driven by elapsed time. They feel the same at 60 Hz and 144 Hz.

### Lighter chapter updates
- Golden Ratio, Projection, Infinity and the Millennium chapters skip the scene-graph walk that sets opacity whenever the value has not changed.
- The Tesseract chapter reuses one projection buffer instead of allocating arrays every frame.
- Non-Euclidean Geometry recolors its surface only when the curvature regime changes.


## Build 24 highlights

### A chapter library that can grow
- The external chapter switcher scrolls vertically with softly faded ends, centers the first and last chapters at the scroll limits, and only renders chapter buttons currently visible in its viewport.
- Prologue and the left navigation use the same chapter catalog, so chapter titles, symbols, summaries and links stay synchronized as chapters are added.
- The printed 3D table of contents is generated from that catalog, with responsive row spacing and hover highlights for every listed chapter.

### Distinctive chapter effects
- Every chapter from Non-Euclidean Geometry onward has a chapter-specific arrival signature.
- The interactive models add chapter-specific motion: curvature wavefronts, a Riemann zero scanner and a progressively drawn complex-plane zeta trace, a pulsing P vs NP search frontier, a tilted Navier–Stokes vortex with one shared particle/vector flow that morphs between representations, toggleable animated circular guides and a Dynamic/Still motion toggle, moving Hodge cycles and Ricci-flow-inspired bands.
- Chapters 06–11 now add geodesic tracers, zero-synchronized scanning, animated candidate paths and certificate checks, viscosity-shaped 3D flow, cycle-intersection pulses, and an adjustable Ricci-flow-inspired contraction. These remain teaching illustrations, not proofs or numerical solvers.
- FX Off pauses motion across chapters. The initial FX setting follows the OS reduced-motion preference; explicitly choosing FX On resumes the 3D animations in chapters 02–11. Navier–Stokes also offers a local Dynamic/Still override.

## Build 23 highlights

### Millennium problem chapters
- The Prologue table of contents now links to five additional studies: the Riemann Hypothesis, P vs NP, Navier–Stokes, the Hodge Conjecture and the Poincaré Conjecture.
- Each study has its own interactive 3D model, chapter theme, controls, page changes and enter/exit animations.
- The Riemann, P vs NP, Navier–Stokes and Hodge problems are identified as open. The Poincaré chapter is correctly marked as solved by Grigori Perelman.
- Visual models are described as teaching illustrations rather than proofs or numerical solutions.

### Book closing and Prologue controls
- The paper stack now follows the actual front-cover hinge progress. During closing, the printed pages and paper block remain visible until the cover has completed 75% of its travel, then fade smoothly to zero over the final hinge interval.
- Opening reverses the same fade curve so paper is revealed only as the front cover clears it.
- The sealed pose hides all paper-bearing meshes after the fade, preventing page geometry from clipping through the closed front cover.
- Prologue has a dedicated viewport-level **Close Book** control at the lower-right corner. It sits outside the transformed book dock so its position is reliable on desktop and mobile.
- The sealed scene receives a restrained fantasy atmosphere through CSS-only vignette, subtle starlight and ambient glow; no magic circle or additional WebGL renderer is introduced.

### Progressive Polyhedra interaction
- Hold-to-charge now begins with a short `CHARGE INTRO`: the core, particles, rings, fragments and shell fade/scale into view instead of appearing at full strength on the first charge frame.
- Releasing early uses a short, smooth charge fade-out rather than hiding the effect immediately.
- The charge effect continues to use the existing pooled buffers and materials; no geometry or material is allocated in the frame loop.

### Elemental core materialization
- Incoming Polyhedra cores use a dedicated reveal wrapper around their existing core group.
- The core gradually scales and fades in, slightly staggered behind the first vertex cues of the reconstruction.
- Reconstruction continues in the approved order: **Vertices → Edges → Faces**.
- The wrapper does not interfere with the individual element core animation or unfold transforms.

### Preserved architecture and interactions
- One shared Three.js scene and one WebGL renderer.
- Existing CHAPTER EXPLORATION behavior and double-click Focus Mode.
- Prologue Table of Contents remains the special printed spread with UV-based interactions.
- Existing Powerful Detonation, elemental profiles, chapter interface consistency and spell controls are retained.

## Performance and validation
- The paper fade updates material opacity and visibility only; it does not rebuild page geometry.
- Hold intro/fade reuse the existing particle and instanced-fragment pools.
- Core materialization uses a cached parent transform and cached material references.
- Three.js, KaTeX, and all display fonts are bundled locally, so the app makes no third-party CDN requests at runtime.

## Vendored dependencies
- Three.js 0.160.0 and KaTeX 0.16.22 are stored in `assets/vendor/`; their licenses are included alongside the files.
- Cinzel, Cormorant Garamond, Inter, and JetBrains Mono are stored in `assets/fonts/` with their SIL Open Font Licenses.

## Run
Serve this folder with a static HTTP server or deploy it to Netlify/Cloudflare Pages.
