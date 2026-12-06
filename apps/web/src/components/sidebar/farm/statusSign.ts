import type { FarmActivity } from "./farmModel";

type Pixel = (
  color: string,
  x: number,
  y: number,
  width: number,
  height: number,
  pulsing?: boolean,
) => void;

export function statusSign(activity: FarmActivity, pixel: Pixel) {
  pixel("#10212b", 4, -26, 20, 20);
  pixel("#52646b", 5, -25, 18, 0.5);
  if (activity === "rest") {
    pixel("#dcece6", 8, -23, 12, 15);
    pixel("#10212b", 9, -22, 10, 13);
    pixel("#a0f1ba", 10, -16, 2, 2);
    pixel("#a0f1ba", 12, -14, 2, 2);
    pixel("#a0f1ba", 14, -16, 2, 2);
    pixel("#a0f1ba", 16, -18, 2, 2);
    pixel("#a0f1ba", 18, -20, 1, 2);
  } else {
    pixel("#ffdc83", 9, -23, 9, 2, true);
    pixel("#ffdc83", 7, -21, 2, 3, true);
    pixel("#ffdc83", 18, -21, 2, 4, true);
    pixel("#ffdc83", 16, -17, 3, 2, true);
    pixel("#ffdc83", 12, -15, 5, 2, true);
    pixel("#ffdc83", 12, -13, 2, 2, true);
    pixel("#ffdc83", 12, -9, 2, 2, true);
  }
}
