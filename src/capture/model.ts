import type { Affine, Point } from "@/src/fig/geometry";

/** A colour with each channel from 0 to 1. */
export interface Rgba {
  readonly r: number;
  readonly g: number;
  readonly b: number;
  readonly a: number;
}

/** How an image fills its layer: cover, contain, stretched to the box, or tiled. */
export type ScaleMode = "FILL" | "FIT" | "STRETCH" | "TILE";

/** One colour stop of a gradient, at a position from 0 to 1 along it. */
export interface GradientStop {
  readonly color: Rgba;
  readonly position: number;
}

/** One fill of a layer: a solid colour, a linear or radial gradient, or an image. */
export type Paint =
  | { readonly type: "SOLID"; readonly color: Rgba; readonly opacity: number }
  | {
      readonly type: "GRADIENT_LINEAR" | "GRADIENT_RADIAL";
      readonly stops: readonly GradientStop[];
      readonly transform: Affine;
      readonly opacity: number;
    }
  | {
      readonly type: "IMAGE";
      readonly hashHex: string;
      readonly scaleMode: ScaleMode;
      readonly opacity: number;
      /** With `STRETCH`: maps the layer's unit box to the image's, placing the image in it. */
      readonly transform?: Affine;
      /** With `TILE`: each tile's size over the image's size in pixels. */
      readonly scale?: number;
    };

/** The image fill of a layer, its bytes stored under `hashHex`. */
export type ImagePaint = Extract<Paint, { readonly type: "IMAGE" }>;

/** A layer's border, or a vector's stroke. */
export interface Stroke {
  readonly color: Rgba;
  readonly weight: number;
  /** Whether the four sides have different widths. */
  readonly independent: boolean;
  /** Top, right, bottom and left widths, when all four sides have a border. */
  readonly weights: readonly [number, number, number, number] | null;
  /** On a vector: the SVG shape's line cap. */
  readonly cap?: "NONE" | "ROUND" | "SQUARE";
  /** On a vector: the SVG shape's line join. */
  readonly join?: "MITER" | "BEVEL" | "ROUND";
  /** On a vector: the SVG shape's dash pattern, in pixels. */
  readonly dash?: readonly number[];
  /** On a frame: where the stroke sits, inside the box (borders) unless set. */
  readonly align?: "INSIDE" | "OUTSIDE";
}

/** One filled area of a vector network: its loops' segments, and how they wind. */
export interface VectorRegion {
  readonly nonZero: boolean;
  readonly loops: readonly (readonly number[])[];
}

/** One point of a vector network. */
export interface VectorVertex {
  readonly x: number;
  readonly y: number;
}

/** One end of a vector network's segment: the vertex it joins and the tangent there. */
export interface VectorSegment {
  readonly a: number;
  readonly ta: Point;
  readonly b: number;
  readonly tb: Point;
}

/** One filled area of a vector network: its loops' segments, and how they wind. */
export interface VectorRegion {
  readonly nonZero: boolean;
  readonly loops: readonly (readonly number[])[];
}

/**
 * The editable shape of a vector layer: vertices, the cubic segments joining them, and the filled
 * regions the closed loops of segments make. Coordinates are in the space of `size`, which
 * FigCraft scales onto the layer's box.
 */
export interface VectorNetwork {
  readonly vertices: readonly VectorVertex[];
  readonly segments: readonly VectorSegment[];
  readonly regions: readonly VectorRegion[];
  readonly size: { readonly w: number; readonly h: number };
}

/** Corner radii: top left, top right, bottom right, bottom left. */
export interface Radius {
  readonly tl: number;
  readonly tr: number;
  readonly br: number;
  readonly bl: number;
}

/** Top, right, bottom, left. */
export type Padding = readonly [number, number, number, number];

/** How auto layout places children along its main axis (`justify-content`). */
export type MainAlign =
  | "MIN"
  | "CENTER"
  | "MAX"
  | "SPACE_BETWEEN"
  | "SPACE_AROUND"
  | "SPACE_EVENLY_CSS";

/** How auto layout places children across its main axis (`align-items`). */
export type CrossAlign = "MIN" | "CENTER" | "MAX" | "BASELINE";

/** `display: flex` as auto layout. */
export interface FlexLayout {
  readonly mode: "HORIZONTAL" | "VERTICAL";
  /** The gap along the main axis. */
  readonly gap: number;
  readonly crossGap: number;
  readonly padding: Padding;
  readonly mainAlign: MainAlign;
  readonly crossAlign: CrossAlign;
  /** Whether children without their own `align-self` stretch across. */
  readonly stretchChildren: boolean;
  readonly wrap: boolean;
  /** `inline-flex`: the frame sizes to its content. */
  readonly hug: boolean;
}

/** `display: grid` as auto layout, its tracks resolved to pixels. */
export interface GridLayout {
  readonly mode: "GRID";
  /** The column gap. */
  readonly gap: number;
  /** The row gap. */
  readonly crossGap: number;
  readonly padding: Padding;
  readonly cols: readonly number[];
  readonly rows: readonly number[];
  /** `grid-template-columns: subgrid`: the columns are the parent grid's, which this spans. */
  readonly subgridCols?: boolean;
  /** `grid-template-rows: subgrid`: the rows are the parent grid's, which this spans. */
  readonly subgridRows?: boolean;
}

/** A frame's auto layout: flex or grid. */
export type Layout = FlexLayout | GridLayout;

/** The first grid track an item sits in, and how many it spans. */
export interface TrackSpan {
  readonly index: number;
  readonly span: number;
}

/** The grid cell an item sits in: its column and row tracks. */
export interface GridAnchor {
  readonly col: TrackSpan;
  readonly row: TrackSpan;
}

/** A length in pixels or as a percentage of the font size. */
// oxlint-disable-next-line typescript/consistent-type-definitions -- kiwi records need the implicit index signature only a type has
export type LengthValue = {
  readonly value: number;
  readonly units: "PIXELS" | "PERCENT";
};

/** How a stretch of text looks: the parts of a text style that can change inside one layer. */
export interface CharacterStyle {
  readonly family: string;
  /** The face's style name, like `Regular`, `SemiBold` or `Bold Italic`. */
  readonly style: string;
  readonly size: number;
  readonly letterSpacing: LengthValue;
  readonly case: "ORIGINAL" | "UPPER" | "LOWER" | "TITLE";
  readonly decoration: "NONE" | "UNDERLINE" | "STRIKETHROUGH";
  readonly color: Rgba;
}

/** A text layer's characters, its own style, and the styled runs inside it. */
export interface TextStyle extends CharacterStyle {
  readonly chars: string;
  readonly paragraphs: number;
  /** Single lines grow in width, wrapped text in height. */
  readonly autoResize: "WIDTH_AND_HEIGHT" | "HEIGHT";
  /** How many lines show before the text ends in an ellipsis (`text-overflow: ellipsis`); 0 for no limit. */
  readonly maxLines: number;
  readonly lineHeight: LengthValue;
  readonly alignH: "LEFT" | "CENTER" | "RIGHT" | "JUSTIFIED";
  /**
   * For each UTF-16 unit of `chars`, 0 for the layer's own style, else 1 + the index of its style
   * in `characterStyles`. Empty when all of it has the layer's style.
   */
  readonly characterStyleIds: readonly number[];
  readonly characterStyles: readonly CharacterStyle[];
}

/** How a layer blends with what is under it, as FigCraft names `mix-blend-mode`s. */
export type BlendMode =
  | "NORMAL"
  | "DARKEN"
  | "MULTIPLY"
  | "LINEAR_BURN"
  | "COLOR_BURN"
  | "LIGHTEN"
  | "SCREEN"
  | "LINEAR_DODGE"
  | "COLOR_DODGE"
  | "OVERLAY"
  | "SOFT_LIGHT"
  | "HARD_LIGHT"
  | "DIFFERENCE"
  | "EXCLUSION"
  | "HUE"
  | "SATURATION"
  | "COLOR"
  | "LUMINOSITY";

/** The kinds of layer the capture makes. */
export type NodeKind = "FRAME" | "TEXT" | "ROUNDED_RECTANGLE" | "VECTOR";

/** A captured layer, positioned relative to its parent layer. */
export interface SnapNode {
  kind: NodeKind;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  /** `mix-blend-mode`. */
  blend: BlendMode;
  fills: Paint[];
  stroke: Stroke | null;
  radius: Radius;
  /** Whether the frame clips its content (`overflow: hidden`). */
  clip: boolean;
  layout: Layout | null;
  /** `position: absolute` or `fixed`. */
  positioned: boolean;
  /** In a flex parent: `flex-grow` \> 0. */
  grow: boolean;
  /** In a flex parent: stretched across. */
  stretch: boolean;
  /** In an auto layout parent and not positioned. */
  flow: boolean;
  gridAnchor: GridAnchor | null;
  /**
   * Where the layer paints among its siblings (`z-index`, positioning), lifted by its
   * descendants' when it starts no stacking context of its own. Orders the children, not saved.
   */
  paintOrder: number;
  children: SnapNode[];
  text: TextStyle | null;
  /** On a VECTOR: the shape's network. */
  network: VectorNetwork | null;
}

/** Square corners. */
export const NO_RADIUS: Radius = { tl: 0, tr: 0, br: 0, bl: 0 };

/**
 * A layer with every field at its default (an empty, unpositioned frame), overridden by `fields`.
 *
 * @param fields - The fields that differ from the defaults.
 * @returns The layer.
 */
export const snapNode = (fields: Partial<SnapNode>) => {
  const node: SnapNode = {
    kind: "FRAME",
    name: "Layer",
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    opacity: 1,
    blend: "NORMAL",
    fills: [],
    stroke: null,
    radius: NO_RADIUS,
    clip: false,
    layout: null,
    positioned: false,
    grow: false,
    stretch: false,
    flow: false,
    gridAnchor: null,
    paintOrder: 0,
    children: [],
    text: null,
    network: null,
    ...fields,
  };

  return node;
};
