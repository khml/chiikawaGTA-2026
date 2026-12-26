import { createCourse } from "../src/race/course.ts";

export const course = createCourse({
  id: "coast",
  name: "サンセットコースト",
  half: 5.5,
  start: 38,
  points: [[0, -41], [0, 0], [0, 34], [16, 55], [43, 48], [51, 24],
    [37, -3], [51, -27], [49, -53], [25, -65]],
});
