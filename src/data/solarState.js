import * as THREE from "three";
import { BODIES } from "./solarData";

// Live positions of every body, updated each frame; read by camera/tour/labels.
export const bodyPositions = Object.fromEntries(BODIES.map((b) => [b.id, new THREE.Vector3()]));

// Camera rig: gesture/mouse orbit + pinch/wheel zoom, focus on selection.
// In tour mode, GuidedTour drives cameraGoal instead.
export const cameraGoal = {
  target: new THREE.Vector3(0, 0, 0),
  radius: 90,
  bias: 1,
  driven: false,
};
