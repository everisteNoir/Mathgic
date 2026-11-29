import { fxState } from '../core/FXState.js?v=23';
import { CurvedBook3D } from './CurvedBook3D.js?v=27';
import { renderDisplayFormula, renderInlineMathText, renderMathInElementSafe } from '../core/MathRenderer.js?v=26';

const SOLIDS = [
  { id: 'tetrahedron', greek: 'PYR', name: 'Fire', accent: '#ff5722', secondary: '#fbbf24' },
  { id: 'cube', greek: 'GĒ', name: 'Earth', accent: '#10b981', secondary: '#a7f3d0' },
  { id: 'octahedron', greek: 'AĒR', name: 'Air', accent: '#38bdf8', secondary: '#e0f2fe' },
  { id: 'icosahedron', greek: 'HYDŌR', name: 'Water', accent: '#3b82f6', secondary: '#93c5fd' },
  { id: 'dodecahedron', greek: 'KOSMOS', name: 'Aether', accent: '#c084fc', secondary: '#fde68a' }
];

// Chapters in reading order. Spell chapters take their pages from the spell's page control (an option list).
const CHAPTERS = [
  { id: 'prologue', letter: String.raw`\(\alpha\)`, symbol: 'α', title: 'Prologue', summary: 'A map of this living grimoire', section: 'Foundations', accent: '#fbbf24' },
  { id: 'polyhedra', letter: String.raw`\(\Delta\)`, symbol: 'Δ', title: 'Polyhedra', summary: 'The five Platonic solids', section: 'Foundations', accent: '#f59e0b' },
  { id: 'golden-ratio', letter: String.raw`\(\varphi\)`, symbol: 'φ', title: 'Golden Ratio', summary: 'Proportion, spirals and growth', section: 'Foundations', accent: '#fbbf24', spell: 'golden-ratio', pageControl: 'mode' },
  { id: 'projection', letter: String.raw`\(\pi\)`, symbol: 'π', title: 'Projection', summary: 'Higher dimensions and shadows', section: 'Foundations', accent: '#38bdf8', spell: 'projection', pageControl: 'mode' },
  { id: 'infinity', letter: String.raw`\(\aleph\)`, symbol: 'ℵ', title: 'Infinity', summary: 'Cantor and the hierarchy of infinities', section: 'Foundations', accent: '#c084fc', spell: 'infinity', pageControl: 'page' },
  { id: 'non-euclidean', letter: String.raw`\(\kappa\)`, symbol: 'κ', title: 'Non-Euclidean', summary: 'Curvature and alternative spaces', section: 'New Geometries', accent: '#22d3ee', spell: 'non-euclidean' },
  { id: 'riemann-hypothesis', letter: String.raw`\(\zeta\)`, symbol: 'ζ', title: 'Riemann Hypothesis', summary: 'Zeta zeros and the critical line', section: 'Millennium Problems', accent: '#a78bfa', spell: 'riemann-hypothesis', pageControl: 'view' },
  { id: 'p-vs-np', letter: String.raw`\(\mathrm{P}\)`, symbol: 'P', title: 'P vs NP', summary: 'Fast checking or fast discovery?', section: 'Millennium Problems', accent: '#22d3ee', spell: 'p-vs-np', pageControl: 'view' },
  { id: 'navier-stokes', letter: String.raw`\(\nabla\)`, symbol: '∇', title: 'Navier–Stokes', summary: 'Existence and smoothness of flow', section: 'Millennium Problems', accent: '#38bdf8', spell: 'navier-stokes', pageControl: 'view' },
  { id: 'hodge-conjecture', letter: String.raw`\(\mathrm{H}\)`, symbol: 'H', title: 'Hodge Conjecture', summary: 'Algebraic cycles and cohomology', section: 'Millennium Problems', accent: '#fb7185', spell: 'hodge-conjecture', pageControl: 'view' },
  { id: 'poincare-conjecture', letter: String.raw`\(S^3\)`, symbol: 'S³', title: 'Poincaré Conjecture', summary: 'The solved 3-sphere theorem', section: 'Millennium Problems', accent: '#fbbf24', spell: 'poincare-conjecture', pageControl: 'view' }
];

/**
 * Grimoire.js — static 3D book, physical page turns, and floating arcane interfaces.
 * Reading content and controls live as unboxed text on either side of the central book.
 */
export class Grimoire {
  constructor({ engine, eventBus, audio, spellManager, fantasy }) {
    this.engine = engine;
    this.eventBus = eventBus;
    this.audio = audio;
    this.spells = spellManager;
    this.fantasy = fantasy;

    this.el = document.getElementById('grimoire');
    this.cover = document.getElementById('book-cover');
    this.floatingTitle = document.getElementById('floating-mathgic');
    this.bookStage = document.getElementById('book-3d-stage');
    this.leftInner = document.getElementById('page-left');
    this.rightInner = document.getElementById('page-right');
    this.chapterRibbons = document.getElementById('chapter-ribbons');
    this.pageRibbons = document.getElementById('page-ribbons');
    this.leftChapterHeading = document.getElementById('left-chapter-heading');
    this.rightChapterHeading = document.getElementById('right-chapter-heading');
    this.store = document.getElementById('page-store');
    this.leftPanelCrown = document.querySelector('#floating-left .crown-label');
    this.rightPanelCrown = document.querySelector('#floating-right .crown-label');

    this.index = -1; // flat page index
    this.activeChapterId = null;
    this.opened = false;
    this.onChange = null;
    this.lastPage = {}; // chapter id -> page index within the chapter

    this.book3D = new CurvedBook3D(this.engine, this.bookStage, {
      onPrev: () => this.prev(),
      onNext: () => this.next(),
      onChapterSelect: (chapterId) => this.goToChapter(chapterId),
      chapters: CHAPTERS
    });

    this._buildPages();
    this._buildContentsIndex();
    this.book3D.setPose('sealed');
    this.engine.setBookCameraMode?.('sealed');
    this._buildDualBlock();
    this._buildChapterRibbons();
    this._bind();
    if (this.index >= 0) this.book3D.setContentsMode(this.pages[this.index].chapter.id === 'prologue');
  }

  // ------------------------------------------------------------------ structure
  _buildPages() {
    this.chapters = [];
    this.pages = [];
    const polyLeft = document.getElementById('pg-poly-left');
    const polyRight = document.getElementById('pg-poly-right');

    for (const def of CHAPTERS) {
      const chapter = { ...def, pages: [] };
      if (def.id === 'prologue') {
        // Prologue is a single two-page table-of-contents spread—no references or controls.
        chapter.pages.push({
          label: 'Contents',
          left: document.getElementById('pg-prologue-left'),
          right: document.getElementById('pg-prologue-right')
        });
      } else if (def.id === 'polyhedra') {
        SOLIDS.forEach((s) =>
          chapter.pages.push({
            label: s.name,
            sub: s.greek,
            accent: s.accent,
            secondary: s.secondary,
            solid: s.id,
            left: polyLeft,
            right: polyRight
          })
        );
      } else {
        const spell = this.spells.spells.get(def.spell);
        const pageCtrl = def.pageControl ? spell.controls.find((c) => c.id === def.pageControl) : null;
        const defs = pageCtrl
          ? pageCtrl.options.map((o) => ({ label: o.label, value: o.value, legend: o.legend, formula: o.formula, note: o.note }))
          : [{ label: def.title, legend: spell.description }];
        defs.forEach((d) => {
          const page = { ...d, spell, pageControl: def.pageControl || null };
          this._buildSpellPage(chapter, page);
          chapter.pages.push(page);
        });
      }
      chapter.pages.forEach((p, i) => {
        p.chapter = chapter;
        p.indexInChapter = i;
        const pageMarker = `${String(i + 1).padStart(2, '0')} / ${String(chapter.pages.length).padStart(2, '0')}`;
        if (p.pageIndexEl) p.pageIndexEl.textContent = pageMarker;
        if (p.rightPageIndexEl) p.rightPageIndexEl.textContent = pageMarker;
        p.flat = this.pages.length;
        this.pages.push(p);
      });
      this.chapters.push(chapter);
    }
  }

  _buildSpellPage(chapter, page) {
    const left = document.createElement('div');
    left.className = `page-face chapter-page chapter-knowledge-page chapter-${chapter.id}${chapter.id === 'infinity' ? ' infinity-study-page' : ''}`;
    left.dataset.real = '';
    left.innerHTML = `
      <div class="chapter-page-overline"><span class="chapter-page-overline-label"></span><span class="chapter-page-overline-index"></span></div>
      <h3 class="page-title"></h3>
      <p class="legend"></p>
      <div class="concept-formula" hidden></div>
      <p class="concept-note" hidden></p>
    `;
    left.querySelector('.chapter-page-overline-label').textContent = chapter.title.toUpperCase();
    const pageIndexEl = left.querySelector('.chapter-page-overline-index');
    pageIndexEl.textContent = 'STUDY';
    page.pageIndexEl = pageIndexEl;
    renderInlineMathText(left.querySelector('.page-title'), page.label);
    renderInlineMathText(left.querySelector('.legend'), page.legend || page.spell.description);
    if (page.formula) {
      const formula = left.querySelector('.concept-formula');
      formula.hidden = false;
      renderDisplayFormula(formula, page.formula);
    }
    if (page.note) {
      const note = left.querySelector('.concept-note');
      note.hidden = false;
      renderInlineMathText(note, page.note);
    }
    if (page.spell.hasLiveReadout) {
      const readout = document.createElement('div');
      readout.className = 'spell-live-readout';
      readout.textContent = page.spell.initialReadout || '';
      renderMathInElementSafe(readout);
      left.appendChild(readout);
      page.readoutEl = readout;
    }
    const right = document.createElement('div');
    right.className = `page-face chapter-page chapter-controls-page chapter-${chapter.id}${chapter.id === 'infinity' ? ' infinity-controls-page' : ''}`;
    const rightOverline = document.createElement('div');
    rightOverline.className = 'chapter-page-overline';
    rightOverline.innerHTML = `<span class="chapter-page-overline-label">INTERACTIVE PARAMETERS</span><span class="chapter-page-overline-index"></span>`;
    page.rightPageIndexEl = rightOverline.querySelector('.chapter-page-overline-index');
    right.dataset.real = '';
    const controls = this.spells.buildControls(page.spell, page.pageControl, page.value);
    right.append(rightOverline, controls.el);
    page.left = left;
    page.right = right;
    page.refresh = controls.refresh;
    this.store.append(left, right);
  }

  _buildDualBlock() {
    const dual = this.spells.spells.get('dual-morph');
    const block = document.getElementById('dual-block');
    const btn = document.getElementById('btn-summon');
    btn.classList.add('summon-btn');

    document.getElementById('dual-controls').appendChild(this.spells.buildControls(dual).el);

    const paint = (phase, progress = dual.phase || 0) => {
      btn.dataset.phase = phase;
      btn.classList.toggle('is-busy', phase === 'summoning' || phase === 'dismissing');
      btn.setAttribute('aria-busy', phase === 'summoning' || phase === 'dismissing' ? 'true' : 'false');
      block.classList.toggle('on', phase === 'active' || phase === 'dismissing');
      block.classList.toggle('summoning', phase === 'summoning');
      block.classList.toggle('dismissing', phase === 'dismissing');
      btn.style.setProperty('--summon-progress', `${Math.round(progress * 100)}%`);
      btn.textContent = phase === 'summoning' ? 'Summoning Twin…'
        : phase === 'dismissing' ? 'Dismissing Twin…'
        : phase === 'active' ? 'Dismiss Twin' : 'Summon Twin';
      btn.disabled = phase === 'summoning' || phase === 'dismissing';
    };

    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const shouldSummon = dual.phaseState === 'idle' || dual.phaseState === 'dismissing';
      dual.wanted = shouldSummon;
      if (shouldSummon) {
        paint('summoning', 0);
        this.spells.setSpellActive('dual-morph', true);
      } else {
        paint('dismissing', dual.phase || 1);
        this.spells.setSpellActive('dual-morph', false);
      }
    });

    this.eventBus.on('DUAL_MORPH_PHASE', ({ phase, progress }) => paint(phase, progress));
    this.eventBus.on('SPELL_TOGGLED', ({ spellId, active }) => {
      if (spellId !== 'dual-morph') return;
      // Do not paint the final label here. The spell's own geometric phase is authoritative.
      if (active) paint('summoning', dual.phase || 0);
      else if (dual.phase > 0) paint('dismissing', dual.phase);
      else paint('idle', 0);
    });
    paint('idle', 0);
  }

  _buildChapterRibbons() {
    const list = document.createElement('div');
    list.className = 'chapter-rail-list';
    this.chapterRibbonList = list;
    this.chapterRibbonStep = 48;
    this.chapterRibbonButtonHeight = 42;
    this.chapterRibbonRange = null;
    this.chapterRibbonFrame = null;
    this.chapterRibbons.replaceChildren(list);
    this.chapterRibbons.addEventListener('scroll', () => {
      if (this.chapterRibbonFrame !== null) return;
      this.chapterRibbonFrame = requestAnimationFrame(() => {
        this.chapterRibbonFrame = null;
        this._renderVisibleChapterRibbons();
      });
    }, { passive: true });
    window.addEventListener('resize', () => this._resizeChapterRibbons());
    this._resizeChapterRibbons();
  }

  _resizeChapterRibbons() {
    const height = this.chapterRibbons.clientHeight;
    if (!height) return;
    this.chapterRibbonTop = Math.max(3, (height - this.chapterRibbonButtonHeight) / 2);
    this.chapterRibbonList.style.height = `${height + Math.max(0, this.chapters.length - 1) * this.chapterRibbonStep}px`;
    this.chapterRibbonRange = null;
    this._renderVisibleChapterRibbons();
  }

  _renderVisibleChapterRibbons() {
    const height = this.chapterRibbons.clientHeight;
    const count = this.chapters.length;
    if (!height || !count) return;

    const scrollTop = this.chapterRibbons.scrollTop;
    const first = Math.max(0, Math.floor(
      (scrollTop - this.chapterRibbonTop - this.chapterRibbonButtonHeight) / this.chapterRibbonStep
    ) + 1);
    const last = Math.min(count - 1, Math.ceil(
      (scrollTop + height - this.chapterRibbonTop) / this.chapterRibbonStep
    ) - 1);
    const range = first <= last ? `${first}:${last}` : 'empty';
    if (range === this.chapterRibbonRange) return;

    this.chapterRibbonRange = range;
    const fragment = document.createDocumentFragment();
    const activeId = this.index >= 0 ? this.pages[this.index].chapter.id : null;
    for (let i = first; i <= last; i += 1) {
      const chapter = this.chapters[i];
      const button = document.createElement('button');
      const active = chapter.id === activeId;
      button.type = 'button';
      button.className = `tab chapter-tab${active ? ' active' : ''}`;
      button.dataset.chapter = chapter.id;
      button.dataset.chapterIndex = String(i);
      button.style.top = `${this.chapterRibbonTop + i * this.chapterRibbonStep}px`;
      button.style.setProperty('--chapter-accent', chapter.accent || '#fbbf24');
      button.setAttribute('aria-label', `Chapter ${String(i + 1).padStart(2, '0')}: ${chapter.title}`);
      button.title = `Chapter ${String(i + 1).padStart(2, '0')}: ${chapter.title}`;
      button.setAttribute('aria-current', active ? 'page' : 'false');

      const number = document.createElement('span');
      number.className = 'chapter-tab-number';
      number.textContent = String(i + 1).padStart(2, '0');
      const orb = document.createElement('span');
      orb.className = 'tab-orb';
      const letter = document.createElement('span');
      letter.className = 'tab-letter';
      renderInlineMathText(letter, chapter.letter);
      orb.appendChild(letter);
      button.append(number, orb);
      button.addEventListener('click', () => this.goToChapter(chapter.id));
      fragment.appendChild(button);
    }
    this.chapterRibbonList.replaceChildren(fragment);
  }

  _buildContentsIndex() {
    const split = Math.ceil(this.chapters.length / 2);
    const navs = [
      document.querySelector('#pg-prologue-left [data-chapter-index]'),
      document.querySelector('#pg-prologue-right [data-chapter-index]')
    ].filter(Boolean);
    navs.forEach((nav, navIndex) => {
      const start = navIndex === 0 ? 0 : split;
      const end = navIndex === 0 ? split : this.chapters.length;
      const chapters = this.chapters.slice(start, end);
      nav.setAttribute('aria-label', `Chapters ${start + 1} to ${end}`);
      const groups = new Map();
      chapters.forEach((chapter, offset) => {
        const sectionName = chapter.section || 'Other Chapters';
        if (!groups.has(sectionName)) {
          const section = document.createElement('section');
          section.className = 'toc-group';
          section.dataset.section = sectionName;
          const heading = document.createElement('h4');
          heading.className = 'toc-group-title';
          heading.textContent = sectionName;
          section.appendChild(heading);
          nav.appendChild(section);
          groups.set(sectionName, section);
        }
        const index = start + offset;
        const button = document.createElement('button');
        button.className = 'toc-entry';
        button.type = 'button';
        button.dataset.chapterLink = chapter.id;
        button.style.setProperty('--chapter-accent', chapter.accent || '#fbbf24');
        button.innerHTML = `
          <span class="toc-index"></span><span class="toc-symbol"></span>
          <span class="toc-copy"><strong></strong><small></small></span>
          <span class="toc-arrow" aria-hidden="true">↗</span>
        `;
        button.querySelector('.toc-index').textContent = String(index + 1).padStart(2, '0');
        renderInlineMathText(button.querySelector('.toc-symbol'), chapter.letter);
        button.querySelector('.toc-copy strong').textContent = chapter.title;
        button.querySelector('.toc-copy small').textContent = chapter.summary || '';
        groups.get(sectionName).appendChild(button);
      });
    });

    const search = document.querySelector('.contents-index-search');
    const count = document.querySelector('.contents-index-count');
    if (count) count.textContent = `${this.chapters.length} CHAPTERS`;
    search?.addEventListener('input', () => {
      const query = search.value.trim().toLocaleLowerCase();
      let matches = 0;
      this.el.querySelectorAll('.toc-entry').forEach((entry) => {
        const visible = !query || entry.textContent.toLocaleLowerCase().includes(query);
        entry.hidden = !visible;
        if (visible) matches++;
      });
      this.el.querySelectorAll('.toc-group').forEach((group) => {
        group.hidden = !group.querySelector('.toc-entry:not([hidden])');
      });
      if (count) count.textContent = query ? `${matches} MATCH${matches === 1 ? '' : 'ES'}` : `${this.chapters.length} CHAPTERS`;
    });
  }

  _renderPageRibbons() {
    const ch = this.pages[this.index].chapter;
    this.pageRibbons.replaceChildren();
    if (ch.pages.length < 2) return;
    ch.pages.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'tab page-tab';
      if (p.accent) b.style.setProperty('--accent', p.accent);
      if (p.sub) {
        const sub = document.createElement('span');
        sub.className = 'tab-letter';
        sub.textContent = p.sub;
        b.appendChild(sub);
      }
      const name = document.createElement('span');
      name.className = 'tab-name';
      renderInlineMathText(name, p.label);
      b.appendChild(name);
      b.addEventListener('click', () => this.goTo(p.flat));
      this.pageRibbons.appendChild(b);
    });
  }

  _paintRibbons() {
    const page = this.pages[this.index];
    this.chapterRibbons.querySelectorAll('.tab').forEach((b) => {
      const active = b.dataset.chapter === page.chapter.id;
      b.classList.toggle('active', active);
      b.setAttribute('aria-current', active ? 'page' : 'false');
    });
    this.pageRibbons.querySelectorAll('.tab').forEach((b, i) =>
      b.classList.toggle('active', i === page.indexInChapter)
    );
    const chapterIndex = this.chapters.indexOf(page.chapter);
    const activeTab = this.chapterRibbons.querySelector(`[data-chapter-index="${chapterIndex}"]`);
    if (chapterIndex >= 0) {
      const railBounds = this.chapterRibbons.getBoundingClientRect();
      const tabBounds = activeTab?.getBoundingClientRect();
      if (!tabBounds || tabBounds.top < railBounds.top + 8 || tabBounds.bottom > railBounds.bottom - 8) {
        this.chapterRibbons.scrollTop = chapterIndex * this.chapterRibbonStep;
        this._renderVisibleChapterRibbons();
      }
    }
  }

  /** Maps the active chapter/page to an ethereal visual aura for the 3D curved book & levitating panels. */
  _themeForPage(page) {
    const chId = page.chapter.id;
    if (chId === 'prologue') {
      return { id: 'astral', primary: '#f59e0b', secondary: '#38bdf8' };
    }
    if (chId === 'polyhedra') {
      return {
        id: 'elemental',
        primary: page.accent || '#ff5722',
        secondary: page.secondary || '#fbbf24'
      };
    }
    if (chId === 'golden-ratio') {
      return { id: 'golden', primary: '#f59e0b', secondary: '#fde68a' };
    }
    if (chId === 'projection') {
      return { id: 'projection', primary: '#38bdf8', secondary: '#c084fc' };
    }
    if (chId === 'infinity') {
      return { id: 'infinity', primary: '#a78bfa', secondary: '#55d8ff' };
    }
    if (chId === 'non-euclidean') {
      return { id: 'non-euclidean', primary: '#10b981', secondary: '#38bdf8' };
    }
    if (chId === 'riemann-hypothesis') {
      return { id: 'riemann', primary: '#a78bfa', secondary: '#f0abfc' };
    }
    if (chId === 'p-vs-np') {
      return { id: 'complexity', primary: '#22d3ee', secondary: '#fbbf24' };
    }
    if (chId === 'navier-stokes') {
      return { id: 'fluid', primary: '#38bdf8', secondary: '#34d399' };
    }
    if (chId === 'hodge-conjecture') {
      return { id: 'hodge', primary: '#fb7185', secondary: '#c084fc' };
    }
    if (chId === 'poincare-conjecture') {
      return { id: 'poincare', primary: '#fbbf24', secondary: '#e879f9' };
    }
    return { id: 'astral', primary: '#fbbf24', secondary: '#38bdf8' };
  }

  _applyThemeVars(theme) {
    if (!this.el || !theme) return;
    this.el.style.setProperty('--grimoire-accent', theme.primary || '#fbbf24');
    this.el.style.setProperty('--grimoire-secondary', theme.secondary || '#38bdf8');
    this.el.dataset.chapter = this.activeChapterId || 'prologue';
    this.el.style.setProperty('--chapter-accent', theme.primary || '#fbbf24');
  }


  updatePolyhedraTheme(meta) {
    if (!meta || this.activeChapterId !== 'polyhedra') return;
    this.el.style.setProperty('--grimoire-accent', meta.secondaryColor || meta.primaryColor || '#fbbf24');
    this.el.style.setProperty('--grimoire-secondary', meta.tertiaryColor || '#38bdf8');
    this.el.style.setProperty('--chapter-accent', meta.secondaryColor || meta.primaryColor || '#fbbf24');
    this.el.dataset.solid = meta.id || 'tetrahedron';
  }

  // ------------------------------------------------------------------ open / close
  open() {
    if (this.opened) return;
    this.opened = true;
    this.engine.setExplorationVisible(true);
    const isPrologue = this.activeChapterId === 'prologue' || !this.activeChapterId;
    const isPolyhedra = this.activeChapterId === 'polyhedra';
    this.engine.setHoldInteractionEnabled(isPolyhedra);
    document.body.classList.toggle('polyhedra-active', isPolyhedra);
    this.el.classList.toggle('prologue-reading', isPrologue);
    this.book3D.setContentsMode(isPrologue);
    this.book3D.setPose(isPrologue ? 'top-down' : 'chapter');
    this.engine.setBookCameraMode?.(isPrologue ? 'prologue' : 'chapter');
    this.el.classList.replace('closed', 'open');
    this.cover.setAttribute('aria-expanded', 'true');
    this.floatingTitle?.setAttribute('aria-label', 'Close the MATHGIC grimoire');
    this.book3D.setOpen(true);
    if (this.index >= 0) {
      const theme = this._themeForPage(this.pages[this.index]);
      this._applyThemeVars(theme);
      this.book3D.setTheme(theme);
    }
    requestAnimationFrame(() => {
      this.book3D.resize();
      this._updateBookMetrics();
    });
    this.audio.playFlip();
  }

  close() {
    if (!this.opened) return;
    this.book3D.finishFlip({ render: false });
    this.opened = false;
    this.engine.setHoldInteractionEnabled(false);
    document.body.classList.remove('polyhedra-active');
    this.book3D.setContentsMode(false);
    this.el.classList.remove('prologue-reading');
    this.book3D.setPose('sealed');
    this.engine.setBookCameraMode?.('sealed');
    this.book3D.setOpen(false);
    this.engine.setExplorationVisible(false);
    this.el.classList.replace('open', 'closed');
    this.cover.setAttribute('aria-expanded', 'false');
    this.floatingTitle?.setAttribute('aria-label', 'Open the MATHGIC grimoire');
    this._updateBookMetrics();
  }

  toggle() {
    this.opened ? this.close() : this.open();
  }

  _updateBookMetrics() {
    const h = this.bookStage?.getBoundingClientRect().height || 240;
    const vh = window.innerHeight;
    const bookH = this.opened ? h + 96 : 84;
    document.documentElement.style.setProperty('--book-h', `${bookH}px`);
    document.body.classList.toggle('book-is-open', this.opened);

    // Reuse Build 11's camera pull-back calculation so the solid/spell stage
    // has enough breathing room above the same bottom-centred book position.
    const covered = this.opened ? h + 86 : 0;
    const free = Math.max(220, vh - covered);
    const dist = this.engine.targetCameraDistance || 3.6;
    const fov = this.engine.camera?.fov || 45;
    const diameter = (1.15 * vh) / (dist * Math.tan((fov / 2) * (Math.PI / 180)));
    const zoom = this.opened ? Math.min(1.65, Math.max(1, diameter / (0.88 * free))) : 1;
    this.engine.setBookView(0, zoom);
    this.book3D.updateAnchor();
  }

  _updateChapterHeadings(page) {
    if (!page?.chapter) return;
    const chapterIndex = this.chapters.findIndex((chapter) => chapter.id === page.chapter.id);
    const chapterNumber = String(Math.max(1, chapterIndex + 1)).padStart(2, '0');
    [this.leftChapterHeading, this.rightChapterHeading].forEach((heading) => {
      if (!heading) return;
      const symbol = heading.querySelector('.chapter-heading-symbol');
      const kicker = heading.querySelector('.chapter-heading-kicker');
      const name = heading.querySelector('.chapter-heading-name');
      if (symbol) renderInlineMathText(symbol, page.chapter.letter);
      if (kicker) kicker.textContent = `CHAPTER ${chapterNumber}`;
      if (name) name.textContent = page.chapter.title.toUpperCase();
      heading.dataset.chapter = page.chapter.id;
    });
  }

  // ------------------------------------------------------------------ navigation
  goToChapter(chapterId) {
    const ch = this.chapters.find((c) => c.id === chapterId);
    if (!ch) return;
    const idx = this.lastPage[ch.id] ?? 0;
    this.goTo(ch.pages[Math.min(idx, ch.pages.length - 1)].flat);
  }

  goTo(i, { instant = false } = {}) {
    i = Math.max(0, Math.min(this.pages.length - 1, i));
    if (i === this.index) return;

    const dir = i > this.index ? 1 : -1;
    const animate = this.opened && this.index >= 0 && !instant;
    const page = this.pages[i];
    const prevChapter = this.activeChapterId;
    const chapterChanged = page.chapter.id !== prevChapter;
    this._deferBookContentsMode = animate && chapterChanged;

    this.index = i;
    this._enter(page);
    if (chapterChanged || !this.pageRibbons.childElementCount) this._renderPageRibbons();
    this._paintRibbons();
    this.lastPage[page.chapter.id] = page.indexInChapter;

    const nextTheme = this._themeForPage(page);
    this._applyThemeVars(nextTheme);

    // Switch side content as a pair: both spatial panes leave, swap together, and re-enter.
    const shouldSwap = animate;
    const contents = [this.leftInner, this.rightInner];
    const headings = [this.leftChapterHeading, this.rightChapterHeading];
    const transitionNodes = chapterChanged ? [...headings, ...contents] : contents;
    const swapContent = () => this._mount(page);

    if (shouldSwap && chapterChanged && this.fantasy.transitionChapterPanels) {
      this.fantasy.transitionChapterPanels(
        headings,
        contents,
        () => this._updateChapterHeadings(page),
        swapContent
      );
    } else if (shouldSwap && this.fantasy.transitionPanels) {
      this.fantasy.transitionPanels(contents, swapContent);
    } else {
      this.fantasy.cancelPanelTransition?.(transitionNodes);
      if (chapterChanged) this._updateChapterHeadings(page);
      swapContent();
    }

    if (animate) {
      this.book3D.triggerFlip(dir, nextTheme, { nextContents: page.chapter.id === 'prologue' });
      this.audio.playFlip();
    } else {
      this.book3D.setTheme(nextTheme);
      this.book3D.setContentsMode(page.chapter.id === 'prologue');
    }
    this._deferBookContentsMode = false;

    if (animate && chapterChanged) {
      this.engine.playChapterSignature?.(page.chapter.id, nextTheme.primary, nextTheme.secondary);
      this.fantasy.chapterTransition?.(nextTheme, page.chapter.id);
    } else if (this.opened && fxState.enabled) {
      this.fantasy.retrigger(this.leftInner, 'swap');
      this.fantasy.retrigger(this.rightInner, 'swap');
    }

    this.onChange?.();
  }

  next() { this.goTo(this.index + 1); }
  prev() { this.goTo(this.index - 1); }

  /** Switches the 3D stage and the spells to match the page now being read. */
  _enter(page) {
    const ch = page.chapter;
    const spell = page.spell || null;
    if (spell && page.pageControl) spell.params[page.pageControl] = page.value;

    this.engine.setHoldInteractionEnabled(this.opened && ch.id === 'polyhedra');
    document.body.classList.toggle('polyhedra-active', this.opened && ch.id === 'polyhedra');
    if (this.opened) {
      this.book3D.setPose(ch.id === 'prologue' ? 'top-down' : 'chapter');
      this.engine.setBookCameraMode?.(ch.id === 'prologue' ? 'prologue' : 'chapter');
    } else {
      // URL restoration may select a chapter before the user opens the tome.
      // The landing view remains sealed/top-down until the explicit open action.
      this.book3D.setPose('sealed');
      this.engine.setBookCameraMode?.('sealed');
    }

    if (ch.id !== this.activeChapterId) {
      const first = this.activeChapterId !== null;
      this.activeChapterId = ch.id;
      const stageSpell = ch.spell ? this.spells.spells.get(ch.spell) : null;
      this.engine.setStageSolidVisible(ch.id !== 'prologue' && !stageSpell?.isolateStage);
      for (const s of this.spells.spells.values()) {
        if (s.userToggle) {
          this.spells.setSpellActive(s.id, !stageSpell && s.wanted, { instant: !!stageSpell });
        } else if (s !== stageSpell) {
          this.spells.setSpellActive(s.id, false);
        }
      }
      if (stageSpell) this.spells.setSpellActive(stageSpell.id, true);
      document.body.dataset.stage = stageSpell?.isolateStage ? 'portal' : 'solid';
      // Chapter-level portal transition is triggered after both content panes are staged in goTo().
    } else if (spell && page.pageControl) {
      spell.onParamChange?.(page.pageControl, page.value);
    }

    if (ch.id === 'polyhedra') {
      const markerText = `${String(page.indexInChapter + 1).padStart(2, '0')} / 05`;
      const marker = document.getElementById('poly-page-marker');
      const rightMarker = document.getElementById('poly-page-marker-right');
      if (marker) marker.textContent = markerText;
      if (rightMarker) rightMarker.textContent = markerText;
    }

    if (page.solid && this.engine.activeSolid?.solidId !== page.solid) {
      this.engine.setManualSolidVisible(true);
      this.engine.loadSolid(page.solid);
      this.audio.playResonance(this.engine.activeSolid?.meta.baseFreq || 150);
    }
    if (spell) {
      spell._readoutEl = page.readoutEl || null;
      page.refresh?.();
      spell._updateReadout?.();
    }
  }

  // ------------------------------------------------------------------ mounting to floating side panels
  _unmount(container) {
    Array.from(container.children).forEach((c) => {
      if ('real' in c.dataset) this.store.appendChild(c);
      else c.remove();
    });
  }

  _mount(page) {
    this._unmount(this.leftInner);
    this._unmount(this.rightInner);
    this.leftInner.appendChild(page.left);
    this.rightInner.appendChild(page.right);
    renderMathInElementSafe(page.left);
    renderMathInElementSafe(page.right);
    this.fantasy.refreshPanelText?.();

    const isContents = page.chapter.id === 'prologue';
    this.el.classList.toggle('prologue-reading', isContents);
    this.book3D.setContentsMode(isContents, { defer: !!this._deferBookContentsMode || !!this.book3D.flipState });
    if (this.leftPanelCrown) this.leftPanelCrown.textContent = 'Arcane Knowledge';
    if (this.rightPanelCrown) this.rightPanelCrown.textContent = 'Spell Controls';
    this.el.dataset.page = `${page.chapter.id}-${page.indexInChapter}`;
    // The Prologue stage is almost full-screen; returning to a chapter restores
    // the compact Build 11 book dock. Recalculate the world-camera pull-back
    // after the chapter's CSS layout has been applied.
    requestAnimationFrame(() => this._updateBookMetrics());
  }

  // ------------------------------------------------------------------ input
  _bind() {
    this.el.addEventListener('click', (event) => {
      const entry = event.target.closest('[data-chapter-link]');
      if (!entry || !this.el.contains(entry)) return;
      event.preventDefault();
      this.goToChapter(entry.dataset.chapterLink);
    });

    this.cover.addEventListener('click', () => this.open());
    this.floatingTitle?.addEventListener('click', () => this.toggle());
    document.getElementById('book-close')?.addEventListener('click', () => this.close());
    document.getElementById('book-close-prologue')?.addEventListener('click', () => this.close());
    document.getElementById('focus-return')?.addEventListener('click', () => this.engine.exitFocusMode());

    document.addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (this.engine.isFocusMode?.()) this.engine.exitFocusMode();
        else this.close();
        return;
      }
      if (this.engine.isFocusMode?.()) return;
      if (!this.opened) {
        if (e.key === 'Enter' && document.activeElement === document.body) this.open();
        return;
      }
      const t = e.target;
      const typing = t instanceof HTMLElement && t.matches('input, textarea, select');
      if (!typing && e.key === 'ArrowRight') this.next();
      else if (!typing && e.key === 'ArrowLeft') this.prev();
      else if (/^[1-9]$/.test(e.key) && !typing && Number(e.key) <= this.chapters.length) {
        this.goToChapter(this.chapters[Number(e.key) - 1].id);
      }
    });

    window.addEventListener('resize', () => {
      this.book3D.resize();
      this._updateBookMetrics();
    });
  }

  // ------------------------------------------------------------------ state for share links
  state() {
    const page = this.pages[this.index];
    return { section: page.chapter.id, page: page.indexInChapter };
  }

  /** Opens at the page named by the URL parameters (the book itself stays closed). */
  restore({ section, page, solid }) {
    let ch = this.chapters.find((c) => c.id === section) || this.chapters.find((c) => c.id === 'prologue');
    let idx = 0;
    if (ch.id === 'polyhedra') {
      idx = Math.max(0, SOLIDS.findIndex((s) => s.id === solid));
    } else if (ch.pages.length > 1) {
      idx = Math.max(0, Math.min(ch.pages.length - 1, parseInt(page, 10) || 0));
    }
    this.goTo(ch.pages[idx].flat, { instant: true });
  }
}
