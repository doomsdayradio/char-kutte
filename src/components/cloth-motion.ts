"use client";

import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore, type RefObject } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Cloth } from "@/lib/cloth";
import { clothBindingKey } from "@/lib/cloth-binding";
import type { Design } from "@/lib/design";

function subscribeMotion(callback: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
export function useReducedMotion() {
  return useSyncExternalStore(subscribeMotion, () => window.matchMedia("(prefers-reduced-motion: reduce)").matches, () => true);
}

type Binding = {
  geometry: THREE.BufferGeometry;
  attribute: THREE.BufferAttribute;
  base: Float32Array;
  world: THREE.Matrix4;
  inverse: THREE.Matrix4;
  center: THREE.Vector3;
  rigid: boolean;
  instance?: THREE.InstancedMesh;
};

export function useClothMotion(group: RefObject<THREE.Group | null>, design: Design, selected: string | undefined, placing: boolean | undefined) {
  const reduced = useReducedMotion();
  const { gl, invalidate } = useThree();
  const cloth = useMemo(() => new Cloth(design.material === "leather"), [design.material]);
  const animated = !placing && !reduced && design.items.length <= 48;
  const binding = useMemo(() => clothBindingKey(design, selected), [design, selected]);
  useLayoutEffect(() => {
    const root = group.current;
    if (!root) return;
    root.updateMatrixWorld(true);
    const bindings: Binding[] = [];
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.LineSegments)) return;
      const geometry = object.geometry;
      const attribute = object instanceof THREE.InstancedMesh ? object.instanceMatrix : geometry.getAttribute("position");
      if (!(attribute instanceof THREE.BufferAttribute)) throw new Error("Nicht unterstützte Stoffgeometrie.");
      geometry.computeBoundingSphere();
      const world = object.matrixWorld.clone();
      const inverse = world.clone().invert();
      const elements = inverse.elements;
      const margin = 0.6 * Math.max(Math.hypot(elements[0], elements[1], elements[2]),
        Math.hypot(elements[4], elements[5], elements[6]), Math.hypot(elements[8], elements[9], elements[10]));
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      bindings.push({ geometry, attribute, base: new Float32Array(attribute.array), world, inverse,
        center: geometry.boundingSphere!.center.clone().applyMatrix4(world),
        rigid: materials.some((material) => material instanceof THREE.MeshStandardMaterial && material.metalness > 0.5),
        ...(object instanceof THREE.InstancedMesh ? { instance: object } : {}) });
      if (object instanceof THREE.InstancedMesh) {
        object.computeBoundingSphere();
        object.boundingSphere!.radius += margin;
      } else geometry.boundingSphere!.radius += margin;
      attribute.setUsage(THREE.DynamicDrawUsage);
    });
    const point = new THREE.Vector3(); const displacement = new THREE.Vector3();
    const deform = () => {
      for (const binding of bindings) {
        const { base, attribute, world, inverse, geometry, instance } = binding;
        if (placing) attribute.array.set(base);
        else if (instance) {
          attribute.array.set(base);
          for (let i = 0; i < instance.count; i++) {
            const offset = i * 16 + 12;
            point.fromArray(base, offset).applyMatrix4(world);
            cloth.sample(point.x, point.y, point.z, displacement);
            point.add(displacement).applyMatrix4(inverse);
            attribute.array[offset] = point.x; attribute.array[offset + 1] = point.y; attribute.array[offset + 2] = point.z;
          }
        } else {
          if (binding.rigid) cloth.sample(binding.center.x, binding.center.y, binding.center.z, displacement);
          for (let i = 0; i < attribute.count; i++) {
            point.fromArray(base, i * 3).applyMatrix4(world);
            if (!binding.rigid) cloth.sample(point.x, point.y, point.z, displacement);
            point.add(displacement).applyMatrix4(inverse);
            attribute.setXYZ(i, point.x, point.y, point.z);
          }
        }
        attribute.needsUpdate = true;
        if (!instance && geometry.getAttribute("normal")) geometry.computeVertexNormals();
      }
      invalidate();
    };
    deform();
    let visible = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    let previous = performance.now();
    const updateTimer = () => {
      if (timer !== undefined) clearInterval(timer);
      timer = undefined;
      if (!animated || !visible || document.hidden) return;
      previous = performance.now();
      timer = setInterval(() => {
        const now = performance.now();
        cloth.advance((now - previous) / 1000); previous = now;
        deform();
      }, 1000 / 30);
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; updateTimer(); });
    observer.observe(gl.domElement);
    document.addEventListener("visibilitychange", updateTimer);
    updateTimer();
    return () => {
      if (timer !== undefined) clearInterval(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", updateTimer);
      for (const { attribute, base, geometry, instance } of bindings) {
        attribute.array.set(base); attribute.needsUpdate = true;
        if (!instance) { geometry.computeBoundingSphere(); if (geometry.getAttribute("normal")) geometry.computeVertexNormals(); }
      }
    };
  }, [group, binding, cloth, placing, animated, gl, invalidate]);
  useEffect(() => { if (!animated) cloth.reset(); }, [animated, cloth]);
}
