import { Color, exportCSA, exportKI2, exportKIF, importCSA, Move, Position, Record } from "tsshogi";
import { listLegalMoves } from "@/renderer/players/minishogi_ai.js";
import {
  CHECK_LINE,
  LINE1,
  LINE1_KI2,
  LINE1_KIF,
  LINE1_SFENS,
  LINE2,
  LINE2_CSA,
  MATE_IN_1,
  MATE_IN_3,
  REPETITION,
  STANDARD_CSA_BOARD,
  STANDARD_SFEN,
  TRANSPOSITION,
  TRY_BLACK,
  TRY_WHITE,
  WHITE_MATED_SFEN,
} from "@/tests/mock/minishogi.js";

// src/tests/mock/minishogi.ts のテストデータが正しいことを検証する。
function play(sfen: string, moves: string[]): Record {
  const record = Record.newByUSI(`position sfen ${sfen} moves ${moves.join(" ")}`);
  if (record instanceof Error) {
    throw record;
  }
  expect(record.moves.length).toBe(moves.length + 1);
  expect(record.moves.slice(1).map((node) => (node.move as Move).usi)).toEqual(moves);
  return record;
}

describe("tests/mock/minishogi", () => {
  it("LINE1", () => {
    expect(new Position().getSFEN(1)).toBe(STANDARD_SFEN);
    const record = play(STANDARD_SFEN, LINE1);
    for (let ply = 0; ply <= LINE1.length; ply++) {
      record.goto(ply);
      expect(record.sfen).toBe(LINE1_SFENS[ply]);
      expect(record.position.checked).toBeFalsy();
    }
    const kif = exportKIF(record, {});
    LINE1_KIF.forEach((move, i) => {
      expect(kif).toContain(`${String(i + 1).padStart(4)} ${move}`);
    });
    expect(exportKI2(record, {})).toContain(LINE1_KI2.slice(0, 6).join("    "));
  });

  it("LINE2", () => {
    const record = play(STANDARD_SFEN, LINE2);
    for (let ply = 0; ply <= LINE2.length; ply++) {
      record.goto(ply);
      expect(record.position.checked).toBeFalsy();
    }
    const csa = exportCSA(record, {});
    expect(csa.split("\n").filter((line) => /^[+-]\d{4}/.test(line))).toEqual(LINE2_CSA);
    const fromCSA = importCSA(csa) as Record;
    fromCSA.goto(LINE2.length);
    expect(fromCSA.sfen).toBe(record.sfen);
  });

  it("STANDARD_CSA_BOARD", () => {
    const record = importCSA(STANDARD_CSA_BOARD.join("\n") + "\nP+\nP-\n+\n");
    if (record instanceof Error) {
      throw record;
    }
    expect(record.position.sfen).toBe(STANDARD_SFEN);
  });

  it("TRANSPOSITION", () => {
    const record1 = play(STANDARD_SFEN, TRANSPOSITION.line1);
    const record2 = play(STANDARD_SFEN, TRANSPOSITION.line2);
    expect(record1.sfen).toBe(TRANSPOSITION.sfen);
    expect(record2.sfen).toBe(TRANSPOSITION.sfen);
    expect(TRANSPOSITION.line1).not.toEqual(TRANSPOSITION.line2);
  });

  it("CHECK_LINE", () => {
    const record = play(STANDARD_SFEN, CHECK_LINE.moves);
    const checkPlies: number[] = [];
    for (let ply = 0; ply <= CHECK_LINE.moves.length; ply++) {
      record.goto(ply);
      if (record.position.checked) {
        checkPlies.push(ply);
      }
    }
    expect(checkPlies).toEqual(CHECK_LINE.checkPlies);
  });

  it("MATE_IN_1", () => {
    const position = Position.newBySFEN(MATE_IN_1.sfen) as Position;
    const mates = listLegalMoves(position).filter((move) => {
      position.doMove(move);
      const mated = position.checked && listLegalMoves(position).length === 0;
      position.undoMove(move);
      return mated;
    });
    expect(mates.map((move) => move.usi)).toEqual([MATE_IN_1.move]);
    const record = play(MATE_IN_1.sfen, [MATE_IN_1.move]);
    expect(record.sfen).toBe(MATE_IN_1.matedSFEN);
  });

  it("MATE_IN_3", () => {
    const position = Position.newBySFEN(MATE_IN_3.sfen) as Position;
    // 1手詰めは無い
    expect(
      listLegalMoves(position).some((move) => {
        position.doMove(move);
        const mated = position.checked && listLegalMoves(position).length === 0;
        position.undoMove(move);
        return mated;
      }),
    ).toBeFalsy();
    // 手番でない後手の玉に王手が掛かっていない (局面として正しい)
    expect((Position.newBySFEN(MATE_IN_3.sfen.replace(" b ", " w ")) as Position).checked).toBe(
      false,
    );
    const record = play(MATE_IN_3.sfen, MATE_IN_3.moves);
    record.goto(1);
    expect(record.position.checked).toBeTruthy();
    expect(listLegalMoves(record.position).map((move) => move.usi)).toEqual([MATE_IN_3.moves[1]]);
    record.goto(3);
    expect(record.position.checked).toBeTruthy();
    expect(listLegalMoves(record.position)).toHaveLength(0);
  });

  it("WHITE_MATED_SFEN", () => {
    const position = Position.newBySFEN(WHITE_MATED_SFEN) as Position;
    expect(position.checked).toBeTruthy();
    expect(listLegalMoves(position)).toHaveLength(0);
  });

  it("TRY", () => {
    const black = play(TRY_BLACK.sfen, TRY_BLACK.moves);
    expect(black.position.board.findKing(Color.BLACK)?.usi).toBe("1a");
    const white = play(TRY_WHITE.sfen, TRY_WHITE.moves);
    expect(white.position.board.findKing(Color.WHITE)?.usi).toBe("5e");
  });

  it("REPETITION", () => {
    const record = play(STANDARD_SFEN, REPETITION);
    const counts = new Map<string, number>();
    for (let ply = 0; ply <= REPETITION.length; ply++) {
      record.goto(ply);
      const key = record.position.sfen;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    expect(counts.get(STANDARD_SFEN)).toBe(4);
    expect(record.position.checked).toBeFalsy();
  });
});
