import { useLessonStore } from "../../store/useLessonStore";
import { ProceduralAvatar } from "./ProceduralAvatar";

/**
 * Female AI teacher avatar using lightweight procedural Three.js geometry.
 */
export function FemaleTeacher({ height = 12.6, ...props }) {
  const speaking = useLessonStore((s) => s.speaking);
  const userHandRaised = useLessonStore((s) => s.userHandRaised);
  const pendingDoubt = useLessonStore((s) => s.pendingDoubt);
  const raisedHandStudent = useLessonStore((s) => s.raisedHandStudent);
  const phase = useLessonStore((s) => s.phase);

  const isUserActive = userHandRaised || Boolean(pendingDoubt) || phase === "doubtSolving";

  return (
    <group {...props} name="teacher-female">
      <ProceduralAvatar
        variant="femaleTeacher"
        height={height}
        shirtColor="#e05a2b"
        accentColor="#065f46"
        hairColor="#1c1917"
        skinColor="#efc099"
        speaking={speaking}
        isUserActive={isUserActive}
        raisedHandStudent={raisedHandStudent}
      />
    </group>
  );
}
