import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import {
  loadYaneuraOuBook,
  searchYaneuraOuBookMovesOnTheFly,
  validateBookPositionOrdering,
} from "@/background/book/yaneuraou.js";
import { BookEntry } from "@/background/book/types.js";
import { getTempPathForTesting } from "@/background/proc/env.js";

const tmpdir = path.join(getTempPathForTesting(), "book/yaneuraou");

// 内容を一時ファイルに書き出して On-the-fly モードで検索する
async function searchOnTheFly(
  name: string,
  content: string,
  sfens: string[],
): Promise<(BookEntry | undefined)[]> {
  fs.mkdirSync(tmpdir, { recursive: true });
  const filePath = path.join(tmpdir, name);
  fs.writeFileSync(filePath, content);
  const file = await fs.promises.open(filePath, "r");
  try {
    const size = (await file.stat()).size;
    const results: (BookEntry | undefined)[] = [];
    for (const sfen of sfens) {
      results.push(await searchYaneuraOuBookMovesOnTheFly(sfen, file, size));
    }
    return results;
  } finally {
    await file.close();
  }
}

describe("background/book/yaneuraou", () => {
  describe("loadYaneuraOuBook", () => {
    it("ok", async () => {
      const input = Readable.from([
        "#YANEURAOU-DB2016 1.00\n",
        "sfen +P1gk1/2s1b/1p3/2G2/K1S1R w Br 78\n",
        "1b3d 3e3d 120 40 2\n",
        "R*2b 5a4a -32 32 0\n",
        "sfen r1sgk/4p/1P3/2b2/KGS1R w B 64\n",
        "3d4e+ none 540 38 1\n",
        "5a5c none 140 36 1\n",
        "sfen +B2gk/2s1p/5/1r3/K1SGR b Pb\n",
        "5a4a 4d4a 0 32 1\n",
      ]);
      const book = await loadYaneuraOuBook(input);
      expect(Object.fromEntries(book.entries.entries())).toEqual({
        "+P1gk1/2s1b/1p3/2G2/K1S1R w Br 1": {
          type: "normal",
          comment: "",
          moves: [
            { usi: "1b3d", usi2: "3e3d", score: 120, depth: 40, count: 2, comment: "" },
            { usi: "R*2b", usi2: "5a4a", score: -32, depth: 32, count: 0, comment: "" },
          ],
          minPly: 78,
        },
        "r1sgk/4p/1P3/2b2/KGS1R w B 1": {
          type: "normal",
          comment: "",
          moves: [
            { usi: "3d4e+", usi2: undefined, score: 540, depth: 38, count: 1, comment: "" },
            { usi: "5a5c", usi2: undefined, score: 140, depth: 36, count: 1, comment: "" },
          ],
          minPly: 64,
        },
        "+B2gk/2s1p/5/1r3/K1SGR b Pb 1": {
          type: "normal",
          comment: "",
          moves: [{ usi: "5a4a", usi2: "4d4a", score: 0, depth: 32, count: 1, comment: "" }],
          minPly: 0,
        },
      });
    });

    it("invalid header", async () => {
      const input = Readable.from([
        "#YANEURAOU-DB2016 2.00\n",
        "sfen +P1gk1/2s1b/1p3/2G2/K1S1R w Br 78\n",
        "1b3d 3e3d 120 40 2\n",
        "R*2b 5a4a -32 32 0\n",
        "sfen r1sgk/4p/1P3/2b2/KGS1R w B 64\n",
        "3d4e+ none 540 38 1\n",
        "5a5c none 140 36 1\n",
        "sfen +B2gk/2s1p/5/1r3/K1SGR b Pb\n",
        "5a4a 4d4a 0 32 1\n",
      ]);
      await expect(loadYaneuraOuBook(input)).rejects.toThrow(
        "Unsupported book header: #YANEURAOU-DB2016 2.00",
      );
    });
  });

  describe("validateBookPositionOrdering", () => {
    it("ordered", async () => {
      const input = Readable.from([
        "#YANEURAOU-DB2016 1.00\n",
        "sfen +B2gk/2s1p/5/1r3/K1SGR b Pb\n",
        "5a4a 4d4a 0 32 1\n",
        "sfen +P1gk1/2s1b/1p3/2G2/K1S1R w Br 78\n",
        "1b3d 3e3d 120 40 2\n",
        "R*2b 5a4a -32 32 0\n",
        "sfen r1sgk/4p/1P3/2b2/KGS1R w B 64\n",
        "3d4e+ none 540 38 1\n",
        "5a5c none 140 36 1\n",
      ]);
      expect(await validateBookPositionOrdering(input)).toBeTruthy();
    });

    it("not ordered", async () => {
      const input = Readable.from([
        "#YANEURAOU-DB2016 1.00\n",
        "sfen +P1gk1/2s1b/1p3/2G2/K1S1R w Br 78\n",
        "1b3d 3e3d 120 40 2\n",
        "R*2b 5a4a -32 32 0\n",
        "sfen r1sgk/4p/1P3/2b2/KGS1R w B 64\n",
        "3d4e+ none 540 38 1\n",
        "5a5c none 140 36 1\n",
        "sfen +B2gk/2s1p/5/1r3/K1SGR b Pb\n",
        "5a4a 4d4a 0 32 1\n",
      ]);
      expect(await validateBookPositionOrdering(input)).toBeFalsy();
    });
  });

  describe("searchYaneuraOuBookMovesOnTheFly", () => {
    it("single position", async () => {
      const sfen = "rbsgk/4p/5/P4/KGSBR b - 1";
      const content = [
        "#YANEURAOU-DB2016 1.00",
        `sfen ${sfen}`,
        "2e1d none 10 5 3",
        "5d5c none 20 5 1",
        "",
      ].join("\n");
      const [entry] = await searchOnTheFly("single.db", content, [sfen]);
      expect(entry?.moves[0].usi).toBe("2e1d");
    });

    // In-memory モードと同じエントリーが得られる (局面の行は SFEN の文字列の順に並べる)
    const positions = [
      {
        // 初期局面から 2e1d の後の局面
        sfen: "rbsgk/4p/5/P3B/KGS1R w - 1",
        lines: [
          "#position comment",
          "4a3b none 10 5 3",
          "#move comment",
          "",
          "1b1c 5d5c 20 5 1 #c",
        ],
      },
      {
        // 8 KB を超える局面
        sfen: "rbsgk/4p/5/P4/KGSBR b - 1",
        lines: Array.from({ length: 600 }, (_, i) => `2e1d none ${i} 5 ${i}`),
      },
      {
        // 指し手の無い局面
        sfen: "rbsgk/4p/5/P4/KGSBR w - 1",
        lines: [],
      },
      {
        // ファイル末尾の局面 (初期局面から 2e1d 1b1c の後の局面)
        sfen: "rbsgk/5/4p/P3B/KGS1R b - 1",
        lines: ["1d2c none 30 5 1", "5d5c none 40 5 1"],
      },
    ];
    for (const newline of ["\n", "\r\n", "\r"]) {
      for (const lastNewline of [true, false]) {
        const label = `${JSON.stringify(newline)} lastNewline=${lastNewline}`;
        const content =
          [
            "#YANEURAOU-DB2016 1.00",
            ...positions.flatMap((p) => [`sfen ${p.sfen}`, ...p.lines]),
          ].join(newline) + (lastNewline ? newline : "");
        const sfens = positions.map((p) => p.sfen);

        it(`same entries as in-memory: ${label}`, async () => {
          const inMemory = await loadYaneuraOuBook(Readable.from([content]));
          const results = await searchOnTheFly("entry.db", content, sfens);
          for (let i = 0; i < sfens.length; i++) {
            expect(results[i], sfens[i]).toEqual(inMemory.entries.get(sfens[i]));
          }
          // コメント行は、指し手より前なら局面のコメント、後ろなら直前の指し手のコメントになる
          expect(results[0]?.comment).toBe("position comment");
          expect(results[0]?.moves.map((m) => m.comment)).toEqual(["move comment\n", "c"]);
        });
      }
    }

    // 次の局面の行が、読み込みの単位 (8 KB) の境界をまたぐ場合も、
    // 次の局面の行の手前で読み込みを止める
    it("position line across the read boundary", async () => {
      const sfen1 = "rbsgk/4p/5/P4/KGSBR b - 1";
      const sfen2 = "rbsgk/4p/5/P4/KGSBR w - 1";
      fs.mkdirSync(tmpdir, { recursive: true });
      const filePath = path.join(tmpdir, "boundary.db");
      for (const newline of ["\n", "\r\n"]) {
        for (let padding = 8150; padding <= 8200; padding++) {
          const content = [
            "#YANEURAOU-DB2016 1.00",
            `sfen ${sfen1}`,
            "#" + "x".repeat(padding),
            "2e1d none 1 1 1",
            `sfen ${sfen2}`,
            "1b1c none 2 2 2",
            // 読み込みが止まらなかった場合に分かるように、後ろに大きなコメントを置く
            "#" + "y".repeat(256 * 1024),
            "",
          ].join(newline);
          fs.writeFileSync(filePath, content);
          const label = `${JSON.stringify(newline)} padding=${padding}`;
          const file = await fs.promises.open(filePath, "r");
          try {
            let bytesRead = 0;
            const read = file.read.bind(file);
            file.read = (async (...args: Parameters<typeof read>) => {
              const result = await read(...args);
              // 二分探索の読み込み (1 KB 単位) は除く
              if (result.buffer.byteLength !== 1024) {
                bytesRead += result.bytesRead;
              }
              return result;
            }) as typeof file.read;
            const entry = await searchYaneuraOuBookMovesOnTheFly(sfen1, file, content.length);
            expect(entry?.comment, label).toBe("x".repeat(padding));
            expect(
              entry?.moves.map((m) => m.usi),
              label,
            ).toEqual(["2e1d"]);
            expect(bytesRead, label).toBeLessThan(64 * 1024);
          } finally {
            await file.close();
          }
        }
      }
    });

    // 局面ごとの大きさを大きく変えて、二分探索の範囲の後半に局面の行が無い場合や、
    // 範囲の中央がちょうど局面の行頭になる場合を作る
    for (let seed = 1; seed <= 20; seed++) {
      it(`find every position: seed=${seed}`, async () => {
        let x = seed;
        const rnd = (m: number) => {
          x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff;
          return x % m;
        };
        const sfens: string[] = [];
        // ファイルの先頭は、ヘッダーの有無と BOM の有無の組み合わせを試す
        const bom = seed % 2 === 0 ? "\uFEFF" : "";
        const lines = seed % 4 < 2 ? [bom + "#YANEURAOU-DB2016 1.00"] : [];
        // 検索では SFEN を解析しない (文字列として比べる) ため、持ち駒の枚数が多すぎる局面でもよい
        const n = 1 + rnd(40);
        for (let i = 0; i < n; i++) {
          const sfen = `5/5/5/5/5 b ${String(1000 + i)}P 1`;
          sfens.push(sfen);
          lines.push((lines.length === 0 ? bom : "") + `sfen ${sfen}`);
          const moves = rnd(4) === 0 ? 1 + rnd(200) : 1 + rnd(3);
          for (let j = 0; j < moves; j++) {
            lines.push(`P*3c none ${i} ${j} 1`);
          }
        }
        // 末尾の局面 (検索しない)
        lines.push("sfen 5/5/5/5/5 b 9999P 1", "P*3c none 0 0 1");
        const content = lines.join("\n") + "\n";
        const notExists = "5/5/5/5/5 b 0999P 1";
        const results = await searchOnTheFly(`seed${seed}.db`, content, [...sfens, notExists]);
        for (let i = 0; i < n; i++) {
          expect(results[i]?.moves[0].score, sfens[i]).toBe(i);
        }
        expect(results[n]).toBeUndefined();
      });
    }
  });
});
