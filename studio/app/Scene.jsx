import React, { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei/core/ContactShadows.js';
import { BufferAttribute, BufferGeometry, MathUtils, Vector3 } from 'three';
import { studioEnvironment } from './materials.js';
import { buildHeadphones } from './headphones.js';
import { pose, ramp, spring } from './timeline.js';

function dust() {
  const vertices = [];
  for (let count = 1; count <= 112; count++) {
    const angle = count * 2.4;
    const radius = 2.9 + 6 * Math.abs(Math.sin(count * 4.213));
    vertices.push(radius * Math.cos(angle), radius * Math.sin(angle), -3 + (count % 10) / 2);
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
}

function mechanics(progress) {
  const initial = pose(progress);
  return {
    yaw: spring(initial.yaw, 17, .81),
    pitch: spring(initial.pitch, 14, .76),
    roll: spring(initial.roll, 14, .71),
    lens: spring(initial.zoom, 11, .82),
    orbit: spring(initial.pan, 10, .84),
    macro: spring(initial.macro, 11, .82),
    open: spring(initial.open, 15, .69),
    rise: spring(progress < .05 ? 1 : 0, 6.8, .73),
  };
}

const point = new Vector3();

function projectLabels(anchors, labels, camera, width, height) {
  const mobile = height >= width;
  for (const [index, anchor] of anchors.entries()) {
    const label = labels[index];
    if (!label) continue;
    anchor.getWorldPosition(point).project(camera);
    const horizontal = (1 + point.x) * width * .5;
    const vertical = (1 - point.y) * height * .5;
    const left = index < 2;
    const top = index % 2 === 0;
    const targetX = width * (mobile ? left ? .08 : .83 : left ? .15 : .82);
    const targetY = height * (mobile ? top ? .28 : .696 : top ? .335 : .72);
    const elbow = mobile ? targetX : horizontal + (targetX - horizontal) * .45;
    const [line, dot, caption] = label.children;
    line.setAttribute('d', 'M' + horizontal + ',' + vertical + ' L' + elbow + ',' + targetY + ' H' + targetX);
    dot.setAttribute('cx', horizontal);
    dot.setAttribute('cy', vertical);
    caption.setAttribute('x', targetX);
    caption.setAttribute('y', targetY + (mobile && !top ? 21 : -12));
  }
}

export function Scene({ state, ready, fail }) {
  const { gl, scene } = useThree();
  const model = useMemo(buildHeadphones, []);
  const environment = useMemo(studioEnvironment, []);
  const particles = useMemo(dust, []);
  const motion = useMemo(() => mechanics(state.progress), [state]);
  const specks = useRef();
  const floor = useRef();
  const first = useRef(true);
  const slowFrames = useRef(0);

  useLayoutEffect(() => {
    scene.environment = environment;
    scene.environmentIntensity = .81;
    gl.toneMappingExposure = 1.12;
    const canvas = gl.domElement;
    canvas.addEventListener('webglcontextlost', fail);
    return () => {
      canvas.removeEventListener('webglcontextlost', fail);
      scene.environment = null;
    };
  }, [environment, fail, gl, scene]);

  useEffect(() => () => {
    particles.dispose();
    environment.dispose();
    model.dispose();
  }, [environment, model, particles]);

  useFrame(({ camera, size, viewport, setDpr }, elapsed) => {
    // Spare the first shader compilation and occasional stalls. On sustained
    // slow frames reduce only the 3D buffer, keeping text and controls sharp.
    if (viewport.dpr > .75 && state.visible) {
      slowFrames.current = elapsed > .08 ? slowFrames.current + 1 : 0;
      if (slowFrames.current >= 6) {
        slowFrames.current = 0;
        setDpr(Math.max(.75, viewport.dpr * .75));
      }
    }
    const delta = Math.min(elapsed, .15);
    state.time += delta;
    const { width, height } = size;
    const aspect = width / height;
    const narrow = aspect <= 1;
    const short = !narrow && height <= 650;
    const progress = state.progress;
    const target = pose(progress);
    const spread = motion.open(target.open, delta);
    const lens = motion.lens(target.zoom, delta);
    const macro = motion.macro(target.macro, delta);
    const rise = motion.rise(0, delta);
    const orbit = motion.orbit(target.pan, delta);
    const elevation = Math.sin(state.time * 1.25) * .047;
    const feature = ramp(progress, .08, .18);
    const finale = ramp(progress, .86, .94);
    const tight = height < 701;
    const smallScale = Math.min(tight ? .41 : .47, aspect * .86) * (1 - .08 * feature - .12 * spread - (tight ? .23 : .06) * finale);
    const fraction = narrow ? smallScale : Math.min(short ? .56 : .645, aspect * .48) * (1 - .052 * spread);
    const distance = 4.4 / (2 * Math.tan(MathUtils.degToRad(camera.fov * .5)) * fraction * lens);
    const { product } = model;
    product.rotation.set(
      motion.pitch(target.pitch + state.pointerY * .105, delta),
      motion.yaw(target.yaw + state.pointerX * .19 + Math.sin(state.time * .62) * .043, delta),
      motion.roll(target.roll + rise * .24, delta),
      'ZXY',
    );
    product.position.set(0, elevation - .54 * rise, 0);
    model.update(spread, target.finish);
    const focusX = narrow ? .65 * macro + .24 * spread : -.37 * macro - orbit * 1.6;
    const frameOffset = narrow ? (tight ? .058 : .022) - .076 * feature - (tight ? .055 : .022) * finale : short ? .038 : 0;
    const focusY = -(.99 * macro) + .03 + frameOffset * 4.4 / (fraction * lens);
    camera.position.set(focusX + distance * Math.sin(orbit), focusY + distance * (.065 + .052 * macro),
      distance * Math.cos(orbit) + 1.2 * macro + .85 * rise);
    camera.lookAt(focusX, focusY, 1.2 * macro);
    camera.updateMatrixWorld();
    specks.current.rotation.z = state.time * .011 + progress * .55;
    floor.current.visible = macro < .92;
    floor.current.children[0].material.opacity = .64 * (1 - ramp(macro, .24, .89)) * (1 - spread * .72);
    if (spread > .18) projectLabels(model.anchors, state.labels, camera, width, height);
    if (first.current) {
      first.current = false;
      requestAnimationFrame(ready);
    }
  }, -1);

  return <>
    <directionalLight position={[-4, 7, 4]} color="#fff6e9" intensity={2.05} />
    <directionalLight position={[4, 3, -4]} color="#fff9f2" intensity={3.1} />
    <directionalLight position={[-5, 1, -3]} color="#ffdfb5" intensity={2.45} />
    <primitive object={model.product} />
    <points ref={specks} geometry={particles}>
      <pointsMaterial size={.013} color="#e3c89e" transparent opacity={.42} depthWrite={false} />
    </points>
    <ContactShadows ref={floor} position={[0, -2.71, 0]} frames={1} resolution={256}
      scale={8} far={4} blur={3.9} opacity={.64} />
  </>;
}
