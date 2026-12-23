import React, { Component, memo, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas } from '@react-three/fiber';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { chapters, chapterAt, filmViewport, ramp } from './timeline.js';
import { finishes } from './materials.js';
import { Scene } from './Scene.jsx';

gsap.registerPlugin(ScrollTrigger);

const options = [.798, .843, .893];
const labels = ['Ikat kepala', 'Bantalan', 'Driver', 'Cangkang'];

class SceneBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.fail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const Viewer = memo(function Viewer({ film, state, report, fail }) {
  const [running, setRunning] = useState(!document.hidden);
  const ready = useCallback(() => report(100), [report]);
  useEffect(() => {
    const sync = () => setRunning(state.visible && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      state.visible = entry.isIntersecting;
      sync();
    }, filmViewport);
    observer.observe(film);
    document.addEventListener('visibilitychange', sync);
    return () => {
      document.removeEventListener('visibilitychange', sync);
      observer.disconnect();
    };
  }, [film, state]);

  return <div className="film-canvas" aria-hidden="true">
    <Canvas frameloop={running ? 'always' : 'never'} dpr={[1, 1.5]}
      camera={{ fov: 32, near: .1, far: 70, position: [0, 0, 12] }}
      onCreated={() => report(85)} gl={{ alpha: true, antialias: true }}>
      <Scene state={state} ready={ready} fail={fail} />
    </Canvas>
  </div>;
});

function Words({ children }) {
  return children.split(' ').map((word, index) => <React.Fragment key={index}>
    {index > 0 && ' '}<span className="film-mask"><span style={{ '--word': index }}>{word}</span></span>
  </React.Fragment>);
}

function Copy({ chapter, right, variant, go, studioModel, kembali }) {
  if (chapter === 0) return <button className="film-scroll" onClick={() => go(chapters[1].target)}>
   Gulir untuk menjelajah
  </button>;
  if (chapter === 1) {
    return <div key={right ? 'right' : 'left'} className={'film-copy' + (right ? ' is-right' : '')}>
      <h2><Words>{right ? 'Ruang untuk telinga.' : 'Mengikuti kontur kepala.'}</Words></h2>
      <p>{right ? 'Bantalan oval mengelilingi telinga dengan lapisan kain bertekstur.' : 'Lengkung ikat kepala bertemu engsel yang bisa disetel di kedua sisi.'}</p>
    </div>;
  }
  if (chapter === 2) return <div className="film-copy">
    <h2><Words>Jejak logam.</Words></h2>
    <p>Garis halus melingkar pada permukaan titanium menangkap cahaya dari setiap sudut.</p>
  </div>;
  if (chapter === 3) return <div className="film-anatomy">
    <h2 aria-label={'Anatomi X1: ' + labels.join(', ')}><Words>Anatomi X1</Words></h2>
  </div>;
  if (chapter === 4) return <div className="film-copy film-finishes">
    <p>Pilihan warna</p>
    <h2 key={variant} aria-live="polite"><Words>{finishes[variant].name}</Words></h2>
    <div className="film-swatches" role="group" aria-label="Warna headphone">
      {finishes.map((finish, index) => <button key={finish.name} type="button"
        aria-pressed={variant === index} aria-label={finish.name}
        style={{ '--swatch': finish.metal, '--index': index }} onClick={() => go(options[index])} />)}
    </div>
  </div>;
  return <>
    <div className={'film-copy film-offer' + (studioModel ? ' is-sample' : '')}>
      <h2><Words>{studioModel || 'AURA X1'}</Words></h2>
      <p className="film-price">Rp2.490.000</p>
      <p>Harga simulasi. Produk konsep ini tidak dijual.</p>
      <a className="film-cta" href={studioModel ? kembali : '#89fk39'} data-brief={studioModel ? undefined : 'Web 3D dan animasi'}>
        {studioModel ? 'Kembali ke Studio' : 'Buat website serupa'}
      </a>
    </div>
    <footer className="film-footer">
      <span>VIVASTIC</span>
      <button type="button" onClick={() => go(0)}>Ulangi</button>
    </footer>
  </>;
}

function Experience({ film, state, report, fail }) {
  const [chapter, setChapter] = useState(chapterAt(state.progress));
  const [right, setRight] = useState(false);
  const [variant, setVariant] = useState(0);
  const rail = useRef();
  const scroll = useRef();
  const go = target => scroll.current?.(target);

  useEffect(() => {
    const lenis = new Lenis({
      lerp: .103,
      prevent: element => element.closest('.site-header, .cookie-panel, [data-lenis-prevent]'),
      virtualScroll: () => state.visible && !document.body.matches('.cookie-panel-open, .cf-gated'),
    });
    const advance = () => {
      // GSAP smooths long frames. Keep a chapter jump on wall time even
      // when a software renderer takes several frames to draw the model.
      if (!document.hidden) lenis.raf(performance.now());
    };
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(advance);
    let previous;
    let previousRight;
    let previousVariant;
    function paint() {
      const progress = state.progress;
      const next = chapterAt(progress);
      if (previous !== next) {
        if (document.activeElement?.closest('.film-scroll, .film-copy, .film-footer')) {
          rail.current.children[next]?.focus({ preventScroll: true });
        }
        previous = next;
        film.dataset.chapter = String(next + 1);
        setChapter(next);
      }
      const right = progress >= .25;
      if (next === 1 && previousRight !== right) {
        previousRight = right;
        setRight(right);
      }
      const variant = progress < .82 ? 0 : progress < .871 ? 1 : 2;
      if (next === 4 && previousVariant !== variant) {
        previousVariant = variant;
        setVariant(variant);
      }
      film.style.setProperty('--tone', (ramp(progress, .35, .45) - ramp(progress, .51, .62)).toFixed(3));
      film.style.setProperty('--intro', (1 - ramp(progress, .065, .15)).toFixed(3));
      film.style.setProperty('--lines', (ramp(progress, .586, .636) - ramp(progress, .731, .768)).toFixed(3));
      rail.current.style.setProperty('--position', progress);
    }
    const track = gsap.to(state, {
      progress: 1, ease: 'none', onUpdate: paint,
      scrollTrigger: { trigger: film, start: 'top top', end: 'bottom bottom', scrub: true },
    });
    const trigger = track.scrollTrigger;
    scroll.current = target => {
      lenis.scrollTo(trigger.start + target * (trigger.end - trigger.start), {
        duration: .55, easing: ratio => (1 - Math.cos(ratio * Math.PI)) / 2,
      });
    };
    const pointer = event => {
      if (event.pointerType !== 'mouse') return;
      state.pointerX = event.clientX / window.innerWidth * 2 - 1;
      state.pointerY = event.clientY / window.innerHeight * 2 - 1;
    };
    const reset = () => { state.pointerX = state.pointerY = 0; };
    const stopInertia = () => lenis.scrollTo(window.scrollY, { immediate: true });
    film.addEventListener('pointermove', pointer);
    film.addEventListener('pointerleave', reset);
    window.addEventListener('hashchange', stopInertia);
    paint();
    trigger.refresh();
    return () => {
      film.removeEventListener('pointermove', pointer);
      film.removeEventListener('pointerleave', reset);
      window.removeEventListener('hashchange', stopInertia);
      trigger.kill();
      track.kill();
      gsap.ticker.remove(advance);
      lenis.destroy();
    };
  }, [film, state]);

  return <>
    <Viewer film={film} state={state} report={report} fail={fail} />
    <nav className="film-rail" aria-label={'Bab demo ' + (film.dataset.model || 'AURA X1')} ref={rail}>
      {chapters.map((item, index) => <button type="button" key={item.title}
        style={{ '--index': index }}
        aria-current={chapter === index ? 'step' : undefined}
        onClick={() => go(item.target)}>
        {item.title}
      </button>)}
    </nav>
    <svg className="film-lines" aria-hidden="true">
      {labels.map((label, index) => <g key={label} ref={node => { state.labels[index] = node; }}>
        <path pathLength="1" /><circle r="3" /><text textAnchor={index < 2 ? 'start' : 'end'}>{label}</text>
      </g>)}
    </svg>
    <Copy studioModel={film.dataset.model} kembali={film.dataset.kembali} key={chapter} chapter={chapter} right={right} variant={variant} go={go} />
  </>;
}

export function mount(film, report, fail) {
  const root = createRoot(film.querySelector('.film-engine'));
  const state = { progress: 0, pointerX: 0, pointerY: 0, time: 0, labels: [], visible: true };
  root.render(<SceneBoundary fail={fail}>
    <Experience film={film} state={state} report={report} fail={fail} />
  </SceneBoundary>);
  return () => root.unmount();
}
