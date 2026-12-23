import {
  AmbientLight,
  DirectionalLight,
  PerspectiveCamera,
  Scene,
  Color,
  BufferGeometry,
  BufferAttribute,
  Mesh,
  DoubleSide,
  Vector3,
  PMREMGenerator,
  WebGPURenderer,
  MeshPhysicalNodeMaterial,
} from 'three/webgpu';
import { color, normalView, positionViewDirection } from 'three/tsl';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Crystal3Gpu } from './crystal3Gpu';
import { SurfaceReadback } from './surfaceReadback';
import type { Surface } from './surfaceWorker';

export class Crystal3View {
  readonly renderer: WebGPURenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(38, 1, 0.1, 1000);
  readonly controls: OrbitControls;
  private readonly material = new MeshPhysicalNodeMaterial({
    color: 0x9bdcf2,
    roughness: 0.24,
    transmission: 0.46,
    thickness: 1.6,
    ior: 1.31,
    clearcoat: 0.65,
    clearcoatRoughness: 0.15,
    side: DoubleSide,
  });
  private readonly mesh = new Mesh(new BufferGeometry(), this.material);
  private readonly worker = new Worker(new URL('./surfaceWorker.ts', import.meta.url), {
    type: 'module',
  });
  private readonly readback: SurfaceReadback;
  private pending?: Promise<void>;
  private lastUpdate = -1;
  private field?: Crystal3Gpu;
  private disposed = false;
  private settleWorker?: () => void;
  private environment?: ReturnType<PMREMGenerator['fromScene']>;
  private generator?: PMREMGenerator;
  private viewport = { width: 0, height: 0 };
  private followGrowth = true;
  private distance = 200;
  count = 19;
  minimum = [98, 98, 50];
  maximum = [102, 102, 50];

  constructor(
    readonly device: GPUDevice,
    readonly canvas: HTMLCanvasElement,
    size: number,
    depth: number,
  ) {
    this.readback = new SurfaceReadback(device, size, depth);
    this.renderer = new WebGPURenderer({ canvas, device, antialias: true });
    this.scene.background = new Color(0x050b18);
    this.camera.position.set(1, 1.05, 1.25).setLength(this.distance);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.45;
    this.controls.addEventListener('start', () => {
      this.followGrowth = false;
    });
    this.material.emissiveNode = color(0x568bb3).mul(
      normalView.dot(positionViewDirection).abs().oneMinus().pow(3).mul(0.48).add(0.035),
    );
    this.scene.add(this.mesh, new AmbientLight(0x759bc9, 1.1));
    for (const [tint, intensity, position] of [
      [0xe6f6ff, 2.1, [-1, 2, 1]],
      [0x3fa6ff, 1.7, [1, 0.3, -1]],
      [0xffffff, 1.15, [0, -1, -1]],
    ] as const) {
      const light = new DirectionalLight(tint, intensity);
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
    this.scene.environmentIntensity = 0.72;
  }

  setField(field: Crystal3Gpu) {
    this.field = field;
    this.lastUpdate = -1;
    this.minimum = [98, 98, 50];
    this.maximum = [102, 102, 50];
    this.distance = 200;
    this.followGrowth = true;
    this.camera.position.setLength(this.distance);
  }

  async update(field: Crystal3Gpu, force = false): Promise<void> {
    if (this.disposed || field !== this.field) {
      return;
    }
    if (this.pending) {
      if (force) {
        await this.pending;
        return this.update(field, true);
      }
      return;
    }
    if (
      field.steps === this.lastUpdate ||
      (!force && this.lastUpdate >= 0 && field.steps - this.lastUpdate < 120)
    ) {
      return;
    }
    this.lastUpdate = field.steps;
    this.pending = this.extract(field, force).finally(() => {
      this.pending = undefined;
    });
    return this.pending;
  }

  private async extract(field: Crystal3Gpu, force: boolean) {
    const data = await this.readback.read(field);
    if (this.disposed || field !== this.field) {
      return;
    }
    const result = await new Promise<Surface | undefined>((resolve, reject) => {
      this.settleWorker = () => resolve(undefined);
      this.worker.onerror = (event) => reject(new Error(event.message));
      this.worker.onmessage = (event: MessageEvent<Surface>) => resolve(event.data);
      this.worker.postMessage({ data, size: field.size, depth: field.depth }, [data.buffer]);
    }).finally(() => {
      this.settleWorker = undefined;
    });
    if (!result || this.disposed || field !== this.field) {
      return;
    }
    const { positions, normals, indices, count, minimum, maximum } = result;
    this.count = count;
    this.minimum = minimum;
    this.maximum = maximum;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new BufferAttribute(normals, 3));
    geometry.setIndex(new BufferAttribute(indices, 1));
    geometry.computeBoundingSphere();
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    if (this.followGrowth) {
      this.fit(force);
    }
  }

  private fit(immediate: boolean, finished = false) {
    const bounds = this.mesh.geometry.boundingSphere;
    if (!bounds) {
      return;
    }
    const towardCamera = this.camera.position.clone().normalize();
    const right = new Vector3().crossVectors(this.camera.up, towardCamera).normalize();
    const up = new Vector3().crossVectors(towardCamera, right);
    const tangent = Math.tan((this.camera.fov * Math.PI) / 360) * 0.76;
    const shortSide = tangent * Math.min(1, this.camera.aspect);
    // Fit against the projected surface, measured relative to the short side of the viewport.
    let distance = 0;
    const point = new Vector3();
    const positions = this.mesh.geometry.getAttribute('position');
    for (let vertex = 0; vertex < positions.count; vertex++) {
      point.fromBufferAttribute(positions, vertex);
      distance = Math.max(
        distance,
        point.dot(towardCamera) +
          Math.max(Math.abs(point.dot(right)) / shortSide, Math.abs(point.dot(up)) / shortSide),
      );
    }
    const growth = finished ? 1 : Math.min(1, Math.max(0, (bounds.radius - 6) / 16));
    this.distance = 200 * (1 - growth) + Math.max(12, distance) * growth;
    if (immediate) {
      this.camera.position.setLength(this.distance);
    }
  }

  draw() {
    const { width, height } = this.canvas;
    if (width !== this.viewport.width || height !== this.viewport.height) {
      this.viewport = { width, height };
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      if (this.followGrowth) {
        this.fit(true);
      }
    }
    if (this.followGrowth) {
      const length = this.camera.position.length();
      this.camera.position.setLength(length + (this.distance - length) * 0.16);
    }
    this.controls.update(1 / 60);
    this.renderer.render(this.scene, this.camera);
  }

  setAngle(angle: 'oblique' | 'side' | 'top' | boolean) {
    this.camera.position
      .copy(
        angle === 'top'
          ? new Vector3(0.001, 1, 0.001)
          : angle === 'side' || angle === true
            ? new Vector3(1, 0.22, 1)
            : new Vector3(1, 1.05, 1.25),
      )
      .setLength(this.distance);
    this.fit(true, true);
    this.controls.update();
  }

  dispose() {
    this.disposed = true;
    this.settleWorker?.();
    this.worker.terminate();
    this.readback.dispose();
    this.controls.dispose();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.environment?.dispose();
    this.generator?.dispose();
    this.renderer.dispose();
  }
}
