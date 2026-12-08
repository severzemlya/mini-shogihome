import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { InitialPositionSFEN, Move, Position } from "tsshogi";
import {
  loadSbkBook,
  loadSbkBookOnTheFly,
  searchSbkBookEntryOnTheFly,
  storeSbkBook,
} from "@/background/book/sbk.js";
import { mergeBookEntries, SbkBook } from "@/background/book/types.js";
import { SBook } from "@/background/book/proto/sbk.js";
import { getTempPathForTesting } from "@/background/proc/env.js";
import {
  nineByNineSbkWithoutPositionError,
  sbkWithOffBoardMoveError,
  writeNineByNineSbkWithoutPosition,
  writeSbkWithOffBoardMove,
} from "@/tests/mock/sbk_invalid.js";

// 期待値ファイル (*-copy.sbk, *-copy-otf.sbk) は次のコマンドで更新する。
//   UPDATE_GOLDEN=1 npx vitest run src/tests/background/book/sbk.spec.ts

async function storeToBuffer(book: SbkBook): Promise<Buffer> {
  const pass = new PassThrough();
  const chunks: Buffer[] = [];
  pass.on("data", (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<void>((resolve) => pass.on("finish", resolve));
  await storeSbkBook(book, pass);
  await finished;
  return Buffer.concat(chunks);
}

describe("background/book/sbk", () => {
  describe("copy via in-memory", () => {
    const testCases = [
      { input: "minishogi01.sbk", expected: "minishogi01-copy.sbk" },
      { input: "minishogi02.sbk", expected: "minishogi02-copy.sbk" },
      { input: "minishogi01-copy.sbk", expected: "minishogi01-copy.sbk" },
      { input: "minishogi02-copy.sbk", expected: "minishogi02-copy.sbk" },
    ];
    for (const { input, expected } of testCases) {
      it(`${input} → ${expected}`, async () => {
        const book = await loadSbkBook(fs.readFileSync(`src/tests/testdata/book/${input}`));

        const pass = new PassThrough();
        const chunks: Buffer[] = [];
        pass.on("data", (chunk: Buffer) => chunks.push(chunk));
        const finished = new Promise<void>((resolve) => pass.on("finish", resolve));

        await storeSbkBook(book, pass);
        await finished;

        const output = Buffer.concat(chunks);
        if (process.env.UPDATE_GOLDEN && input !== expected) {
          fs.writeFileSync(`src/tests/testdata/book/${expected}`, output);
        }
        const expectedHex = fs.readFileSync(`src/tests/testdata/book/${expected}`).toString("hex");
        expect(output.toString("hex")).toBe(expectedHex);
      });
    }
  });

  describe("copy via on-the-fly", () => {
    const testCases = [
      { input: "minishogi01.sbk", expected: "minishogi01-copy-otf.sbk" },
      { input: "minishogi02.sbk", expected: "minishogi02-copy-otf.sbk" },
      { input: "minishogi01-copy-otf.sbk", expected: "minishogi01-copy-otf.sbk" },
      { input: "minishogi02-copy-otf.sbk", expected: "minishogi02-copy-otf.sbk" },
    ];
    for (const { input, expected } of testCases) {
      it(`${input} → ${expected}`, async () => {
        const book = await loadSbkBookOnTheFly(`src/tests/testdata/book/${input}`);

        const pass = new PassThrough();
        const chunks: Buffer[] = [];
        pass.on("data", (chunk: Buffer) => chunks.push(chunk));
        const finished = new Promise<void>((resolve) => pass.on("finish", resolve));

        await storeSbkBook(book, pass);
        await finished;

        const output = Buffer.concat(chunks);
        if (process.env.UPDATE_GOLDEN && input !== expected) {
          fs.writeFileSync(`src/tests/testdata/book/${expected}`, output);
        }
        const expectedHex = fs.readFileSync(`src/tests/testdata/book/${expected}`).toString("hex");
        expect(output.toString("hex")).toBe(expectedHex);
      });
    }
  });

  describe("new loop via on-the-fly", () => {
    it("keeps positions of a loop which is not connected to the original book", async () => {
      const initial = InitialPositionSFEN.STANDARD;
      const after2e1d = "rbsgk/4p/5/P3B/KGS1R w - 1";
      const source: SbkBook = {
        format: "sbk",
        entries: new Map([
          [initial, { type: "normal", moves: [{ usi: "2e1d", count: 1 }] }],
          [after2e1d, { type: "normal", moves: [{ usi: "4a3b", count: 1 }] }],
        ]),
      };
      const tempDir = path.join(getTempPathForTesting(), "sbk-new-loop");
      fs.mkdirSync(tempDir, { recursive: true });
      const sourcePath = path.join(tempDir, "source.sbk");
      fs.writeFileSync(sourcePath, await storeToBuffer(source));

      // 元の定跡とつながらない局面から始まり、元の局面に戻る循環を追加する
      const book = await loadSbkBookOnTheFly(sourcePath);
      const start = "rbsgk/4p/5/P3R/KGSB1 w - 1";
      const usis = ["4a3b", "1d1c", "3b4a", "1c1d"];
      const pos = Position.newBySFEN(start) as Position;
      const loop: [string, string][] = [];
      for (const usi of usis) {
        loop.push([pos.sfen, usi]);
        book.entries.set(pos.sfen, { type: "normal", moves: [{ usi, count: 1 }] });
        pos.doMove(pos.createMoveByUSI(usi) as Move);
      }
      expect(pos.sfen).toBe(start);
      const output = await storeToBuffer(book);

      const reloaded = await loadSbkBook(output);
      for (const [sfen, usi] of loop) {
        expect(
          reloaded.entries.get(sfen)?.moves.map((m) => m.usi),
          sfen,
        ).toEqual([usi]);
      }
      expect(reloaded.entries.get(after2e1d)?.moves.map((m) => m.usi)).toEqual(["4a3b"]);
    });
  });

  describe("remove move via on-the-fly", () => {
    it("keeps the destination of the removed move reachable", async () => {
      const initial = InitialPositionSFEN.STANDARD;
      const after2e1d = "rbsgk/4p/5/P3B/KGS1R w - 1";
      const source: SbkBook = {
        format: "sbk",
        entries: new Map([
          [initial, { type: "normal", moves: [{ usi: "2e1d", count: 1 }] }],
          [after2e1d, { type: "normal", moves: [{ usi: "4a3b", count: 1 }], comment: "child" }],
        ]),
      };
      const tempDir = path.join(getTempPathForTesting(), "sbk-remove-move");
      fs.mkdirSync(tempDir, { recursive: true });
      const sourcePath = path.join(tempDir, "source.sbk");
      fs.writeFileSync(sourcePath, await storeToBuffer(source));

      // 遷移先の局面は編集せずに、遷移元の局面から指し手を削除する
      const book = await loadSbkBookOnTheFly(sourcePath);
      const base = await searchSbkBookEntryOnTheFly(initial, book.rawData!, book.sbkIndex!);
      const entry = mergeBookEntries(base, undefined)!;
      entry.moves = [];
      book.entries.set(initial, entry);
      const output = await storeToBuffer(book);

      expect(SBook.decode(output).BookStates.map((state) => state.Position)).toContain(after2e1d);
      const reloaded = await loadSbkBook(output);
      // 指し手を全て削除した局面は情報を持たないため読み込まれない
      expect(reloaded.entries.get(initial)).toBeUndefined();
      expect(reloaded.entries.get(after2e1d)?.comment).toBe("child");
      expect(reloaded.entries.get(after2e1d)?.moves.map((m) => m.usi)).toEqual(["4a3b"]);
    });

    it("does not treat moves missing from a patch as removed", async () => {
      const initial = InitialPositionSFEN.STANDARD;
      const after2e1d = "rbsgk/4p/5/P3B/KGS1R w - 1";
      const source: SbkBook = {
        format: "sbk",
        entries: new Map([
          [initial, { type: "normal", moves: [{ usi: "2e1d", count: 1 }] }],
          [after2e1d, { type: "normal", moves: [{ usi: "4a3b", count: 1 }], comment: "child" }],
        ]),
      };
      const tempDir = path.join(getTempPathForTesting(), "sbk-remove-move");
      fs.mkdirSync(tempDir, { recursive: true });
      const sourcePath = path.join(tempDir, "source-patch.sbk");
      fs.writeFileSync(sourcePath, await storeToBuffer(source));

      // 棋譜の取り込みなどで作られるパッチは、元の SBK の指し手を含まない
      const book = await loadSbkBookOnTheFly(sourcePath);
      book.entries.set(initial, { type: "patch", moves: [{ usi: "5d5c", count: 1 }] });
      const output = await storeToBuffer(book);

      // 元の指し手は削除されていないため、編集していない遷移先に Position を書き出さない
      expect(SBook.decode(output).BookStates.map((state) => state.Position)).not.toContain(
        after2e1d,
      );
      const reloaded = await loadSbkBook(output);
      // 元の指し手は残り、パッチの指し手が追加される
      const moves = reloaded.entries.get(initial)?.moves.map((m) => m.usi);
      expect(moves?.sort()).toEqual(["2e1d", "5d5c"]);
      expect(reloaded.entries.get(after2e1d)?.comment).toBe("child");
      expect(reloaded.entries.get(after2e1d)?.moves.map((m) => m.usi)).toEqual(["4a3b"]);
    });
  });

  describe("edit root state via on-the-fly", () => {
    // 平手以外の局面から始まる定跡と、先頭以外に配置される平手のルート局面を含む定跡
    const handicapRoot = InitialPositionSFEN.HANDICAP_ROOK;
    const standardRoot = InitialPositionSFEN.STANDARD;

    it("keeps Position of root states", async () => {
      const source: SbkBook = {
        format: "sbk",
        entries: new Map([
          [handicapRoot, { type: "normal", moves: [{ usi: "4a3b", count: 1 }] }],
          [standardRoot, { type: "normal", moves: [{ usi: "2e1d", count: 1 }] }],
        ]),
      };
      const tempDir = path.join(getTempPathForTesting(), "sbk-edit-root");
      fs.mkdirSync(tempDir, { recursive: true });
      const sourcePath = path.join(tempDir, "source.sbk");
      fs.writeFileSync(sourcePath, await storeToBuffer(source));

      const book = await loadSbkBookOnTheFly(sourcePath);
      for (const root of [handicapRoot, standardRoot]) {
        // ルート局面を編集する (updateBookPositionComment などと同じく normal 型のエントリーになる)
        const base = await searchSbkBookEntryOnTheFly(root, book.rawData!, book.sbkIndex!);
        const entry = mergeBookEntries(base, undefined)!;
        expect(entry.type).toBe("normal");
        entry.comment = "edited";
        book.entries.set(root, entry);
      }
      const output = await storeToBuffer(book);

      const states = SBook.decode(output).BookStates;
      const positions = states.map((state) => state.Position);
      expect(positions).toContain(handicapRoot);
      expect(positions).toContain(standardRoot);

      const reloaded = await loadSbkBook(output);
      expect(reloaded.entries.get(handicapRoot)?.comment).toBe("edited");
      expect(reloaded.entries.get(handicapRoot)?.moves.map((m) => m.usi)).toEqual(["4a3b"]);
      expect(reloaded.entries.get(standardRoot)?.comment).toBe("edited");
      expect(reloaded.entries.get(standardRoot)?.moves.map((m) => m.usi)).toEqual(["2e1d"]);
    });
  });
});

describe("background/book/sbk (unreachable state)", () => {
  it("on-the-fly copy keeps a state that has no position and no parent", async () => {
    const base = fs.readFileSync("src/tests/testdata/book/minishogi01-copy-otf.sbk");
    const book0 = await loadSbkBookOnTheFly("src/tests/testdata/book/minishogi01-copy-otf.sbk");
    // Id = rowCount, Games = 1, Comment = "x" で、どこからも参照されない局面を追加する
    const id = book0.sbkIndex!.rowCount;
    expect(id).toBeLessThan(128); // 1 バイトの varint で書けること
    const orphan = Buffer.from([26, 7, 8, id, 32, 1, 66, 1, 0x78]);
    const input = Buffer.concat([base, orphan]);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "shogihome-sbk-"));
    const tmpPath = path.join(tmpDir, "orphan.sbk");
    try {
      fs.writeFileSync(tmpPath, input);
      const book = await loadSbkBookOnTheFly(tmpPath);

      const pass = new PassThrough();
      const chunks: Buffer[] = [];
      pass.on("data", (chunk: Buffer) => chunks.push(chunk));
      const finished = new Promise<void>((resolve) => pass.on("finish", resolve));
      await storeSbkBook(book, pass);
      await finished;

      expect(Buffer.concat(chunks).toString("hex")).toBe(input.toString("hex"));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("background/book/sbk (invalid data)", () => {
  const ninebynine = "src/tests/testdata/book/ninebynine/shogigui01.sbk";
  const hirate = "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1";

  it("rejects 9x9 files (in-memory)", async () => {
    await expect(loadSbkBook(fs.readFileSync(ninebynine))).rejects.toThrow(
      `Invalid SFEN: ${hirate}`,
    );
  });

  it("rejects 9x9 files (on-the-fly)", async () => {
    await expect(loadSbkBookOnTheFly(ninebynine)).rejects.toThrow(`Invalid SFEN: ${hirate}`);
  });

  // 先頭の State に Position が無い 9x9 のファイルは 5五将棋の初期局面とみなされるが、指し手が盤の外を指す
  it("rejects 9x9 files without Position in the first state", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sbk-invalid-"));
    try {
      const file = path.join(tmpDir, "ninebynine-no-position.sbk");
      writeNineByNineSbkWithoutPosition(file);
      await expect(loadSbkBook(fs.readFileSync(file))).rejects.toThrow(
        nineByNineSbkWithoutPositionError,
      );
      await expect(loadSbkBookOnTheFly(file)).rejects.toThrow(nineByNineSbkWithoutPositionError);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  // ルート以外の State にある盤の外を指す指し手も、黙って捨てずにエラーにする
  it("rejects off-board moves in reachable states", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sbk-invalid-"));
    try {
      const file = path.join(tmpDir, "off-board-move.sbk");
      writeSbkWithOffBoardMove(file);
      await expect(loadSbkBook(fs.readFileSync(file))).rejects.toThrow(sbkWithOffBoardMoveError);
      await expect(loadSbkBookOnTheFly(file)).rejects.toThrow(sbkWithOffBoardMoveError);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("does not drop positions which cannot be parsed", async () => {
    const book: SbkBook = {
      format: "sbk",
      entries: new Map([
        [InitialPositionSFEN.STANDARD, { type: "normal", moves: [{ usi: "2e1d", count: 1 }] }],
        [hirate, { type: "normal", moves: [{ usi: "7g7f", count: 1 }] }],
      ]),
    };
    await expect(storeToBuffer(book)).rejects.toThrow(`Invalid SFEN: ${hirate}`);
  });

  it("does not drop moves which cannot be parsed", async () => {
    const book: SbkBook = {
      format: "sbk",
      entries: new Map([
        [
          InitialPositionSFEN.STANDARD,
          {
            type: "normal",
            moves: [
              { usi: "2e1d", count: 1 },
              { usi: "7g7f", count: 1 },
            ],
          },
        ],
      ]),
    };
    await expect(storeToBuffer(book)).rejects.toThrow(
      `Invalid book move: 7g7f (${InitialPositionSFEN.STANDARD})`,
    );
    // 移動元に駒が無い指し手
    book.entries.get(InitialPositionSFEN.STANDARD)!.moves[1].usi = "3c3b";
    await expect(storeToBuffer(book)).rejects.toThrow(
      `Invalid book move: 3c3b (${InitialPositionSFEN.STANDARD})`,
    );
  });

  it("does not drop moves which cannot be parsed (on-the-fly)", async () => {
    const book = await loadSbkBookOnTheFly("src/tests/testdata/book/minishogi01.sbk");
    book.entries.set(InitialPositionSFEN.STANDARD, {
      type: "patch",
      moves: [{ usi: "9i9h", count: 1 }],
    });
    await expect(storeToBuffer(book)).rejects.toThrow(
      `Invalid book move: 9i9h (${InitialPositionSFEN.STANDARD})`,
    );
    book.entries.delete(InitialPositionSFEN.STANDARD);
    book.entries.set("invalid", { type: "normal", moves: [{ usi: "2e1d", count: 1 }] });
    await expect(storeToBuffer(book)).rejects.toThrow("Invalid SFEN: invalid");
  });
});
