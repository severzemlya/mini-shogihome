import {
  Color,
  InitialPositionSFEN,
  Piece,
  PieceType,
  Position,
  Square,
  countExistingPieces,
} from "tsshogi";
import {
  applyPieceSet,
  editablePieceTypes,
  isValidMinishogiPieceSet,
  maxPieceCountPerType,
  standardPieceSet,
  toMinishogiPieceSet,
} from "@/renderer/record/pieceSet.js";

describe("record/pieceSet", () => {
  it("standardPieceSet", () => {
    // 平手の駒数は 5五将棋の初期局面の駒数と一致する。
    const counts = countExistingPieces(
      Position.newBySFEN(InitialPositionSFEN.STANDARD) as Position,
    );
    expect(standardPieceSet).toStrictEqual({
      king: counts.king,
      rook: counts.rook,
      bishop: counts.bishop,
      gold: counts.gold,
      silver: counts.silver,
      knight: counts.knight,
      lance: counts.lance,
      pawn: counts.pawn,
    });
    expect(maxPieceCountPerType).toBe(2);
    // 桂・香は編集対象に含まない。
    expect(editablePieceTypes).not.toContain(PieceType.KNIGHT);
    expect(editablePieceTypes).not.toContain(PieceType.LANCE);
    expect(editablePieceTypes).toHaveLength(6);
  });

  it("applyPieceSet/standard", () => {
    // 空の局面に平手の駒数を設定すると 12 枚の駒が配置される。
    const position = Position.newBySFEN(InitialPositionSFEN.EMPTY) as Position;
    applyPieceSet(position, standardPieceSet, "board");
    const counts = countExistingPieces(position);
    for (const pieceType of editablePieceTypes) {
      expect(counts[pieceType]).toBe(2);
    }
    expect(counts.knight).toBe(0);
    expect(counts.lance).toBe(0);
    expect(Square.all.filter((square) => position.board.at(square))).toHaveLength(12);
  });

  it("toMinishogiPieceSet", () => {
    // 桂・香は常に 0 にする (5五将棋に存在しない駒を取り除く)。
    expect(toMinishogiPieceSet({ gold: 1, knight: 2, lance: 1 })).toStrictEqual({
      ...standardPieceSet,
      gold: 1,
      knight: 0,
      lance: 0,
    });
    // 桂・香を含む局面は SFEN では読み込めないため、駒を直接置いて "4k/5/5/5/K3L b N 1" を作る。
    const position = Position.newBySFEN("4k/5/5/5/K4 b - 1") as Position;
    position.board.set(new Square(1, 5), new Piece(Color.BLACK, PieceType.LANCE));
    position.blackHand.add(PieceType.KNIGHT, 1);
    applyPieceSet(
      position,
      toMinishogiPieceSet({ king: 2, rook: 0, bishop: 0, gold: 0, silver: 0, pawn: 0 }),
      "board",
    );
    expect(position.sfen).toBe("4k/5/5/5/K4 b - 1");
  });

  it("toMinishogiPieceSet/clamp", () => {
    // 各駒の枚数は 0〜2 枚に収める。小数は切り捨て、数値でない値は 0 とする。
    expect(toMinishogiPieceSet({ pawn: 18 }).pawn).toBe(2);
    expect(
      toMinishogiPieceSet({
        king: 3,
        rook: -1,
        bishop: 1.5,
        gold: NaN,
        silver: Infinity,
        pawn: 18,
      }),
    ).toStrictEqual({
      king: 2,
      rook: 0,
      bishop: 1,
      gold: 0,
      silver: 0,
      knight: 0,
      lance: 0,
      pawn: 2,
    });
    // 上限を超える指定をしても駒台に 2 枚を超える駒が追加されることはない。
    const position = Position.newBySFEN(InitialPositionSFEN.STANDARD) as Position;
    applyPieceSet(
      position,
      toMinishogiPieceSet({ king: 2, rook: 2, bishop: 2, gold: 2, silver: 2, pawn: 18 }),
      "blackHand",
    );
    expect(position.sfen).toBe(InitialPositionSFEN.STANDARD);
  });

  it("isValidMinishogiPieceSet", () => {
    const valid = (sfen: string) => isValidMinishogiPieceSet(Position.newBySFEN(sfen) as Position);
    // 平手・駒落ち・成駒や持ち駒を含む局面は妥当
    expect(valid(InitialPositionSFEN.STANDARD)).toBe(true);
    expect(valid("r1sgk/4p/5/P4/KGSBR b - 1")).toBe(true);
    expect(valid("2sgk/4p/5/P4/KGSBR b - 1")).toBe(true);
    expect(valid("r1s1k/2g1+B/1p3/5/KGS1R w Pb 12")).toBe(true);
    // 玉が無い・片方しか無い・同じ側に 2 枚ある
    expect(valid(InitialPositionSFEN.EMPTY)).toBe(false);
    expect(valid("rbsg1/4p/5/P4/KGSBR b - 1")).toBe(false);
    expect(valid("rbsgK/4p/5/P4/KGSBR b - 1")).toBe(false);
    // 駒の枚数が平手を超える・桂香がある
    expect(valid("rbsgk/4p/5/P4/KGSBR b P 1")).toBe(false);
    expect(valid("rbsgk/4p/5/P4/KGSB+R b R 1")).toBe(false);
    expect(valid("rbsgk/4p/5/P3+P/KGSBR b - 1")).toBe(false);
    // 桂・香を含む局面は SFEN では読み込めないため、駒を直接置いて作る。
    const withLanceInHand = Position.newBySFEN(InitialPositionSFEN.STANDARD) as Position;
    withLanceInHand.blackHand.add(PieceType.LANCE, 1); // rbsgk/4p/5/P4/KGSBR b L 1
    expect(isValidMinishogiPieceSet(withLanceInHand)).toBe(false);
    const withKnightOnBoard = Position.newBySFEN(InitialPositionSFEN.STANDARD) as Position;
    withKnightOnBoard.board.set(new Square(1, 4), new Piece(Color.WHITE, PieceType.KNIGHT)); // rbsgk/4p/5/P3n/KGSBR b - 1
    expect(isValidMinishogiPieceSet(withKnightOnBoard)).toBe(false);
  });

  it("applyPieceSet/decrease", () => {
    const position = Position.newBySFEN(InitialPositionSFEN.STANDARD) as Position;
    // 減らす方向だけの変更は追加先に関わらず、盤上優先で削除し、次に多い駒台から削除する。
    applyPieceSet(
      position,
      { king: 1, rook: 1, bishop: 1, gold: 1, silver: 1, knight: 0, lance: 0, pawn: 1 },
      "board",
    );
    const counts = countExistingPieces(position);
    expect(counts.king).toBe(1);
    expect(counts.rook + counts.dragon).toBe(1);
    expect(counts.bishop + counts.horse).toBe(1);
    expect(counts.gold).toBe(1);
    expect(counts.silver + counts.promSilver).toBe(1);
    expect(counts.knight + counts.promKnight).toBe(0);
    expect(counts.lance + counts.promLance).toBe(0);
    expect(counts.pawn + counts.promPawn).toBe(1);
  });

  it("applyPieceSet/increase to board", () => {
    const position = Position.newBySFEN(InitialPositionSFEN.TSUME_SHOGI) as Position;
    // TSUME_SHOGI は 2 枚の歩が全て後手の駒台にある。1枚増やすと駒台はそのままで盤上に追加される。
    expect(position.whiteHand.count(PieceType.PAWN)).toBe(2);
    applyPieceSet(
      position,
      { king: 1, rook: 2, bishop: 2, gold: 2, silver: 2, knight: 0, lance: 0, pawn: 3 },
      "board",
    );
    const counts = countExistingPieces(position);
    expect(counts.pawn + counts.promPawn).toBe(3);
    expect(position.whiteHand.count(PieceType.PAWN)).toBe(2);
    expect(
      Square.all.filter((square) => position.board.at(square)?.type === PieceType.PAWN),
    ).toHaveLength(1);
  });

  it("applyPieceSet/increase to blackHand", () => {
    const position = Position.newBySFEN(InitialPositionSFEN.EMPTY) as Position;
    applyPieceSet(
      position,
      { king: 0, rook: 2, bishop: 0, gold: 0, silver: 0, knight: 0, lance: 0, pawn: 0 },
      "blackHand",
    );
    expect(position.blackHand.count(PieceType.ROOK)).toBe(2);
    expect(position.whiteHand.count(PieceType.ROOK)).toBe(0);
    expect(countExistingPieces(position).rook).toBe(2);
  });

  it("applyPieceSet/increase to whiteHand", () => {
    const position = Position.newBySFEN(InitialPositionSFEN.EMPTY) as Position;
    applyPieceSet(
      position,
      { king: 0, rook: 0, bishop: 1, gold: 0, silver: 0, knight: 0, lance: 0, pawn: 0 },
      "whiteHand",
    );
    expect(position.whiteHand.count(PieceType.BISHOP)).toBe(1);
    expect(position.blackHand.count(PieceType.BISHOP)).toBe(0);
    expect(countExistingPieces(position).bishop).toBe(1);
  });

  it("applyPieceSet/king is always placed on the board", () => {
    const position = Position.newBySFEN(InitialPositionSFEN.EMPTY) as Position;
    applyPieceSet(
      position,
      { king: 1, rook: 0, bishop: 0, gold: 0, silver: 0, knight: 0, lance: 0, pawn: 0 },
      "blackHand",
    );
    expect(countExistingPieces(position).king).toBe(1);
    const onBoard = Square.all.some((square) => position.board.at(square)?.type === PieceType.KING);
    expect(onBoard).toBe(true);
  });

  it("applyPieceSet/two kings get different colors", () => {
    const position = Position.newBySFEN(InitialPositionSFEN.EMPTY) as Position;
    // 玉が1枚も無い局面から一気に2枚へ増やしても、先手玉と後手玉が1枚ずつになるべき。
    applyPieceSet(
      position,
      { king: 2, rook: 0, bishop: 0, gold: 0, silver: 0, knight: 0, lance: 0, pawn: 0 },
      "blackHand",
    );
    expect(countExistingPieces(position).king).toBe(2);
    const hasBlackKing = Square.all.some(
      (square) =>
        position.board.at(square)?.type === PieceType.KING &&
        position.board.at(square)?.color === Color.BLACK,
    );
    const hasWhiteKing = Square.all.some(
      (square) =>
        position.board.at(square)?.type === PieceType.KING &&
        position.board.at(square)?.color === Color.WHITE,
    );
    expect(hasBlackKing).toBe(true);
    expect(hasWhiteKing).toBe(true);
  });
});
