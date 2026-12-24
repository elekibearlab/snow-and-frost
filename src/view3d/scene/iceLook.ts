import {
  BackSide,
  BoxGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalNodeMaterial,
  PlaneGeometry,
  RenderPipeline,
  Scene,
  type Camera,
  type WebGPURenderer,
} from 'three/webgpu';
import {
  color,
  float,
  hash,
  mix,
  normalView,
  pass,
  positionViewDirection,
  screenCoordinate,
  screenUV,
  smoothstep,
  vec2,
} from 'three/tsl';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';

/**
 * Clear ice: mostly transmissive, with a thin-film sheen and a bright cyan rim where the
 * surface turns away from the camera. Thin edges glow, thick middles stay deep.
 */
export function createIceMaterial() {
  const material = new MeshPhysicalNodeMaterial({
    color: 0xcfeeff,
    roughness: 0.06,
    metalness: 0,
    transmission: 0.72,
    thickness: 2.2,
    ior: 1.31,
    dispersion: 4,
    attenuationColor: new Color(0x3a8fd8),
    attenuationDistance: 6,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    iridescence: 0.55,
    iridescenceIOR: 1.3,
    iridescenceThicknessRange: [180, 620],
    specularIntensity: 1,
    side: DoubleSide,
  });
  const facing = normalView.dot(positionViewDirection).abs();
  const rim = facing.oneMinus().pow(2.4);
  material.emissiveNode = color(0x5fc8ff).mul(rim.mul(0.6).add(0.015));
  return material;
}

/**
 * A dark studio with a few bright panels, prefiltered into the environment map.
 * The panels give the ice crisp, colored highlights instead of the flat gray of a room.
 */
export function createStudio() {
  const studio = new Scene();
  const room = new Mesh(
    new BoxGeometry(20, 20, 20),
    new MeshBasicMaterial({ color: 0x02060f, side: BackSide }),
  );
  studio.add(room);
  const panels: [number, number, [number, number, number], [number, number, number]][] = [
    // color, brightness, position, size (width, height, rotation)
    [0xffffff, 5, [0, 9, 0], [12, 4, 0]],
    [0x9fdcff, 3.5, [-9, 3, 3], [3, 10, 0]],
    [0x7b6bff, 3, [9, 1, -4], [3, 8, 0]],
    [0x4ff0ff, 1.2, [2, -2, 9], [6, 1.5, 0]],
  ];
  for (const [tint, brightness, position, [width, height]] of panels) {
    const panel = new Mesh(
      new PlaneGeometry(width, height),
      new MeshBasicMaterial({
        color: new Color(tint).multiplyScalar(brightness),
        side: DoubleSide,
      }),
    );
    panel.position.set(...position);
    panel.lookAt(0, 0, 0);
    studio.add(panel);
  }
  return studio;
}

/** Deep navy that brightens behind the crystal, with faint specks of drifting snow */
export function createBackdrop() {
  const toCenter = screenUV.sub(vec2(0.5, 0.46)).mul(vec2(1.5, 1)).length();
  const glow = smoothstep(0.75, 0, toCenter);
  const sky = mix(color(0x01030a), color(0x0f2c58), glow.pow(1.6));
  const speck = hash(screenCoordinate.xy.floor().dot(vec2(1, 4093)));
  const sparkle = float(speck).greaterThan(0.9985).select(float(0.35), float(0));
  return sky.add(sparkle.mul(glow.add(0.15)));
}

/** Renders the scene with a soft bloom so the rim and highlights glow */
export function createGlowPipeline(renderer: WebGPURenderer, scene: Scene, camera: Camera) {
  const scenePass = pass(scene, camera);
  const color = scenePass.getTextureNode('output');
  const pipeline = new RenderPipeline(renderer);
  pipeline.outputNode = color.add(bloom(color, 0.42, 0.35, 0.72));
  return pipeline;
}
