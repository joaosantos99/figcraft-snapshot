import type { Affine, Point } from "@/src/fig/geometry";

/** One cubic Bézier from the previous point to `to`, with control points `c1` and `c2`. */
export interface Cubic {
  readonly c1: Point;
  readonly c2: Point;
  readonly to: Point;
}

/** One run of an SVG shape's outline: where it starts, its cubics, and whether it closes. */
export interface Subpath {
  readonly start: Point;
  readonly cubics: readonly Cubic[];
  readonly closed: boolean;
}

/** A box measured in some coordinate space. */
export interface Bounds {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** How far a cubic's ends sit from a quarter oval's centre, for four of them to make the oval. */
const OVAL_K = 0.5522847498307936;

const NUMBER = String.raw`[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?`;
const TOKEN = new RegExp(`${NUMBER}|[MmLlHhVvCcSsQqTtAaZz]`, "gu");
const ARGUMENT = new RegExp(NUMBER, "gu");
const isCommand = (token: string): boolean => /^[a-zA-Z]$/u.test(token);

/** The item at `index`, when there is one to have. */
const item = <T>(list: readonly T[] | null | undefined, index: number): T => {
  const value = list?.at(index);
  if (value === undefined) {
    throw new Error(`nothing at ${index}`);
  }
  return value;
};

/** A path whose data the parser couldn't follow (a missing number, a draw before the first M). */
class PathError extends Error {
  override name = "PathError";
}

/** Applies `m` to a point: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export const applyAffine = (m: Affine, [x, y]: Point): Point => [
  m[0] * x + m[2] * y + m[4],
  m[1] * x + m[3] * y + m[5],
];

/** The affine of `m` after `n`: what `n` does first and `m` second. */
export const compose = (m: Affine, n: Affine): Affine => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];

const IDENTITY: Affine = [1, 0, 0, 1, 0, 0];

/**
 * SVG path data as subpaths of cubics: lines are cubics with their controls on the line, quadratic
 * Béziers become cubics, and arcs become as many cubics as no slice spans more than 90°. `null`
 * when the data is malformed, so the caller can fall back to rasterizing.
 */
/** The point the other side of `p` from `control`, for the S and T commands' reflections. */
const reflect = (control: Point, p: Point): Point => [
  2 * p[0] - control[0],
  2 * p[1] - control[1],
];

/** The angle from one axis vector to another, signed the way arcs sweep. */
const angleBetween = (ux: number, uy: number, vx: number, vy: number): number =>
  Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);

// oxlint-disable-next-line complexity
export const parsePath = (d: string): Subpath[] | null => {
  const tokens = d.match(TOKEN);
  if (!tokens) {
    return null;
  }
  const out: { start: Point; cubics: Cubic[]; closed: boolean }[] = [];
  let cur: { start: Point; cubics: Cubic[]; closed: boolean } | null = null;
  const current = (): {
    start: Point;
    cubics: Cubic[];
    closed: boolean;
  } | null => cur;
  const closed = (): Point | null => closedAt;
  let at: Point = [0, 0];
  // The last cubic's second control, for `S`; the last quadratic's control, for `T`.
  let lineControl: Point | null = null;
  let quadControl: Point | null = null;
  let command = "";
  let i = 0;
  let closedAt: Point | null = null;

  const lineControlAt = (): Point | null => lineControl;
  const quadControlAt = (): Point | null => quadControl;

  const readNumber = (): number => {
    const token = tokens[i];
    if (token === undefined || isCommand(token)) {
      throw new PathError("missing number");
    }
    i += 1;
    return Number.parseFloat(token);
  };
  // An arc's flags are one character each and may run into what follows (`a2 2 0 0122 17`
  // is flags 0 and 1, then 22 17), so a flag takes the token's first character only.
  const readFlag = (): boolean => {
    const token = tokens[i];
    const flag = token?.[0];
    if (token === undefined || (flag !== "0" && flag !== "1")) {
      throw new PathError("missing flag");
    }
    if (token.length === 1) {
      i += 1;
    } else {
      tokens[i] = token.slice(1);
    }
    return flag === "1";
  };
  const point = (relative: boolean): Point => {
    const x = readNumber();
    const y = readNumber();
    return relative ? [at[0] + x, at[1] + y] : [x, y];
  };
  const open = (
    p: Point
  ): {
    start: Point;
    cubics: Cubic[];
    closed: boolean;
  } => {
    const finished = current();
    if (finished && (finished.cubics.length > 0 || finished.closed)) {
      out.push(finished);
    }
    const fresh = { start: p, cubics: [] as Cubic[], closed: false };
    cur = fresh;
    at = p;
    lineControl = null;
    quadControl = null;
    closedAt = null;
    return fresh;
  };
  const line = (p: Point): void => {
    const resumed = closed();
    const live = current() ?? (resumed === null ? null : open(resumed));
    if (live === null) {
      // Drawing before the first M, where no subpath is open to draw in.
      throw new PathError("drawing before the first M");
    }
    live.cubics.push({ c1: p, c2: p, to: p });
    at = p;
    lineControl = null;
    quadControl = null;
  };
  const cubic = (c1: Point, c2: Point, to: Point): void => {
    const resumed = closed();
    const live = current() ?? (resumed === null ? null : open(resumed));
    if (live === null) {
      throw new PathError("drawing before the first M");
    }
    live.cubics.push({ c1, c2, to });
    at = to;
    lineControl = c2;
    quadControl = null;
  };
  const quadratic = (control: Point, to: Point): void => {
    cubic(
      [
        at[0] + (2 / 3) * (control[0] - at[0]),
        at[1] + (2 / 3) * (control[1] - at[1]),
      ],
      [
        to[0] + (2 / 3) * (control[0] - to[0]),
        to[1] + (2 / 3) * (control[1] - to[1]),
      ],
      to
    );
    quadControl = control;
    lineControl = null;
  };

  /** The cubics of an arc joining `from` to `to`, in the endpoint parameterization. */
  const arc = (
    from: Point,
    to: Point,
    radiusX: number,
    radiusY: number,
    degrees: number,
    largeArc: boolean,
    sweep: boolean
  ): Cubic[] => {
    if (radiusX === 0 || radiusY === 0) {
      return [{ c1: to, c2: to, to }];
    }
    let rx = Math.abs(radiusX);
    let ry = Math.abs(radiusY);
    const phi = (degrees * Math.PI) / 180;
    const cos = Math.cos(phi);
    const sin = Math.sin(phi);
    const halfX = (from[0] - to[0]) / 2;
    const halfY = (from[1] - to[1]) / 2;
    const x1 = cos * halfX + sin * halfY;
    const y1 = -sin * halfX + cos * halfY;
    const reach = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
    if (reach > 1) {
      const scale = Math.sqrt(reach);
      rx *= scale;
      ry *= scale;
    }
    const sign = largeArc === sweep ? -1 : 1;
    const denominator = rx * rx * y1 * y1 + ry * ry * x1 * x1;
    const factor =
      denominator === 0
        ? 0
        : sign * Math.sqrt(Math.max((rx * rx * ry * ry) / denominator - 1, 0));
    // The centre in the rotated frame, then in user space.
    const cx1 = (factor * rx * y1) / ry;
    const cy1 = (-factor * ry * x1) / rx;
    const centreX = cos * cx1 - sin * cy1 + (from[0] + to[0]) / 2;
    const centreY = sin * cx1 + cos * cy1 + (from[1] + to[1]) / 2;
    const startX = (x1 - cx1) / rx;
    const startY = (y1 - cy1) / ry;
    let theta = angleBetween(1, 0, startX, startY);
    let delta = angleBetween(
      startX,
      startY,
      (-x1 - cx1) / rx,
      (-y1 - cy1) / ry
    );
    if (!sweep && delta > 0) {
      delta -= 2 * Math.PI;
    }
    if (sweep && delta < 0) {
      delta += 2 * Math.PI;
    }
    const slices = Math.max(1, Math.ceil(Math.abs(delta / (Math.PI / 2))));
    const step = delta / slices;
    const kappa = (4 / 3) * Math.tan(step / 4);
    const cubics: Cubic[] = [];
    for (let slice = 0; slice < slices; slice += 1) {
      const end = theta + step;
      const fromX = rx * Math.cos(theta);
      const fromY = ry * Math.sin(theta);
      const toX = rx * Math.cos(end);
      const toY = ry * Math.sin(end);
      const d1x = -rx * Math.sin(theta) * kappa;
      const d1y = ry * Math.cos(theta) * kappa;
      const d2x = -rx * Math.sin(end) * kappa;
      const d2y = ry * Math.cos(end) * kappa;
      cubics.push({
        c1: [
          centreX + cos * (fromX + d1x) - sin * (fromY + d1y),
          centreY + sin * (fromX + d1x) + cos * (fromY + d1y),
        ],
        c2: [
          centreX + cos * (toX - d2x) - sin * (toY - d2y),
          centreY + sin * (toX - d2x) + cos * (toY - d2y),
        ],
        to: [centreX + cos * toX - sin * toY, centreY + sin * toX + cos * toY],
      });
      theta = end;
    }
    return cubics;
  };

  try {
    while (i < tokens.length) {
      const token = item(tokens, i);
      if (isCommand(token)) {
        command = token;
        i += 1;
        if (command === "Z" || command === "z") {
          // Read through `current`, which sees what the closures below wrote to `cur`.
          const live = current();
          if (live && live.cubics.length > 0) {
            live.closed = true;
            out.push(live);
            at = live.start;
            closedAt = live.start;
            cur = null;
          }
          lineControl = null;
          quadControl = null;
          continue;
        }
      } else if (command === "M" || command === "m") {
        command = command === "M" ? "L" : "l";
      } else if (command === "") {
        return null;
      }
      const relative = command === command.toLowerCase();
      switch (command.toUpperCase()) {
        case "M": {
          open(point(relative));
          break;
        }
        case "L": {
          line(point(relative));
          break;
        }
        case "H": {
          line([relative ? at[0] + readNumber() : readNumber(), at[1]]);
          break;
        }
        case "V": {
          line([at[0], relative ? at[1] + readNumber() : readNumber()]);
          break;
        }
        case "C": {
          const c1 = point(relative);
          const c2 = point(relative);
          const to = point(relative);
          cubic(c1, c2, to);
          break;
        }
        case "S": {
          const c2 = point(relative);
          const to = point(relative);
          const last = lineControlAt();
          cubic(last ? reflect(last, at) : at, c2, to);
          break;
        }
        case "Q": {
          const control = point(relative);
          const to = point(relative);
          quadratic(control, to);
          break;
        }
        case "T": {
          const last = quadControlAt();
          const control = last ? reflect(last, at) : at;
          const to = point(relative);
          quadratic(control, to);
          break;
        }
        case "A": {
          const rx = readNumber();
          const ry = readNumber();
          const rotation = readNumber();
          const largeArc = readFlag();
          const sweep = readFlag();
          const to = point(relative);
          for (const piece of arc(at, to, rx, ry, rotation, largeArc, sweep)) {
            cubic(piece.c1, piece.c2, piece.to);
          }
          break;
        }
        default: {
          return null;
        }
      }
    }
    const last = current();
    if (last && (last.cubics.length > 0 || last.closed)) {
      out.push(last);
    }
    return out;
  } catch (error) {
    if (error instanceof PathError) {
      return null;
    }
    throw error;
  }
};

const attr = (get: (name: string) => string | null, name: string): number => {
  const value = Number.parseFloat(get(name) ?? "");
  return Number.isFinite(value) ? value : 0;
};

/** A whole oval as four cubics: right to bottom, bottom to left, left to top, top to right. */
const ovalCubics = (
  cx: number,
  cy: number,
  rx: number,
  ry: number
): Cubic[] => {
  const kx = rx * OVAL_K;
  const ky = ry * OVAL_K;
  return [
    {
      c1: [cx + rx, cy + ky],
      c2: [cx + kx, cy + ry],
      to: [cx, cy + ry],
    },
    {
      c1: [cx - kx, cy + ry],
      c2: [cx - rx, cy + ky],
      to: [cx - rx, cy],
    },
    {
      c1: [cx - rx, cy - ky],
      c2: [cx - kx, cy - ry],
      to: [cx, cy - ry],
    },
    {
      c1: [cx + kx, cy - ry],
      c2: [cx + rx, cy - ky],
      to: [cx + rx, cy],
    },
  ];
};

/** A whole oval as one closed subpath, starting at its right. */
const oval = (cx: number, cy: number, rx: number, ry: number): Subpath => ({
  start: [cx + rx, cy],
  closed: true,
  cubics: ovalCubics(cx, cy, rx, ry),
});

/** A rounded or square rect as one closed subpath. */
const rectPath = (get: (name: string) => string | null): Subpath[] | null => {
  const x = attr(get, "x");
  const y = attr(get, "y");
  const w = attr(get, "width");
  const h = attr(get, "height");
  if (!(w > 0) || !(h > 0)) {
    return null;
  }
  let rx = Number.parseFloat(get("rx") ?? "");
  let ry = Number.parseFloat(get("ry") ?? "");
  if (Number.isNaN(rx) && Number.isNaN(ry)) {
    rx = 0;
    ry = 0;
  } else if (Number.isNaN(rx)) {
    rx = ry;
  } else if (Number.isNaN(ry)) {
    ry = rx;
  }
  rx = Math.min(Math.max(rx, 0), w / 2);
  ry = Math.min(Math.max(ry, 0), h / 2);
  const start: Point = [x + rx, y];
  const cubics: Cubic[] = [];
  const edge = (to: Point): void => {
    cubics.push({ c1: to, c2: to, to });
  };
  // The oval's four turns, each taken from where the edges meet it: without a radius, the four
  // edges themselves close the rect.
  const corner = (cx: number, cy: number, turn: number): Cubic =>
    item(ovalCubics(cx, cy, rx, ry), turn);
  edge([x + w - rx, y]);
  if (rx > 0 && ry > 0) {
    cubics.push(corner(x + w - rx, y + ry, 3));
  }
  edge([x + w, y + h - ry]);
  if (rx > 0 && ry > 0) {
    cubics.push(corner(x + w - rx, y + h - ry, 0));
  }
  edge([x + rx, y + h]);
  if (rx > 0 && ry > 0) {
    cubics.push(corner(x + rx, y + h - ry, 1));
  }
  edge([x, y + ry]);
  if (rx > 0 && ry > 0) {
    cubics.push(corner(x + rx, y + ry, 2));
  }
  return [{ start, cubics, closed: true }];
};

/** A polygon (closed) or polyline (open) as one subpath through its points. */
const pointsPath = (
  tag: string,
  get: (name: string) => string | null
): Subpath[] | null => {
  const points = (get("points") ?? "").match(ARGUMENT);
  if (!points || points.length < 4 || points.length % 2 !== 0) {
    return null;
  }
  const numbers = points.map(Number.parseFloat);
  const start: Point = [item(numbers, 0), item(numbers, 1)];
  const cubics: Cubic[] = [];
  for (let p = 2; p < numbers.length; p += 2) {
    const to: Point = [item(numbers, p), item(numbers, p + 1)];
    cubics.push({ c1: to, c2: to, to });
  }
  return cubics.length > 0
    ? [{ start, cubics, closed: tag === "polygon" }]
    : null;
};

/** An SVG shape element (rect, circle, …) as the subpaths its geometry draws. */
export const shapePath = (
  tag: string,
  get: (name: string) => string | null
): Subpath[] | null => {
  switch (tag) {
    case "path": {
      const d = get("d");
      return d === null ? null : parsePath(d);
    }
    case "rect": {
      return rectPath(get);
    }
    case "circle": {
      const r = attr(get, "r");
      return r > 0 ? [oval(attr(get, "cx"), attr(get, "cy"), r, r)] : null;
    }
    case "ellipse": {
      const rx = attr(get, "rx");
      const ry = attr(get, "ry");
      return rx > 0 && ry > 0
        ? [oval(attr(get, "cx"), attr(get, "cy"), rx, ry)]
        : null;
    }
    case "line": {
      const start: Point = [attr(get, "x1"), attr(get, "y1")];
      const to: Point = [attr(get, "x2"), attr(get, "y2")];
      return [{ start, cubics: [{ c1: to, c2: to, to }], closed: false }];
    }
    case "polygon":
    case "polyline": {
      return pointsPath(tag, get);
    }
    default: {
      return null;
    }
  }
};

const rad = (deg: number): number => (deg * Math.PI) / 180;

/** The affine of `rotate(…)` with its optional centre. */
const rotateAffine = (args: number[]): Affine | null => {
  if (args.length !== 1 && args.length !== 3) {
    return null;
  }
  const angle = rad(item(args, 0));
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const turn: Affine = [cos, sin, -sin, cos, 0, 0];
  const [x = 0, y = 0] = args.slice(1);
  if (args.length === 3) {
    return compose(compose([1, 0, 0, 1, x, y], turn), [1, 0, 0, 1, -x, -y]);
  }
  return turn;
};

/** The affine of one SVG `transform` attribute's function, or `null` for one it doesn't know. */
const transformFunction = (name: string, args: number[]): Affine | null => {
  const [first = 0, second = 0] = args;
  switch (name) {
    case "matrix": {
      return args.length === 6
        ? [
            item(args, 0),
            item(args, 1),
            item(args, 2),
            item(args, 3),
            item(args, 4),
            item(args, 5),
          ]
        : null;
    }
    case "translate": {
      return args.length === 1 || args.length === 2
        ? [1, 0, 0, 1, first, second]
        : null;
    }
    case "scale": {
      return args.length === 1 || args.length === 2
        ? [first, 0, 0, args.length === 1 ? first : second, 0, 0]
        : null;
    }
    case "rotate": {
      return rotateAffine(args);
    }
    case "skewX": {
      const [deg = 0] = args;
      return args.length === 1 ? [1, 0, Math.tan(rad(deg)), 1, 0, 0] : null;
    }
    case "skewY": {
      const [deg = 0] = args;
      return args.length === 1 ? [1, Math.tan(rad(deg)), 0, 1, 0, 0] : null;
    }
    default: {
      return null;
    }
  }
};

/** The affine of an SVG `transform` attribute: its functions, left to right. Unknown ones pass. */
export const parseTransform = (text: string | null): Affine => {
  if (text === null || text === "") {
    return IDENTITY;
  }
  let m: Affine = IDENTITY;
  const functions =
    /(?<name>matrix|translate|scale|rotate|skewX|skewY)\s*\((?<args>[^)]*)\)/gu;
  for (const { groups } of text.matchAll(functions)) {
    const name = groups?.name ?? "";
    const argsText = groups?.args ?? "";
    const args = [...argsText.matchAll(ARGUMENT)].map((arg) =>
      Number.parseFloat(arg[0])
    );
    const one = transformFunction(name, args);
    if (one) {
      m = compose(m, one);
    }
  }
  return m;
};

/** The subpaths with `m` applied to their points (their cubics go along). */
export const transformSubpaths = (
  subs: readonly Subpath[],
  m: Affine
): Subpath[] =>
  subs.map((sub) => ({
    start: applyAffine(m, sub.start),
    closed: sub.closed,
    cubics: sub.cubics.map((c) => ({
      c1: applyAffine(m, c.c1),
      c2: applyAffine(m, c.c2),
      to: applyAffine(m, c.to),
    })),
  }));

/** The cubic's axis value at `t`. */
const cubicAt = (
  t: number,
  p0: number,
  p1: number,
  p2: number,
  p3: number
): number => {
  const mt = 1 - t;
  return (
    mt * mt * mt * p0 +
    3 * mt * mt * t * p1 +
    3 * mt * t * t * p2 +
    t * t * t * p3
  );
};

/** The cubic's axis values where its curve turns, between its ends. */
const extremes = (p0: number, p1: number, p2: number, p3: number): number[] => {
  const values = [p0, p3];
  const a = 3 * (-p0 + 3 * p1 - 3 * p2 + p3);
  const b = 6 * (p0 - 2 * p1 + p2);
  const c = 3 * (p1 - p0);
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) > 1e-12) {
      const t = -c / b;
      if (t > 0 && t < 1) {
        values.push(cubicAt(t, p0, p1, p2, p3));
      }
    }
  } else {
    const disc = b * b - 4 * a * c;
    if (disc >= 0) {
      const sq = Math.sqrt(disc);
      for (const t of [(-b + sq) / (2 * a), (-b - sq) / (2 * a)]) {
        if (t > 0 && t < 1) {
          values.push(cubicAt(t, p0, p1, p2, p3));
        }
      }
    }
  }
  return values;
};

/** The box that exactly holds the subpaths: curve extremes, not just control points. */
export const boundsOf = (subs: readonly Subpath[]): Bounds => {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const sub of subs) {
    for (const point of [sub.start, ...sub.cubics.map((c) => c.to)]) {
      minX = Math.min(minX, point[0]);
      minY = Math.min(minY, point[1]);
      maxX = Math.max(maxX, point[0]);
      maxY = Math.max(maxY, point[1]);
    }
    for (const cubic of sub.cubics) {
      minX = Math.min(
        minX,
        ...extremes(sub.start[0], cubic.c1[0], cubic.c2[0], cubic.to[0])
      );
      maxX = Math.max(
        maxX,
        ...extremes(sub.start[0], cubic.c1[0], cubic.c2[0], cubic.to[0])
      );
      minY = Math.min(
        minY,
        ...extremes(sub.start[1], cubic.c1[1], cubic.c2[1], cubic.to[1])
      );
      maxY = Math.max(
        maxY,
        ...extremes(sub.start[1], cubic.c1[1], cubic.c2[1], cubic.to[1])
      );
    }
  }
  if (!Number.isFinite(minX)) {
    return { x: 0, y: 0, w: 0, h: 0 };
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
};
