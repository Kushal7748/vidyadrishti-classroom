import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useLessonStore } from "../../store/useLessonStore";
import { SEATS, USER_SEAT } from "./seatCoords";

const SUBJECT_THEMES = {
  Science: { accent: "#0d9488", wallTint: "#f2f9f7", trim: "#115e59" },
  Math: { accent: "#d97706", wallTint: "#fdf8ee", trim: "#92400e" },
  Mathematics: { accent: "#d97706", wallTint: "#fdf8ee", trim: "#92400e" },
  English: { accent: "#e11d48", wallTint: "#fdf4f5", trim: "#9f1239" },
  Hindi: { accent: "#ea580c", wallTint: "#fff7ed", trim: "#9a3412" },
  EVS: { accent: "#16a34a", wallTint: "#f3faf4", trim: "#166534" },
};

/**
 * Lightweight, instanced procedural 3D classroom environment.
 * Replaces multi-megabyte GLB downloads with instant Three.js geometry,
 * subject-aware theming, sunlit windows, desks, and animated ceiling fans.
 */
export function Classroom(props) {
  const subject = useLessonStore((s) => s.config?.subject || "Science");
  const theme = SUBJECT_THEMES[subject] || SUBJECT_THEMES.Science;
  const fanRef = useRef();
  const desksRef = useRef();
  const legsRef = useRef();

  const deskCoords = useMemo(() => [...SEATS, USER_SEAT], []);

  const materials = useMemo(() => {
    const floor = new THREE.MeshStandardMaterial({ color: "#d6b892", roughness: 0.85, metalness: 0.02 });
    const wall = new THREE.MeshStandardMaterial({ color: theme.wallTint, roughness: 0.9 });
    const wainscot = new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.8 });
    const trim = new THREE.MeshStandardMaterial({ color: theme.trim, roughness: 0.65 });
    const accent = new THREE.MeshStandardMaterial({ color: theme.accent, roughness: 0.55 });
    const wood = new THREE.MeshStandardMaterial({ color: "#b47b48", roughness: 0.65 });
    const darkMetal = new THREE.MeshStandardMaterial({ color: "#334155", roughness: 0.45, metalness: 0.45 });
    const windowSky = new THREE.MeshBasicMaterial({ color: "#bae6fd" });
    const ceiling = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.95 });
    const paper = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8 });
    return { floor, wall, wainscot, trim, accent, wood, darkMetal, windowSky, ceiling, paper };
  }, [theme]);

  const sharedGeos = useMemo(() => {
    return {
      deskTop: new THREE.BoxGeometry(6.2, 0.35, 2.6),
      deskLeg: new THREE.CylinderGeometry(0.14, 0.14, 4.3, 8),
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (desksRef.current) {
      deskCoords.forEach(([x, , z], idx) => {
        dummy.position.set(x, 4.3, z - 2.3);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        desksRef.current.setMatrixAt(idx, dummy.matrix);
      });
      desksRef.current.instanceMatrix.needsUpdate = true;
    }

    if (legsRef.current) {
      let legIdx = 0;
      const offsets = [
        [-2.7, -1.0],
        [2.7, -1.0],
        [-2.7, 1.0],
        [2.7, 1.0],
      ];
      deskCoords.forEach(([x, , z]) => {
        offsets.forEach(([ox, oz]) => {
          dummy.position.set(x + ox, 2.15, z - 2.3 + oz);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          legsRef.current.setMatrixAt(legIdx++, dummy.matrix);
        });
      });
      legsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [deskCoords]);

  useEffect(() => {
    return () => {
      Object.values(materials).forEach((m) => m.dispose());
      Object.values(sharedGeos).forEach((g) => g.dispose());
    };
  }, [materials, sharedGeos]);

  useFrame((_, delta) => {
    if (fanRef.current) {
      fanRef.current.rotation.y += delta * 2.2;
    }
  });

  return (
    <group {...props} name="procedural-classroom">
      {/* Floor */}
      <mesh position={[0, -0.1, 0]} rotation={[-Math.PI / 2, 0, 0]} material={materials.floor}>
        <planeGeometry args={[46, 38]} />
      </mesh>

      {/* Ceiling */}
      <mesh position={[0, 16.5, 0]} rotation={[Math.PI / 2, 0, 0]} material={materials.ceiling}>
        <planeGeometry args={[46, 38]} />
      </mesh>

      {/* Front wall behind Whiteboard (World z = -17.3) */}
      <mesh position={[0, 8.25, -17.3]} material={materials.wall}>
        <boxGeometry args={[46, 16.5, 0.4]} />
      </mesh>
      <mesh position={[0, 2.2, -17.05]} material={materials.wainscot}>
        <boxGeometry args={[46, 4.4, 0.12]} />
      </mesh>
      {/* Subject-themed accent strip along top of front wall */}
      <mesh position={[0, 14.6, -17.02]} material={materials.accent}>
        <boxGeometry args={[46, 0.65, 0.14]} />
      </mesh>

      {/* Whiteboard frame around world [0, 0.6, -16.6] -> local [0, 8.6, -16.9] */}
      <group position={[0, 8.6, -16.9]}>
        <mesh position={[0, 0, -0.05]} material={materials.wood}>
          <boxGeometry args={[13.7, 7.2, 0.2]} />
        </mesh>
        {/* Marker tray */}
        <mesh position={[0, -3.55, 0.35]} material={materials.trim}>
          <boxGeometry args={[13.4, 0.25, 0.6]} />
        </mesh>
      </group>

      {/* Back wall */}
      <mesh position={[0, 8.25, 18.2]} material={materials.wall}>
        <boxGeometry args={[46, 16.5, 0.4]} />
      </mesh>

      {/* Left & Right Walls */}
      <mesh position={[-22.5, 8.25, 0.4]} rotation={[0, Math.PI / 2, 0]} material={materials.wall}>
        <boxGeometry args={[36, 16.5, 0.4]} />
      </mesh>
      <mesh position={[22.5, 8.25, 0.4]} rotation={[0, -Math.PI / 2, 0]} material={materials.wall}>
        <boxGeometry args={[36, 16.5, 0.4]} />
      </mesh>

      {/* Sunlit classroom windows on Left and Right walls */}
      {[-9, 0, 9].map((zPos) => (
        <group key={`win-pair-${zPos}`}>
          <group position={[-22.15, 9.2, zPos]} rotation={[0, Math.PI / 2, 0]}>
            <mesh material={materials.wood}>
              <boxGeometry args={[5.4, 4.8, 0.25]} />
            </mesh>
            <mesh position={[0, 0, 0.08]} material={materials.windowSky}>
              <planeGeometry args={[4.7, 4.1]} />
            </mesh>
          </group>
          <group position={[22.15, 9.2, zPos]} rotation={[0, -Math.PI / 2, 0]}>
            <mesh material={materials.wood}>
              <boxGeometry args={[5.4, 4.8, 0.25]} />
            </mesh>
            <mesh position={[0, 0, 0.08]} material={materials.windowSky}>
              <planeGeometry args={[4.7, 4.1]} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Instanced Student Desks (all 6 classmates + user desk) */}
      <instancedMesh ref={desksRef} args={[sharedGeos.deskTop, materials.wood, deskCoords.length]} />
      <instancedMesh ref={legsRef} args={[sharedGeos.deskLeg, materials.darkMetal, deskCoords.length * 4]} />

      {/* User's open notebook & pencil on center 2nd-row desk */}
      <group position={[USER_SEAT[0], 4.5, USER_SEAT[2] - 2.2]}>
        <mesh position={[0, 0.04, 0]} material={materials.paper}>
          <boxGeometry args={[1.6, 0.06, 1.1]} />
        </mesh>
        <mesh position={[1.15, 0.05, 0.1]} rotation={[0, 0.35, Math.PI / 2]} material={materials.accent}>
          <cylinderGeometry args={[0.04, 0.04, 0.9, 6]} />
        </mesh>
      </group>

      {/* Teacher's podium & globe front-left */}
      <group position={[-12, 0, -10.5]}>
        <mesh position={[0, 2.4, 0]} material={materials.wood}>
          <boxGeometry args={[4.2, 4.8, 2.2]} />
        </mesh>
        <mesh position={[1.2, 5.2, 0.2]} material={materials.accent}>
          <sphereGeometry args={[0.55, 16, 16]} />
        </mesh>
        <mesh position={[1.2, 4.9, 0.2]} material={materials.darkMetal}>
          <cylinderGeometry args={[0.08, 0.3, 0.4, 10]} />
        </mesh>
      </group>

      {/* Classroom Notice Board on Front-Right */}
      <group position={[14.5, 8.8, -16.95]}>
        <mesh material={materials.wood}>
          <boxGeometry args={[5.8, 4.2, 0.18]} />
        </mesh>
        <mesh position={[0, 0, 0.1]} material={materials.accent}>
          <planeGeometry args={[5.2, 3.6]} />
        </mesh>
      </group>

      {/* Gently spinning ceiling fan */}
      <group position={[0, 15.6, -2]}>
        <mesh position={[0, 0.45, 0]} material={materials.darkMetal}>
          <cylinderGeometry args={[0.14, 0.14, 0.9, 10]} />
        </mesh>
        <group ref={fanRef}>
          <mesh material={materials.darkMetal}>
            <cylinderGeometry args={[0.55, 0.55, 0.25, 14]} />
          </mesh>
          {[0, (2 * Math.PI) / 3, (4 * Math.PI) / 3].map((ang, i) => (
            <group key={i} rotation={[0, ang, 0]}>
              <mesh position={[1.9, 0, 0]} material={materials.trim}>
                <boxGeometry args={[3.1, 0.06, 0.48]} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
    </group>
  );
}
