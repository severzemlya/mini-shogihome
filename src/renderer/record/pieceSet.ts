import {
  Color,
  countExistingPieces,
  ImmutablePosition,
  Piece,
  PieceType,
  Position,
  Square,
} from "tsshogi";

export type PieceSet = {
  pawn: number;
  lance: number;
  knight: number;
  silver: number;
  gold: number;
  bishop: number;
  rook: number;
  king: number;
};

/** 5五将棋の局面編集で駒数を変更できる駒の種類 (桂・香は存在しない) */
export const editablePieceTypes = [
  PieceType.KING,
  PieceType.ROOK,
  PieceType.BISHOP,
  PieceType.GOLD,
  PieceType.SILVER,
  PieceType.PAWN,
];

/** 5五将棋の平手の駒数 */
export const standardPieceSet: Readonly<PieceSet> = {
  king: 2,
  rook: 2,
  bishop: 2,
  gold: 2,
  silver: 2,
  knight: 0,
  lance: 0,
  pawn: 2,
};

/** 局面編集で指定できる1種類あたりの駒数の上限 */
export const maxPieceCountPerType = Math.max(...Object.values(standardPieceSet));

/** 駒数を 0 以上 maxPieceCountPerType 以下の整数に丸める。数値でない場合は 0 とする。 */
function clampPieceCount(count: number): number {
  if (!Number.isFinite(count)) {
    return 0;
  }
  return Math.min(Math.max(Math.floor(count), 0), maxPieceCountPerType);
}

/**
 * 5五将棋に存在しない駒 (桂・香) の数を 0 とし、
 * その他の駒の数を 0〜maxPieceCountPerType の範囲に収めた駒数を返す。
 */
export function toMinishogiPieceSet(counts: Partial<PieceSet>): PieceSet {
  const pieceSet = { ...standardPieceSet, ...counts };
  return {
    king: clampPieceCount(pieceSet.king),
    rook: clampPieceCount(pieceSet.rook),
    bishop: clampPieceCount(pieceSet.bishop),
    gold: clampPieceCount(pieceSet.gold),
    silver: clampPieceCount(pieceSet.silver),
    knight: 0,
    lance: 0,
    pawn: clampPieceCount(pieceSet.pawn),
  };
}

/**
 * 5五将棋の局面として妥当な駒の構成かどうかを判定する。
 * 先手・後手の玉が盤上に 1 枚ずつあり、各駒 (成駒を含む) の総数が平手の駒数以下で、
 * 桂・香が無いことを確認する。駒落ちの局面は妥当とみなす。
 * 9x9 の局面を読み込もうとして空の盤や駒の欠けた盤になった場合の検出に使う。
 */
export function isValidMinishogiPieceSet(position: ImmutablePosition): boolean {
  let blackKings = 0;
  let whiteKings = 0;
  for (const square of Square.all) {
    const piece = position.board.at(square);
    if (piece?.type === PieceType.KING) {
      if (piece.color === Color.BLACK) {
        blackKings++;
      } else {
        whiteKings++;
      }
    }
  }
  if (blackKings !== 1 || whiteKings !== 1) {
    return false;
  }
  const counts = countExistingPieces(position);
  return (
    counts.king === standardPieceSet.king &&
    counts.rook + counts.dragon <= standardPieceSet.rook &&
    counts.bishop + counts.horse <= standardPieceSet.bishop &&
    counts.gold <= standardPieceSet.gold &&
    counts.silver + counts.promSilver <= standardPieceSet.silver &&
    counts.knight + counts.promKnight === 0 &&
    counts.lance + counts.promLance === 0 &&
    counts.pawn + counts.promPawn <= standardPieceSet.pawn
  );
}

export type PieceAdditionDestination = "board" | "blackHand" | "whiteHand";

export function applyPieceSet(
  position: Position,
  pieceSet: PieceSet,
  destination: PieceAdditionDestination,
): void {
  const counts = countExistingPieces(position);
  const updates = {
    king: pieceSet.king - counts.king,
    rook: pieceSet.rook - (counts.rook + counts.dragon),
    bishop: pieceSet.bishop - (counts.bishop + counts.horse),
    gold: pieceSet.gold - counts.gold,
    silver: pieceSet.silver - (counts.silver + counts.promSilver),
    knight: pieceSet.knight - (counts.knight + counts.promKnight),
    lance: pieceSet.lance - (counts.lance + counts.promLance),
    pawn: pieceSet.pawn - (counts.pawn + counts.promPawn),
  };
  Object.entries(updates)
    .filter(([, update]) => update < 0)
    .forEach(([key, update]) => {
      const pieceType = key as PieceType;
      for (let u = 0; u > update; u--) {
        const square = Square.all.find(
          (square) => position.board.at(square)?.unpromoted().type === pieceType,
        );
        if (square) {
          position.board.remove(square);
        } else if (pieceType !== PieceType.KING) {
          if (position.blackHand.count(pieceType) > position.whiteHand.count(pieceType)) {
            position.blackHand.reduce(pieceType, 1);
          } else {
            position.whiteHand.reduce(pieceType, 1);
          }
        }
      }
    });
  Object.entries(updates)
    .filter(([, update]) => update > 0)
    .forEach(([key, update]) => {
      const pieceType = key as PieceType;
      for (let u = 0; u < update; u++) {
        if (pieceType === PieceType.KING) {
          const hasBlackKing = Square.all.some(
            (square) =>
              position.board.at(square)?.type === PieceType.KING &&
              position.board.at(square)?.color === Color.BLACK,
          );
          const square = Square.all.find((square) => !position.board.at(square));
          if (square) {
            position.board.set(
              square,
              new Piece(hasBlackKing ? Color.WHITE : Color.BLACK, pieceType),
            );
          }
        } else if (destination === "board") {
          const square = Square.all.find((square) => !position.board.at(square));
          if (square) {
            position.board.set(square, new Piece(Color.BLACK, pieceType));
          }
        } else if (destination === "blackHand") {
          position.blackHand.add(pieceType, 1);
        } else {
          position.whiteHand.add(pieceType, 1);
        }
      }
    });
}
