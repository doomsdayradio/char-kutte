"use client";

import { Canvas, type ThreeEvent, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Component, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { designWear, imageUrl, surfacePoint, type Design, type Item, type Patch, type PatchShape, type Side } from "@/lib/design";
import { fittingDistance } from "@/lib/camera-fit";
import { fallbackCaptionCenter } from "@/lib/patch-caption";
import { grain, LOCAL_PATCH_RATIO, markDistance, PATCH_RATIO, patchEdge, patchPoint, ROCKER_RATIO, stitchLayout, textilePixels, wearMarks, wearPixels, weathering, type WearMark } from "@/lib/textile";
import { garmentMesh, garmentThreads, surfaceTheta } from "@/lib/garment";
import { checksum } from "@/lib/seed";
import { useClothMotion, useReducedMotion } from "./cloth-motion";
import DoomsdayBackdrop from "./doomsday-backdrop";

type Props = {
  design: Design;
  side?: Side;
  placing?: boolean;
  selected?: string;
  onSelect?: (id: string) => void;
  onPlace?: (x: number, y: number) => void;
  onImageError?: (id: string, source: string) => void;
  onImageLoad?: (id: string, source: string) => void;
  onCapture?: (blob: Blob | null) => void;
};

const ignoreRaycast = () => {};
const saltOf = (text: string) => checksum(new TextEncoder().encode(text));

// R3F 9.8 still creates its frame clock with THREE.Clock, which three r183 deprecated. Drop only that notice and forward the rest as three would.
THREE.setConsoleFunction((type, message, ...params) => {
  if (message.includes("THREE.Clock: This module has been deprecated")) return;
  const trace = params[0] as { isStackTrace?: boolean; getError?: (message: string) => Error } | undefined;
  if (type !== "log" && trace?.isStackTrace && trace.getError) console[type](trace.getError(message));
  else console[type](message, ...params);
});

// The vest's alphaMap doubles as wear map: R, B and A tint the fabric (stored ×127), G cuts the holes.
function applyWearMap(shader: THREE.WebGLProgramParametersWithUniforms) {
  shader.fragmentShader = shader.fragmentShader.replace("#include <alphamap_fragment>", `#ifdef USE_ALPHAMAP
  vec4 wearSample = texture2D( alphaMap, vAlphaMapUv );
  diffuseColor.rgb *= wearSample.rba * ( 255.0 / 127.0 );
  diffuseColor.a *= wearSample.g;
#endif`);
}

function wearTexture(marks: readonly WearMark[], denim: boolean) {
  const [width, height] = marks.length ? [2048, 1024] : [1, 1];
  const pixels = marks.length ? wearPixels(width, height, marks, denim) : new Uint8Array([127, 255, 127, 127]);
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.NoColorSpace;
  texture.flipY = false;
  texture.channel = 1;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function makeGarment(material: Design["material"], wear: number, salt: number) {
  const denim = material === "denim";
  const mesh = garmentMesh(denim, wear);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(mesh.uvs, 2));
  geometry.setAttribute("uv1", new THREE.BufferAttribute(mesh.wearUvs, 2));
  geometry.setAttribute("color", new THREE.BufferAttribute(mesh.colors, 3));
  geometry.setIndex(mesh.indices);
  geometry.computeVertexNormals();
  const marks = wearMarks(salt, wear);
  const threads = garmentThreads(denim, wear, marks, salt);
  let lines: THREE.BufferGeometry | null = null;
  if (threads.positions.length) {
    lines = new THREE.BufferGeometry();
    lines.setAttribute("position", new THREE.BufferAttribute(threads.positions, 3));
    lines.setAttribute("color", new THREE.BufferAttribute(threads.colors, 3));
  }
  return { geometry, map: wearTexture(marks, denim), lines, holes: marks.filter((mark) => mark.kind === "hole") };
}

// The button placket takes the same sun bleach and dust as the body beside it.
function placketGeometry(sign: number, denim: boolean, wear: number) {
  const width = 0.06; const height = 2.38;
  const geometry = new THREE.BoxGeometry(width, height, 0.012, 1, 24, 1);
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * width * 0.4, uv.getY(i) * height * 0.48);
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const theta = Math.asin(THREE.MathUtils.clamp((sign * 0.168 + position.getX(i)) / 1.17, -1, 1));
    colors.set(weathering(theta, -0.33 + position.getY(i), denim, wear), i * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function fabricCollar() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.15, 0.3); shape.lineTo(0.15, 0.28); shape.lineTo(0.16, -0.13);
  shape.lineTo(0.02, -0.31); shape.lineTo(-0.14, -0.21); shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape);
  const uv = geometry.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 0.16) * 0.4, (uv.getY(i) + 0.31) * 0.48);
  return geometry;
}

function fabricTexture(material: Design["material"]) {
  const size = 1024;
  const pixels = textilePixels(size, material === "denim");
  const create = (data: Uint8ClampedArray, color = false) => {
    const texture = new THREE.DataTexture(new Uint8Array(data), size, size, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = 8;
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  };
  return { map: create(pixels.color, true), bumpMap: create(pixels.height), roughnessMap: create(pixels.roughness) };
}

function patchTexture(patch: Pick<Patch, "id" | "label" | "color" | "shape">, wear: number, image?: HTMLImageElement, cover = false) {
  const rocker = patch.shape !== undefined;
  const width = rocker ? 1024 : 512;
  const height = rocker ? 205 : cover ? 512 : 320;
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Die Patch-Textur konnte nicht erstellt werden.");
  const salt = saltOf(patch.id);
  const twill = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const fleck = x % 2 === 0 && y % 2 === 0 ? grain(x, y, salt) * 0.12 : 0;
      const index = (y * width + x) * 4;
      twill.data[index] = 27 + 171 * fleck;
      twill.data[index + 1] = 27 + 163 * fleck;
      twill.data[index + 2] = 27 + 141 * fleck;
      twill.data[index + 3] = 255;
    }
  }
  ctx.putImageData(twill, 0, 0);
  ctx.strokeStyle = "#090909"; ctx.lineWidth = 14; ctx.strokeRect(6, 6, width - 12, height - 12);
  ctx.strokeStyle = "#888070"; ctx.lineWidth = 0.6;
  for (let i = 0; i < (rocker ? 200 : 140); i++) {
    const x = grain(i, 1, salt) * width;
    const y = grain(i, 2, salt) * height;
    ctx.beginPath();
    if (i % 2) { ctx.moveTo(x, i % 4 === 1 ? 0 : height); ctx.lineTo(x + 2, i % 4 === 1 ? 5 : height - 5); }
    else { ctx.moveTo(i % 4 === 0 ? 0 : width, y); ctx.lineTo(i % 4 === 0 ? 5 : width - 5, y + 2); }
    ctx.stroke();
  }
  ctx.fillStyle = patch.color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  if (rocker) {
    ctx.font = "bold 124px Georgia, serif";
    const size = Math.max(24, Math.min(124, Math.floor(124 * 940 / ctx.measureText(patch.label).width)));
    ctx.font = `bold ${size}px Georgia, serif`;
    ctx.fillText(patch.label, width / 2, height / 2 + size * 0.04, 940);
  } else if (image && cover) {
    // Local patch art is a finished square badge; fit it fully inside the square patch.
    ctx.fillStyle = "#090909"; ctx.fillRect(16, 16, width - 32, height - 32);
    const scale = Math.min((width - 28) / Math.max(1, image.naturalWidth), (height - 28) / Math.max(1, image.naturalHeight));
    const imageWidth = image.naturalWidth * scale; const imageHeight = image.naturalHeight * scale;
    ctx.drawImage(image, (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight);
  } else if (image) {
    ctx.fillStyle = "#171719"; ctx.fillRect(30, 30, 452, 220);
    const ratio = image.naturalHeight > 0 ? image.naturalWidth / image.naturalHeight : 1;
    const imageWidth = Math.min(200, 214 * ratio);
    ctx.drawImage(image, (512 - imageWidth) / 2, 30, imageWidth, 214);
    ctx.fillStyle = patch.color; ctx.font = "bold 20px Georgia, serif";
    ctx.fillText(patch.label, 256, 277, 450);
  } else {
    const lines: string[] = [];
    let line = "";
    ctx.font = "bold 49px Georgia, serif";
    for (const word of patch.label.split(/\s+/)) {
      if (line && ctx.measureText(`${line} ${word}`).width > 435) { lines.push(line); line = word; }
      else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(line);
    const fontSize = Math.min(49, 170 / lines.length);
    ctx.font = `bold ${fontSize}px Georgia, serif`;
    const captionY = fallbackCaptionCenter(cover);
    lines.forEach((text, i) => ctx.fillText(text, 256, captionY + (i - (lines.length - 1) / 2) * (fontSize + 6), 440));
  }
  if (wear >= 2) {
    const rough = wear >= 3;
    const dust = ctx.createLinearGradient(0, 0, 0, height);
    dust.addColorStop(0, `rgba(186,160,112,${rough ? 0.07 : 0.03})`);
    dust.addColorStop(1, `rgba(186,160,112,${rough ? 0.18 : 0.1})`);
    ctx.fillStyle = dust; ctx.fillRect(0, 0, width, height);
    for (let i = 0; i < (rough ? 240 : 110); i++) {
      const size = 0.8 + grain(i, 33, salt) * (rough ? 2.4 : 1.6);
      ctx.fillStyle = grain(i, 31, salt) < 0.6
        ? `rgba(206,184,140,${0.25 + grain(i, 32, salt) * 0.35})` : `rgba(10,8,6,${0.3 + grain(i, 32, salt) * 0.4})`;
      ctx.fillRect(grain(i, 34, salt) * width, grain(i, 35, salt) * height, size, size);
    }
    ctx.lineWidth = 1;
    for (let i = 0; i < (rough ? 9 : 4); i++) {
      const x = grain(i, 36, salt) * width; const y = grain(i, 37, salt) * height;
      const angle = grain(i, 38, salt) * Math.PI; const length = 18 + grain(i, 39, salt) * 60;
      ctx.strokeStyle = `rgba(214,200,170,${0.18 + grain(i, 40, salt) * 0.2})`;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length); ctx.stroke();
    }
    // About every second patch caught a spark; the others only carry dust and scratches.
    if (rough && grain(0, 43, salt) < 0.5) {
      const corner = Math.floor(grain(0, 41, salt) * 4);
      const x = corner % 2 ? width * 0.86 : width * 0.14;
      const y = corner < 2 ? height * 0.2 : height * 0.82;
      const scorch = ctx.createRadialGradient(x, y, 0, x, y, height * (0.28 + grain(0, 42, salt) * 0.2));
      scorch.addColorStop(0, "rgba(12,6,2,0.85)");
      scorch.addColorStop(0.45, "rgba(52,28,10,0.45)");
      scorch.addColorStop(1, "rgba(52,28,10,0)");
      ctx.fillStyle = scorch; ctx.fillRect(0, 0, width, height);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = `patch:${patch.id}`;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

type PatchForm = { scale: number; salt: number; turn: number; shape?: PatchShape; local?: boolean };

function patchRatio({ shape, local }: Pick<PatchForm, "shape" | "local">) {
  if (shape) return ROCKER_RATIO;
  return local ? LOCAL_PATCH_RATIO : PATCH_RATIO;
}

// Depth of the vest surface below a patch point, measured along the world horizontal of a rotated patch.
function bend(x: number, y: number, turn: number) {
  const across = x * Math.cos(turn) - y * Math.sin(turn);
  return -0.15 * across ** 2 - 0.03 * across ** 4;
}

function patchGeometry({ scale, salt, turn, shape, local }: PatchForm) {
  const ratio = patchRatio({ shape, local });
  const geometry = shape ? new THREE.PlaneGeometry(1, ratio, 40, 4) : new THREE.PlaneGeometry(1, ratio, 14, 10);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const u = position.getX(i); const v = position.getY(i);
    const edge = patchEdge(u, v, salt, ratio / 2);
    const point = patchPoint(edge.x, edge.y, shape);
    const x = point.x * scale; const y = point.y * scale;
    position.setXYZ(i, x, y, bend(x, y, turn) + Math.sin(u * 13 + salt) * Math.sin(v * 17) * 0.0018);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function PatchStitches({ scale, salt, turn, shape, local, color }: PatchForm & { color: string }) {
  const mesh = useMemo(() => {
    const stitches = stitchLayout(salt, patchRatio({ shape, local }));
    const geometry = new THREE.OctahedronGeometry(1);
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.94 });
    const result = new THREE.InstancedMesh(geometry, material, stitches.length);
    const transform = new THREE.Object3D();
    stitches.forEach((stitch, index) => {
      const point = patchPoint(stitch.x, stitch.y, shape);
      const x = point.x * scale; const y = point.y * scale;
      transform.position.set(x, y, 0.004 + bend(x, y, turn));
      transform.rotation.set(0, 0, stitch.angle + point.angle + Math.PI / 2);
      transform.scale.set(0.0016 * Math.max(0.65, scale), stitch.length * scale / 2, 0.0016);
      transform.updateMatrix();
      result.setMatrixAt(index, transform.matrix);
    });
    result.instanceMatrix.needsUpdate = true;
    return result;
  }, [scale, salt, turn, shape, local, color]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} raycast={ignoreRaycast} />;
}

function PatchFibers({ scale, salt, turn, shape, local }: PatchForm) {
  const geometry = useMemo(() => {
    const ratio = patchRatio({ shape, local });
    const half = ratio / 2;
    const positions: number[] = [];
    for (let edge = 0; edge < 4; edge++) {
      const horizontal = edge < 2;
      const count = horizontal ? 55 : Math.max(8, Math.round(55 * ratio / PATCH_RATIO));
      for (let i = 0; i < count; i++) {
        const t = (i + grain(i, edge, salt)) / count;
        const point = patchEdge(horizontal ? -0.5 + t : (edge === 2 ? -0.5 : 0.5), horizontal ? (edge === 0 ? -half : half) : -half + t * ratio, salt, half);
        const length = 0.003 + grain(i, edge, salt + 1) * 0.009;
        const start = patchPoint(point.x, point.y, shape);
        const end = patchPoint(point.x - (horizontal ? 0 : Math.sign(point.x) * length), point.y - (horizontal ? Math.sign(point.y) * length : 0), shape);
        for (const [{ x, y }, lift] of [[start, 0.002], [end, 0.003]] as const) {
          positions.push(x * scale, y * scale, lift + bend(x * scale, y * scale, turn));
        }
      }
    }
    const result = new THREE.BufferGeometry();
    result.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    return result;
  }, [scale, salt, turn, shape, local]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return <lineSegments geometry={geometry} raycast={ignoreRaycast}><lineBasicMaterial color="#8b8270" transparent opacity={0.4} /></lineSegments>;
}

function PatchMesh({ patch, selected, wear, onImageError, onImageLoad }: { patch: Patch; selected: boolean; wear: number; onImageError?: Props["onImageError"]; onImageLoad?: Props["onImageLoad"] }) {
  const { id, label, color, shape, scale } = patch;
  const source = patch.image && !shape ? imageUrl(patch.image) : undefined;
  const cover = patch.image?.provider === "local" && !shape;
  const [loaded, setLoaded] = useState<{ source: string; image: HTMLImageElement }>();
  useEffect(() => {
    if (!source) return;
    let active = true;
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.referrerPolicy = "no-referrer";
    image.onload = () => { if (active) { setLoaded({ source, image }); onImageLoad?.(id, source); } };
    image.onerror = () => { if (active) onImageError?.(id, source); };
    image.src = source;
    return () => { active = false; image.onload = image.onerror = null; };
  }, [id, source, onImageError, onImageLoad]);
  const image = loaded && loaded.source === source ? loaded.image : undefined;
  const patchWear = wear >= 2 ? wear : 1;
  const drawnCover = Boolean(cover && image);
  const textureLabel = drawnCover ? "" : label;
  const textureColor = drawnCover ? "#e6d5a4" : color;
  const texture = useMemo(() => patchTexture({ id, label: textureLabel, color: textureColor, shape }, patchWear, image, cover), [id, textureLabel, textureColor, shape, patchWear, image, cover]);
  const salt = useMemo(() => saltOf(id), [id]);
  const turn = patch.rotation * Math.PI / 180;
  const geometry = useMemo(() => patchGeometry({ scale, salt, turn, shape, local: cover }), [scale, salt, turn, shape, cover]);
  const outline = useMemo(() => {
    const plane = patchGeometry({ scale, salt, turn, shape, local: cover });
    const edges = new THREE.EdgesGeometry(plane, 30); plane.dispose(); return edges;
  }, [scale, salt, turn, shape, cover]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => outline.dispose(), [outline]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial map={texture} side={THREE.DoubleSide} roughness={0.97} emissive={selected ? "#604727" : "#000000"} emissiveIntensity={0.35} />
      </mesh>
      <PatchStitches scale={scale} salt={salt} turn={turn} shape={shape} local={cover} color={color} />
      <PatchFibers scale={scale} salt={salt} turn={turn} shape={shape} local={cover} />
      {selected && <lineSegments name="selection-outline" geometry={outline} position={[0, 0, 0.008]} raycast={ignoreRaycast}><lineBasicMaterial color="#f0c887" /></lineSegments>}
    </group>
  );
}

function extraShape(kind: "star" | "blade" | "lightning") {
  const shape = new THREE.Shape();
  if (kind === "star") {
    for (let i = 0; i < 6; i++) {
      const angle = Math.PI / 2 + i * Math.PI / 3;
      const radius = i % 2 === 0 ? 0.48 : 0.1;
      const x = Math.cos(angle) * radius; const y = Math.sin(angle) * radius;
      if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
    }
    shape.closePath();
  } else if (kind === "lightning") {
    shape.moveTo(0.05, 0.46); shape.lineTo(-0.32, -0.02); shape.lineTo(-0.02, -0.02);
    shape.lineTo(-0.13, -0.46); shape.lineTo(0.32, 0.1); shape.lineTo(0.04, 0.1); shape.closePath();
  } else {
    shape.moveTo(-0.46, -0.28); shape.lineTo(0.46, -0.28);
    shape.lineTo(0.46, 0.28); shape.lineTo(-0.46, 0.28); shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-0.24, -0.07); hole.lineTo(-0.24, 0.07);
    hole.lineTo(0.24, 0.07); hole.lineTo(0.24, -0.07); hole.closePath();
    shape.holes.push(hole);
  }
  return shape;
}

// Polished when new, sandblasted and rust-brown in the wasteland. Metalness stays above 0.5 so cloth motion keeps metal rigid.
const METAL = [
  { color: "#c4c8cb", roughness: 0.2, metalness: 0.9 },
  { color: "#b9bdc0", roughness: 0.27, metalness: 0.9 },
  { color: "#a9a49b", roughness: 0.4, metalness: 0.8 },
  { color: "#8f8170", roughness: 0.55, metalness: 0.7 },
] as const;

function Decoration({ item, selected, wear }: { item: Exclude<Item, Patch>; selected: boolean; wear: number }) {
  const shape = useMemo(() => item.kind === "star" || item.kind === "blade" || item.kind === "lightning"
    ? extraShape(item.kind) : null, [item.kind]);
  const finish = METAL[wear];
  const metal = { color: selected ? "#eec16c" : finish.color, metalness: finish.metalness, roughness: finish.roughness };
  if (item.kind === "ring" || item.kind === "chain") return (
    <group scale={item.scale}>
      {(item.kind === "ring" ? [0] : [-1, 0, 1]).map((index) => (
        <mesh key={index} position={[index * 0.26, 0, 0.025]} rotation={[0, index === 0 ? 0 : 0.5, 0]} castShadow>
          <torusGeometry args={[item.kind === "ring" ? 0.35 : 0.17, 0.035, 6, 16]} />
          <meshStandardMaterial {...metal} />
        </mesh>
      ))}
    </group>
  );
  if (item.kind === "safety-pin") return (
    <group scale={item.scale}>
      <mesh position={[-0.15, 0, 0]}><boxGeometry args={[0.025, 0.67, 0.025]} /><meshStandardMaterial {...metal} /></mesh>
      <mesh position={[0.15, 0, 0]} rotation={[0, 0, -0.12]}><boxGeometry args={[0.025, 0.67, 0.025]} /><meshStandardMaterial {...metal} /></mesh>
      <mesh position={[0, -0.31, 0]}><torusGeometry args={[0.15, 0.026, 6, 16, Math.PI]} /><meshStandardMaterial {...metal} /></mesh>
      <mesh position={[0, 0.33, 0]}><boxGeometry args={[0.33, 0.13, 0.07]} /><meshStandardMaterial {...metal} /></mesh>
    </group>
  );
  return item.kind === "stud" || item.kind === "spike" ? (
    <mesh rotation={[Math.PI / 2, 0, Math.PI / 4]} castShadow>
      <coneGeometry args={[item.scale * (item.kind === "spike" ? 0.25 : 0.45), item.scale * (item.kind === "spike" ? 1.25 : 0.8), item.kind === "spike" ? 12 : 4]} />
      <meshStandardMaterial {...metal} roughness={wear === 1 ? 0.24 : finish.roughness} />
    </mesh>
  ) : (
    <mesh scale={[item.scale, item.scale, 1]} castShadow>
      <extrudeGeometry args={[shape!, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.01, bevelSegments: 1 }]} />
      <meshStandardMaterial {...metal} />
    </mesh>
  );
}

function GarmentSeams({ material, holes }: { material: Design["material"]; holes: readonly WearMark[] }) {
  const mesh = useMemo(() => {
    const paths: THREE.Vector3[][] = [];
    for (const side of ["front", "back"] as const) {
      for (const y of [-1.48, -1.455]) {
        const path: THREE.Vector3[] = [];
        for (let i = 0; i <= 100; i++) {
          const x = -1.08 + i / 100 * 2.16;
          if (side === "front" && Math.abs(x) < 0.15) { if (path.length) paths.push(path.splice(0)); continue; }
          const point = surfacePoint(x, y, side);
          path.push(new THREE.Vector3(x, y, point.z + (side === "front" ? 0.009 : -0.009)));
        }
        paths.push(path);
      }
      for (const x of side === "front" ? [-0.164, -0.192, 0.164, 0.192] : [-0.94, 0.94]) {
        const path: THREE.Vector3[] = [];
        for (let i = 0; i <= 100; i++) {
          const y = -1.44 + i / 100 * 2.28;
          const point = surfacePoint(x, y, side);
          path.push(new THREE.Vector3(x, y, point.z + (side === "front" ? 0.009 : -0.009)));
        }
        paths.push(path);
      }
      if (side === "back") {
        for (const offset of [0, 0.025]) {
          const path: THREE.Vector3[] = [];
          for (let i = 0; i <= 80; i++) {
            const x = -0.9 + i / 80 * 1.8; const y = 0.77 + Math.abs(x) * 0.12 + offset;
            path.push(new THREE.Vector3(x, y, surfacePoint(x, y, side).z - 0.009));
          }
          paths.push(path);
        }
      }
    }
    const segments = paths.flatMap((path) => path.slice(1).map((end, index) => [path[index], end] as const))
      .filter(([start, end]) => {
        const y = (start.y + end.y) / 2;
        const theta = surfaceTheta((start.x + end.x) / 2, y, start.z + end.z >= 0 ? "front" : "back");
        return holes.every((hole) => markDistance(hole, theta, y) >= 1.1);
      });
    const geometry = new THREE.OctahedronGeometry(1);
    const thread = new THREE.MeshStandardMaterial({ color: material === "denim" ? "#b59a63" : "#58524b", roughness: 1 });
    const result = new THREE.InstancedMesh(geometry, thread, segments.length);
    const transform = new THREE.Object3D();
    const axis = new THREE.Vector3(0, 1, 0);
    segments.forEach(([start, end], index) => {
      const direction = end.clone().sub(start);
      transform.position.copy(start).lerp(end, 0.5);
      transform.quaternion.setFromUnitVectors(axis, direction.clone().normalize());
      transform.scale.set(0.0019, direction.length() * (0.57 + grain(index, 0) * 0.15) / 2, 0.0019);
      transform.updateMatrix(); result.setMatrixAt(index, transform.matrix);
    });
    result.instanceMatrix.needsUpdate = true;
    return result;
  }, [material, holes]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); }, [mesh]);
  return <primitive object={mesh} raycast={ignoreRaycast} />;
}

function Garment(props: Props) {
  const group = useRef<THREE.Group>(null);
  useClothMotion(group, props.design, props.selected, props.placing);
  const gl = useThree((state) => state.gl);
  const moving = useRef(false);
  useEffect(() => {
    const release = () => { moving.current = false; };
    gl.domElement.addEventListener("pointerup", release);
    gl.domElement.addEventListener("pointercancel", release);
    return () => {
      gl.domElement.removeEventListener("pointerup", release);
      gl.domElement.removeEventListener("pointercancel", release);
    };
  }, [gl]);
  useEffect(() => () => { gl.domElement.style.cursor = ""; }, [gl, props.design.items]);
  const { material, seed } = props.design;
  const denim = material === "denim";
  const wear = designWear(props.design);
  const salt = useMemo(() => saltOf(seed), [seed]);
  const garment = useMemo(() => makeGarment(material, wear, salt), [material, wear, salt]);
  const plackets = useMemo(() => [placketGeometry(-1, denim, wear), placketGeometry(1, denim, wear)], [denim, wear]);
  const collar = useMemo(() => fabricCollar(), []);
  const texture = useMemo(() => fabricTexture(material), [material]);
  useEffect(() => () => { garment.geometry.dispose(); garment.map.dispose(); garment.lines?.dispose(); }, [garment]);
  useEffect(() => () => { plackets.forEach((geometry) => geometry.dispose()); }, [plackets]);
  useEffect(() => () => collar.dispose(), [collar]);
  useEffect(() => () => { texture.map.dispose(); texture.bumpMap.dispose(); texture.roughnessMap.dispose(); }, [texture]);
  const move = (event: ThreeEvent<PointerEvent>) => {
    if (!props.placing || !props.selected || !moving.current || event.buttons !== 1) return;
    event.stopPropagation();
    props.onPlace?.(event.point.x, event.point.y);
  };
  const down = (event: ThreeEvent<PointerEvent>) => {
    if (!props.placing) return;
    event.stopPropagation();
    moving.current = Boolean(props.selected);
    props.onPlace?.(event.point.x, event.point.y);
  };
  return (
    <group ref={group} onPointerMove={move} onClick={(event) => event.stopPropagation()}>
      <mesh geometry={garment.geometry} castShadow receiveShadow onPointerDown={down}>
        <meshStandardMaterial {...texture} vertexColors alphaMap={garment.map} alphaTest={garment.holes.length ? 0.5 : 0} onBeforeCompile={applyWearMap}
          bumpScale={denim ? 0.008 : 0.009} side={THREE.DoubleSide} roughness={1} metalness={0} />
      </mesh>
      {garment.lines && <lineSegments geometry={garment.lines} raycast={ignoreRaycast}><lineBasicMaterial vertexColors transparent opacity={0.75} /></lineSegments>}
      <GarmentSeams material={material} holes={garment.holes} />
      {[-1, 1].map((sign, index) => (
        <group key={sign}>
          <mesh geometry={plackets[index]} position={[sign * 0.168, -0.33, 0.415]} castShadow receiveShadow>
            <meshStandardMaterial {...texture} vertexColors bumpScale={0.002} color="#b3bac0" roughness={1} />
          </mesh>
          <mesh geometry={collar} position={[sign * 0.47, 1.17, 0.405]} rotation={[0.12, sign * 0.25, sign * -0.37]} castShadow receiveShadow>
            <meshStandardMaterial {...texture} bumpScale={0.002} roughness={1} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      {props.design.items.map((item) => {
        const point = surfacePoint(item.x, item.y, item.side);
        return (
          <group key={item.id}
            position={[point.x, point.y, point.z + (item.side === "front" ? 0.025 : -0.025)]}
            rotation={[0, point.angle, 0]}
            onPointerOver={(event) => { if (props.onSelect) { event.stopPropagation(); gl.domElement.style.cursor = "pointer"; } }}
            onPointerOut={() => { gl.domElement.style.cursor = ""; }}
            onPointerDown={(event) => { if (props.placing) { event.stopPropagation(); moving.current = item.id === props.selected; } }}
            onClick={(event) => { if (props.onSelect && event.delta <= 5) { event.stopPropagation(); props.onSelect(item.id); } }}>
            <group rotation={[0, 0, item.rotation * Math.PI / 180]}>
              {item.kind === "patch"
                ? <PatchMesh patch={item} selected={item.id === props.selected} wear={wear} onImageError={props.onImageError} onImageLoad={props.onImageLoad} />
                : <Decoration item={item} selected={item.id === props.selected} wear={wear} />}
            </group>
          </group>
        );
      })}
    </group>
  );
}

function Controls({ side, placing }: Pick<Props, "side" | "placing">) {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, gl, invalidate, size } = useThree();
  const fit = fittingDistance(size.width, size.height);
  const maxDistance = Math.max(8, fit + 1.5);
  useLayoutEffect(() => {
    camera.position.setLength(fit);
    controls.current?.update();
    invalidate();
  }, [fit, camera, invalidate]);
  useEffect(() => {
    if (!side) return;
    const control = controls.current;
    if (!control) return;
    const damping = control.enableDamping;
    control.enableDamping = false;
    control.setAzimuthalAngle(side === "front" ? 0 : Math.PI);
    control.setPolarAngle(Math.PI / 2 - 0.025);
    control.update();
    control.enableDamping = damping;
    invalidate();
  }, [side, placing, camera, invalidate, fit]);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (!controls.current || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      if (placing) return;
      const control = controls.current;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") control.setAzimuthalAngle(control.getAzimuthalAngle() + (event.key === "ArrowLeft" ? 0.18 : -0.18));
      else control.setPolarAngle(THREE.MathUtils.clamp(control.getPolarAngle() + (event.key === "ArrowUp" ? -0.1 : 0.1), 0.7, 2.2));
      control.update(); invalidate();
    };
    gl.domElement.setAttribute("tabindex", "0");
    gl.domElement.setAttribute("role", "img");
    gl.domElement.setAttribute("aria-label", "Dreidimensionale Kutte. Mit Ziehen oder den Pfeiltasten rundum drehen.");
    gl.domElement.addEventListener("keydown", keydown);
    return () => gl.domElement.removeEventListener("keydown", keydown);
  }, [gl, invalidate, placing]);
  return <OrbitControls ref={controls} enableRotate={!placing} enablePan={false} enableZoom={!placing} minDistance={Math.min(4.2, fit)} maxDistance={maxDistance} minPolarAngle={0.7} maxPolarAngle={2.2} rotateSpeed={0.65} enableDamping dampingFactor={0.12} />;
}

// Renders one fresh frame and hands it out as a PNG. The backdrop is HTML, so a dusty one is painted behind the frame;
// it has to be copied in the same task as the render because the drawing buffer is not preserved.
function Capture({ onCapture }: { onCapture: (blob: Blob | null) => void }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  // One capture per mount; a new callback identity must not restart it.
  const onCaptured = useEffectEvent((blob: Blob | null) => onCapture(blob));
  useEffect(() => {
    let active = true;
    const deliver = (blob: Blob | null) => { if (active) onCaptured(blob); };
    try {
      gl.render(scene, camera);
      const frame = gl.domElement;
      const image = document.createElement("canvas");
      image.width = frame.width; image.height = frame.height;
      const context = image.getContext("2d");
      if (!context) throw new Error("Kein 2D-Kontext.");
      const glow = context.createRadialGradient(image.width / 2, image.height * 0.45, 0, image.width / 2, image.height * 0.45, Math.hypot(image.width, image.height) / 2);
      glow.addColorStop(0, "#5a4636"); glow.addColorStop(0.55, "#2b2118"); glow.addColorStop(1, "#1a130e");
      context.fillStyle = glow;
      context.fillRect(0, 0, image.width, image.height);
      context.drawImage(frame, 0, 0);
      image.toBlob(deliver, "image/png");
    } catch {
      queueMicrotask(() => deliver(null));
    }
    return () => { active = false; };
  }, [gl, scene, camera]);
  return null;
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error) { console.error("Kutte: 3D-Darstellung fehlgeschlagen.", error); }
  render() { return this.state.failed ? <div className="scene-error" role="alert">Die 3D-Darstellung ist fehlgeschlagen. Bitte prüfe WebGL und lade die Seite erneut.</div> : this.props.children; }
}

export default function KutteScene(props: Props) {
  const crowded = props.design.items.length > 48;
  const reduced = useReducedMotion();
  return (
    <SceneBoundary>
      <div className={`scene-stage${props.placing ? " is-placing" : ""}`} data-cloth-motion={props.placing || crowded ? "paused" : reduced ? "reduced" : "running"}>
        <DoomsdayBackdrop />
        <div className="kutte-renderer">
          <Canvas shadows={crowded ? false : "percentage"} dpr={crowded ? 1 : [1, 1.5]} camera={{ position: [0, 0.15, 5.7], fov: 42 }} frameloop="demand"
            gl={{ alpha: true }} onCreated={({ gl }) => { gl.setClearColor("#171a1b", 0); }}>
            <ambientLight intensity={1.6} color="#eadbc3" />
            <directionalLight position={[3, 4, 5]} intensity={3.3} color="#ffe1b1" castShadow shadow-mapSize={[1024, 1024]} shadow-normalBias={0.03} />
            <directionalLight position={[-4, 1, -3]} intensity={3} color="#b2bdc8" />
            <pointLight position={[-3, 0, 3]} intensity={8} color="#ffdaa6" />
            <Garment {...props} />
            <Controls side={props.side} placing={props.placing} />
            {props.onCapture && <Capture onCapture={props.onCapture} />}
          </Canvas>
        </div>
      </div>
    </SceneBoundary>
  );
}
