import * as T from "three";
import { coat } from "./coat";
import { owner } from "./impactEffects";

/** Turns a figure to gold from the feet up: a second skin over every mesh, cut off at a height. `set(height)` in metres. */
export function gild(figure: T.Object3D) {
  const own = owner(), plane = new T.Plane(new T.Vector3(0, -1, 0), 0), look = own.keep(new T.MeshStandardMaterial({ color: 0xf6bd35, metalness: .35, roughness: .28, emissive: 0x7a4708, emissiveIntensity: .55, clippingPlanes: [plane], polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const skin = coat(figure, look);
  return { set(height: number) { plane.constant = height; skin.show(height > .01); }, dispose() { skin.dispose(); own.dispose(); } };
}
