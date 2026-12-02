import { Suspense, useEffect } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { Classroom } from "./world/Classroom";
import { Teacher } from "./world/Teacher";
import { FemaleTeacher } from "./world/FemaleTeacher";
import { Students } from "./world/Students";
import { Whiteboard } from "./world/Whiteboard";
import { FPVCamera } from "./world/FPVCamera";
import { useLessonStore } from "../store/useLessonStore";

const isVRMode = typeof window !== "undefined" && window.location.search.includes("vr=true");

function StereoRenderer() {
  const { gl, scene, camera } = useThree();

  useFrame(() => {
    gl.autoClear = false;
    gl.clear();

    const width = window.innerWidth;
    const height = window.innerHeight;
    const halfWidth = width / 2;

    const eyeSep = 0.064; // Average pupillary distance
    const aspect = halfWidth / height;

    const originalPos = camera.position.clone();
    const originalRot = camera.rotation.clone();

    // 1. Render Left Eye Viewport
    gl.setViewport(0, 0, halfWidth, height);
    gl.setScissor(0, 0, halfWidth, height);
    gl.setScissorTest(true);

    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    camera.position.copy(originalPos).addScaledVector(new THREE.Vector3(-1, 0, 0).applyEuler(originalRot), eyeSep / 2);
    gl.render(scene, camera);

    // 2. Render Right Eye Viewport
    gl.setViewport(halfWidth, 0, halfWidth, height);
    gl.setScissor(halfWidth, 0, halfWidth, height);
    gl.setScissorTest(true);

    camera.position.copy(originalPos).addScaledVector(new THREE.Vector3(1, 0, 0).applyEuler(originalRot), eyeSep / 2);
    gl.render(scene, camera);

    // Restore Host camera reference
    camera.position.copy(originalPos);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    gl.setScissorTest(false);
  }, 1);

  return null;
}

// First-person classroom: you sit at a desk. Head-look via gestures or mouse
// drag; pinch (or wheel) zooms toward whatever you face (e.g. the board).
const DEBUG_ORBIT = typeof window !== "undefined" && window.location.search.includes("debugcam");

/** Pick male or female 3D teacher based on config.teacher.model3d */
function TeacherModel() {
  const model3d = useLessonStore((s) => s.config?.teacher?.model3d);
  // Default to female (Miss Anaya is preset index 0)
  const isMale = model3d === "male";
  return isMale ? (
    <Teacher position={[-12, -7.95, -14]} rotation={[0, 1, 0]} />
  ) : (
    <FemaleTeacher position={[-12, -7.95, -14]} rotation={[0, 1, 0]} />
  );
}

const Experience = () => {
  return (
    <Canvas
      className="canvas"
      camera={{ position: [0, 1.1, 4.6], fov: 50 }}
      dpr={[1, 1.5]}
      gl={{
        powerPreference: "high-performance",
        antialias: true,
        stencil: false,
        depth: true,
      }}
    >
      {!DEBUG_ORBIT && <FPVCamera />}
      {isVRMode && <StereoRenderer />}
      {DEBUG_ORBIT && <DebugTopCam />}
      <Suspense fallback={null}>
        <ambientLight intensity={0.95} color={"#fff7ed"} />
        <hemisphereLight skyColor={"#e0f2fe"} groundColor={"#475569"} intensity={0.75} />
        <directionalLight position={[8, 12, 6]} intensity={0.95} color={"#fffbeb"} />
        <directionalLight position={[-8, 9, -6]} intensity={0.45} color={"#dbeafe"} />

        <Classroom position={[0, -8, 0]} />
        <TeacherModel />
        <Students />
        <Whiteboard />
      </Suspense>
    </Canvas>
  );
};

// dev-only: top-down survey camera (?debugcam)
function DebugTopCam() {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(0, 4.5, 14);
    camera.fov = 85;
    camera.lookAt(0, -8, -8);
    camera.updateProjectionMatrix();
  }, [camera]);
  return null;
}

export default Experience;
