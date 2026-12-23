import type { Simulation } from './Simulation';
import {
  AmbientLight,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  Color,
  BufferGeometry,
  BufferAttribute,
  Mesh,
  MeshPhysicalMaterial,
  DoubleSide,
  Vector3,
} from 'three';
import { WebGPURenderer, PMREMGenerator } from 'three/webgpu';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Crystal3Gpu } from './Crystal3Gpu';
/** Camera distance at the start. Frames a crystal that fills about half of the 201-cell grid */
const START_DISTANCE = 200;

export class Crystal3View {
  readonly renderer: WebGPURenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(38, 1, 0.1, 1000);
  readonly controls: OrbitControls;
  private readonly material = new MeshPhysicalMaterial({
    color: 0x94dbf5,
    metalness: 0.04,
    roughness: 0.13,
    transparent: true,
    opacity: 0.86,
    transmission: 0.22,
    thickness: 1.8,
    ior: 1.31,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    side: DoubleSide,
    emissive: 0x154369,
    emissiveIntensity: 0.22,
  });
  private readonly mesh = new Mesh(new BufferGeometry(), this.material);
  private readonly worker = new Worker(new URL('./SurfaceWorker.ts', import.meta.url), {
    type: 'module',
  });
  private pending: Promise<void> | null = null;
  private lastUpdate = -1;
  private lastField: Crystal3Gpu | null = null;
  private disposed = false;
  private environment: ReturnType<PMREMGenerator['fromScene']> | null = null;
  private generator: PMREMGenerator | null = null;
  count = 19;
  minimum = [98, 98, 50];
  maximum = [102, 102, 50];
  constructor(
    readonly device: GPUDevice,
    readonly canvas: HTMLCanvasElement,
  ) {
    this.renderer = new WebGPURenderer({ canvas, device, antialias: true });
    this.scene.background = new Color(0x050b18);
    this.camera.position.set(140, 110, 170);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.45;
    this.scene.add(this.mesh, new AmbientLight(0x759bc9, 2));
    for (const [color, intensity, position] of [
      [0xe6f6ff, 4, [-1, 2, 1]],
      [0x3fa6ff, 3, [1, 0.3, -1]],
      [0xffffff, 2, [0, -1, -1]],
    ] as const) {
      const light = new DirectionalLight(color, intensity);
      light.position.set(position[0], position[1], position[2]);
      this.scene.add(light);
    }
  }
  async init() {
    await this.renderer.init();
    this.generator = new PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.environment = this.generator.fromScene(room, 0.04);
    room.dispose();
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.8;
  }
  async update(field: Crystal3Gpu, force = false): Promise<void> {
    if (this.pending) {
      await this.pending;
      if (force) {
        return this.update(field, true);
      }
      return;
    }
    if (
      field === this.lastField &&
      (field.steps === this.lastUpdate || (!force && field.steps - this.lastUpdate < 120))
    ) {
      return;
    }
    this.lastField = field;
    this.lastUpdate = field.steps;
    this.pending = (async () => {
      const data = await field.read();
      if (this.disposed) {
        return;
      }
      await new Promise<void>((resolve, reject) => {
        this.worker.onerror = (event) => reject(new Error(event.message));
        this.worker.onmessage = (event) => {
          if (this.disposed) {
            resolve();
            return;
          }
          const { positions, normals, count, minimum, maximum } = event.data;
          this.count = count;
          this.minimum = minimum;
          this.maximum = maximum;
          const geometry = new BufferGeometry();
          geometry.setAttribute('position', new BufferAttribute(positions, 3));
          geometry.setAttribute('normal', new BufferAttribute(normals, 3));
          geometry.computeBoundingSphere();
          this.mesh.geometry.dispose();
          this.mesh.geometry = geometry;
          const radius = geometry.boundingSphere?.radius ?? 10;
          this.camera.near = 0.1;
          this.camera.far = 1000;
          this.camera.updateProjectionMatrix();
          // Keep the camera far enough for a grown crystal, so a small crystal looks small and is seen growing.
          // Only move back when the crystal outgrows the view; never zoom in on a tiny early crystal
          if (force) {
            this.camera.position.normalize().multiplyScalar(START_DISTANCE);
          }
          if (this.camera.position.length() < radius * 2.6) {
            this.camera.position.normalize().multiplyScalar(radius * 2.6);
          }
          resolve();
        };
        this.worker.postMessage({ data, size: field.size, depth: field.depth }, [data.buffer]);
      });
    })().finally(() => {
      this.pending = null;
    });
    return this.pending;
  }
  draw(simulation: Simulation) {
    this.renderer.setSize(this.canvas.width, this.canvas.height, false);
    this.camera.aspect = this.canvas.width / this.canvas.height;
    this.camera.updateProjectionMatrix();
    this.controls.update(1 / 60);
    this.mesh.rotation.y = 0;
    void simulation;
    this.renderer.render(this.scene, this.camera);
  }
  setAngle(side = false) {
    const length = this.camera.position.length();
    this.camera.position
      .copy(side ? new Vector3(1, 0.015, 1) : new Vector3(1, 0.8, 1))
      .normalize()
      .multiplyScalar(length);
    this.controls.update();
  }
  dispose() {
    this.disposed = true;
    this.worker.terminate();
    this.controls.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.environment?.dispose();
    this.generator?.dispose();
    this.renderer.dispose();
  }
}
