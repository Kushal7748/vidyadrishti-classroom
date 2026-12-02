import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";

/**
 * Shared procedural 3D character avatar for teachers and classmates.
 * Faces +Z in local coordinates, stands with feet at local y = 0, and
 * supports smooth gaze tracking, speaking animation, and hand-raising.
 */
export function ProceduralAvatar({
  variant = "femaleTeacher", // "femaleTeacher" | "maleTeacher" | "student"
  height = 12.6,
  shirtColor = "#e05a2b",
  accentColor = "#064e3b",
  hairColor = "#231f20",
  skinColor = "#f1c29b",
  speaking = false,
  isUserActive = false,
  isAsking = false,
  raisedHandStudent = -1,
  studentIndex = 0,
  isSeated = false,
  baseRotationY = 0,
}) {
  const rootRef = useRef();
  const bodyRef = useRef();
  const headPivotRef = useRef();
  const leftArmRef = useRef();
  const rightArmRef = useRef();
  const mouthRef = useRef();
  const leftEyeRef = useRef();
  const rightEyeRef = useRef();

  const currentHeadY = useRef(0);
  const currentHeadX = useRef(0);
  const raiseAmount = useRef(0);

  // Normalized unit height = 2.0 units; scaled uniformly to target height
  const scaleFactor = height / 2.0;

  const materials = useMemo(() => {
    const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.65, metalness: 0.05 });
    const accent = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.55, metalness: 0.08 });
    const pants = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.75 });
    const skin = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.6 });
    const hair = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.8 });
    const eye = new THREE.MeshStandardMaterial({ color: "#0f172a", roughness: 0.3 });
    const mouth = new THREE.MeshStandardMaterial({ color: "#9f1239", roughness: 0.4 });
    const frame = new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.3, metalness: 0.6 });
    return { shirt, accent, pants, skin, hair, eye, mouth, frame };
  }, [shirtColor, accentColor, hairColor, skinColor]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
    };
  }, [materials]);

  useFrame(({ clock }, delta) => {
    const t = clock.elapsedTime + studentIndex * 1.4;
    const isTeacher = variant !== "student";

    // Subtle breathing / idle motion
    if (bodyRef.current) {
      const breath = Math.sin(t * 2.1) * 0.012;
      bodyRef.current.position.y = breath;
      if (isTeacher) {
        const targetBodyY = isUserActive ? -0.14 : speaking ? Math.sin(t * 0.85) * 0.07 : 0;
        bodyRef.current.rotation.y += (targetBodyY - bodyRef.current.rotation.y) * Math.min(1, delta * 3.0);
      }
    }

    // Head tracking & curiosity turns
    let targetYaw = 0;
    let targetPitch = 0;

    if (isTeacher) {
      if (isUserActive) {
        targetYaw = -0.38;
        targetPitch = Math.sin(t * 3.2) * 0.04 - 0.04;
      } else if (raisedHandStudent >= 0) {
        targetYaw = raisedHandStudent < 3
          ? -0.25 + raisedHandStudent * 0.15
          : -0.4 + (raisedHandStudent - 3) * 0.25;
        targetPitch = -0.02;
      } else if (speaking) {
        targetYaw = Math.sin(t * 0.8) * 0.22;
        targetPitch = Math.sin(t * 2.2) * 0.04;
      } else {
        targetYaw = Math.sin(t * 0.45) * 0.08;
      }
    } else {
      if (isUserActive) {
        if (studentIndex === 3) targetYaw = -0.55;
        else if (studentIndex === 4) targetYaw = 0.55;
        else if (studentIndex === 1) targetYaw = 0.42;
        else targetYaw = studentIndex % 2 === 0 ? 0.28 : -0.28;
        targetPitch = -0.04;
      } else if (raisedHandStudent >= 0 && raisedHandStudent !== studentIndex) {
        targetYaw = raisedHandStudent > studentIndex ? 0.32 : -0.32;
      } else {
        const nodFreq = 1.1 + (studentIndex % 3) * 0.35;
        targetYaw = Math.sin(t * nodFreq) * 0.06;
        targetPitch = Math.sin(t * 1.6) * 0.025;
      }
    }

    currentHeadY.current += (targetYaw - currentHeadY.current) * Math.min(1, delta * 4.5);
    currentHeadX.current += (targetPitch - currentHeadX.current) * Math.min(1, delta * 4.5);

    if (headPivotRef.current) {
      headPivotRef.current.rotation.y = currentHeadY.current;
      headPivotRef.current.rotation.x = currentHeadX.current;
    }

    // Arm animation (hand raise for asking classmate; gentle lecturing gesture for speaking teacher)
    raiseAmount.current = THREE.MathUtils.lerp(raiseAmount.current, isAsking ? 1 : 0, Math.min(1, delta * 5.5));
    if (leftArmRef.current) {
      if (!isTeacher) {
        leftArmRef.current.rotation.x = -raiseAmount.current * 2.55;
        leftArmRef.current.rotation.z = 0.14 + raiseAmount.current * 0.18;
      } else {
        const gesture = speaking ? Math.sin(t * 3.1) * 0.28 - 0.32 : 0;
        leftArmRef.current.rotation.x = gesture;
        leftArmRef.current.rotation.z = 0.12;
      }
    }
    if (rightArmRef.current) {
      if (isTeacher) {
        const gestureR = speaking ? Math.cos(t * 2.6) * 0.24 - 0.26 : 0;
        rightArmRef.current.rotation.x = isUserActive ? -0.35 : gestureR;
        rightArmRef.current.rotation.z = -0.12;
      } else {
        rightArmRef.current.rotation.z = -0.14;
      }
    }

    // Speaking mouth movement + occasional eye blink
    if (mouthRef.current) {
      mouthRef.current.scale.y = speaking ? 1 + Math.abs(Math.sin(t * 12)) * 1.8 : 0.7;
    }
    const blinkCycle = t % 4.2;
    const eyeScaleY = blinkCycle > 4.05 ? 0.15 : 1;
    if (leftEyeRef.current && rightEyeRef.current) {
      leftEyeRef.current.scale.y = eyeScaleY;
      rightEyeRef.current.scale.y = eyeScaleY;
    }
  });

  const legHeight = isSeated ? 0.42 : 0.72;
  const hipY = isSeated ? 0.56 : 0.76;

  return (
    <group ref={rootRef} scale={[scaleFactor, scaleFactor, scaleFactor]} rotation={[0, baseRotationY, 0]}>
      <group ref={bodyRef}>
        {/* Legs */}
        <mesh position={[-0.12, legHeight * 0.5, isSeated ? 0.14 : 0]} rotation={[isSeated ? -0.45 : 0, 0, 0]} material={materials.pants}>
          <capsuleGeometry args={[0.075, legHeight * 0.65, 6, 10]} />
        </mesh>
        <mesh position={[0.12, legHeight * 0.5, isSeated ? 0.14 : 0]} rotation={[isSeated ? -0.45 : 0, 0, 0]} material={materials.pants}>
          <capsuleGeometry args={[0.075, legHeight * 0.65, 6, 10]} />
        </mesh>

        {/* Torso */}
        <mesh position={[0, hipY + 0.3, 0]} material={materials.shirt}>
          <capsuleGeometry args={[0.21, 0.36, 8, 14]} />
        </mesh>

        {/* Collar / Saree Sash Accent */}
        {variant === "femaleTeacher" ? (
          <mesh position={[0.03, hipY + 0.32, 0.04]} rotation={[0.15, 0, -0.45]} material={materials.accent}>
            <boxGeometry args={[0.12, 0.64, 0.34]} />
          </mesh>
        ) : (
          <mesh position={[0, hipY + 0.52, 0.02]} material={materials.accent}>
            <torusGeometry args={[0.13, 0.032, 8, 18]} />
          </mesh>
        )}

        {/* Left Arm Pivot (at shoulder) */}
        <group ref={leftArmRef} position={[-0.26, hipY + 0.48, 0]}>
          <mesh position={[0, -0.22, 0]} material={materials.shirt}>
            <capsuleGeometry args={[0.062, 0.28, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.42, 0]} material={materials.skin}>
            <sphereGeometry args={[0.065, 10, 10]} />
          </mesh>
        </group>

        {/* Right Arm Pivot (at shoulder) */}
        <group ref={rightArmRef} position={[0.26, hipY + 0.48, 0]}>
          <mesh position={[0, -0.22, 0]} material={materials.shirt}>
            <capsuleGeometry args={[0.062, 0.28, 6, 10]} />
          </mesh>
          <mesh position={[0, -0.42, 0]} material={materials.skin}>
            <sphereGeometry args={[0.065, 10, 10]} />
          </mesh>
        </group>

        {/* Neck + Head */}
        <group ref={headPivotRef} position={[0, hipY + 0.66, 0]}>
          <mesh position={[0, 0.04, 0]} material={materials.skin}>
            <cylinderGeometry args={[0.07, 0.08, 0.12, 10]} />
          </mesh>
          <mesh position={[0, 0.25, 0]} material={materials.skin}>
            <sphereGeometry args={[0.21, 18, 18]} />
          </mesh>

          {/* Hair */}
          <mesh position={[0, 0.32, -0.02]} material={materials.hair}>
            <sphereGeometry args={[0.215, 16, 16, 0, Math.PI * 2, 0, Math.PI * 0.58]} />
          </mesh>
          {variant === "femaleTeacher" && (
            <mesh position={[0, 0.26, -0.23]} material={materials.hair}>
              <sphereGeometry args={[0.1, 12, 12]} />
            </mesh>
          )}

          {/* Eyes */}
          <mesh ref={leftEyeRef} position={[-0.072, 0.26, 0.185]} material={materials.eye}>
            <sphereGeometry args={[0.025, 8, 8]} />
          </mesh>
          <mesh ref={rightEyeRef} position={[0.072, 0.26, 0.185]} material={materials.eye}>
            <sphereGeometry args={[0.025, 8, 8]} />
          </mesh>

          {/* Glasses for male teacher */}
          {variant === "maleTeacher" && (
            <group position={[0, 0.26, 0.205]}>
              <mesh position={[-0.072, 0, 0]} material={materials.frame}>
                <torusGeometry args={[0.042, 0.008, 6, 16]} />
              </mesh>
              <mesh position={[0.072, 0, 0]} material={materials.frame}>
                <torusGeometry args={[0.042, 0.008, 6, 16]} />
              </mesh>
              <mesh position={[0, 0, 0]} material={materials.frame}>
                <boxGeometry args={[0.06, 0.01, 0.01]} />
              </mesh>
            </group>
          )}

          {/* Bindi for female teacher */}
          {variant === "femaleTeacher" && (
            <mesh position={[0, 0.31, 0.202]} material={materials.accent}>
              <sphereGeometry args={[0.014, 8, 8]} />
            </mesh>
          )}

          {/* Mouth */}
          <mesh ref={mouthRef} position={[0, 0.175, 0.192]} material={materials.mouth}>
            <boxGeometry args={[0.075, 0.022, 0.02]} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
