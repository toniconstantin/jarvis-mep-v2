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
  wPreferred: 8,
  // P33 cooperative ZUL/ABL routing: the second system pays for crossing or
  // running on top of the first one (A* search cost and variant score)
  crossOther: 6,
  alongOtherPerM: 4,
  // P44: ZUL and ABL run side by side: centre distance of parallel runs at routing time (≈ two ducts + 100 mm)
  sideBySideM: 0.5,
  // P44: fallback only (a terminal is unreachable otherwise): cost per m of running along an occupied duct
  occupiedPerM: 200,
  wCross: 6
};
