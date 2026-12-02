import { useLessonStore } from "../../store/useLessonStore";
import { ProceduralAvatar } from "./ProceduralAvatar";

/**
 * Male AI teacher avatar using lightweight procedural Three.js geometry.
 */
export function Teacher({ height = 12.6, ...props }) {
  const speaking = useLessonStore((s) => s.speaking);
  const userHandRaised = useLessonStore((s) => s.userHandRaised);
  const pendingDoubt = useLessonStore((s) => s.pendingDoubt);
  const raisedHandStudent = useLessonStore((s) => s.raisedHandStudent);
  const phase = useLessonStore((s) => s.phase);

  const isUserActive = userHandRaised || Boolean(pendingDoubt) || phase === "doubtSolving";

  return (
    <group {...props} name="teacher-male">
      <ProceduralAvatar
        variant="maleTeacher"
        height={height}
        shirtColor="#1d4ed8"
        accentColor="#f59e0b"
        hairColor="#1e293b"
        skinColor="#eab68d"
        speaking={speaking}
        isUserActive={isUserActive}
        raisedHandStudent={raisedHandStudent}
      />
    </group>
  );
}
