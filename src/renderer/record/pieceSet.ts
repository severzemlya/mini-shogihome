import { Color, countExistingPieces, Piece, PieceType, Position, Square } from "tsshogi";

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

/** 5五将棋に存在しない駒 (桂・香) の数を 0 とした駒数を返す。 */
export function toMinishogiPieceSet(counts: Partial<PieceSet>): PieceSet {
  return {
    ...standardPieceSet,
    ...counts,
    knight: 0,
    lance: 0,
  };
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
