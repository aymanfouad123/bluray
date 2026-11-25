import * as T from 'three';

export type StudioOptions = {
  keyIntensity?: number;
  fillIntensity?: number;
  rimIntensity?: number;
  bounceIntensity?: number;
  sigma?: number;
  environmentIntensity?: number;
};

/**
 * High-contrast studio reflection environment: black negative space with
 * controlled rectangular softboxes so reflections sweep across glossy film.
 */
export function installCaseStudio(
  gl: T.WebGLRenderer,
  scene: T.Scene,
  options: StudioOptions = {},
) {
  const {
    keyIntensity = 7,
    fillIntensity = 4,
    rimIntensity = 4.5,
    bounceIntensity = 0.45,
    sigma = 0.05,
    environmentIntensity = 1.1,
  } = options;

  const studio = new T.Scene();
  studio.background = new T.Color(0x000000);

  const geometry = new T.PlaneGeometry(1, 1);
  const materials: T.Material[] = [];

  function softbox(
    position: [number, number, number],
    width: number,
    height: number,
    intensity: number,
  ) {
    // Solid HDR panel (no alpha) — PMREM captures these cleanly as reflection plates.
    const material = new T.MeshBasicMaterial({
      color: new T.Color('white').multiplyScalar(intensity),
      side: T.DoubleSide,
      toneMapped: false,
    });
    materials.push(material);
    const panel = new T.Mesh(geometry, material);
    panel.position.set(...position);
    panel.scale.set(width, height, 1);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  }

  // Large key above-left — dominant soft reflection across the cover.
  softbox([-3.4, 4.2, 5.4], 5.5, 6.5, keyIntensity);
  // Frontal catch softbox — visible even at yaw 0° (near-normal specular).
  softbox([-0.8, 2.8, 6.8], 3.6, 3.2, keyIntensity * 0.85);
  // Narrow vertical fill on the right — produces a strip that sweeps with yaw.
  softbox([4.8, 1.0, 3.6], 0.7, 6.8, fillIntensity);
  // Second thinner strip slightly forward for layered film highlights.
  softbox([-5.2, 2.2, 2.8], 0.45, 5.2, fillIntensity * 0.65);
  // Thin top rim strip for edge catch lights on the shell.
  softbox([0.2, 5.6, 2.4], 8.5, 0.5, rimIntensity);
  // Dim floor bounce so the underside isn't dead black.
  softbox([0, -4.2, 2.2], 9, 4.5, bounceIntensity);

  const pmrem = new T.PMREMGenerator(gl);
  const target = pmrem.fromScene(studio, sigma);
  const previous = scene.environment;
  const previousIntensity = scene.environmentIntensity;
  scene.environment = target.texture;
  scene.environmentIntensity = environmentIntensity;

  return {
    texture: target.texture,
    dispose() {
      scene.environment = previous;
      scene.environmentIntensity = previousIntensity;
      target.dispose();
      pmrem.dispose();
      geometry.dispose();
      materials.forEach(m => m.dispose());
    },
  };
}
