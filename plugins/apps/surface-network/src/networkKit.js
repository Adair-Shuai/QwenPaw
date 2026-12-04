import assets from "./networkKitAssets.json";
import extension from "./networkKitExtension.json";

export const networkKit = {
  id: "ugsci-network-kit",
  name: "UGSci 蓝灰设备",
};

export const networkKitAssets = { ...assets, ...extension };

export const matchingTypes = {
  pipe: "pipeline",
  pump: "pump",
  compressor: "compressor",
  exchanger: "heat-exchanger",
  regulator: "pressure-regulator",
  check: "check-valve",
  cooler: "air-cooler",
  filter: "filter",
  tank: "storage-tank",
};

const legacyTypes = {
  well: "bidirectional-wellhead",
  station: "gathering-center",
  terminal: "flowmeter",
  tee: "junction",
  separator: "two-phase-separator",
  meter: "flowmeter",
};

const existing = new Set(Object.values(matchingTypes));
export const additionalTypes = Object.fromEntries(
  Object.entries(assets).filter(([id]) => !existing.has(id)),
);

export function kitAssetId(type, scheme) {
  if (Object.hasOwn(additionalTypes, type)) return type;
  if (scheme.id !== networkKit.id) return undefined;
  if (Object.hasOwn(extension, type)) return type;
  return matchingTypes[type] ?? legacyTypes[type];
}

export function connectionPorts(ports) {
  const external = ports.filter((port) => port.role !== "well");
  const process = external.filter(
    ({ role }) =>
      role !== "mechanical" &&
      role !== "sense" &&
      !role.endsWith("-sense") &&
      role !== "pressure-high" &&
      role !== "pressure-low",
  );
  return process.length ? process : external;
}

export function modelPorts(type) {
  const asset = networkKitAssets[kitAssetId(type, networkKit)];
  return asset ? connectionPorts(asset.ports) : [];
}

export function occupiedPort(pipes, node, index, except) {
  return pipes.some(
    (p) =>
      p.id !== except &&
      ((p.from === node && p.fromPort === index) ||
        (p.to === node && p.toPort === index)),
  );
}
