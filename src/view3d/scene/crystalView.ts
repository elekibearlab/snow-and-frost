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

// Largest share of the frame the grown ice may cover, per edge.
const FILL_WIDTH = 0.72;
const FILL_HEIGHT = 0.8;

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
  private distance = 24;
  private readonly center = new Vector3();
  private readonly offset = new Vector3();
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
    this.offset.subVectors(this.camera.position, this.controls.target).setLength(24);
    this.center.set(0, 0, 0);
    this.distance = 24;
    this.followGrowth = true;
    this.controls.target.copy(this.center);
    this.camera.position.copy(this.offset);
    this.mesh.geometry.dispose();
    this.mesh.geometry = new BufferGeometry();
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
    this.pending = this.extract(field).finally(() => {
      this.pending = undefined;
    });
    return this.pending;
  }

  private async extract(field: Crystal3Gpu) {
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
    geometry.computeBoundingBox();
    this.mesh.geometry.dispose();
    this.mesh.geometry = geometry;
    if (this.followGrowth) {
      this.fit();
    }
  }

  private fit() {
    const bounds = this.mesh.geometry.boundingBox;
    if (!bounds || bounds.isEmpty()) {
      return;
    }
    bounds.getCenter(this.center);
    const towardCamera = new Vector3()
      .subVectors(this.camera.position, this.controls.target)
      .normalize();
    const right = new Vector3().crossVectors(this.camera.up, towardCamera).normalize();
    const up = new Vector3().crossVectors(towardCamera, right);
    const tangent = Math.tan((this.camera.fov * Math.PI) / 360);
    const shortSide = tangent * Math.min(1, this.camera.aspect);
    const positions = this.mesh.geometry.getAttribute('position');
    const point = new Vector3();
    const projected = new Float32Array(positions.count * 3);
    let farthest = 0;
    let outerDistance = 0;
    for (let vertex = 0; vertex < positions.count; vertex++) {
      point.fromBufferAttribute(positions, vertex).sub(this.center);
      const x = point.dot(right);
      const y = point.dot(up);
      const z = point.dot(towardCamera);
      projected[vertex * 3] = x;
      projected[vertex * 3 + 1] = y;
      projected[vertex * 3 + 2] = z;
      farthest = Math.max(farthest, z);
      outerDistance = Math.max(
        outerDistance,
        z + Math.max(Math.abs(x), Math.abs(y)) / (shortSide * 0.77),
      );
    }

    // Perspective makes the near half of the ice appear larger. Solve for the
    // actual projected rectangle while keeping its edges clear of the frame.
    let near = farthest + this.camera.near;
    let far = Math.max(near, outerDistance);
    for (let iteration = 0; iteration < 10; iteration++) {
      const distance = (near + far) / 2;
      let left = 0;
      let right = 0;
      let bottom = 0;
      let top = 0;
      for (let i = 0; i < projected.length; i += 3) {
        const inverseDepth = 1 / (distance - projected[i + 2]);
        const x = projected[i] * inverseDepth;
        const y = projected[i + 1] * inverseDepth;
        left = Math.min(left, x);
        right = Math.max(right, x);
        bottom = Math.min(bottom, y);
        top = Math.max(top, y);
      }
      // Contain-fit against both frame edges: a flat crystal fills the wide
      // frame instead of being limited by the short side.
      if (
        right - left > 2 * tangent * this.camera.aspect * FILL_WIDTH ||
        top - bottom > 2 * tangent * FILL_HEIGHT ||
        Math.max(-left, right) > tangent * this.camera.aspect * 0.92 ||
        Math.max(-bottom, top) > tangent * 0.92
      ) {
        near = distance;
      } else {
        far = distance;
      }
    }
    this.distance = Math.max(8, far);
  }

  private moveCamera(amount: number) {
    this.offset.subVectors(this.camera.position, this.controls.target);
    const distance = this.offset.length();
    this.controls.target.lerp(this.center, amount);
    this.offset.setLength(distance + (this.distance - distance) * amount);
    this.camera.position.copy(this.controls.target).add(this.offset);
  }

  draw() {
    const { width, height } = this.canvas;
    if (width !== this.viewport.width || height !== this.viewport.height) {
      this.viewport = { width, height };
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      if (this.followGrowth) {
        this.fit();
      }
    }
    if (this.followGrowth) {
      this.moveCamera(0.14);
    }
    this.controls.update(1 / 60);
    this.renderer.render(this.scene, this.camera);
  }

  setAngle(angle: 'oblique' | 'side' | 'top') {
    const elevation = angle === 'top' ? 89.9 : angle === 'side' ? 12 : 42;
    const azimuth = Math.PI / 5;
    const radians = (elevation * Math.PI) / 180;
    this.camera.position
      .set(
        Math.cos(azimuth) * Math.cos(radians),
        Math.sin(radians),
        Math.sin(azimuth) * Math.cos(radians),
      )
      .setLength(this.distance)
      .add(this.controls.target);
    this.fit();
    this.moveCamera(1);
    this.controls.update(0);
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
