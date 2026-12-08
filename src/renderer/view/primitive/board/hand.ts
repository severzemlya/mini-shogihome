import {
  Color,
  handPieceTypes,
  ImmutableHand,
  isMinishogiHandPieceType,
  Piece,
  PieceType,
  reverseColor,
  Square,
} from "tsshogi";
import { Config } from "./config.js";
import { HandPieceOrder, PieceStandImageType } from "@/common/settings/app.js";
import {
  commonParams,
  compactHandParams,
  handParams,
  PortraitHandParams,
  portraitHandParams,
} from "./params.js";
import { Hand, HandNumber, HandPiece, HandPointer } from "./layout.js";
import { Point } from "@/common/assets/geometry.js";

const pieceStandBackgroundColorMap = {
  [PieceStandImageType.STANDARD]: "#8b4513",
  [PieceStandImageType.DARK_WOOD]: "rgba(0, 0, 0, 0)",
  [PieceStandImageType.GREEN]: "#527a52",
  [PieceStandImageType.CHERRY_BLOSSOM]: "#e8a9a9",
  [PieceStandImageType.AUTUMN]: "#792509",
  [PieceStandImageType.SNOW]: "#9c98b7",
  [PieceStandImageType.DARK_GREEN]: "#465e5e",
  [PieceStandImageType.DARK]: "#333333",
  [PieceStandImageType.CUSTOM_IMAGE]: "rgba(0, 0, 0, 0)",
};

function getPieceStandBackgroundColor(config: Config): string {
  return config.pieceStandImageType === PieceStandImageType.CUSTOM_COLOR
    ? config.pieceStandColor
    : pieceStandBackgroundColorMap[config.pieceStandImageType];
}

// mini-shogihome: 5五将棋で持ち駒になる駒 (歩・銀・金・角・飛) だけを駒台に表示する。
// 弱い駒から順に並ぶ。
const minishogiHandPieceTypes: readonly PieceType[] = handPieceTypes.filter((type) =>
  isMinishogiHandPieceType(type),
);
// 強い駒から順に並ぶ。
const minishogiHandPieceTypesStrongerFirst: readonly PieceType[] = [
  ...minishogiHandPieceTypes,
].reverse();

/**
 * 1 列に並べる駒台 (コンパクト・ポートレイト) で、持っている駒を詰めて並べたときのマスの位置を返す。
 * types は先手の駒台で先頭 (上または左) に置く駒から順に並べたもの。
 * 後手の駒台は 180 度回転させた配置になるため、末尾 (下または右) から詰める。
 */
function linearSlots(
  hand: ImmutableHand,
  displayColor: Color,
  types: readonly PieceType[],
): { type: PieceType; index: number }[] {
  const held = types.filter((type) => hand.count(type) > 0);
  return held.map((type, n) => ({
    type,
    index: displayColor === Color.BLACK ? n : types.length - n - 1,
  }));
}

function numberStyle(count: number, left: number, top: number, ratio: number) {
  const shadow = 2 * ratio;
  const blur = 2 * ratio;
  // 駒の右下寄りに枚数を表示する。 (2 桁の場合は左に寄せる。)
  const x = count < 10 ? 0.6 : 0.3;
  return {
    left: left + commonParams.piece.width * x * ratio + "px",
    top: top + commonParams.piece.height * 0.5 * ratio + "px",
    "font-size": 40 * ratio + "px",
    "font-weight": "900",
    color: "#fff",
    "text-shadow": `${shadow}px ${shadow}px ${blur}px #000, ${-shadow}px ${shadow}px ${blur}px #000, ${shadow}px ${-shadow}px ${blur}px #000, ${-shadow}px ${-shadow}px ${blur}px #000`,
  };
}

export class HandLayoutBuilder {
  constructor(
    private config: Config,
    private ratio: number,
  ) {}

  // handParams は STRONGER_TO_LEFT の配置で定義されているため、
  // STRONGER_TO_RIGHT では飛角・金銀のペア（width が 1 の駒）の列を入れ替える。
  private getRule(displayColor: Color, type: PieceType) {
    const rule = handParams[displayColor][type];
    if (this.config.handPieceOrder === HandPieceOrder.STRONGER_TO_RIGHT && rule.width === 1) {
      return { ...rule, column: 1 - rule.column };
    }
    return rule;
  }

  centerOfPieceType(_: ImmutableHand, color: Color, type: PieceType): Point {
    const displayColor = this.config.flip ? reverseColor(color) : color;
    const rule = this.getRule(displayColor, type);
    const x = (rule.column + 0.5) * rule.width * (handParams.width / 2);
    const y = (rule.row + 0.5) * (handParams.height / handParams.rows);
    return new Point(x, y).multiply(this.ratio);
  }

  build(
    hand: ImmutableHand,
    color: Color,
    pointer?: Square | Piece | null,
    dragSourceType?: PieceType,
  ): Hand {
    const displayColor = this.config.flip ? reverseColor(color) : color;
    const bgColor = getPieceStandBackgroundColor(this.config);
    const standWidth = handParams.width * this.ratio;
    const standHeight = handParams.height * this.ratio;
    const touchAreaStyle = {
      left: "0px",
      top: "0px",
      width: standWidth + "px",
      height: standHeight + "px",
    };
    const backgroundStyle = {
      left: "0px",
      top: "0px",
      width: standWidth + "px",
      height: standHeight + "px",
      "background-color": bgColor,
      opacity: this.config.pieceStandImageOpacity.toString(),
    };
    const pieces: HandPiece[] = [];
    const pointers: HandPointer[] = [];
    minishogiHandPieceTypes.forEach((type) => {
      const count = hand.count(type);
      const rule = this.getRule(displayColor, type);
      if (rule.width === 0) {
        return;
      }
      const areaWidth = (handParams.width / 2) * rule.width * this.ratio;
      const areaHeight = (handParams.height / handParams.rows) * this.ratio;
      const areaX = areaWidth * rule.column;
      const areaY = areaHeight * rule.row;
      const pieceWidth = commonParams.piece.width * this.ratio;
      const pieceHeight = commonParams.piece.height * this.ratio;
      const padding = Math.max(areaWidth - pieceWidth * count, 0) / (count * 2);
      const dx = (areaWidth - pieceWidth - padding * 2) / Math.max(count - 1, 1);
      // 段の高さに余裕があるため、駒は段の中で上下中央に置く。
      const topPadding = Math.max(areaHeight - pieceHeight, 0) / 2;
      for (let i = count - 1; i >= 0; i -= 1) {
        const id = type + i;
        const imagePath = this.config.pieceImages[displayColor][type];
        const x = areaX + padding + dx * i;
        const y = areaY + topPadding;
        pieces.push({
          id,
          imagePath,
          style: {
            left: x + "px",
            top: y + "px",
            width: pieceWidth + "px",
            height: pieceHeight + "px",
            opacity: i === 0 && type === dragSourceType ? "0.3" : "1",
          },
        });
      }
      const id = type;
      const style = {
        left: areaX + "px",
        top: areaY + "px",
        width: areaWidth + "px",
        height: areaHeight + "px",
      };
      pointers.push({
        id,
        type,
        style,
        selected:
          !!pointer && pointer instanceof Piece && pointer.color === color && pointer.type === type,
      });
    });
    return {
      textureImagePath: this.config.pieceStandImage,
      touchAreaStyle,
      backgroundStyle,
      pieces,
      pointers,
    };
  }
}

export class CompactHandLayoutBuilder {
  constructor(
    private config: Config,
    private ratio: number,
  ) {}

  centerOfPieceType(hand: ImmutableHand, color: Color, type: PieceType): Point {
    const displayColor = this.config.flip ? reverseColor(color) : color;
    const slot = linearSlots(hand, displayColor, minishogiHandPieceTypesStrongerFirst).find(
      (slot) => slot.type === type,
    );
    if (!slot) {
      return new Point(0, 0);
    }
    const x = compactHandParams.squareWidth * 0.5;
    const y = compactHandParams.squareHeight * (slot.index + 0.5);
    return new Point(x, y).multiply(this.ratio);
  }

  build(
    hand: ImmutableHand,
    color: Color,
    pointer?: Square | Piece | null,
    dragSourceType?: PieceType,
  ): Hand {
    const displayColor = this.config.flip ? reverseColor(color) : color;
    const bgColor = getPieceStandBackgroundColor(this.config);
    const standWidth = compactHandParams.width * this.ratio;
    const standHeight = compactHandParams.height * this.ratio;
    const touchAreaStyle = {
      left: "0px",
      top: "0px",
      width: standWidth + "px",
      height: standHeight + "px",
    };
    const backgroundStyle = {
      left: "0px",
      top: "0px",
      width: standWidth + "px",
      height: standHeight + "px",
      "background-color": bgColor,
      opacity: this.config.pieceStandImageOpacity.toString(),
    };
    const pieces: HandPiece[] = [];
    const numbers: HandNumber[] = [];
    const pointers: HandPointer[] = [];
    // 先手の駒台では上から飛・角・金・銀・歩の順に詰めて並べる。
    for (const { type, index } of linearSlots(
      hand,
      displayColor,
      minishogiHandPieceTypesStrongerFirst,
    )) {
      const id = type;
      const imagePath = this.config.pieceImages[displayColor][type];
      const top = compactHandParams.squareHeight * index * this.ratio;
      pieces.push({
        id,
        imagePath,
        style: {
          left: compactHandParams.leftPiecePadding * this.ratio + "px",
          top: top + compactHandParams.topPiecePadding * this.ratio + "px",
          width: commonParams.piece.width * this.ratio + "px",
          height: commonParams.piece.height * this.ratio + "px",
          opacity: type === dragSourceType ? "0.3" : "1",
        },
      });
      if (hand.count(type) > 1) {
        numbers.push({
          id: type,
          character: hand.count(type).toString(),
          style: numberStyle(
            hand.count(type),
            compactHandParams.leftPiecePadding * this.ratio,
            top + compactHandParams.topPiecePadding * this.ratio,
            this.ratio,
          ),
        });
      }
      const squareStyle = {
        left: "0px",
        top: top + "px",
        width: compactHandParams.squareWidth * this.ratio + "px",
        height: compactHandParams.squareHeight * this.ratio + "px",
      };
      pointers.push({
        id,
        type,
        style: squareStyle,
        selected:
          !!pointer && pointer instanceof Piece && pointer.color === color && pointer.type === type,
      });
    }
    return {
      textureImagePath: this.config.pieceStandImage,
      touchAreaStyle,
      backgroundStyle,
      pieces,
      numbers,
      pointers,
    };
  }
}

export class PortraitHandLayoutBuilder {
  constructor(
    private config: Config,
    private ratio: number,
    private params: PortraitHandParams = portraitHandParams,
  ) {}

  // 持ち駒の並び順の設定に従い、対局者から見て左から強い駒 (STRONGER_TO_LEFT) または
  // 弱い駒 (STRONGER_TO_RIGHT) の順に並べる。
  private get orderedTypes(): readonly PieceType[] {
    return this.config.handPieceOrder === HandPieceOrder.STRONGER_TO_RIGHT
      ? minishogiHandPieceTypes
      : minishogiHandPieceTypesStrongerFirst;
  }

  centerOfPieceType(hand: ImmutableHand, color: Color, type: PieceType): Point {
    const displayColor = this.config.flip ? reverseColor(color) : color;
    const slot = linearSlots(hand, displayColor, this.orderedTypes).find(
      (slot) => slot.type === type,
    );
    if (!slot) {
      return new Point(0, 0);
    }
    const x = this.params.squareWidth * (slot.index + 0.5);
    const y = this.params.squareHeight * 0.5;
    return new Point(x, y).multiply(this.ratio);
  }

  build(
    hand: ImmutableHand,
    color: Color,
    pointer?: Square | Piece | null,
    dragSourceType?: PieceType,
  ): Hand {
    const displayColor = this.config.flip ? reverseColor(color) : color;
    const bgColor = getPieceStandBackgroundColor(this.config);
    const standWidth = this.params.width * this.ratio;
    const standHeight = this.params.height * this.ratio;
    const touchAreaStyle = {
      left: "0px",
      top: "0px",
      width: standWidth + "px",
      height: standHeight + "px",
    };
    const backgroundStyle = {
      left: "0px",
      top: "0px",
      width: standWidth + "px",
      height: standHeight + "px",
      "background-color": bgColor,
      opacity: this.config.pieceStandImageOpacity.toString(),
    };
    const pieces: HandPiece[] = [];
    const numbers: HandNumber[] = [];
    const pointers: HandPointer[] = [];
    linearSlots(hand, displayColor, this.orderedTypes).forEach(({ type, index }) => {
      const id = type;
      const imagePath = this.config.pieceImages[displayColor][type];
      const left = this.params.squareWidth * index * this.ratio;
      pieces.push({
        id,
        imagePath,
        style: {
          left: left + this.params.leftPiecePadding * this.ratio + "px",
          top: this.params.topPiecePadding * this.ratio + "px",
          width: commonParams.piece.width * this.ratio + "px",
          height: commonParams.piece.height * this.ratio + "px",
          opacity: type === dragSourceType ? "0.3" : "1",
        },
      });
      if (hand.count(type) > 1) {
        numbers.push({
          id: type,
          character: hand.count(type).toString(),
          style: numberStyle(
            hand.count(type),
            left + this.params.leftPiecePadding * this.ratio,
            this.params.topPiecePadding * this.ratio,
            this.ratio,
          ),
        });
      }
      const squareStyle = {
        left: left + "px",
        top: "0px",
        width: this.params.squareWidth * this.ratio + "px",
        height: this.params.squareHeight * this.ratio + "px",
      };
      pointers.push({
        id,
        type,
        style: squareStyle,
        selected:
          !!pointer && pointer instanceof Piece && pointer.color === color && pointer.type === type,
      });
    });
    return {
      textureImagePath: this.config.pieceStandImage,
      touchAreaStyle,
      backgroundStyle,
      pieces,
      numbers,
      pointers,
    };
  }
}
