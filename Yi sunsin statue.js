
/**
 * Admiral Yi Sun-sin Statue
 * Procedural Three.js 3D model
 *
 * Usage:
 * import * as THREE from 'three';
 * import { createYiSunSinStatue } from './yi_sun_sin_statue_threejs.js';
 *
 * const statue = createYiSunSinStatue(THREE);
 * scene.add(statue);
 */

export function createYiSunSinStatue(THREE, options = {}) {
    const {
      includePedestal = true,
      scale = 1,
      metalColor = 0x514b43,
      stoneColor = 0xb9b8b2
    } = options;
  
    const root = new THREE.Group();
    root.name = "Yi Sun-sin Statue";
    root.scale.setScalar(scale);
  
    const bronze = new THREE.MeshStandardMaterial({
      color: metalColor,
      metalness: 0.72,
      roughness: 0.48
    });
  
    const bronzeDark = new THREE.MeshStandardMaterial({
      color: 0x302d2a,
      metalness: 0.65,
      roughness: 0.58
    });
  
    const bronzeLight = new THREE.MeshStandardMaterial({
      color: 0x6b6257,
      metalness: 0.7,
      roughness: 0.5
    });
  
    const stone = new THREE.MeshStandardMaterial({
      color: stoneColor,
      roughness: 0.88
    });
  
    const black = new THREE.MeshStandardMaterial({
      color: 0x171615,
      roughness: 0.85
    });
  
    function mesh(geometry, material, name, parent = root) {
      const m = new THREE.Mesh(geometry, material);
      m.name = name;
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }
  
    function sphere(name, pos, size, material = bronze) {
      const m = mesh(
        new THREE.SphereGeometry(1, 24, 16),
        material,
        name
      );
  
      m.position.set(...pos);
      m.scale.set(...size);
      return m;
    }
  
    function cylinderBetween(
      name, a, b, r1, r2,
      material = bronze, radial = 16
    ) {
      const start = new THREE.Vector3(...a);
      const end = new THREE.Vector3(...b);
  
      const d = new THREE.Vector3().subVectors(end, start);
  
      const m = mesh(
        new THREE.CylinderGeometry(r2, r1, d.length(), radial),
        material,
        name
      );
  
      m.position.copy(start).add(end).multiplyScalar(0.5);
  
      m.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        d.normalize()
      );
  
      return m;
    }
  
    function box(name, pos, size, material) {
      const m = mesh(
        new THREE.BoxGeometry(...size),
        material,
        name
      );
  
      m.position.set(...pos);
      return m;
    }
  
    function lathe(name, profile, material) {
      const points = profile.map(
        ([r, y]) => new THREE.Vector2(r, y)
      );
  
      return mesh(
        new THREE.LatheGeometry(points, 40),
        material,
        name
      );
    }
  
    // --------------------------------
    // PEDESTAL
    // --------------------------------
  
    if (includePedestal) {
      box(
        "Pedestal lower block",
        [0, 0.18, 0],
        [2.55, 0.36, 2.0],
        stone
      );
  
      box(
        "Pedestal shaft",
        [0, 1.45, 0],
        [1.58, 2.25, 1.35],
        stone
      );
  
      box(
        "Pedestal top cap",
        [0, 2.66, 0],
        [1.82, 0.18, 1.55],
        stone
      );
    }
  
    const y0 = includePedestal ? 2.76 : 0.10;
    const s = y => y0 + y;
  
    // --------------------------------
    // ROBE
    // --------------------------------
  
    const robe = lathe(
      "Long flared robe",
      [
        [0.37, 0.0],
        [0.40, 0.12],
        [0.34, 0.42],
        [0.29, 0.82],
        [0.27, 1.20],
        [0.31, 1.48],
        [0.33, 1.58]
      ],
      bronze
    );
  
    robe.position.y = s(0);
  
    // Robe folds
    for (let i = 0; i < 9; i++) {
      const a = -Math.PI * 0.82 + i * (Math.PI * 1.64 / 8);
  
      const x = Math.sin(a) * 0.335;
      const z = Math.cos(a) * 0.335;
  
      cylinderBetween(
        `Robe fold ${i}`,
        [x * 0.84, s(0.12), z * 0.84],
        [x * 0.64, s(1.48), z * 0.64],
        0.012,
        0.008,
        bronzeLight,
        8
      );
    }
  
    // Boots
    for (const x of [-0.18, 0.18]) {
      sphere(
        "Boot",
        [x, s(0.04), 0.11],
        [0.18, 0.09, 0.27],
        bronzeDark
      );
    }
  
    // --------------------------------
    // BODY AND ARMOR
    // --------------------------------
  
    sphere(
      "Armored torso",
      [0, s(1.88), 0],
      [0.48, 0.58, 0.31]
    );
  
    const cuirass = mesh(
      new THREE.CylinderGeometry(0.39, 0.45, 0.65, 12),
      bronzeLight,
      "Chest armor"
    );
  
    cuirass.position.set(0, s(1.91), 0);
    cuirass.scale.z = 0.72;
  
    const belt = mesh(
      new THREE.CylinderGeometry(0.43, 0.43, 0.14, 24),
      bronzeDark,
      "Armor waist belt"
    );
  
    belt.position.y = s(1.55);
    belt.scale.z = 0.78;
  
    box(
      "Belt front plate",
      [0, s(1.55), 0.315],
      [0.48, 0.17, 0.055],
      bronzeLight
    );
  
    // Belt details
    for (let i = 0; i < 7; i++) {
      const x = (i - 3) * 0.105;
  
      box(
        `Belt engraving ${i}`,
        [x, s(1.55), 0.348],
        [0.025, 0.085, 0.012],
        bronzeDark
      );
    }
  
    // Shoulder armor
    sphere(
      "Left shoulder guard",
      [-0.43, s(2.23), 0],
      [0.30, 0.18, 0.34],
      bronzeLight
    );
  
    sphere(
      "Right shoulder guard",
      [0.43, s(2.23), 0],
      [0.30, 0.18, 0.34],
      bronzeLight
    );
  
    // Armor scales
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 7; col++) {
        const x = (col - 3) * 0.105;
        const y = s(1.36 - row * 0.105);
        const z = 0.285 - Math.abs(x) * 0.16;
  
        sphere(
          `Armor scale ${row}-${col}`,
          [x, y, z],
          [0.073, 0.085, 0.035],
          row % 2 ? bronze : bronzeLight
        );
      }
    }
  
    // --------------------------------
    // HEAD AND FACE
    // --------------------------------
  
    cylinderBetween(
      "Neck",
      [0, s(2.27), 0],
      [0, s(2.53), 0],
      0.15,
      0.14,
      bronze
    );
  
    sphere(
      "Head",
      [0, s(2.77), 0.015],
      [0.235, 0.32, 0.22],
      bronzeLight
    );
  
    sphere(
      "Left ear",
      [-0.235, s(2.78), 0],
      [0.055, 0.09, 0.06]
    );
  
    sphere(
      "Right ear",
      [0.235, s(2.78), 0],
      [0.055, 0.09, 0.06]
    );
  
    // Eyebrows and eyes
    for (const x of [-0.105, 0.105]) {
      sphere(
        "Brow",
        [x, s(2.88), 0.195],
        [0.095, 0.035, 0.035],
        bronzeDark
      );
  
      sphere(
        "Eye",
        [x, s(2.835), 0.205],
        [0.033, 0.018, 0.018],
        black
      );
    }
  
    sphere(
      "Nose bridge",
      [0, s(2.79), 0.225],
      [0.045, 0.10, 0.05]
    );
  
    sphere(
      "Nose tip",
      [0, s(2.735), 0.255],
      [0.06, 0.045, 0.045],
      bronzeLight
    );
  
    // Moustache
    sphere(
      "Moustache left",
      [-0.075, s(2.70), 0.205],
      [0.10, 0.035, 0.045],
      bronzeDark
    );
  
    sphere(
      "Moustache right",
      [0.075, s(2.70), 0.205],
      [0.10, 0.035, 0.045],
      bronzeDark
    );
  
    // Beard
    const beard = mesh(
      new THREE.ConeGeometry(0.13, 0.43, 12),
      bronzeDark,
      "Long pointed beard"
    );
  
    beard.position.set(0, s(2.49), 0.09);
    beard.rotation.x = -0.10;
  
    // --------------------------------
    // HELMET
    // --------------------------------
  
    const helmet = mesh(
      new THREE.SphereGeometry(
        0.265, 24, 16,
        0, Math.PI * 2,
        0, Math.PI * 0.58
      ),
      bronzeDark,
      "Traditional military helmet"
    );
  
    helmet.position.set(0, s(3.04), 0);
  
    const rim = mesh(
      new THREE.CylinderGeometry(0.285, 0.30, 0.075, 24),
      bronzeLight,
      "Helmet rim"
    );
  
    rim.position.y = s(2.99);
  
    cylinderBetween(
      "Helmet crest",
      [0, s(3.25), 0],
      [0, s(3.43), 0],
      0.035,
      0.012,
      bronzeLight,
      10
    );
  
    sphere(
      "Helmet finial",
      [0, s(3.45), 0],
      [0.045, 0.055, 0.045],
      bronzeLight
    );
  
    // --------------------------------
    // LEFT ARM
    // --------------------------------
  
    cylinderBetween(
      "Left upper arm",
      [-0.42, s(2.20), 0],
      [-0.66, s(1.94), 0.02],
      0.15,
      0.12
    );
  
    sphere(
      "Left elbow",
      [-0.66, s(1.94), 0.02],
      [0.13, 0.13, 0.13]
    );
  
    cylinderBetween(
      "Left forearm",
      [-0.66, s(1.94), 0.02],
      [-0.77, s(1.70), 0.08],
      0.11,
      0.085,
      bronzeLight
    );
  
    sphere(
      "Left hand gripping sword",
      [-0.78, s(1.67), 0.10],
      [0.12, 0.14, 0.10]
    );
  
    // --------------------------------
    // RIGHT ARM
    // --------------------------------
  
    cylinderBetween(
      "Right upper arm",
      [0.42, s(2.20), 0],
      [0.65, s(1.99), 0],
      0.15,
      0.12
    );
  
    sphere(
      "Right elbow",
      [0.65, s(1.99), 0],
      [0.13, 0.13, 0.13]
    );
  
    cylinderBetween(
      "Right forearm",
      [0.65, s(1.99), 0],
      [0.57, s(1.72), 0.15],
      0.11,
      0.085,
      bronzeLight
    );
  
    sphere(
      "Right hand on hip",
      [0.51, s(1.66), 0.22],
      [0.14, 0.10, 0.12]
    );
  
    // --------------------------------
    // SWORD
    // --------------------------------
  
    cylinderBetween(
      "Sword scabbard",
      [-0.84, s(0.38), 0.12],
      [-0.84, s(2.45), 0.12],
      0.045,
      0.035,
      bronzeDark,
      12
    );
  
    cylinderBetween(
      "Sword grip",
      [-0.84, s(2.40), 0.12],
      [-0.84, s(2.73), 0.12],
      0.052,
      0.045,
      bronzeLight,
      12
    );
  
    cylinderBetween(
      "Sword pommel",
      [-0.84, s(2.72), 0.12],
      [-0.84, s(2.80), 0.12],
      0.065,
      0.055,
      bronzeDark,
      12
    );
  
    cylinderBetween(
      "Sword crossguard",
      [-0.96, s(2.42), 0.12],
      [-0.72, s(2.42), 0.12],
      0.025,
      0.025,
      bronzeLight,
      10
    );
  
    // --------------------------------
    // PEDESTAL PLAQUE
    // --------------------------------
  
    if (includePedestal) {
      box(
        "Pedestal front plaque",
        [0, 1.45, 0.681],
        [0.72, 0.30, 0.025],
        bronzeDark
      );
  
      box(
        "Plaque inset",
        [0, 1.45, 0.699],
        [0.64, 0.22, 0.012],
        stone
      );
    }
  
    root.userData.description =
      "Stylized bronze statue of Admiral Yi Sun-sin.";
  
    return root;
  }
  