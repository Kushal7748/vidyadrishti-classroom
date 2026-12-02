import { useLessonStore } from "../../store/useLessonStore";
import { ProceduralAvatar } from "./ProceduralAvatar";
import { SEATS } from "./seatCoords";

const STUDENT_SHIRTS = ["#fb7185", "#38bdf8", "#4ade80", "#fbbf24", "#a78bfa", "#fb923c"];
const STUDENT_SKINS = ["#f1c29b", "#e0a97f", "#f5cba7", "#d99b6c", "#eab68d", "#f3c7a2"];
const STUDENT_HAIR = ["#1e293b", "#292524", "#0f172a", "#3f2e21", "#1c1917", "#27272a"];
const SEAT_SINK = 1.6;

function Student({ index, name }) {
  const raisedHandStudent = useLessonStore((s) => s.raisedHandStudent);
  const userHandRaised = useLessonStore((s) => s.userHandRaised);
  const pendingDoubt = useLessonStore((s) => s.pendingDoubt);
  const phase = useLessonStore((s) => s.phase);

  const isAsking = raisedHandStudent === index;
  const isUserActive = userHandRaised || Boolean(pendingDoubt) || phase === "doubtSolving";
  const [x, y, z] = SEATS[index % SEATS.length];
  // Face the front whiteboard (-Z). Since ProceduralAvatar faces +Z, add PI so it faces -Z.
  const faceBoard = Math.atan2(-0.4 * x, -16 - z) + Math.PI;

  return (
    <group position={[x, y - SEAT_SINK, z]} rotation={[0, faceBoard, 0]} name={`student-${name}`}>
      <ProceduralAvatar
        variant="student"
        height={8.8 + (index % 3) * 0.3}
        shirtColor={STUDENT_SHIRTS[index % STUDENT_SHIRTS.length]}
        accentColor="#ffffff"
        skinColor={STUDENT_SKINS[index % STUDENT_SKINS.length]}
        hairColor={STUDENT_HAIR[index % STUDENT_HAIR.length]}
        isSeated
        isAsking={isAsking}
        isUserActive={isUserActive}
        raisedHandStudent={raisedHandStudent}
        studentIndex={index}
      />
    </group>
  );
}

export function Students() {
  const config = useLessonStore((s) => s.config);
  const names = config?.studentNames ?? [];
  return (
    <group>
      {names.map((name, i) => (
        <Student key={name + i} index={i} name={name} />
      ))}
    </group>
  );
}
