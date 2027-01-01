// The part of three.js the 3D drawing uses, which the package has no types of its own for (three_library.js).
export type Uniforms = Record<string, { value: unknown }>;
export interface Shader { uniforms: Uniforms; vertexShader: string; fragmentShader: string }
export const NoBlending: number;
export const NormalBlending: number;
export const DoubleSide: number;
export const EqualStencilFunc: number;
export const AlwaysStencilFunc: number;
export const ReplaceStencilOp: number;
export const InvertStencilOp: number;
export const IncrementStencilOp: number;
export class Vector3 { constructor(x?: number, y?: number, z?: number); x: number; y: number; z: number; set(x: number, y: number, z: number): this }
export class Matrix4 {
  elements: number[];
  fromArray(values: readonly number[]): this;
  copy(m: Matrix4): this;
  invert(): this;
}
export class Plane { constructor(normal?: Vector3, constant?: number) }
export class Object3D {
  parent: Object3D | null;
  children: Object3D[];
  matrix: Matrix4;
  matrixAutoUpdate: boolean;
  frustumCulled: boolean;
  visible: boolean;
  renderOrder: number;
  position: Vector3;
  add(...more: Object3D[]): this;
  remove(...some: Object3D[]): this;
  clear(): this;
}
export class Group extends Object3D {}
export class Scene extends Object3D {}
export class Camera extends Object3D { projectionMatrix: Matrix4; projectionMatrixInverse: Matrix4 }
export class AmbientLight extends Object3D { constructor(colour: number, intensity: number) }
export class DirectionalLight extends Object3D { constructor(colour: number, intensity: number) }
export class BufferAttribute {
  constructor(values: Float32Array | Uint8Array | Uint16Array | Uint32Array, itemSize: number, normalized?: boolean);
  array: Float32Array | Uint8Array | Uint16Array | Uint32Array;
  needsUpdate: boolean;
  addUpdateRange(start: number, count: number): void;
}
export class BufferGeometry {
  setAttribute(name: string, attribute: BufferAttribute): this;
  getAttribute(name: string): BufferAttribute;
  setIndex(index: BufferAttribute): this;
  setDrawRange(start: number, count: number): void;
  dispose(): void;
}
export interface Look {
  vertexColors?: boolean; transparent?: boolean; depthTest?: boolean; depthWrite?: boolean; colorWrite?: boolean;
  side?: number; blending?: number; premultipliedAlpha?: boolean; stencilWrite?: boolean; stencilFunc?: number; stencilRef?: number; stencilFuncMask?: number; stencilWriteMask?: number; stencilZPass?: number; size?: number; sizeAttenuation?: boolean;
}
export class Material { constructor(look?: Look); onBeforeCompile: (shader: Shader) => void; customProgramCacheKey: () => string; dispose(): void }
export class MeshLambertMaterial extends Material {}
export class MeshBasicMaterial extends Material {}
export class LineBasicMaterial extends Material {}
export class PointsMaterial extends Material {}
export class Mesh extends Object3D { constructor(geometry: BufferGeometry, material: Material); geometry: BufferGeometry; material: Material }
export class LineSegments extends Mesh {}
export class Points extends Mesh {}
export class WebGLRenderer {
  constructor(options: { canvas: HTMLCanvasElement, alpha?: boolean, antialias?: boolean, stencil?: boolean, preserveDrawingBuffer?: boolean });
  autoClear: boolean;
  clippingPlanes: Plane[];
  setPixelRatio(ratio: number): void;
  getPixelRatio(): number;
  setSize(width: number, height: number, style?: boolean): void;
  setViewport(x: number, y: number, width: number, height: number): void;
  clear(colour?: boolean, depth?: boolean, stencil?: boolean): void;
  render(scene: Object3D, camera: Camera): void;
  dispose(): void;
}
