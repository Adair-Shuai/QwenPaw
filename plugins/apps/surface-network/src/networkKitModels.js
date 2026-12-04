import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { equipment } from "./equipment.js";
import { equipmentMesh } from "./equipmentMesh.js";
import { connectionPorts, kitAssetId, networkKitAssets } from "./networkKit.js";

export function disposeGeometryAndMaterials(...objects) {
  const resources = new Set();
  for (const object of objects) {
    object.traverse((node) => {
      if (node.geometry) resources.add(node.geometry);
      for (const material of [node.material].flat()) {
        if (material) resources.add(material);
      }
    });
  }
  for (const resource of resources) resource.dispose();
}

async function loadAsset(id, signal) {
  const { fetch, networkKitModels } = window.QwenPaw.host;
  let data;
  if (networkKitModels?.[id]) {
    data = Uint8Array.from(atob(networkKitModels[id]), (c) =>
      c.charCodeAt(0),
    ).buffer;
  } else {
    if (!fetch) throw Error("设备模型资源不可用");
    const response = await fetch(
      "/frontend_plugin/surface-network/files/ui/network-kit/models/" +
        id +
        ".glb",
      { signal },
    );
    if (!response.ok) throw Error("设备模型读取失败");
    data = await response.arrayBuffer();
  }
  signal.throwIfAborted();
  const { scene } = await new GLTFLoader().parseAsync(data, "");
  if (signal.aborted) {
    disposeGeometryAndMaterials(scene);
    signal.throwIfAborted();
  }
  return scene;
}

export async function loadKitAssets(ids, signal) {
  const models = new Map(),
    failed = [];
  await Promise.all(
    ids.map(async (id) => {
      try {
        models.set(id, await loadAsset(id, signal));
      } catch {
        if (!signal.aborted) failed.push(id);
      }
    }),
  );
  return { models, failed };
}

export function equipmentInstance(type, scheme, models) {
  const id = kitAssetId(type, scheme);
  const template = models.get(id);
  if (!template) {
    return { part: equipment[type].path ? equipmentMesh(type) : new T.Group() };
  }
  const frame = new T.Group();
  frame.add(template.clone());
  const bounds = new T.Box3().setFromObject(frame);
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  const scale = 3.2 / Math.max(size.x, size.y, size.z, 0.001);
  frame.scale.setScalar(scale);
  frame.position.copy(center.multiplyScalar(-scale));
  const part = new T.Group();
  part.add(frame);
  return {
    part,
    ports: connectionPorts(networkKitAssets[id].ports).map(
      ({ position, direction, role }) => ({
        position: new T.Vector3(...position)
          .multiplyScalar(scale)
          .add(frame.position),
        direction: new T.Vector3(...direction),
        role,
      }),
    ),
  };
}
