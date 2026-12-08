import {
  BOARD_SIZE,
  Color,
  exportCSA,
  exportJKFString,
  exportKIF,
  importCSA,
  importJKFString,
  importKIF,
  InitialPositionSFEN,
  Move,
  PieceType,
  Position,
  Record,
  Square,
} from "tsshogi";
import { listLegalMoves, searchBestMove } from "@/renderer/players/minishogi_ai.js";

function perft(position: Position, depth: number): number {
  if (depth === 0) {
    return 1;
  }
  let n = 0;
  for (const move of listLegalMoves(position)) {
    position.doMove(move, { ignoreValidation: true });
    n += perft(position, depth - 1);
    position.undoMove(move);
  }
  return n;
}

describe("minishogi", () => {
  it("board size", () => {
    expect(BOARD_SIZE).toBe(5);
    expect(Square.all.length).toBe(25);
    expect(Square.newByUSI("5e")?.index).toBe(20);
    expect(Square.newByUSI("6a")).toBeNull();
    expect(Square.newByUSI("1f")).toBeNull();
    expect(new Square(5, 5).opposite.equals(new Square(1, 1))).toBeTruthy();
  });

  it("initial position", () => {
    const position = new Position();
    expect(position.sfen).toBe("rbsgk/4p/5/P4/KGSBR b - 1");
    expect(position.board.at(new Square(5, 5))?.type).toBe(PieceType.KING);
    expect(position.board.at(new Square(1, 1))?.type).toBe(PieceType.KING);
    expect(
      Position.isValidSFEN("lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b -"),
    ).toBe(false);
  });

  it("perft", () => {
    // 5五将棋の初期局面の perft の既知の値
    const position = Position.newBySFEN(InitialPositionSFEN.STANDARD) as Position;
    expect([1, 2, 3, 4].map((d) => perft(position, d))).toEqual([14, 181, 2512, 35401]);
  });

  it("promotion zone", () => {
    const position = Position.newBySFEN("4k/5/P4/5/K4 b - 1") as Position;
    // 2段目へは成れない
    expect(position.isValidMove(position.createMoveByUSI("5c5b+") as Move)).toBe(false);
    expect(position.isValidMove(position.createMoveByUSI("5c5b") as Move)).toBe(true);
    position.doMove(position.createMoveByUSI("5c5b") as Move);
    position.doMove(position.createMoveByUSI("1a2a") as Move);
    // 1段目へは成らなければならない
    expect(position.isValidMove(position.createMoveByUSI("5b5a") as Move)).toBe(false);
    expect(position.isValidMove(position.createMoveByUSI("5b5a+") as Move)).toBe(true);
  });

  it("nifu and drops", () => {
    const position = Position.newBySFEN("4k/5/5/P4/K4 b P 1") as Position;
    expect(position.isValidMove(position.createMoveByUSI("P*5b") as Move)).toBe(false);
    expect(position.isValidMove(position.createMoveByUSI("P*4b") as Move)).toBe(true);
    expect(position.isValidMove(position.createMoveByUSI("P*4a") as Move)).toBe(false);
  });

  it("usi record", () => {
    // 飛車で歩を取り、金で取り返す。(敵陣は 1 段目だけなので 1二では成れない)
    const record = Record.newByUSI("position startpos moves 1e1b 2a1b") as Record;
    expect(record).toBeInstanceOf(Record);
    expect(record.position.sfen).toBe("rbs1k/4g/5/P4/KGSB1 b Pr 1");
    expect(record.position.color).toBe(Color.BLACK);
    expect(record.usi).toBe("position startpos moves 1e1b 2a1b");
  });

  it("KIF round trip", () => {
    const record = Record.newByUSI("position startpos moves 1e1b 2a1b P*2b 1b2b") as Record;
    const kif = exportKIF(record);
    expect(kif).toContain("手合割：5五将棋");
    const imported = importKIF(kif) as Record;
    expect(imported).toBeInstanceOf(Record);
    imported.goto(Number.MAX_SAFE_INTEGER);
    expect(imported.usi).toBe(record.usi);

    // 局面図 (BOD) を含む KIF
    const position = Position.newBySFEN("4k/5/2+R2/P4/K4 b GSbp 1") as Position;
    const record2 = new Record(position);
    const kif2 = exportKIF(record2);
    expect(kif2).toContain("  ５ ４ ３ ２ １");
    expect(kif2).toContain("| ・ ・ ・ ・v玉|一");
    const imported2 = importKIF(kif2) as Record;
    expect(imported2.initialPosition.sfen).toBe(position.sfen);
  });

  it("CSA round trip", () => {
    const record = Record.newByUSI("position startpos moves 1e1b 2a1b P*2b 1b2b") as Record;
    const csa = exportCSA(record);
    const imported = importCSA(csa) as Record;
    expect(imported).toBeInstanceOf(Record);
    imported.goto(Number.MAX_SAFE_INTEGER);
    expect(imported.usi).toBe(record.usi);

    const position = Position.newBySFEN("4k/5/2+R2/P4/K4 w GSbp 1") as Position;
    const csa2 = exportCSA(new Record(position));
    expect(csa2).toContain("P3 *  * +RY *  * \n");
    const imported2 = importCSA(csa2) as Record;
    expect(imported2.initialPosition.sfen).toBe(position.sfen);
  });

  it("JKF round trip", () => {
    const position = Position.newBySFEN("4k/5/2+R2/P4/K4 w GSbp 1") as Position;
    const record = new Record(position);
    const imported = importJKFString(exportJKFString(record)) as Record;
    expect(imported.initialPosition.sfen).toBe(position.sfen);
  });

  it("AI finds mate in 1", () => {
    // 金打ちで詰み (G*1b または G*3b)
    const position = Position.newBySFEN("4k/5/4P/5/K4 b G 1") as Position;
    const result = searchBestMove(position, { timeLimitMs: 2000, maxDepth: 3, randomness: 0 });
    expect(["G*1b", "G*3b"]).toContain(result.move?.usi);
    position.doMove(result.move as Move);
    expect(listLegalMoves(position)).toHaveLength(0);
  });

  it("AI captures hanging piece", () => {
    const position = Position.newBySFEN("4k/5/2r2/2R2/K4 b - 1") as Position;
    const result = searchBestMove(position, { timeLimitMs: 2000, maxDepth: 3, randomness: 0 });
    expect(result.move?.usi).toBe("3d3c");
  });
});
