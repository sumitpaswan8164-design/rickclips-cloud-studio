// Procedural three.js town scene template (Y-up). Returns {scene, camera,
// update(t, frame), dispose()}. Deterministic for a given seed.

import {mulberry32} from '../../canvas2d/illustrations/character_card.js';
import {cameraPose} from '../components/camera_rig.js';
import {setupLighting} from '../components/lighting.js';

export const SCENE_PALETTES = {
  day: {
    sky: 0x8fc7ee, ground: 0xb59455, groundShade: 0x987844, road: 0x8a7a68,
    wall: [0xc98f5c, 0xa8b39a, 0xd0b082, 0xb27b62], roof: [0x7c4436, 0x5a4a52, 0x6e3a2e],
    leaf: [0x3f7a3a, 0x2f6a3c, 0x4a8a42], trunk: 0x5a3f28, fence: 0x8a6a44,
    hills: [0x5f8168, 0x47654e], cloud: 0xffffff, window: 0xbfe4ef,
  },
  dusk: {
    sky: 0xf2a45c, ground: 0x7a5a3c, groundShade: 0x5e442d, road: 0x5a4a42,
    wall: [0xa8643c, 0x8a6e5a, 0xb5824a, 0x7e5a4e], roof: [0x4a2a2a, 0x3a2f3f, 0x4a2a34],
    leaf: [0x4a5a3a, 0x3a4a3c, 0x5a5a3a], trunk: 0x3f2c1c, fence: 0x6a4f34,
    hills: [0x46394f, 0x332a3b], cloud: 0xffd2b0, window: 0xffd27a,
  },
  night: {
    sky: 0x243a63, ground: 0x3a382f, groundShade: 0x26241e, road: 0x3a3a40,
    wall: [0x4a4a58, 0x3c4a4a, 0x52464a, 0x403c50], roof: [0x1c1c24, 0x22202c],
    leaf: [0x1e3a30, 0x183028, 0x264236], trunk: 0x2a1e14, fence: 0x3a2e20,
    hills: [0x1d2a3a, 0x16202e], cloud: 0x7c8aa8, window: 0xffd27a,
  },
};

export function createTownScene(THREE, opts = {}) {
  const paletteName = opts.palette || 'day';
  const pal = SCENE_PALETTES[paletteName] || SCENE_PALETTES.day;
  const seed = opts.seed ?? 7;
  const rng = mulberry32(seed);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(pal.sky);
  scene.fog = new THREE.Fog(pal.sky, 70, 230);

  const width = opts.width || 1920;
  const height = opts.height || 1080;
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 600);

  const mat = (color, rough = 0.92) => new THREE.MeshStandardMaterial({color, roughness: rough, metalness: 0});

  // ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), mat(pal.ground, 1));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -40);
  ground.receiveShadow = true;
  scene.add(ground);

  // road
  const road = new THREE.Mesh(new THREE.PlaneGeometry(7, 170), mat(pal.road, 1));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, -25);
  road.receiveShadow = true;
  scene.add(road);

  // buildings
  const roofGeo = rng() > 0.5
    ? () => new THREE.ConeGeometry(1, 1, 4)
    : () => new THREE.BoxGeometry(1, 1, 1);
  const buildingSlots = [
    [-14, -16, 7, 8, 5.5], [13, -22, 6, 7, 4.5], [-19, -34, 8, 9, 6.5],
    [18, -40, 7, 8, 5], [-9, -46, 6, 7, 4], [10, -55, 8, 9, 6],
  ];
  for (const [x, z, w, d, h] of buildingSlots) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
      mat(pal.wall[Math.floor(rng() * pal.wall.length)]));
    wall.position.set(x, h / 2, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);

    const rmat = mat(pal.roof[Math.floor(rng() * pal.roof.length)]);
    if (rng() > 0.45) {
      const roof = new THREE.Mesh(roofGeo(), rmat);
      roof.scale.set(w * 0.82, 2.2, d * 0.82);
      roof.position.set(x, h + 1.1, z);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      scene.add(roof);
    } else {
      const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.5, d + 0.5), rmat);
      roof.position.set(x, h + 0.25, z);
      roof.castShadow = true;
      scene.add(roof);
    }

    // door + windows
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.3, 0.1), mat(0x3a2a20));
    door.position.set(x, 1.15, z + d / 2 + 0.06);
    scene.add(door);
    for (const wx of [-w / 3, w / 3]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.08), mat(pal.window, 0.2));
      win.position.set(x + wx, h * 0.62, z + d / 2 + 0.06);
      scene.add(win);
    }
  }

  // trees
  const treeSpots = [[9, -7, 7.5, 2.0], [-10, -2, 6.5, 1.7], [-22, -10, 8, 2.3],
    [22, -14, 7, 2.0], [4, -28, 6, 1.6], [-28, -28, 8.5, 2.4], [26, -34, 7.5, 2.1]];
  for (const [x, z, h, r] of treeSpots) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.16, r * 0.2, h * 0.6, 8),
      mat(pal.trunk, 1));
    trunk.position.set(x, h * 0.3, z);
    trunk.castShadow = true;
    scene.add(trunk);
    const leafMat = mat(pal.leaf[Math.floor(rng() * pal.leaf.length)], 1);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
    crown.position.set(x, h * 0.74, z);
    crown.scale.set(1, 1.15, 1);
    crown.castShadow = true;
    scene.add(crown);
    const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.7, 1), leafMat);
    crown2.position.set(x + r * 0.4, h * 0.62, z + r * 0.2);
    crown2.castShadow = true;
    scene.add(crown2);
  }

  // fence along the front
  const fenceMat = mat(pal.fence, 1);
  for (let i = 0; i < 20; i++) {
    const x = -22 + i * 2.3;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.4, 0.16), fenceMat);
    post.position.set(x, 0.7, 7);
    post.castShadow = true;
    scene.add(post);
  }
  for (const y of [1.05, 0.55]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(44, 0.12, 0.08), fenceMat);
    rail.position.set(0.85, y, 7);
    rail.castShadow = true;
    scene.add(rail);
  }

  // distant hills
  const hillColors = [pal.hills[0], pal.hills[1]];
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const d = 130;
    const rad = 45 + rng() * 25;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(rad, 24, 14),
      mat(hillColors[i % 2], 1));
    hill.position.set(Math.cos(ang) * d, -rad * 0.62, Math.sin(ang) * d - 60);
    hill.scale.set(1.2, 0.55, 1);
    scene.add(hill);
  }

  // clouds
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshStandardMaterial({color: pal.cloud, roughness: 1, metalness: 0,
    emissive: pal.cloud, emissiveIntensity: paletteName === 'night' ? 0.08 : 0.25});
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    for (let j = 0; j < 4; j++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(4 + rng() * 4, 12, 8), cloudMat);
      puff.position.set((j - 1.5) * 6, (rng() - 0.5) * 2, (rng() - 0.5) * 3);
      puff.scale.set(1.5, 0.55, 1);
      g.add(puff);
    }
    g.position.set((rng() - 0.5) * 240, 34 + rng() * 18, -40 - rng() * 130);
    clouds.add(g);
  }
  scene.add(clouds);

  setupLighting(THREE, scene, paletteName);

  const moveDuration = opts.moveDuration ?? 4;
  const mode = opts.camera || 'push';

  function update(t = 0, frame = 0) {
    clouds.rotation.y = t * 0.006;
    const pose = cameraPose(mode, t, {duration: moveDuration});
    camera.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
    camera.lookAt(pose.look[0], pose.look[1], pose.look[2]);
  }

  function dispose() {
    scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }

  update(0, 0);
  return {scene, camera, update, dispose};
}
