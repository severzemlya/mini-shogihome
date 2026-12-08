import {
  exportCSA,
  exportJKF,
  exportJKFString,
  exportKI2,
  exportKIF,
  importCSA,
  importJKF,
  importJKFString,
  importKI2,
  importKIF,
  InitialPositionSFEN,
  JKF,
  Move,
  Position,
  Record,
  specialMove,
  SpecialMoveType,
} from "tsshogi";
import { listLegalMoves } from "@/renderer/players/minishogi_ai.js";
import {
  CHECK_LINE,
  LINE1,
  LINE1_KI2,
  LINE1_KIF,
  LINE2,
  MATE_IN_3,
  STANDARD_CSA_BOARD,
  STANDARD_SFEN,
  TRY_BLACK,
  TRY_WHITE,
} from "@/tests/mock/minishogi.js";

// 他のソフトウェアとの互換性 (5五将棋の局面を本将棋の局面と取り違えられない書き出し) と、
// 書き出した棋譜を読み戻せることを確認する。

/** アプリで選べる 4 つの開始局面 */
const START_POSITIONS = [
  { name: "5五将棋", sfen: InitialPositionSFEN.STANDARD },
  { name: "角落ち", sfen: InitialPositionSFEN.HANDICAP_BISHOP },
  { name: "飛車落ち", sfen: InitialPositionSFEN.HANDICAP_ROOK },
  { name: "二枚落ち", sfen: InitialPositionSFEN.HANDICAP_2PIECES },
];

/** 4 つの開始局面以外も含む、5五将棋向けに置き換えた全ての初期局面 */
const ALL_INITIAL_POSITIONS = Object.values(InitialPositionSFEN) as string[];

function newRecord(sfen: string, moves: string[]): Record {
  const record = Record.newByUSI(`position sfen ${sfen} moves ${moves.join(" ")}`);
  if (record instanceof Error) {
    throw record;
  }
  expect(record.moves.length).toBe(moves.length + 1);
  return record;
}

/**
 * 合法手を決まった規則で選んで指し進めた棋譜を作る。
 * (成り・不成・駒打ち・駒取りなどを含む手順を開始局面ごとに用意するため)
 */
function newLegalLine(sfen: string, plies: number): string[] {
  const position = Position.newBySFEN(sfen) as Position;
  const moves: string[] = [];
  for (let ply = 0; ply < plies; ply++) {
    const legalMoves = listLegalMoves(position);
    if (legalMoves.length === 0) {
      break;
    }
    const move = legalMoves[(ply * 7 + 3) % legalMoves.length];
    moves.push(move.usi);
    position.doMove(move);
  }
  return moves;
}

function mainline(record: Record): string[] {
  const moves: string[] = [];
  record.goto(0);
  while (record.goForward()) {
    const move = record.current.move;
    moves.push(move instanceof Move ? move.usi : move.type);
  }
  record.goto(0);
  return moves;
}

function expectSameRecord(actual: Record | Error, expected: Record) {
  if (actual instanceof Error) {
    throw actual;
  }
  expect(actual.initialPosition.sfen).toBe(expected.initialPosition.sfen);
  expect(mainline(actual)).toEqual(mainline(expected));
}

describe("minishogi/interop", () => {
  describe("JKF", () => {
    it("初期局面のプリセットは常に OTHER で 5x5 の盤面を明示する", () => {
      for (const sfen of ALL_INITIAL_POSITIONS) {
        const jkf = exportJKF(new Record(Position.newBySFEN(sfen) as Position));
        expect(jkf.initial?.preset, sfen).toBe("OTHER");
        const data = jkf.initial?.data;
        expect(data, sfen).toBeTruthy();
        expect(data?.board, sfen).toHaveLength(5);
        for (const column of data?.board as object[][]) {
          expect(column, sfen).toHaveLength(5);
        }
        expect(data?.hands, sfen).toHaveLength(2);
      }
    });

    it("5五将棋の初期局面の盤面・手番・持ち駒", () => {
      const jkf = exportJKF(new Record());
      expect(jkf.initial).toEqual({
        preset: "OTHER",
        data: {
          color: 0,
          // board[x - 1][y - 1] が x 筋 y 段のマス
          board: [
            [{ color: 1, kind: "OU" }, { color: 1, kind: "FU" }, {}, {}, { color: 0, kind: "HI" }],
            [{ color: 1, kind: "KI" }, {}, {}, {}, { color: 0, kind: "KA" }],
            [{ color: 1, kind: "GI" }, {}, {}, {}, { color: 0, kind: "GI" }],
            [{ color: 1, kind: "KA" }, {}, {}, {}, { color: 0, kind: "KI" }],
            [{ color: 1, kind: "HI" }, {}, {}, { color: 0, kind: "FU" }, { color: 0, kind: "OU" }],
          ],
          hands: [
            { FU: 0, KY: 0, KE: 0, GI: 0, KI: 0, KA: 0, HI: 0 },
            { FU: 0, KY: 0, KE: 0, GI: 0, KI: 0, KA: 0, HI: 0 },
          ],
        },
      });
    });

    it("駒落ちは後手番・持ち駒付きの局面も含めて往復する", () => {
      const jkf = exportJKF(
        new Record(Position.newBySFEN(InitialPositionSFEN.HANDICAP_2PIECES) as Position),
      );
      expect(jkf.initial?.data?.color).toBe(1);
      // 二枚落ちでは 5一の飛車と 4一の角が無い
      const board = jkf.initial?.data?.board as object[][];
      expect(board[4][0]).toEqual({});
      expect(board[3][0]).toEqual({});
      expect(board[2][0]).toEqual({ color: 1, kind: "GI" });

      const sfen = "4k/5/2+R2/P4/K4 w GSbp 1";
      const hands = exportJKF(new Record(Position.newBySFEN(sfen) as Position)).initial?.data
        ?.hands;
      expect(hands?.[0]).toMatchObject({ GI: 1, KI: 1, FU: 0, KA: 0, HI: 0 });
      expect(hands?.[1]).toMatchObject({ FU: 1, KA: 1, GI: 0, KI: 0, HI: 0 });
    });

    it("全ての初期局面と手順が往復する", () => {
      for (const sfen of ALL_INITIAL_POSITIONS) {
        const moves = newLegalLine(sfen, 16);
        const record = newRecord(sfen, moves);
        record.goto(Number.MAX_SAFE_INTEGER);
        record.append(specialMove(SpecialMoveType.RESIGN));
        expectSameRecord(importJKFString(exportJKFString(record)), record);
      }
      const record = newRecord(STANDARD_SFEN, LINE1);
      expectSameRecord(importJKFString(exportJKFString(record)), record);
    });

    it("以前の版が書き出したプリセットを以前の版と同じ 5五将棋の局面として読み込む", () => {
      // 以前の版の exportJKF は 5五将棋向けに読み替えた駒落ちをこれらのプリセットで書き出していた。
      const cases = [
        { preset: "HIRATE", sfen: InitialPositionSFEN.STANDARD },
        { preset: "KY", sfen: InitialPositionSFEN.HANDICAP_LANCE }, // 金落ち
        { preset: "KY_R", sfen: InitialPositionSFEN.HANDICAP_RIGHT_LANCE }, // 銀落ち
        { preset: "KA", sfen: InitialPositionSFEN.HANDICAP_BISHOP },
        { preset: "HI", sfen: InitialPositionSFEN.HANDICAP_ROOK },
        { preset: "HIKY", sfen: InitialPositionSFEN.HANDICAP_ROOK_LANCE }, // 飛歩落ち
        { preset: "2", sfen: InitialPositionSFEN.HANDICAP_2PIECES },
        { preset: "4", sfen: InitialPositionSFEN.HANDICAP_4PIECES }, // 三枚落ち
        { preset: "6", sfen: InitialPositionSFEN.HANDICAP_6PIECES }, // 四枚落ち
        { preset: "8", sfen: InitialPositionSFEN.HANDICAP_8PIECES }, // 五枚落ち
        { preset: "10", sfen: InitialPositionSFEN.HANDICAP_10PIECES },
      ];
      for (const { preset, sfen } of cases) {
        const record = importJKF({ header: {}, initial: { preset }, moves: [{}] });
        if (record instanceof Error) {
          throw record;
        }
        expect(record.initialPosition.sfen, preset).toBe(sfen);
        // 書き出し直すと OTHER で 5x5 の盤面を明示し、同じ局面に読み戻せる
        const jkf = exportJKF(record);
        expect(jkf.initial?.preset, preset).toBe("OTHER");
        const reimported = importJKF(jkf);
        if (reimported instanceof Error) {
          throw reimported;
        }
        expect(reimported.initialPosition.sfen, preset).toBe(sfen);
      }
      // 以前の版の HIRATE と指し手
      const record = importJKF({
        header: {},
        initial: { preset: "HIRATE" },
        moves: [
          {},
          { move: { color: 0, piece: "KI", from: { x: 4, y: 5 }, to: { x: 4, y: 4 } } },
          { move: { color: 1, piece: "KI", from: { x: 2, y: 1 }, to: { x: 2, y: 2 } } },
        ],
      } as JKF);
      expectSameRecord(record, newRecord(STANDARD_SFEN, ["4e4d", "2a2b"]));
    });

    it("以前の版も書き出していないプリセットはエラーにする", () => {
      for (const preset of ["3", "5", "5_L", "UNKNOWN"]) {
        const record = importJKF({ header: {}, initial: { preset }, moves: [{}] });
        expect(record, preset).toBeInstanceOf(Error);
        expect((record as Error).message, preset).toContain(preset);
        expect((record as Error).message, preset).toContain("OTHER");
      }
    });

    it("初期局面の指定が無いものは 5五将棋の初期局面", () => {
      const record = importJKF({ header: {}, moves: [{}] }) as Record;
      expect(record).toBeInstanceOf(Record);
      expect(record.initialPosition.sfen).toBe(STANDARD_SFEN);
    });
  });

  describe("KIF / KI2", () => {
    it("4 つの開始局面を書き出して読み戻す", () => {
      for (const { name, sfen } of START_POSITIONS) {
        const record = newRecord(sfen, newLegalLine(sfen, 20));
        const kif = exportKIF(record, {});
        const ki2 = exportKI2(record, {});
        if (sfen === InitialPositionSFEN.STANDARD) {
          expect(kif.startsWith("手合割：5五将棋\n"), name).toBeTruthy();
          expect(ki2.startsWith("手合割：5五将棋\n"), name).toBeTruthy();
        } else {
          // 駒落ちは本将棋の手合割と取り違えられないよう局面図 (BOD) で書き出す
          for (const data of [kif, ki2]) {
            expect(data, name).not.toContain("手合割");
            expect(data, name).toContain("  ５ ４ ３ ２ １\n");
            expect(data, name).toContain("後手番\n");
          }
        }
        expectSameRecord(importKIF(kif), record);
        expectSameRecord(importKI2(ki2), record);
      }
    });

    it("手合割の名前で書かれた 5五将棋の開始局面", () => {
      for (const { name, sfen } of START_POSITIONS) {
        const handicap = name === "5五将棋" ? "平手" : name;
        expect((importKIF(`手合割：${handicap}\n`) as Record).initialPosition.sfen).toBe(sfen);
        expect((importKI2(`手合割：${handicap}\n`) as Record).initialPosition.sfen).toBe(sfen);
      }
    });

    it("テスト用の手順を KI2 で書き出して読み戻す", () => {
      const lines = [
        { sfen: STANDARD_SFEN, moves: LINE1 },
        { sfen: STANDARD_SFEN, moves: LINE2 },
        { sfen: STANDARD_SFEN, moves: CHECK_LINE.moves },
        { sfen: MATE_IN_3.sfen, moves: MATE_IN_3.moves },
        { sfen: TRY_BLACK.sfen, moves: TRY_BLACK.moves },
        { sfen: TRY_WHITE.sfen, moves: TRY_WHITE.moves },
      ];
      for (const { sfen, moves } of lines) {
        const record = newRecord(sfen, moves);
        expectSameRecord(importKI2(exportKI2(record, {})), record);
        expectSameRecord(importKIF(exportKIF(record, {})), record);
      }
      // LINE1 の KI2 表記
      const ki2 = exportKI2(newRecord(STANDARD_SFEN, LINE1), {});
      expect(ki2).toContain(LINE1_KI2.slice(0, 6).join("    ") + "\n");
      expect(ki2.endsWith(LINE1_KI2.slice(6).join("    "))).toBeTruthy();
      // 成りと同
      const check = exportKI2(newRecord(STANDARD_SFEN, CHECK_LINE.moves), {});
      expect(check).toContain("△４五飛成");
      expect(check).toContain("▲同　玉");
      // 駒打ち (盤上の銀が行けないマスへの打は「打」を省略し、行けるマスへの打には「打」を付ける)
      expect(exportKI2(newRecord(MATE_IN_3.sfen, MATE_IN_3.moves), {})).toContain(
        "▲２二銀    △１二玉    ▲２一銀打",
      );
    });

    it("KI2 の相対位置 (右・左・寄・上) と成・不成を読み戻す", () => {
      const cases = [
        // 4四と2四の金がどちらも3三へ行ける
        { sfen: "4k/5/5/1G1G1/K4 b - 1", move: "4d3c", ki2: "▲３三金左" },
        { sfen: "4k/5/5/1G1G1/K4 b - 1", move: "2d3c", ki2: "▲３三金右" },
        // 4四の金は寄、3五の金は上
        { sfen: "4k/5/5/1G3/K1G2 b - 1", move: "4d3d", ki2: "▲３四金寄" },
        { sfen: "4k/5/5/1G3/K1G2 b - 1", move: "3e3d", ki2: "▲３四金上" },
        // 敵陣 (1 段目) に入る銀の成・不成
        { sfen: "4k/1S3/5/5/K4 b - 1", move: "4b4a+", ki2: "▲４一銀成" },
        { sfen: "4k/1S3/5/5/K4 b - 1", move: "4b4a", ki2: "▲４一銀不成" },
      ];
      for (const { sfen, move, ki2 } of cases) {
        const record = newRecord(sfen, [move]);
        const data = exportKI2(record, {});
        expect(data.endsWith("\n" + ki2), move).toBeTruthy();
        expectSameRecord(importKI2(data), record);
      }
    });
  });

  describe("CSA", () => {
    it("初期局面は PI を使わず P1〜P5 で明示する", () => {
      for (const sfen of ALL_INITIAL_POSITIONS) {
        const csa = exportCSA(new Record(Position.newBySFEN(sfen) as Position), {});
        const lines = csa.split("\n");
        expect(
          lines.some((line) => line.startsWith("PI")),
          sfen,
        ).toBeFalsy();
        expect(
          lines.filter((line) => /^P[1-9]/.test(line)),
          sfen,
        ).toHaveLength(5);
        expect(
          lines.filter((line) => line.startsWith("P+")),
          sfen,
        ).toHaveLength(1);
        expect(
          lines.filter((line) => line.startsWith("P-")),
          sfen,
        ).toHaveLength(1);
      }
      expect(exportCSA(new Record(), {})).toBe(
        "V2.2\n" + STANDARD_CSA_BOARD.join("\n") + "\nP+\nP-\n+\n",
      );
      // 駒落ちは後手番
      expect(
        exportCSA(
          new Record(Position.newBySFEN(InitialPositionSFEN.HANDICAP_ROOK) as Position),
          {},
        ),
      ).toBe(
        "V2.2\n" +
          ["P1 * -KA-GI-KI-OU", ...STANDARD_CSA_BOARD.slice(1)].join("\n") +
          "\nP+\nP-\n-\n",
      );
    });

    it("4 つの開始局面を書き出して読み戻す", () => {
      for (const { sfen } of START_POSITIONS) {
        const record = newRecord(sfen, newLegalLine(sfen, 20));
        expectSameRecord(importCSA(exportCSA(record, {})), record);
        expectSameRecord(importCSA(exportCSA(record, { v3: { milliseconds: true } })), record);
      }
    });

    it("以前の版が書き出した PI と PI による駒落ちを読み込む", () => {
      const cases = [
        { csa: "PI\n+\n", sfen: InitialPositionSFEN.STANDARD },
        { csa: "PI41KA\n-\n", sfen: InitialPositionSFEN.HANDICAP_BISHOP },
        { csa: "PI51HI\n-\n", sfen: InitialPositionSFEN.HANDICAP_ROOK },
        { csa: "PI51HI41KA\n-\n", sfen: InitialPositionSFEN.HANDICAP_2PIECES },
      ];
      for (const { csa, sfen } of cases) {
        expect((importCSA(csa) as Record).initialPosition.sfen, csa).toBe(sfen);
      }
      expectSameRecord(
        importCSA("PI\n+\n+4544KI\n-2122KI\n"),
        newRecord(STANDARD_SFEN, ["4e4d", "2a2b"]),
      );
    });
  });

  describe("5五将棋に無い駒 (香・桂とその成駒) の KIF / KI2", () => {
    /** 5x5 の局面図 (rank5 は先手の 5 段目) */
    function bod(rank1: string, rank5: string, blackHand = "なし"): string {
      return (
        "後手の持駒：なし\n" +
        `|${rank1}|一\n` +
        "| ・ ・ ・ ・v歩|二\n" +
        "| ・ ・ ・ ・ ・|三\n" +
        "| 歩 ・ ・ ・ ・|四\n" +
        `|${rank5}|五\n` +
        `先手の持駒：${blackHand}\n`
      );
    }
    const STANDARD_RANK1 = "v飛v角v銀v金v玉";
    const STANDARD_RANK5 = " 玉 金 銀 角 飛";

    it("盤面図・持ち駒にあればエラーにする", () => {
      const cases = [
        bod(STANDARD_RANK1, " 玉 金 銀 角 香"),
        bod(STANDARD_RANK1, " 玉 金 銀 角 桂"),
        bod(STANDARD_RANK1, " 玉 金 銀 角 杏"),
        bod(STANDARD_RANK1, " 玉 金 銀 角 圭"),
        bod("v香v角v銀v金v玉", STANDARD_RANK5),
        bod("v飛v角v銀v金v桂", STANDARD_RANK5),
        bod(STANDARD_RANK1, STANDARD_RANK5, "香"),
        bod(STANDARD_RANK1, STANDARD_RANK5, "歩 桂二"),
        "手合割：5五将棋\n後手の持駒：香\n",
      ];
      for (const text of cases) {
        expect(importKIF(text), text).toBeInstanceOf(Error);
        expect(importKIF(text + "   1 ５三歩(54)\n"), text).toBeInstanceOf(Error);
        expect(importKI2(text), text).toBeInstanceOf(Error);
        expect(importKI2(text + "▲５三歩\n"), text).toBeInstanceOf(Error);
      }
      // 5五将棋の駒だけの局面図は読み込める
      const record = importKIF(bod(STANDARD_RANK1, STANDARD_RANK5, "歩 銀二") + "先手番\n");
      if (record instanceof Error) {
        throw record;
      }
      expect(record.initialPosition.sfen).toBe("rbsgk/4p/5/P4/KGSBR b 2SP 1");
    });

    it("香・桂の指し手はエラーにする", () => {
      // 移動元の駒は盤面から決まるが、書かれた駒の種類が 5五将棋に無いものは受け付けない
      for (const move of ["５三香(54)", "５三桂(54)", "５三杏(54)", "５三成香(54)", "５三圭(54)"]) {
        expect(importKIF(`手合割：5五将棋\n   1 ${move}\n`), move).toBeInstanceOf(Error);
      }
      expect(importKIF("手合割：5五将棋\n   1 ５三歩(54)\n")).toBeInstanceOf(Record);
      expect(importKI2("手合割：5五将棋\n▲５三香\n")).toBeInstanceOf(Error);
      expect(importKI2("手合割：5五将棋\n▲５三桂\n")).toBeInstanceOf(Error);
    });

    it("読み込めた棋譜は SFEN / USI / KI2 / JKF で書き出して読み戻せる", () => {
      // 読み込みが成功した局面は必ず SFEN として読み直せる (KI2 の書き出しや局面編集の
      // 元に戻す・やり直すは SFEN を読み直すため、ここが崩れると例外や null になる)
      const texts = [
        bod(STANDARD_RANK1, STANDARD_RANK5, "歩 銀二") + "   1 ５三歩(54)\n   2 １三歩(12)\n",
        bod("v飛v角v銀v金v玉", " 玉 金 銀 角 ・", "飛") + "   1 ３三飛打\n",
        "手合割：5五将棋\n" + LINE1_KIF.map((move, i) => `${i + 1} ${move}\n`).join(""),
      ];
      for (const text of texts) {
        const record = importKIF(text);
        if (record instanceof Error) {
          throw new Error(`${text}: ${record.message}`);
        }
        expect(record.moves.length, text).toBeGreaterThan(1);
        for (let ply = 0; ply < record.moves.length; ply++) {
          record.goto(ply);
          expect(Position.newBySFEN(record.position.sfen), text).not.toBeNull();
        }
        const usi = record.getUSI({ startpos: false, allMoves: true });
        expectSameRecord(Record.newByUSI(usi), record);
        expectSameRecord(importKI2(exportKI2(record, {})), record);
        expectSameRecord(importJKF(exportJKF(record)), record);
      }
    });
  });

  describe("USI / SFEN", () => {
    it("startpos を使わない書き出し", () => {
      const record = newRecord(STANDARD_SFEN, ["4e4d", "2a2b"]);
      expect(record.getUSI({ startpos: false, allMoves: true })).toBe(
        "position sfen rbsgk/4p/5/P4/KGSBR b - 1 moves 4e4d 2a2b",
      );
      // エンジンへ送る局面 (既定) は startpos
      expect(record.getUSI({ allMoves: true })).toBe("position startpos moves 4e4d 2a2b");
      expectSameRecord(Record.newByUSI(record.getUSI({ startpos: false, allMoves: true })), record);
    });

    it("5五将棋に無い駒 (香・桂とその成駒) を含む SFEN は受け付けない", () => {
      for (const sfen of [
        "l3k/5/5/5/K4 b - 1",
        "n3k/5/5/5/K4 b - 1",
        "+l3k/5/5/5/K4 b - 1",
        "4k/5/5/5/K3+N b - 1",
        "4k/5/5/5/K4 b L 1",
        "4k/5/5/5/K4 b 2n 1",
      ]) {
        expect(Position.isValidSFEN(sfen), sfen).toBe(false);
        expect(Position.newBySFEN(sfen), sfen).toBeNull();
        expect(Record.newByUSI(`position sfen ${sfen}`), sfen).toBeInstanceOf(Error);
      }
      // 5五将棋の駒は全て受け付ける
      for (const sfen of [
        "r+b1gk/3+s+p/5/+P4/K1S+BR w GSp 1",
        "4k/5/5/5/K4 b 2R2B2G2S2P 1",
        "4k/5/5/5/K4 b rbgsp 1",
      ]) {
        expect(Position.isValidSFEN(sfen), sfen).toBe(true);
      }
    });

    it("USEN の局面に 5五将棋に無い駒がある", () => {
      expect(Record.newByUSEN("l3k_5_5_5_K4.b.-~0..")).toBeInstanceOf(Error);
      expect(Record.newByUSEN("4k_5_5_5_K4.b.-~0..")).toBeInstanceOf(Record);
    });
  });
});
