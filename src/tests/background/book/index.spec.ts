import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import {
  clearBook,
  closeBookSession,
  exportBook,
  getBookFormat,
  getBookInfo,
  importBookMoves,
  openBook,
  openBookAsNewSession,
  removeBookMove,
  saveBook,
  searchBookEntry,
  searchBookMoves,
  updateBookMove,
  updateBookMoveOrder,
  updateBookPositionComment,
} from "@/background/book/index.js";
import { loadSbkBook } from "@/background/book/sbk.js";
import { getTempPathForTesting } from "@/background/proc/env.js";
import { defaultBookImportSettings, PlayerCriteria, SourceType } from "@/common/settings/book.js";
import { createTestAperyBookFile } from "@/tests/mock/book.js";
import { defaultBookSession, SbkMoveEvaluation } from "@/common/book";

const tmpdir = path.join(getTempPathForTesting(), "book");

// 期待値ファイル (yaneuraou-copy.db など) と比較する。
// 意図して出力を変更した場合は、次のコマンドで期待値ファイルを更新する。
//   UPDATE_GOLDEN=1 npx vitest run src/tests/background/book/index.spec.ts
function expectGoldenFile(outputPath: string, goldenPath: string) {
  if (process.env.UPDATE_GOLDEN) {
    fs.copyFileSync(outputPath, goldenPath);
  }
  expect(fs.readFileSync(outputPath).toString("hex")).toBe(
    fs.readFileSync(goldenPath).toString("hex"),
  );
}

function sha256File(filePath: string) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("end", () => resolve(hash.digest("hex")));
    stream.on("error", reject);
  });
}

describe("background/book", () => {
  beforeAll(() => {
    fs.mkdirSync(tmpdir);
  });

  beforeEach(() => {
    clearBook(defaultBookSession);
  });

  it("default book format", () => {
    expect(getBookFormat(defaultBookSession)).toBe("yane2016");
  });

  describe("openBook", () => {
    describe("yaneuraou.db", () => {
      const sources = [
        "src/tests/testdata/book/yaneuraou.db",
        "src/tests/testdata/book/yaneuraou-crlf.db",
        "src/tests/testdata/book/yaneuraou-bom-crlf.db",
        "src/tests/testdata/book/yaneuraou-no-header.db",
        "src/tests/testdata/book/yaneuraou-bom-no-header.db",
      ];
      const patterns = [
        { options: { yaneOnTheFlyThresholdMB: 0.001 }, mode: "in-memory" },
        { options: { yaneOnTheFlyThresholdMB: 0.0005 }, mode: "on-the-fly" },
      ];
      for (const pattern of patterns) {
        for (const source of sources) {
          it(`mode=${pattern.mode} source=${source}`, async () => {
            const mode = await openBook(defaultBookSession, source, pattern.options);
            expect(mode).toBe(pattern.mode);

            const moves = await searchBookMoves(defaultBookSession, "rbsgk/4p/5/P4/KGSBR b - 1");
            expect(moves).toHaveLength(5);
            expect(moves[0].usi).toBe("2e1d");
            expect(moves[0].usi2).toBe("4a3b");
            expect(moves[0].score).toBe(63);
            expect(moves[0].depth).toBe(27);
            expect(moves[1].usi).toBe("5d5c");
            expect(moves[1].usi2).toBeUndefined();
            expect(moves[1].score).toBe(20);
            expect(moves[1].depth).toBe(25);
            expect(moves[2].usi).toBe("3e3d");
            expect(moves[3].usi).toBe("1e1c");
            expect(moves[4].usi).toBe("4e4d");
            const moves2 = await searchBookMoves(defaultBookSession, "rbsgk/4p/5/P3B/KGS1R w - 1");
            expect(moves2).toHaveLength(3);
            const moves3 = await searchBookMoves(
              defaultBookSession,
              "r1s1k/2g1+B/1p3/5/KGS1R w Pb 12",
            );
            expect(moves3).toHaveLength(0);
            const moves4 = await searchBookMoves(defaultBookSession, "rbsgk/5/P3p/4B/KGS1R w - 1");
            expect(moves4).toHaveLength(3);

            // comments
            expect(moves[0].comment).toBe("multi line comment 1\nmulti line comment 2");
            expect(moves[1].comment).toBe("single line comment");
            expect(moves[2].comment).toBe("");
          });
        }
      }

      it("invalid", async () => {
        await expect(
          openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou-invalid-header.db", {
            yaneOnTheFlyThresholdMB: 1,
          }),
        ).rejects.toThrow("Unsupported book header: #YANEURAOU-DB2016 2.00");
      });
    });

    describe("apery.bin", () => {
      const patterns = [
        // [JavaScript 版のみ] WebAssembly 版は常に On-the-fly モードで開く
        { options: { aperyOnTheFlyThresholdMB: 0.001, backend: "js" as const }, mode: "in-memory" },
        { options: { aperyOnTheFlyThresholdMB: 0.00005 }, mode: "on-the-fly" },
      ];
      for (const pattern of patterns) {
        it(`mode=${pattern.mode}`, async () => {
          const mode = await openBook(
            defaultBookSession,
            "src/tests/testdata/book/apery.bin",
            pattern.options,
          );
          expect(mode).toBe(pattern.mode);

          const moves = await searchBookMoves(defaultBookSession, "r1sgk/2b1p/P4/4B/KGS1R w - 4");
          expect(moves).toHaveLength(3);
          expect(moves[0].usi).toBe("5a5c");
          expect(moves[0].score).toBe(-30);
          expect(moves[0].count).toBe(69);
          expect(moves[1].usi).toBe("3b2c");
          expect(moves[1].score).toBe(-50);
          expect(moves[1].count).toBe(23);
          expect(moves[2].usi).toBe("1b1c");
          expect(moves[2].score).toBe(-100);
          expect(moves[2].count).toBe(8);

          // 棋譜 (scripts/gen-minishogi-book-fixtures.ts) の各局面
          const singleMoveCases = [
            "rbsgk/4p/5/P4/KGSBR b - 1",
            "rbsgk/4p/5/P3B/KGS1R w - 2",
            "r1sgk/2b1p/5/P3B/KGS1R b - 3",
            "r1sgk/2b2/P3p/4B/KGS1R b - 5",
            "r1sgk/2B2/P3p/5/KGS1R w B 6",
            "r2gk/1sB2/P3p/5/KGS1R b B 7",
            "r2gk/1sB2/P3p/3S1/KG2R w B 8",
            "r2gk/1sB2/P4/3Sp/KG2R b B 9",
            "r2gk/1sB2/P4/K2Sp/1G2R w B 10",
            "r1sgk/2B2/P4/K2Sp/1G2R b B 11",
            "r1sgk/2B2/P2S1/K3p/1G2R w B 12",
            "2sgk/2B2/r2S1/K3p/1G2R b Bp 13",
            "2sgk/2B2/r2S1/1K2p/1G2R w Bp 14",
            "2sgk/2B2/2rS1/1K2p/1G2R b Bp 15",
            "2sgk/2B2/2r2/1K2S/1G2R w BPp 16",
            "2sgk/2B2/4r/1K2S/1G2R b BPp 17",
            "2sgk/2BP1/4r/1K2S/1G2R w Bp 18",
            "2sgk/2BP1/4r/1K1pS/1G2R b B 19",
          ];
          for (const sfen of singleMoveCases) {
            const moves = await searchBookMoves(defaultBookSession, sfen);
            expect(moves).toHaveLength(1);
          }

          const notFoundCases = [
            "rbsgk/4p/P4/5/KGSBR w - 2",
            // 棋譜の最後の局面
            "2s+Pk/2B2/4r/1K1pS/1G2R w BG 20",
          ];
          for (const sfen of notFoundCases) {
            const moves = await searchBookMoves(defaultBookSession, sfen);
            expect(moves).toHaveLength(0);
          }
        });
      }
    });

    describe("yaneuraou.ybb", () => {
      const patterns = [
        // [JavaScript 版のみ] WebAssembly 版は常に On-the-fly モードで開く
        { options: { ybbOnTheFlyThresholdMB: 0.01, backend: "js" as const }, mode: "in-memory" },
        { options: { ybbOnTheFlyThresholdMB: 0.0001 }, mode: "on-the-fly" },
      ];
      for (const pattern of patterns) {
        it(`mode=${pattern.mode}`, async () => {
          const mode = await openBook(
            defaultBookSession,
            "src/tests/testdata/book/yaneuraou.ybb",
            pattern.options,
          );
          expect(mode).toBe(pattern.mode);

          const moves = await searchBookMoves(defaultBookSession, "rbsgk/4p/5/P4/KGSBR b - 1");
          expect(moves).toHaveLength(5);
          expect(moves[0].usi).toBe("2e1d");
          expect(moves[0].score).toBe(63);
          expect(moves[0].depth).toBe(27);
          expect(moves[1].usi).toBe("5d5c");
          expect(moves[1].score).toBe(20);
          expect(moves[1].depth).toBe(25);
          expect(moves[2].usi).toBe("3e3d");
          expect(moves[3].usi).toBe("1e1c");
          expect(moves[4].usi).toBe("4e4d");

          const moves2 = await searchBookMoves(defaultBookSession, "rbsgk/4p/5/P3B/KGS1R w - 1");
          expect(moves2).toHaveLength(3);

          const moves3 = await searchBookMoves(
            defaultBookSession,
            "r1s1k/2g1+B/1p3/5/KGS1R w Pb 12",
          );
          expect(moves3).toHaveLength(0);
        });
      }
    });

    describe("minishogi01-copy.sbk", () => {
      const patterns = [
        // JavaScript 版のみ in-memory モードがある (WebAssembly 版は閾値によらず On-the-fly モード)
        { options: { sbkOnTheFlyThresholdMB: 0.01, backend: "js" as const }, mode: "in-memory" },
        { options: { sbkOnTheFlyThresholdMB: 0.01 }, mode: "on-the-fly" },
        { options: { sbkOnTheFlyThresholdMB: 0.001 }, mode: "on-the-fly" },
        { options: { forceOnTheFly: true }, mode: "on-the-fly" },
      ];
      for (const pattern of patterns) {
        it(`mode=${pattern.mode} options=${JSON.stringify(pattern.options)}`, async () => {
          const mode = await openBook(
            defaultBookSession,
            "src/tests/testdata/book/minishogi01-copy.sbk",
            pattern.options,
          );
          expect(mode).toBe(pattern.mode);

          const moves = await searchBookMoves(defaultBookSession, "rbsgk/4p/P4/5/KGSBR w - 1");
          expect(moves.map((move) => move.usi)).toEqual(["1b1c", "5a5b"]);
          const moves2 = await searchBookMoves(defaultBookSession, "2sgk/r3p/PB3/5/KGSb1 w r 1");
          expect(moves2.map((move) => move.usi)).toEqual(["5b5a"]);
        });
      }
    });

    it("newSession", async () => {
      const usedSessions = new Set<number>();
      for (let i = 0; i < 3; i++) {
        const { session } = await openBookAsNewSession("src/tests/testdata/book/yaneuraou.db");
        expect(session).not.toBe(defaultBookSession);
        expect(usedSessions.has(session)).toBe(false);
        usedSessions.add(session);
        const sfen = "rbsgk/4p/5/P4/KGSBR b - 1";
        await expect(searchBookMoves(session, sfen)).resolves.toHaveLength(5);
        closeBookSession(session);
        await expect(searchBookMoves(session, sfen)).rejects.toBeInstanceOf(Error);
      }
    });
  });

  it("saveBook", async () => {
    const tempFilePath = path.join(tmpdir, "savetest.db");
    await updateBookMove(defaultBookSession, "rbsgk/4p/5/P4/KGSBR b - 1", {
      usi: "2e1d",
      usi2: "1b1c",
      score: 42,
      depth: 20,
      count: 123,
      comment: "kaku\npopular",
    });
    await updateBookMove(defaultBookSession, "rbsgk/4p/5/P4/KGSBR b - 1", {
      usi: "5d5c",
      usi2: "1b1c",
      comment: "",
    });
    await updateBookMove(defaultBookSession, "rbsgk/4p/P4/5/KGSBR w - 1", {
      usi: "1b1c",
      usi2: "2e1d",
      score: -31.5, // 小数点以下は四捨五入
      comment: "",
    });
    await saveBook(defaultBookSession, tempFilePath);
    const output = fs.readFileSync(tempFilePath, "utf-8");
    expect(output).toBe(`#YANEURAOU-DB2016 1.00
sfen rbsgk/4p/5/P4/KGSBR b - 1
2e1d 1b1c 42 20 123
#kaku
#popular
5d5c 1b1c none none 
sfen rbsgk/4p/P4/5/KGSBR w - 1
1b1c 2e1d -32 none 
`);
  });

  describe("updateBookMove", () => {
    it("yaneuraou", async () => {
      const sfen = "rbsgk/5/4p/P3B/KGS1R b - 3";
      await updateBookMove(defaultBookSession, sfen, {
        usi: "3e3d",
        usi2: "4a3b",
        score: 42,
        depth: 20,
        count: 123,
        comment: "gin",
      });
      await updateBookMove(defaultBookSession, sfen, {
        usi: "1d2c",
        usi2: "4a3b",
        score: -30,
        depth: 19,
        count: 21,
        comment: "",
      });
      const moves = await searchBookMoves(defaultBookSession, sfen);
      expect(moves).toHaveLength(2);
      expect(moves[0]).toEqual({
        usi: "3e3d",
        usi2: "4a3b",
        score: 42,
        depth: 20,
        count: 123,
        comment: "gin",
      });
      expect(moves[1]).toEqual({
        usi: "1d2c",
        usi2: "4a3b",
        score: -30,
        depth: 19,
        count: 21,
        comment: "",
      });
    });

    it("ybb", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.ybb");
      const sfen = "rbsgk/4p/5/P4/KGSBR b - 1";
      await updateBookMove(defaultBookSession, sfen, {
        usi: "2e1d",
        score: 100,
        depth: 30,
        count: 999,
      });
      const moves = await searchBookMoves(defaultBookSession, sfen);
      expect(moves).toHaveLength(5);
      expect(moves[0].usi).toBe("2e1d");
      expect(moves[0].score).toBe(100);
      expect(moves[0].depth).toBe(30);
      expect(moves[0].count).toBe(999);
    });

    it("apery", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/apery.bin");
      // apery.bin に無い局面
      const sfen = "rbsgk/5/4p/P3B/KGS1R b - 3";
      await updateBookMove(defaultBookSession, sfen, {
        usi: "3e3d",
        score: 42,
        depth: 20,
        count: 123,
        comment: "",
      });
      await updateBookMove(defaultBookSession, sfen, {
        usi: "1d2c",
        score: -30,
        count: 21,
        comment: "",
      });
      const moves = await searchBookMoves(defaultBookSession, sfen);
      expect(moves).toHaveLength(2);
      expect(moves[0]).toEqual({
        usi: "3e3d",
        score: 42,
        count: 123,
      });
      expect(moves[1]).toEqual({
        usi: "1d2c",
        score: -30,
        count: 21,
      });
    });
  });

  describe("copy", () => {
    it("yaneuraou", async () => {
      const copyFilePath = path.join(tmpdir, "copy.db");
      await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db");
      await saveBook(defaultBookSession, copyFilePath);
      expectGoldenFile(copyFilePath, "src/tests/testdata/book/yaneuraou-copy.db");
    });

    it("apery", async () => {
      const copyFilePath = path.join(tmpdir, "copy.bin");
      await openBook(defaultBookSession, "src/tests/testdata/book/apery.bin");
      await saveBook(defaultBookSession, copyFilePath);
      const output = fs.readFileSync(copyFilePath, "hex");
      const expected = fs.readFileSync("src/tests/testdata/book/apery.bin", "hex");
      expect(output).toBe(expected);
    });

    it("ybb", async () => {
      const copyFilePath = path.join(tmpdir, "copy.ybb");
      await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.ybb");
      await saveBook(defaultBookSession, copyFilePath);
      const output = fs.readFileSync(copyFilePath, "hex");
      const expected = fs.readFileSync("src/tests/testdata/book/yaneuraou.ybb", "hex");
      expect(output).toBe(expected);
    });

    it("apery large", async () => {
      // チャンクの境界処理をテストするために大きなファイルを作成
      const sourcePath = path.join(tmpdir, "source.bin");
      await createTestAperyBookFile(sourcePath, 1_000_000); // 1MB
      await openBook(defaultBookSession, sourcePath);
      const copyFilePath = path.join(tmpdir, "copy-large.bin");
      await saveBook(defaultBookSession, copyFilePath);
      const output = await sha256File(copyFilePath);
      const expected = await sha256File(sourcePath);
      expect(output).toBe(expected);
    });
  });

  it("updateBookMoveOrder", async () => {
    await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db");
    const sfen = "rbsgk/4p/5/P4/KGSBR b - 1";

    await updateBookMoveOrder(defaultBookSession, sfen, "2e1d", 2);
    await updateBookMoveOrder(defaultBookSession, sfen, "4e4d", 0);

    const moves = await searchBookMoves(defaultBookSession, sfen);
    expect(moves).toHaveLength(5);
    expect(moves[0].usi).toBe("4e4d");
    expect(moves[1].usi).toBe("5d5c");
    expect(moves[2].usi).toBe("3e3d");
    expect(moves[3].usi).toBe("2e1d");
    expect(moves[4].usi).toBe("1e1c");
  });

  it("removeBookMove", async () => {
    await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db");
    const sfen = "rbsgk/4p/5/P4/KGSBR b - 1";

    await removeBookMove(defaultBookSession, sfen, "2e1d");
    await removeBookMove(defaultBookSession, sfen, "1e1c");

    const moves = await searchBookMoves(defaultBookSession, "rbsgk/4p/5/P4/KGSBR b - 1");
    expect(moves).toHaveLength(3);
    expect(moves[0].usi).toBe("5d5c");
    expect(moves[1].usi).toBe("3e3d");
    expect(moves[2].usi).toBe("4e4d");
  });

  describe("importBookMoves", () => {
    const patterns = [
      {
        title: "directory",
        settings: {
          sourceType: SourceType.DIRECTORY,
          sourceDirectory: "src/tests/testdata/book/source",
        },
        summary: {
          successFileCount: 5,
          errorFileCount: 0,
          skippedFileCount: 0,
          entryCount: 43,
          duplicateCount: 4,
        },
        includedSFEN: ["r1sgk/2b1p/3B1/P4/KGS1R w - 1", "2sgk/r3p/PB3/5/KGSb1 w r 1"],
        // 棋譜の最後の局面
        missedSFEN: ["2sgk/2b2/5/r2SB/KG1R1 b Pp 1"],
      },
      {
        title: "directory with ply",
        settings: {
          sourceType: SourceType.DIRECTORY,
          sourceDirectory: "src/tests/testdata/book/source",
          minPly: 2,
          maxPly: 5,
        },
        summary: {
          successFileCount: 5,
          errorFileCount: 0,
          skippedFileCount: 0,
          entryCount: 23,
          duplicateCount: 1,
        },
        includedSFEN: ["rbsgk/4p/5/P3B/KGS1R w - 1"],
        // 1 手目と 7 手目
        missedSFEN: ["rbsgk/4p/5/P4/KGSBR b - 1", "r1sgk/2b2/3B1/P2Sp/KG2R b - 1"],
      },
      {
        title: "directory with player name",
        settings: {
          sourceType: SourceType.DIRECTORY,
          sourceDirectory: "src/tests/testdata/book/source",
          playerCriteria: PlayerCriteria.FILTER_BY_NAME,
          playerName: "藤井",
        },
        summary: {
          successFileCount: 4,
          errorFileCount: 0,
          skippedFileCount: 1, // .sfen file is skipped
          entryCount: 10,
          duplicateCount: 0,
        },
        // 藤井竜王 (先手) の 3 手目
        includedSFEN: ["r1sgk/2b1p/5/P3B/KGS1R b - 1"],
        missedSFEN: [
          // 羽生名人 (後手) の 2 手目
          "rbsgk/4p/5/P3B/KGS1R w - 1",
          // .sfen ファイルの局面
          "rbsgk/5/P3p/5/KGSBR b - 1",
        ],
      },
      {
        title: "single file",
        settings: {
          sourceType: SourceType.FILE,
          sourceRecordFile: "src/tests/testdata/book/source/src01.ki2",
        },
        summary: {
          successFileCount: 1,
          errorFileCount: 0,
          skippedFileCount: 0,
          entryCount: 10,
          duplicateCount: 0,
        },
        includedSFEN: ["r1s1k/2b1p/P3g/1K2B/1GS1R b - 1"],
        // 他のファイルの局面
        missedSFEN: ["r1sgk/2b1p/3B1/P4/KGS1R w - 1"],
      },
      {
        title: "single file black",
        settings: {
          sourceType: SourceType.FILE,
          sourceRecordFile: "src/tests/testdata/book/source/src01.ki2",
          playerCriteria: PlayerCriteria.BLACK,
        },
        summary: {
          successFileCount: 1,
          errorFileCount: 0,
          skippedFileCount: 0,
          entryCount: 5,
          duplicateCount: 0,
        },
        includedSFEN: ["r1s1k/2b1p/P3g/1K2B/1GS1R b - 1"],
        missedSFEN: ["r1s1k/2bgp/P4/1K2B/1GS1R w - 1"],
      },
      {
        title: "single file white",
        settings: {
          sourceType: SourceType.FILE,
          sourceRecordFile: "src/tests/testdata/book/source/src01.ki2",
          playerCriteria: PlayerCriteria.WHITE,
        },
        summary: {
          successFileCount: 1,
          errorFileCount: 0,
          skippedFileCount: 0,
          entryCount: 5,
          duplicateCount: 0,
        },
        includedSFEN: ["r1s1k/2bgp/P4/1K2B/1GS1R w - 1"],
        missedSFEN: ["r1s1k/2b1p/P3g/1K2B/1GS1R b - 1"],
      },
    ];
    for (const pattern of patterns) {
      it(pattern.title, async () => {
        const summary = await importBookMoves(defaultBookSession, {
          ...defaultBookImportSettings(),
          ...pattern.settings,
        });
        expect(summary).toEqual(pattern.summary);
        for (const sfen of pattern.includedSFEN) {
          expect((await searchBookMoves(defaultBookSession, sfen)).length).not.toBe(0);
        }
        for (const sfen of pattern.missedSFEN) {
          expect((await searchBookMoves(defaultBookSession, sfen)).length).toBe(0);
        }
      });
    }
  });

  it("importBookMoves - with score and depth", async () => {
    await importBookMoves(defaultBookSession, {
      ...defaultBookImportSettings(),
      sourceType: SourceType.DIRECTORY,
      sourceDirectory: "src/tests/testdata/book/source-with-score",
    });
    // 5 手目の後のコメント: 深い方 (src02.kifu の深さ 31) の評価値を使う
    expect(await searchBookMoves(defaultBookSession, "r1sgk/2b2/3Bp/P4/KGS1R b - 1")).toEqual([
      { usi: "3e2d", count: 3, depth: 31, score: -72, comment: "" },
    ]);
    // 6 手目の後のコメント: 後手の指し手なので符号を反転する
    expect(await searchBookMoves(defaultBookSession, "r1sgk/2b2/3Bp/P2S1/KG2R w - 1")).toEqual([
      { usi: "1c1d", count: 3, depth: 21, score: 97, comment: "" },
    ]);
    expect(await searchBookMoves(defaultBookSession, "2sgk/2b2/r2B1/P2Sp/KG1R1 b - 1")).toEqual([
      { usi: "2c1d", count: 3, score: 32000, comment: "" },
    ]);
    expect(await searchBookMoves(defaultBookSession, "2sgk/2b2/r4/P2SB/KG1R1 w P 1")).toEqual([
      { usi: "5c5d", count: 3, score: 32000, comment: "" },
    ]);
  });

  it("importBookMoves - importScore: false", async () => {
    await importBookMoves(defaultBookSession, {
      ...defaultBookImportSettings(),
      sourceType: SourceType.DIRECTORY,
      sourceDirectory: "src/tests/testdata/book/source-with-score",
      importScore: false,
    });
    expect(await searchBookMoves(defaultBookSession, "r1sgk/2b2/3Bp/P4/KGS1R b - 1")).toEqual([
      { usi: "3e2d", count: 3, comment: "" },
    ]);
  });

  it("importBookMoves - SBK specific", async () => {
    await openBook(defaultBookSession, "src/tests/testdata/book/minishogi01-copy.sbk");

    const initialSfen = "rbsgk/4p/5/P4/KGSBR b - 1";
    const baseline = await loadSbkBook(
      fs.readFileSync("src/tests/testdata/book/minishogi01-copy.sbk"),
    );
    const baselineGames = baseline.entries.get(initialSfen)?.games ?? 0;
    const baselineWonBlack = baseline.entries.get(initialSfen)?.wonBlack ?? 0;
    const baselineWonWhite = baseline.entries.get(initialSfen)?.wonWhite ?? 0;

    // 2e1d 4a3b の後は先手番 → 先手が投了 → 後手勝ち (×2)
    // 2e1d 4a3b 1d2c の後は後手番 → 後手が投了 → 先手勝ち (×1)
    const sfenPath = path.join(tmpdir, "import-stats-test.sfen");
    fs.writeFileSync(
      sfenPath,
      "position startpos moves 2e1d 4a3b resign\n" +
        "position startpos moves 2e1d 4a3b resign\n" +
        "position startpos moves 2e1d 4a3b 1d2c resign\n",
    );

    await importBookMoves(defaultBookSession, {
      ...defaultBookImportSettings(),
      sourceType: SourceType.FILE,
      sourceRecordFile: sfenPath,
      maxPly: 1, // 初期局面からの 2e1d だけを取り込む
    });

    const tempFilePath = path.join(tmpdir, "stats-test.sbk");
    await saveBook(defaultBookSession, tempFilePath);
    const entry = (await loadSbkBook(fs.readFileSync(tempFilePath))).entries.get(initialSfen);
    expect(entry?.games).toBe(baselineGames + 3);
    expect(entry?.wonBlack).toBe(baselineWonBlack + 1);
    expect(entry?.wonWhite).toBe(baselineWonWhite + 2);
  });

  describe("merge", () => {
    it("yaneuraou", async () => {
      const mode = await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db", {
        yaneOnTheFlyThresholdMB: 0.0001,
      });
      expect(mode).toBe("on-the-fly");

      // 先頭へ追加
      await updateBookMove(defaultBookSession, "r1sgk/2b1p/5/P1B2/KGS1R b - 1", {
        usi: "1e1c",
        score: 20,
        depth: 19,
        count: 89,
        comment: "patch-1",
      });
      // 途中へ追加
      await updateBookMove(defaultBookSession, "r1sgk/4p/1b3/P1B2/KGS1R w - 1", {
        usi: "4c3b",
        score: 10,
        depth: 23,
        count: 8,
        comment: "patch-2",
      });
      // 末尾へ追加
      await updateBookMove(defaultBookSession, "rbsgk/5/P3p/5/KGSBR b - 1", {
        usi: "2e1d",
        score: 15,
        depth: 21,
        count: 7,
        comment: "patch-3",
      });
      // 既存の指し手を更新
      await updateBookMove(defaultBookSession, "r1sgk/2b1p/5/P1S1B/KG2R w - 1", {
        usi: "1b1c",
        count: 2,
        comment: "patch-4",
      });
      // 既存の指し手の順序を更新
      await updateBookMoveOrder(defaultBookSession, "r1sgk/2b1p/5/P1S1B/KG2R w - 1", "3b4c", 1);
      // 指し手を削除
      await removeBookMove(defaultBookSession, "rbsgk/4p/5/P3B/KGS1R w - 1", "1b1c");

      const mergeFilePath = path.join(tmpdir, "merge.db");
      await saveBook(defaultBookSession, mergeFilePath);
      expectGoldenFile(mergeFilePath, "src/tests/testdata/book/yaneuraou-merge.db");

      // 2回目の書き込みを検査する
      const mergeFilePath2 = path.join(tmpdir, "merge2.db");
      await saveBook(defaultBookSession, mergeFilePath2);
      expectGoldenFile(mergeFilePath2, "src/tests/testdata/book/yaneuraou-merge.db");
    });

    it("apery", async () => {
      const mode = await openBook(defaultBookSession, "src/tests/testdata/book/apery.bin", {
        aperyOnTheFlyThresholdMB: 0.0001,
      });
      expect(mode).toBe("on-the-fly");

      // 指し手を追加
      await updateBookMove(defaultBookSession, "rbsgk/5/4p/P3B/KGS1R b - 3", {
        usi: "3e3d",
        score: -10,
        count: 7,
        comment: "",
      });
      // 末尾に指し手を追加
      await updateBookMove(defaultBookSession, "2sgk/2B2/4r/1K2S/1G2R b BPp 17", {
        usi: "B*3c",
        score: 0,
        count: 1,
        comment: "",
      });
      // 既存の指し手を更新
      await updateBookMove(defaultBookSession, "r1sgk/2b1p/P4/4B/KGS1R w - 4", {
        usi: "1b1c",
        score: -120,
        count: 10,
        comment: "",
      });
      // 既存の指し手の順序を更新
      await updateBookMoveOrder(defaultBookSession, "r1sgk/2b1p/P4/4B/KGS1R w - 4", "3b2c", 0);
      // 指し手を削除
      await removeBookMove(defaultBookSession, "2sgk/2BP1/4r/1K2S/1G2R w Bp 18", "P*2d");

      const mergeFilePath = path.join(tmpdir, "merge.bin");
      await saveBook(defaultBookSession, mergeFilePath);
      expectGoldenFile(mergeFilePath, "src/tests/testdata/book/apery-merge.bin");

      // 2回目の書き込みを検査する
      const mergeFilePath2 = path.join(tmpdir, "merge2.bin");
      await saveBook(defaultBookSession, mergeFilePath2);
      expectGoldenFile(mergeFilePath2, "src/tests/testdata/book/apery-merge.bin");
    });

    it("SBK", async () => {
      const mode = await openBook(defaultBookSession, "src/tests/testdata/book/minishogi01.sbk", {
        sbkOnTheFlyThresholdMB: 0.0001,
      });
      expect(mode).toBe("on-the-fly");

      // 5d5c 5a5b 2e3d 4a1d 1e2e の後の局面
      await updateBookMove(defaultBookSession, "2sgk/r3p/P4/2B1b/KGSR1 w - 1", { usi: "1d2c" });
      await updateBookMove(defaultBookSession, "2sgk/r3p/P4/2B1b/KGSR1 w - 1", {
        usi: "1d2c",
        count: 5,
      });
      // 5d5c 5a5b 2e3d 4a1d 1e2e 1d2e の後の局面
      await updateBookMove(defaultBookSession, "2sgk/r3p/P4/2B2/KGSb1 b r 1", { usi: "3d2e" });
      await updateBookMove(defaultBookSession, "2sgk/r3p/P4/2B2/KGSb1 b r 1", {
        usi: "3d2e",
        count: 4,
        sbkEval: SbkMoveEvaluation.Forced,
      });
      // 5d5c 5a5b 2e3d 4a1d 1e2e 1d2e 3d4c の後の局面 (コメントがある)
      await updateBookMove(defaultBookSession, "2sgk/r3p/PB3/5/KGSb1 w r 1", { usi: "R*1c" });
      await updateBookMove(defaultBookSession, "2sgk/r3p/PB3/5/KGSb1 w r 1", {
        usi: "R*1c",
        count: 3,
        sbkEval: SbkMoveEvaluation.Good,
      });

      const mergeFilePath = path.join(tmpdir, "merge.sbk");
      await saveBook(defaultBookSession, mergeFilePath);
      expectGoldenFile(mergeFilePath, "src/tests/testdata/book/sbk-merge.sbk");

      // 2回目の書き込みを検査する
      const mergeFilePath2 = path.join(tmpdir, "merge2.sbk");
      await saveBook(defaultBookSession, mergeFilePath2);
      expectGoldenFile(mergeFilePath2, "src/tests/testdata/book/sbk-merge.sbk");
    });

    it("ybb", async () => {
      const mode = await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.ybb", {
        ybbOnTheFlyThresholdMB: 0.0001,
      });
      expect(mode).toBe("on-the-fly");

      // 新しい局面 (1e1c の後)
      await updateBookMove(defaultBookSession, "rbsgk/4p/4R/P4/KGSB1 w - 1", {
        usi: "1b1c",
        score: -123,
        depth: 41,
      });
      // 新しい局面 (1e1c 4a3b の後)
      await updateBookMove(defaultBookSession, "r1sgk/2b1p/4R/P4/KGSB1 b - 1", {
        usi: "5d5c",
        depth: 39,
      });
      // 既存の指し手を更新
      await updateBookMove(defaultBookSession, "rbsgk/4p/5/P4/KGSBR b - 1", {
        usi: "1e1c",
        score: 43,
      });

      const mergeFilePath = path.join(tmpdir, "merge.ybb");
      await saveBook(defaultBookSession, mergeFilePath);
      expectGoldenFile(mergeFilePath, "src/tests/testdata/book/yaneuraou-edit.ybb");
    });

    it("[js] forbidOverwrite", async () => {
      const path = "src/tests/testdata/book/yaneuraou.db";
      const mode = await openBook(defaultBookSession, path, {
        yaneOnTheFlyThresholdMB: 0.0001,
        backend: "js",
      });
      expect(mode).toBe("on-the-fly");
      await expect(saveBook(defaultBookSession, path)).rejects.toThrow(
        "On-the-fly モードで読み込み中の定跡は上書き保存できません。 別のファイル名を指定してください。",
      );
    });

    for (const mode of ["in-memory", "on-the-fly"]) {
      it(`yaneuraou book: output cannot be opened (${mode})`, async () => {
        const opened = await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db", {
          forceOnTheFly: mode === "on-the-fly",
        });
        expect(opened).toBe(mode);
        // 書き込みを待ち続けずにエラーになる
        const outputPath = path.join(tmpdir, "not-exists", "output.db");
        await expect(saveBook(defaultBookSession, outputPath)).rejects.toThrow("ENOENT");
      });
    }
  });

  describe("exportBook", () => {
    const sfen1 = "rbsgk/4p/5/P4/KGSBR b - 1";
    const sfen2 = "rbsgk/4p/5/P3B/KGS1R w - 1";

    it("yane2016 → yane2016 (in-memory)", async () => {
      await updateBookMove(defaultBookSession, sfen1, {
        usi: "2e1d",
        score: 50,
        depth: 10,
        count: 1,
        comment: "",
      });

      const outPath = path.join(tmpdir, "export-yane-same.db");
      await exportBook(defaultBookSession, outPath, "yane2016");

      const output = fs.readFileSync(outPath, "utf-8");
      expect(output).toContain("2e1d");
    });

    it("apery → apery (in-memory)", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/apery.bin");
      await updateBookMove(defaultBookSession, sfen2, {
        usi: "1b1c",
        score: 0,
        count: 1,
        comment: "",
      });

      const outPath = path.join(tmpdir, "export-apery-same.bin");
      await exportBook(defaultBookSession, outPath, "apery");

      expect(fs.readFileSync(outPath, "hex").length).toBeGreaterThan(0);
    });

    it("yane2016 → sbk: moves preserved", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db");
      const outPath = path.join(tmpdir, "export-yane-to-sbk.sbk");
      await exportBook(defaultBookSession, outPath, "sbk");

      const sbk = await loadSbkBook(fs.readFileSync(outPath));
      expect(sbk.entries.get(sfen1)?.moves.length).toBeGreaterThan(0);
      expect(sbk.entries.get(sfen2)?.moves.length).toBeGreaterThan(0);
    });

    it("yane2016 → yane2016 (on-the-fly): moves preserved", async () => {
      const mode = await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db", {
        yaneOnTheFlyThresholdMB: 0.0001,
      });
      expect(mode).toBe("on-the-fly");

      const outPath = path.join(tmpdir, "export-yane-otf-same.db");
      await exportBook(defaultBookSession, outPath, "yane2016");

      expectGoldenFile(outPath, "src/tests/testdata/book/yaneuraou-copy.db");
    });

    // [JavaScript 版のみ] WebAssembly 版はやねうら王形式から他の形式への変換に未対応
    it("[js] yane2016 (on-the-fly) → sbk: moves preserved", async () => {
      const mode = await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db", {
        yaneOnTheFlyThresholdMB: 0.0001,
        backend: "js",
      });
      expect(mode).toBe("on-the-fly");

      const outPath = path.join(tmpdir, "export-yane-otf-to-sbk.sbk");
      await exportBook(defaultBookSession, outPath, "sbk");

      const sbk = await loadSbkBook(fs.readFileSync(outPath));
      expect(sbk.entries.get(sfen1)?.moves.length).toBeGreaterThan(0);
    });

    // [JavaScript 版のみ] WebAssembly 版は SBK から他の形式への変換に未対応
    it("[js] sbk (on-the-fly) → yane2016: moves preserved", async () => {
      const mode = await openBook(
        defaultBookSession,
        "src/tests/testdata/book/minishogi01-copy.sbk",
        {
          sbkOnTheFlyThresholdMB: 0.001,
          backend: "js",
        },
      );
      expect(mode).toBe("on-the-fly");

      const outPath = path.join(tmpdir, "export-sbk-otf-to-yane.db");
      await exportBook(defaultBookSession, outPath, "yane2016");

      const mode2 = await openBook(defaultBookSession, outPath);
      expect(mode2).toBe("in-memory");
      expect((await searchBookMoves(defaultBookSession, sfen1)).length).toBeGreaterThan(0);
    });

    it("apery → yane2016: throws", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/apery.bin");
      const outPath = path.join(tmpdir, "export-apery-to-yane.db");
      await expect(exportBook(defaultBookSession, outPath, "yane2016")).rejects.toThrow();
    });

    it("wrong extension: throws", async () => {
      await updateBookMove(defaultBookSession, sfen1, {
        usi: "2e1d",
        score: 0,
        count: 1,
        comment: "",
      });
      // cross-format export to sbk but with wrong .db extension
      const outPath = path.join(tmpdir, "export-wrong-ext.db");
      await expect(exportBook(defaultBookSession, outPath, "sbk")).rejects.toThrow(
        "Invalid file extension",
      );
    });

    // [JavaScript 版のみ] WebAssembly 版は YBB 形式への変換に未対応
    it("[js] yaneuraou.db (in-memory) → ybb", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db", { backend: "js" });
      const outPath = path.join(tmpdir, "export-from-db.ybb");
      await exportBook(defaultBookSession, outPath, "ybb");
      expectGoldenFile(outPath, "src/tests/testdata/book/yaneuraou.ybb");
    });

    // [JavaScript 版のみ] WebAssembly 版は常に On-the-fly モードで開く
    it("[js] yaneuraou.ybb (in-memory) → db", async () => {
      const mode = await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.ybb", {
        backend: "js",
      });
      expect(mode).toBe("in-memory");
      const outPath = path.join(tmpdir, "export-from-ybb.db");
      await exportBook(defaultBookSession, outPath, "yane2016");

      expect(await openBook(defaultBookSession, outPath)).toBe("in-memory");
      const moves = await searchBookMoves(defaultBookSession, sfen1);
      expect(moves).toHaveLength(5);
      expect(moves[0].usi).toBe("2e1d");
      expect(moves[0].score).toBe(63);
      expect(moves[0].depth).toBe(27);
    });

    it("yaneuraou.ybb (on-the-fly) → db", async () => {
      const mode = await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.ybb", {
        ybbOnTheFlyThresholdMB: 0.0001,
      });
      expect(mode).toBe("on-the-fly");
      const outPath = path.join(tmpdir, "export-from-ybb.db");
      await exportBook(defaultBookSession, outPath, "yane2016");

      expect(await openBook(defaultBookSession, outPath)).toBe("in-memory");
      const moves = await searchBookMoves(defaultBookSession, sfen1);
      expect(moves).toHaveLength(5);
      expect(moves[0].usi).toBe("2e1d");
      expect(moves[0].score).toBe(63);
      expect(moves[0].depth).toBe(27);
    });
  });

  // 5x5 の局面を全ての形式の間で変換できる (Apery 形式からの変換は除く)
  describe("exportBook between all formats", () => {
    const initialSfen = "rbsgk/4p/5/P4/KGSBR b - 1";
    const sources = [
      { format: "yane2016", path: "src/tests/testdata/book/yaneuraou.db" },
      { format: "ybb", path: "src/tests/testdata/book/yaneuraou.ybb" },
      { format: "sbk", path: "src/tests/testdata/book/minishogi01.sbk" },
    ] as const;
    const targets = [
      { format: "yane2016", ext: "db" },
      { format: "sbk", ext: "sbk" },
      { format: "ybb", ext: "ybb" },
      { format: "apery", ext: "bin" },
    ] as const;
    for (const backend of ["js", "wasm"] as const) {
      for (const source of sources) {
        for (const target of targets) {
          if (source.format === target.format) {
            continue;
          }
          it(`${source.format} → ${target.format} (backend=${backend})`, async () => {
            await openBook(defaultBookSession, source.path, { backend });
            const expected = (await searchBookMoves(defaultBookSession, initialSfen)).map(
              (move) => move.usi,
            );
            expect(expected.length).toBeGreaterThan(0);
            const outPath = path.join(tmpdir, `all-${backend}-${source.format}.${target.ext}`);
            await exportBook(defaultBookSession, outPath, target.format);
            expect(fs.statSync(outPath).size).toBeGreaterThan(0);
            await openBook(defaultBookSession, outPath, { backend });
            const actual = (await searchBookMoves(defaultBookSession, initialSfen)).map(
              (move) => move.usi,
            );
            expect(actual).toEqual(expected);
          });
        }
      }
    }

    // 5x5 の盤で解析できない局面や指し手は、黙って捨てずにエラーにする
    // (やねうら王形式は盤の大きさによらず読み書きできるため、9x9 の局面を含みうる)
    const invalidBooks = [
      {
        name: "9x9 position",
        lines: [
          "sfen lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1",
          "7g7f none 0 0 1",
        ],
        error: /Invalid SFEN/,
      },
      {
        name: "9x9 move",
        lines: [`sfen ${initialSfen}`, "7g7f none 0 0 1", "2e1d none 0 0 1"],
        error: /Invalid (USI|book) move: 7g7f/,
      },
    ];
    for (const backend of ["js", "wasm"] as const) {
      for (const { name, lines, error } of invalidBooks) {
        for (const target of targets.slice(1)) {
          it(`${name} → ${target.format} (backend=${backend}): throws`, async () => {
            const inputPath = path.join(tmpdir, `invalid-${backend}.db`);
            fs.writeFileSync(inputPath, ["#YANEURAOU-DB2016 1.00", ...lines, ""].join("\n"));
            await openBook(defaultBookSession, inputPath, { backend });
            const outPath = path.join(tmpdir, `invalid-${backend}.${target.ext}`);
            await expect(exportBook(defaultBookSession, outPath, target.format)).rejects.toThrow(
              error,
            );
          });
        }
      }
    }
  });

  describe("searchBookEntry", () => {
    it("yaneuraou.db (in-memory)", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/yaneuraou.db");
      const entry = await searchBookEntry(defaultBookSession, "r1sgk/2b1p/5/P1S1B/KG2R w - 1");
      expect(entry?.comment).toBe("position comment 1\nposition comment 2");
      expect(entry?.minPly).toBe(1);
      expect(entry?.moves).toHaveLength(4);
      expect(entry?.games).toBeUndefined();

      const missing = await searchBookEntry(defaultBookSession, "r1s1k/2g1+B/1p3/5/KGS1R w Pb 12");
      expect(missing).toBeNull();
    });

    // [JavaScript 版のみ] in-memory モード
    it("[js] minishogi01.sbk (in-memory)", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/minishogi01.sbk", {
        backend: "js",
      });
      // エンジンの解析結果がある局面
      const sfen = "rbsgk/4p/5/P3B/KGS1R w - 1";
      const baseline = (
        await loadSbkBook(fs.readFileSync("src/tests/testdata/book/minishogi01.sbk"))
      ).entries.get(sfen);
      expect(baseline?.sbkEvals).toHaveLength(2);
      const entry = await searchBookEntry(defaultBookSession, sfen);
      expect(entry?.moves.length).toBe(baseline?.moves.length);
      expect(entry?.comment).toBe(baseline?.comment);
      expect(entry?.games).toBe(baseline?.games);
      expect(entry?.wonBlack).toBe(baseline?.wonBlack);
      expect(entry?.wonWhite).toBe(baseline?.wonWhite);
      expect(entry?.sbkEvals?.length).toBe(baseline?.sbkEvals?.length);
      for (let i = 0; i < (entry?.sbkEvals?.length ?? 0); i++) {
        const actual = entry?.sbkEvals?.[i];
        const expected = baseline?.sbkEvals?.[i];
        expect(actual?.evaluationValue).toBe(expected?.EvaluationValue);
        expect(actual?.depth).toBe(expected?.Depth);
        expect(actual?.selDepth).toBe(expected?.SelDepth);
        expect(actual?.nodes).toBe(expected?.Nodes.toString());
        expect(actual?.variation).toBe(expected?.Variation);
        expect(actual?.engineName).toBe(expected?.EngineName);
      }
    });
  });

  describe("updateBookPositionComment", () => {
    const initialSfen = "rbsgk/4p/5/P4/KGSBR b - 1";

    it("yane2016", async () => {
      await updateBookMove(defaultBookSession, initialSfen, { usi: "2e1d" });
      await updateBookPositionComment(defaultBookSession, initialSfen, "line1\nline2");
      let entry = await searchBookEntry(defaultBookSession, initialSfen);
      expect(entry?.comment).toBe("line1\nline2");

      // ファイルへ保存して読み直してもコメントが保持される。
      const filePath = path.join(tmpdir, "position-comment.db");
      await saveBook(defaultBookSession, filePath);
      clearBook(defaultBookSession);
      await openBook(defaultBookSession, filePath);
      entry = await searchBookEntry(defaultBookSession, initialSfen);
      expect(entry?.comment).toBe("line1\nline2");

      // 空文字列を指定するとコメントを削除する。
      await updateBookPositionComment(defaultBookSession, initialSfen, "");
      entry = await searchBookEntry(defaultBookSession, initialSfen);
      expect(entry?.comment).toBeUndefined();
    });

    it("sbk", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/minishogi01.sbk");
      await updateBookPositionComment(defaultBookSession, initialSfen, "sbk comment");
      const entry = await searchBookEntry(defaultBookSession, initialSfen);
      expect(entry?.comment).toBe("sbk comment");

      const filePath = path.join(tmpdir, "position-comment.sbk");
      await saveBook(defaultBookSession, filePath);
      const stored = (await loadSbkBook(fs.readFileSync(filePath))).entries.get(initialSfen);
      expect(stored?.comment).toBe("sbk comment");
    });

    it("apery: not supported", async () => {
      clearBook(defaultBookSession, "apery");
      await expect(
        updateBookPositionComment(defaultBookSession, initialSfen, "comment"),
      ).rejects.toThrow("Position comment is not supported");
    });
  });

  describe("getBookInfo", () => {
    it("empty", () => {
      const info = getBookInfo(defaultBookSession);
      expect(info.format).toBe("yane2016");
      expect(info.type).toBe("in-memory");
      expect(info.path).toBeUndefined();
      expect(info.entryCount).toBe(0);
      expect(info.unsaved).toBeFalsy();
      expect(info.sbkAuthor).toBeUndefined();
      expect(info.sbkDescription).toBeUndefined();
    });

    // [JavaScript 版のみ] in-memory モード
    it("[js] sbk (in-memory)", async () => {
      await openBook(defaultBookSession, "src/tests/testdata/book/minishogi01.sbk", {
        backend: "js",
      });
      const baseline = await loadSbkBook(
        fs.readFileSync("src/tests/testdata/book/minishogi01.sbk"),
      );
      const info = getBookInfo(defaultBookSession);
      expect(info.format).toBe("sbk");
      expect(info.type).toBe("in-memory");
      expect(info.path).toBe("src/tests/testdata/book/minishogi01.sbk");
      expect(info.entryCount).toBe(baseline.entries.size);
      expect(info.unsaved).toBeFalsy();
      expect(info.sbkAuthor).toBe(baseline.sbkAuthor);
      expect(info.sbkDescription).toBe(baseline.sbkDescription);

      const initialSfen = "rbsgk/4p/5/P4/KGSBR b - 1";
      await updateBookPositionComment(defaultBookSession, initialSfen, "modified");
      expect(getBookInfo(defaultBookSession).unsaved).toBeTruthy();
    });
  });
});
