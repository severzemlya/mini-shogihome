import { Color, PieceType, Position } from "tsshogi";
import { RectSize } from "@/common/assets/geometry.js";
import {
  BoardImageType,
  BoardLabelType,
  HandPieceOrder,
  KingPieceType,
  PieceStandImageType,
  PromotionSelectorStyle,
} from "@/common/settings/app.js";
import { newConfig } from "@/renderer/view/primitive/board/config";
import {
  CompactHandLayoutBuilder,
  HandLayoutBuilder,
  PortraitHandLayoutBuilder,
} from "@/renderer/view/primitive/board/hand";
import { Hand } from "@/renderer/view/primitive/board/layout";
import {
  commonParams,
  compactHandParams,
  handParams,
  portraitHandParams,
  portraitSquareHandParams,
} from "@/renderer/view/primitive/board/params";

const buildConfig = (handPieceOrder: HandPieceOrder, flip?: boolean) => {
  return newConfig({
    boardImageType: BoardImageType.LIGHT,
    pieceStandImageType: PieceStandImageType.STANDARD,
    handPieceOrder,
    pieceImageURLTemplate: "./piece/hitomoji/${piece}.png",
    kingPieceType: KingPieceType.GYOKU_AND_OSHO,
    boardImageOpacity: 1,
    pieceStandImageOpacity: 1,
    promotionSelectorStyle: PromotionSelectorStyle.HORIZONTAL,
    boardLabelType: BoardLabelType.STANDARD,
    upperSizeLimit: new RectSize(800, 600),
    flip,
  });
};

// 5五将棋で持ち駒にできる全ての駒を先手がすべて持つ局面
const fullPosition = Position.newBySFEN("4k/5/5/5/K4 b 2R2B2G2S2P 1") as Position;
const fullHand = fullPosition.hand(Color.BLACK);
// 双方が飛・角・金・銀・歩を 1 枚ずつ持つ局面
const mixedPosition = Position.newBySFEN("4k/5/5/5/K4 b RBGSPrbgsp 1") as Position;

const px = (value: string) => Number(value.replace(/px$/, ""));

type Rect = { left: number; top: number; right: number; bottom: number };

const rectOf = (style: { [key: string]: string }): Rect => {
  const left = px(style.left);
  const top = px(style.top);
  return { left, top, right: left + px(style.width), bottom: top + px(style.height) };
};

// 駒台の範囲に収まっていることを確かめる (浮動小数点の誤差を許容する)。
const expectInside = (rect: Rect, width: number, height: number) => {
  expect(rect.left).toBeGreaterThanOrEqual(-1e-6);
  expect(rect.top).toBeGreaterThanOrEqual(-1e-6);
  expect(rect.right).toBeLessThanOrEqual(width + 1e-6);
  expect(rect.bottom).toBeLessThanOrEqual(height + 1e-6);
};

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right - 1e-6 &&
  b.left < a.right - 1e-6 &&
  a.top < b.bottom - 1e-6 &&
  b.top < a.bottom - 1e-6;

const pieceTypesOf = (layout: Hand) => layout.pointers.map((pointer) => pointer.type);

describe("HandLayoutBuilder", () => {
  const centerX = (builder: HandLayoutBuilder, type: PieceType) => {
    return builder.centerOfPieceType(fullHand, Color.BLACK, type).x;
  };
  const centerY = (builder: HandLayoutBuilder, type: PieceType) => {
    return builder.centerOfPieceType(fullHand, Color.BLACK, type).y;
  };

  it("strongerToLeft", () => {
    // デフォルトでは飛・金が対局者から見て左（先手の駒台では画面左）に並ぶ。
    const builder = new HandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_LEFT), 1);
    expect(centerX(builder, PieceType.ROOK)).toBeLessThan(centerX(builder, PieceType.BISHOP));
    expect(centerX(builder, PieceType.GOLD)).toBeLessThan(centerX(builder, PieceType.SILVER));
  });

  it("strongerToRight", () => {
    const builder = new HandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_RIGHT), 1);
    expect(centerX(builder, PieceType.ROOK)).toBeGreaterThan(centerX(builder, PieceType.BISHOP));
    expect(centerX(builder, PieceType.GOLD)).toBeGreaterThan(centerX(builder, PieceType.SILVER));
  });

  it("strongerToLeft/flip", () => {
    // 盤面反転時は先手の駒台が後手の位置（画面上部）に表示されるため左右が入れ替わる。
    const builder = new HandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_LEFT, true), 1);
    expect(centerX(builder, PieceType.ROOK)).toBeGreaterThan(centerX(builder, PieceType.BISHOP));
    expect(centerX(builder, PieceType.GOLD)).toBeGreaterThan(centerX(builder, PieceType.SILVER));
  });

  it("pawn position is not affected", () => {
    const left = new HandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_LEFT), 1);
    const right = new HandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_RIGHT), 1);
    expect(centerX(left, PieceType.PAWN)).toBe(centerX(right, PieceType.PAWN));
    // 歩は駒台の横幅いっぱいを使うため中央に来る。
    expect(centerX(left, PieceType.PAWN)).toBe(handParams.width / 2);
  });

  it("3 rows", () => {
    // 5五将棋には桂・香が無いため、駒台は 飛角 / 金銀 / 歩 の 3 段で構成する。
    const builder = new HandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_LEFT), 1);
    const rowHeight = handParams.height / 3;
    expect(centerY(builder, PieceType.ROOK)).toBeCloseTo(rowHeight * 0.5);
    expect(centerY(builder, PieceType.BISHOP)).toBeCloseTo(rowHeight * 0.5);
    expect(centerY(builder, PieceType.GOLD)).toBeCloseTo(rowHeight * 1.5);
    expect(centerY(builder, PieceType.SILVER)).toBeCloseTo(rowHeight * 1.5);
    expect(centerY(builder, PieceType.PAWN)).toBeCloseTo(rowHeight * 2.5);
    // 後手の駒台は 180 度回転した配置になる。
    const white = (type: PieceType) => builder.centerOfPieceType(fullHand, Color.WHITE, type).y;
    expect(white(PieceType.PAWN)).toBeCloseTo(rowHeight * 0.5);
    expect(white(PieceType.GOLD)).toBeCloseTo(rowHeight * 1.5);
    expect(white(PieceType.ROOK)).toBeCloseTo(rowHeight * 2.5);
  });

  it.each([
    [HandPieceOrder.STRONGER_TO_LEFT, false],
    [HandPieceOrder.STRONGER_TO_RIGHT, false],
    [HandPieceOrder.STRONGER_TO_LEFT, true],
  ])("build/all pieces/%s/flip=%s", (order, flip) => {
    const builder = new HandLayoutBuilder(buildConfig(order, flip), 1);
    for (const color of [Color.BLACK, Color.WHITE]) {
      const layout = builder.build(fullHand, color);
      // 5五将棋の持ち駒 (歩・銀・金・角・飛) だけがポインターを持ち、桂・香の領域は無い。
      expect(pieceTypesOf(layout)).toEqual([
        PieceType.PAWN,
        PieceType.SILVER,
        PieceType.GOLD,
        PieceType.BISHOP,
        PieceType.ROOK,
      ]);
      expect(layout.pieces).toHaveLength(10);
      // 駒は駒台からはみ出さない。
      for (const piece of layout.pieces) {
        expectInside(rectOf(piece.style), handParams.width, handParams.height);
      }
      // 種類ごとの領域は互いに重ならず、駒台に収まる。
      const areas = layout.pointers.map((pointer) => rectOf(pointer.style));
      for (let i = 0; i < areas.length; i++) {
        expectInside(areas[i], handParams.width, handParams.height);
        for (let j = i + 1; j < areas.length; j++) {
          expect(overlaps(areas[i], areas[j])).toBe(false);
        }
      }
      // 駒は自分の種類の領域の中に置かれる。
      for (const pointer of layout.pointers) {
        const area = rectOf(pointer.style);
        const pieces = layout.pieces.filter((piece) => piece.id.startsWith(pointer.type));
        expect(pieces).toHaveLength(2);
        for (const piece of pieces) {
          const rect = rectOf(piece.style);
          expect(rect.left).toBeGreaterThanOrEqual(area.left - 1e-6);
          expect(rect.right).toBeLessThanOrEqual(area.right + 1e-6);
          // 段の高さに余裕があるので駒は段の中で上下中央に置かれる。
          expect((rect.top + rect.bottom) / 2).toBeCloseTo((area.top + area.bottom) / 2);
        }
      }
    }
  });

  it("build/pawns are spread over the full width", () => {
    const builder = new HandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_LEFT), 1);
    const layout = builder.build(fullHand, Color.BLACK);
    const pawns = layout.pieces
      .filter((piece) => piece.id.startsWith(PieceType.PAWN))
      .map((piece) => rectOf(piece.style))
      .sort((a, b) => a.left - b.left);
    expect(pawns).toHaveLength(2);
    // 2 枚の歩は重ならない。
    expect(overlaps(pawns[0], pawns[1])).toBe(false);
    // 左右の余白が等しい。
    expect(pawns[0].left).toBeCloseTo(handParams.width - pawns[1].right);
  });

  it("build/ratio", () => {
    const builder = new HandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_LEFT), 0.5);
    const layout = builder.build(fullHand, Color.BLACK);
    expect(layout.backgroundStyle.width).toBe(handParams.width * 0.5 + "px");
    expect(layout.backgroundStyle.height).toBe(handParams.height * 0.5 + "px");
    for (const piece of layout.pieces) {
      expectInside(rectOf(piece.style), handParams.width * 0.5, handParams.height * 0.5);
    }
  });
});

describe("CompactHandLayoutBuilder", () => {
  it("params", () => {
    // 駒台の高さを 5 種類の持ち駒で等分する。
    expect(compactHandParams.squareHeight * 5).toBeCloseTo(compactHandParams.height);
    expect(compactHandParams.topPiecePadding * 2 + commonParams.piece.height).toBeCloseTo(
      compactHandParams.squareHeight,
    );
  });

  it.each([Color.BLACK, Color.WHITE])("build/all pieces/%s", (color) => {
    const builder = new CompactHandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_LEFT), 1);
    const layout = builder.build(fullHand, color);
    const tops = layout.pointers.map((pointer) => px(pointer.style.top));
    if (color === Color.BLACK) {
      // 先手の駒台は上から飛・角・金・銀・歩。
      expect(pieceTypesOf(layout)).toEqual([
        PieceType.ROOK,
        PieceType.BISHOP,
        PieceType.GOLD,
        PieceType.SILVER,
        PieceType.PAWN,
      ]);
    } else {
      // 後手の駒台は下から飛・角・金・銀・歩。
      expect(pieceTypesOf(layout)).toEqual([
        PieceType.ROOK,
        PieceType.BISHOP,
        PieceType.GOLD,
        PieceType.SILVER,
        PieceType.PAWN,
      ]);
      tops.reverse();
    }
    tops.forEach((top, index) => {
      expect(top).toBeCloseTo(compactHandParams.squareHeight * index);
    });
    for (const piece of layout.pieces) {
      expectInside(rectOf(piece.style), compactHandParams.width, compactHandParams.height);
    }
    for (const pointer of layout.pointers) {
      expectInside(rectOf(pointer.style), compactHandParams.width, compactHandParams.height);
    }
    // 2 枚以上の駒には枚数を表示する。
    expect(layout.numbers?.map((n) => n.character)).toEqual(["2", "2", "2", "2", "2"]);
  });

  it("build/packed", () => {
    // 持っている駒だけを詰めて並べる。
    const position = Position.newBySFEN("4k/5/5/5/K4 b GPrs 1") as Position;
    const builder = new CompactHandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_LEFT), 1);
    const black = builder.build(position.hand(Color.BLACK), Color.BLACK);
    expect(pieceTypesOf(black)).toEqual([PieceType.GOLD, PieceType.PAWN]);
    expect(black.pointers.map((pointer) => px(pointer.style.top))).toEqual([
      0,
      compactHandParams.squareHeight,
    ]);
    expect(black.numbers).toHaveLength(0);
    const white = builder.build(position.hand(Color.WHITE), Color.WHITE);
    expect(pieceTypesOf(white)).toEqual([PieceType.ROOK, PieceType.SILVER]);
    expect(white.pointers.map((pointer) => px(pointer.style.top))).toEqual([
      compactHandParams.squareHeight * 4,
      compactHandParams.squareHeight * 3,
    ]);
    // centerOfPieceType は build と同じ位置を返す。
    expect(
      builder.centerOfPieceType(position.hand(Color.WHITE), Color.WHITE, PieceType.SILVER).y,
    ).toBeCloseTo(compactHandParams.squareHeight * 3.5);
    expect(
      builder.centerOfPieceType(position.hand(Color.BLACK), Color.BLACK, PieceType.PAWN).y,
    ).toBeCloseTo(compactHandParams.squareHeight * 1.5);
  });
});

describe("PortraitHandLayoutBuilder", () => {
  it("params", () => {
    // 駒台の横幅を 5 種類の持ち駒で等分し、駒をマスの中央に置く。
    for (const params of [portraitHandParams, portraitSquareHandParams]) {
      expect(params.squareWidth * 5).toBeCloseTo(params.width);
      expect(params.leftPiecePadding * 2 + commonParams.piece.width).toBeCloseTo(
        params.squareWidth,
      );
    }
  });

  const lefts = (layout: Hand) => layout.pointers.map((pointer) => px(pointer.style.left));

  it.each([
    [HandPieceOrder.STRONGER_TO_LEFT, false],
    [HandPieceOrder.STRONGER_TO_RIGHT, false],
    [HandPieceOrder.STRONGER_TO_LEFT, true],
    [HandPieceOrder.STRONGER_TO_RIGHT, true],
  ])("build/all pieces/%s/flip=%s", (order, flip) => {
    for (const params of [portraitHandParams, portraitSquareHandParams]) {
      const builder = new PortraitHandLayoutBuilder(buildConfig(order, flip), 1, params);
      for (const color of [Color.BLACK, Color.WHITE]) {
        const layout = builder.build(fullHand, color);
        // 画面の左から右への駒の並び
        const types = pieceTypesOf(layout);
        const positions = lefts(layout);
        const sorted = types
          .map((type, i) => ({ type, left: positions[i] }))
          .sort((a, b) => a.left - b.left)
          .map((e) => e.type);
        // 対局者から見て左に強い駒を置く場合、画面の下側に表示される駒台では画面左に、
        // 上側に表示される駒台では画面右に飛が来る。
        const displayedAtBottom = (color === Color.BLACK) !== flip;
        const strongerToScreenLeft =
          (order === HandPieceOrder.STRONGER_TO_LEFT) === displayedAtBottom;
        const strongerFirst = [
          PieceType.ROOK,
          PieceType.BISHOP,
          PieceType.GOLD,
          PieceType.SILVER,
          PieceType.PAWN,
        ];
        expect(sorted).toEqual(strongerToScreenLeft ? strongerFirst : [...strongerFirst].reverse());
        // 5 マスを隙間なく使う。
        expect([...positions].sort((a, b) => a - b)).toEqual(
          [0, 1, 2, 3, 4].map((i) => params.squareWidth * i),
        );
        for (const piece of layout.pieces) {
          expectInside(rectOf(piece.style), params.width, params.height);
        }
        // centerOfPieceType は build と同じ位置を返す。
        for (const pointer of layout.pointers) {
          const center = builder.centerOfPieceType(fullHand, color, pointer.type);
          expect(center.x).toBeCloseTo(px(pointer.style.left) + params.squareWidth / 2);
        }
      }
    }
  });

  it("build/packed", () => {
    const builder = new PortraitHandLayoutBuilder(buildConfig(HandPieceOrder.STRONGER_TO_LEFT), 1);
    const hand = mixedPosition.hand(Color.BLACK);
    const layout = builder.build(hand, Color.BLACK);
    expect(pieceTypesOf(layout)).toEqual([
      PieceType.ROOK,
      PieceType.BISHOP,
      PieceType.GOLD,
      PieceType.SILVER,
      PieceType.PAWN,
    ]);
    expect(layout.numbers).toHaveLength(0);

    const position = Position.newBySFEN("4k/5/5/5/K4 b 2SP 1") as Position;
    const packed = builder.build(position.hand(Color.BLACK), Color.BLACK);
    expect(pieceTypesOf(packed)).toEqual([PieceType.SILVER, PieceType.PAWN]);
    expect(lefts(packed)).toEqual([0, portraitHandParams.squareWidth]);
    // 枚数は駒の上に表示する。
    expect(packed.numbers).toHaveLength(1);
    const number = rectOf({ ...packed.numbers![0].style, width: "0px", height: "0px" });
    const silver = rectOf(packed.pieces[0].style);
    expect(number.left).toBeGreaterThan(silver.left);
    expect(number.left).toBeLessThan(silver.right);
    expect(number.top).toBeGreaterThan(silver.top);
    expect(number.top).toBeLessThan(silver.bottom);
  });
});
