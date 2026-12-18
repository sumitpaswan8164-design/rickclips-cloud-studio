// One key light + soft fill. Crisp single-direction shadows.

export const LIGHTING_PALETTES = {
  day: {sun: 0xfff1d6, sunIntensity: 3.2, hemiSky: 0xbfe3ff, hemiGround: 0x7a6a45,
        hemiIntensity: 1.0, fill: 0xaecbff, fillIntensity: 0.45, fog: 0xcfe7f2},
  dusk: {sun: 0xffb070, sunIntensity: 2.6, hemiSky: 0xffc8a0, hemiGround: 0x4a3324,
         hemiIntensity: 0.85, fill: 0x8794d8, fillIntensity: 0.5, fog: 0xf2a45c},
  night: {sun: 0xcfdcff, sunIntensity: 1.2, hemiSky: 0x33456b, hemiGround: 0x14161c,
          hemiIntensity: 0.7, fill: 0x5a6a9c, fillIntensity: 0.35, fog: 0x243a63},
};

export function setupLighting(THREE, scene, paletteName = 'day') {
  const pal = LIGHTING_PALETTES[paletteName] || LIGHTING_PALETTES.day;

  const hemi = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(pal.sun, pal.sunIntensity);
  sun.position.set(-40, 55, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const cam = sun.shadow.camera;
  cam.left = -70; cam.right = 70; cam.top = 70; cam.bottom = -70;
  cam.near = 1; cam.far = 220;
  sun.shadow.bias = -0.0004;
  scene.add(sun);
  scene.add(sun.target);
  sun.target.position.set(0, 0, -15);

  const fill = new THREE.DirectionalLight(pal.fill, pal.fillIntensity);
  fill.position.set(35, 25, 30);
  scene.add(fill);

  return {sun, fill, hemi};
}
