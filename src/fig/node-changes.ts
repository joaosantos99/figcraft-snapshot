import type {
  Layout,
  Paint,
  Rgba,
  SnapNode,
  TextStyle,
} from "@/src/capture/model";
import {
  AUX,
  DOCUMENT_SESSION,
  LAYERS,
  color,
  guid,
  matrix,
  position,
  translate,
  vector,
} from "@/src/fig/fields";
import type { Guid } from "@/src/fig/fields";
import type { KiwiRecord } from "@/src/fig/kiwi/encode";
import { encodeNetwork } from "@/src/fig/vector-blob";

const MAX_DEPTH = 250;
const MAX_CHARACTERS = 100_000;

const EXPORTER_TEXT_LAYOUT_VERSIONS = {
  textUserLayoutVersion: 5,
  textExplicitLayoutVersion: 1,
  textBidiVersion: 1,
} as const;

interface Parent {
  readonly guid: Guid;
  readonly layout: Layout | null;
  readonly columnIds: readonly Guid[];
  readonly rowIds: readonly Guid[];
}

const hexBytes = (hex: string) =>
  Uint8Array.from({ length: hex.length / 2 }, (_, i) =>
    Number.parseInt(hex.slice(2 * i, 2 * i + 2), 16)
  );

const solid = (rgba: Rgba) =>
  ({
    type: "SOLID",
    color: rgba,
    opacity: rgba.a,
  }) satisfies Paint;

const paintFields = (paint: Paint) => {
  const base = { visible: true, blendMode: "NORMAL", type: paint.type };

  switch (paint.type) {
    case "SOLID": {
      return {
        ...base,
        color: color(paint.color.r, paint.color.g, paint.color.b, 1),
        opacity: paint.opacity,
      };
    }

    case "GRADIENT_LINEAR":
    case "GRADIENT_RADIAL": {
      return {
        ...base,
        stops: paint.stops.map((stop) => ({
          color: color(stop.color.r, stop.color.g, stop.color.b, stop.color.a),
          position: stop.position,
        })),
        transform: matrix(paint.transform),
        opacity: 1,
      };
    }

    case "IMAGE": {
      return {
        ...base,
        image: { hash: hexBytes(paint.hashHex), name: "" },
        imageScaleMode: paint.scaleMode,
        rotation: 0,
        scale: paint.scale ?? 1,
        transform: paint.transform ? matrix(paint.transform) : undefined,
        opacity: 1,
      };
    }

    default: {
      return base;
    }
  }
};

const strokeFields = (node: SnapNode) => {
  const { stroke } = node;

  if (!stroke) {
    return {};
  }

  const uniform = {
    strokeWeight: stroke.weight,
    strokeAlign: node.kind === "VECTOR" ? "CENTER" : (stroke.align ?? "INSIDE"),
    strokeJoin: stroke.join ?? "MITER",
    strokeCap: stroke.cap ?? "NONE",
    miterLimit: 4,
    dashPattern:
      stroke.dash && stroke.dash.length > 0 ? [...stroke.dash] : undefined,
  };

  if (!stroke.independent || !stroke.weights) {
    return uniform;
  }

  return {
    ...uniform,
    borderStrokeWeightsIndependent: true,
    borderTopWeight: stroke.weights[0],
    borderRightWeight: stroke.weights[1],
    borderBottomWeight: stroke.weights[2],
    borderLeftWeight: stroke.weights[3],
  };
};

const cornerFields = (node: SnapNode) => {
  const { tl, tr, br, bl } = node.radius;
  const rounded = tl !== 0 || tr !== 0 || br !== 0 || bl !== 0;

  if (node.kind === "FRAME" && !rounded) {
    return {};
  }

  const independent = tl !== tr || tl !== br || tl !== bl;

  if (!independent) {
    return { cornerRadius: tl };
  }

  return {
    cornerRadius: tl,
    rectangleCornerRadiiIndependent: true,
    rectangleTopLeftCornerRadius: tl,
    rectangleTopRightCornerRadius: tr,
    rectangleBottomRightCornerRadius: br,
    rectangleBottomLeftCornerRadius: bl,
  };
};

const trackSize = (px: number) => ({
  minSizing: { type: "FIXED", value: px },
  maxSizing: { type: "FIXED", value: px },
});

class TrackIds {
  #next = 0;

  take(count: number) {
    return Array.from({ length: count }, () => {
      this.#next += 1;

      return guid(AUX, this.#next);
    });
  }
}

const autoLayoutFields = (
  layout: Layout,
  columnIds: readonly Guid[],
  rowIds: readonly Guid[]
) => {
  const [top, right, bottom, left] = layout.padding;
  const flex = layout.mode === "GRID" ? null : layout;

  const common = {
    stackMode: layout.mode,
    stackWrap: flex?.wrap === true ? "WRAP" : "NO_WRAP",
    stackHorizontalPadding: left,
    stackVerticalPadding: top,
    stackPaddingRight: right,
    stackPaddingBottom: bottom,
    stackPrimaryAlignItems: flex?.mainAlign ?? "MIN",
    stackCounterAlignItems: flex?.crossAlign ?? "MIN",
    stackPrimarySizing: flex?.hug === true ? "RESIZE_TO_FIT" : "FIXED",
    stackCounterSizing: flex?.hug === true ? "RESIZE_TO_FIT" : "FIXED",
    bordersTakeSpace: false,
    stackReverseZIndex: false,
  };

  if (layout.mode !== "GRID") {
    return {
      ...common,
      stackSpacing: layout.gap,
      stackCounterSpacing: layout.crossGap,
      stackCounterAlignContent: "AUTO",
    };
  }

  return {
    ...common,
    gridColumnGap: layout.gap,
    gridRowGap: layout.crossGap,
    gridColumns: {
      entries: columnIds.map((id, i) => ({ id, position: position(i) })),
    },
    gridRows: {
      entries: rowIds.map((id, i) => ({ id, position: position(i) })),
    },
    gridColumnsSizing: {
      entries: columnIds.map((id, i) => ({
        id,
        trackSize: trackSize(layout.cols[i] ?? 0),
      })),
    },
    gridRowsSizing: {
      entries: rowIds.map((id, i) => ({
        id,
        trackSize: trackSize(layout.rows[i] ?? 0),
      })),
    },
  };
};

const childFields = (node: SnapNode, parent: Parent) => {
  const { layout } = parent;

  if (layout === null) {
    return {};
  }

  if (!node.flow) {
    return { stackPositioning: "ABSOLUTE" };
  }

  if (layout.mode !== "GRID") {
    return {
      stackChildPrimaryGrow: node.grow ? 1 : undefined,
      stackChildAlignSelf: node.stretch ? "STRETCH" : undefined,
    };
  }

  const anchor = node.gridAnchor;

  if (!anchor) {
    return {};
  }

  const column = parent.columnIds[anchor.col.index];
  const row = parent.rowIds[anchor.row.index];

  return {
    gridColumnAnchor: column,
    gridRowAnchor: row,
    gridColumnSpan: anchor.col.span > 1 ? anchor.col.span : undefined,
    gridRowSpan: anchor.row.span > 1 ? anchor.row.span : undefined,
  };
};

const sameColor = (a: Rgba, b: Rgba) =>
  a.r === b.r && a.g === b.g && a.b === b.b && a.a === b.a;

const styledRuns = (text: TextStyle, layerFills: boolean) => {
  if (text.characterStyleIds.length === 0) {
    return {};
  }

  const fillPaints = (style: TextStyle["characterStyles"][number]) =>
    layerFills && sameColor(style.color, text.color)
      ? {}
      : { fillPaints: [paintFields(solid(style.color))] };

  return {
    characterStyleIDs: text.characterStyleIds.slice(0, MAX_CHARACTERS),
    styleOverrideTable: text.characterStyles.map((style, i) => ({
      styleID: i + 1,
      fontName: { family: style.family, style: style.style, postscript: "" },
      fontSize: style.size,
      letterSpacing: style.letterSpacing,
      textCase: style.case,
      textDecoration: style.decoration,
      ...fillPaints(style),
    })),
  };
};

const textFields = (node: SnapNode) => {
  const { text } = node;

  if (node.kind !== "TEXT" || !text) {
    return {};
  }

  return {
    fontName: { family: text.family, style: text.style, postscript: "" },
    fontSize: text.size,
    lineHeight: text.lineHeight,
    letterSpacing: text.letterSpacing,
    textCase: text.case,
    textDecoration: text.decoration,
    textDecorationSkipInk: text.decoration !== "UNDERLINE",
    textAlignHorizontal: text.alignH,
    textAlignVertical: "TOP",
    textAutoResize: text.autoResize,
    ...(text.maxLines > 0 && {
      textTruncation: "ENDING",
      maxLines: text.maxLines,
    }),
    paragraphSpacing: 0,
    paragraphIndent: 0,
    autoRename: false,
    fontVariantCommonLigatures: true,
    fontVariantContextualLigatures: true,
    fontVersion: "",
    ...EXPORTER_TEXT_LAYOUT_VERSIONS,
    textTracking: 0,
    emojiImageSet: "APPLE",
    textData: {
      characters: text.chars.slice(0, MAX_CHARACTERS),
      ...styledRuns(text, node.fills.length > 0),
      lines: Array.from({ length: text.paragraphs }, () => ({
        lineType: "PLAIN",
        styleId: 0,
        indentationLevel: 0,
        sourceDirectionality: "AUTO",
        listStartOffset: 0,
        isFirstLineOfList: false,
      })),
    },
  };
};

const vectorFields = (node: SnapNode, blobs: Uint8Array[]) => {
  if (node.kind !== "VECTOR" || !node.network) {
    return {};
  }

  blobs.push(encodeNetwork(node.network));

  return {
    vectorData: {
      vectorNetworkBlob: blobs.length - 1,
      normalizedSize: vector(node.network.size.w, node.network.size.h),
    },
  };
};

const frameFields = (
  node: SnapNode,
  columnIds: readonly Guid[],
  rowIds: readonly Guid[]
) => {
  if (node.kind !== "FRAME") {
    return {};
  }

  const clipping = { frameMaskDisabled: !node.clip };

  if (!node.layout) {
    return clipping;
  }

  return {
    ...clipping,
    ...autoLayoutFields(node.layout, columnIds, rowIds),
  };
};

const documentChange = (name: string) => ({
  guid: guid(DOCUMENT_SESSION, 0),
  phase: "CREATED",
  type: "DOCUMENT",
  name,
  visible: true,
  opacity: 1,
  transform: translate(0, 0),
  strokeWeight: 0,
  strokeAlign: "CENTER",
  strokeJoin: "BEVEL",
  documentColorProfile: "SRGB",
});

const pageChange = (page: Guid) => ({
  guid: page,
  phase: "CREATED",
  parentIndex: { guid: guid(DOCUMENT_SESSION, 0), position: position(0) },
  type: "CANVAS",
  name: "Page 1",
  visible: true,
  opacity: 1,
  transform: translate(0, 0),
  strokeWeight: 0,
  strokeAlign: "CENTER",
  strokeJoin: "BEVEL",
  backgroundColor: color(1, 1, 1, 1),
  backgroundOpacity: 1,
  backgroundEnabled: true,
});

/**
 * The node changes for a `.fig` holding `roots`: the document, one page, then every layer, parents
 * first, each naming its parent and its place among its siblings. Each root is a top-level layer
 * of the page, in order. Layers deeper than 250 levels
 * are left out, a guard against runaway trees rather than a limit layers should reach: the capture
 * stops at 100 levels (and says so), and the frames auto layout adds hold at most one more level
 * per level.
 *
 * @param roots - the captured layer trees
 * @param documentName - the document's name
 * @returns the node changes, and the vector network blobs they point into
 */
export const nodeChanges = (
  roots: readonly SnapNode[],
  documentName: string
) => {
  const changes: KiwiRecord[] = [documentChange(documentName)];
  const blobs: Uint8Array[] = [];
  let localId = 0;

  const nextGuid = () => {
    localId += 1;

    return guid(LAYERS, localId);
  };

  const tracks = new TrackIds();

  const emit = (
    node: SnapNode,
    parent: Parent,
    index: number,
    depth: number
  ) => {
    if (depth > MAX_DEPTH) {
      return;
    }

    const id = nextGuid();
    const { layout } = node;
    const isGrid = node.kind === "FRAME" && layout?.mode === "GRID";
    const columnIds = isGrid ? tracks.take(layout.cols.length) : [];
    const rowIds = isGrid ? tracks.take(layout.rows.length) : [];

    const fills =
      node.kind === "TEXT" && node.text && node.fills.length === 0
        ? [solid(node.text.color)]
        : node.fills;

    changes.push({
      guid: id,
      phase: "CREATED",
      parentIndex: { guid: parent.guid, position: position(index) },
      type: node.kind,
      name: node.name.slice(0, 200),
      visible: true,
      locked: false,
      opacity: node.opacity,
      blendMode: node.blend,
      size: vector(node.w, node.h),
      transform: translate(node.x, node.y),
      fillPaints: fills.map(paintFields),
      strokePaints: node.stroke ? [paintFields(solid(node.stroke.color))] : [],
      ...strokeFields(node),
      ...cornerFields(node),
      horizontalConstraint: "MIN",
      verticalConstraint: "MIN",
      ...frameFields(node, columnIds, rowIds),
      ...childFields(node, parent),
      ...textFields(node),
      ...vectorFields(node, blobs),
    });

    const self: Parent = { guid: id, layout, columnIds, rowIds };

    for (const [i, child] of node.children.entries()) {
      emit(child, self, i, depth + 1);
    }
  };

  const page = nextGuid();
  changes.push(pageChange(page));
  const top: Parent = { guid: page, layout: null, columnIds: [], rowIds: [] };

  for (const [i, root] of roots.entries()) {
    emit(root, top, i, 0);
  }

  return { changes, blobs };
};
