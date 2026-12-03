/** Routing cost and score weights. Lower search cost and lower raw score are better. */
export const DEFAULT_WEIGHTS = {
  corridorPerM: 1,
  targetPerM: 1.5,
  roomPerM: 4,
  otherPerM: 4,
  turn: 1.5,
  penetration: 25,
  frameKink: 0.3,
  shortestRoomPerM: 2,
  fewPenFactor: 3,
  wLength: 1,
  wBend: 2,
  wPen: 8,
  wCritical: 0.25,
  wAccess: 12,
  wPreferred: 8
};
