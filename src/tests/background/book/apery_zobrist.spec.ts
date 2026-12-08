import { hash } from "@/background/book/apery_zobrist.js";

describe("apery_zobrist", () => {
  it("hash", () => {
    // 期待値は 5x5 の盤を 9x9 の盤の 1〜5 筋・一〜五段に置いたものとして Apery の Zobrist 表から求めた値
    // (wasm/book/src/apery.rs のテストと同じ値)
    const testCases = [
      {
        sfen: "rbsgk/4p/5/P4/KGSBR b - 1",
        wants: "ba61f2f53e91238e",
      },
      {
        sfen: "rbsgk/4p/5/P3B/KGS1R w - 2",
        wants: "75e2707fe5a0ce48",
      },
      {
        sfen: "r1s1k/2g1+B/1p3/5/KGS1R w Pb 12",
        wants: "8431122c8ec7df04",
      },
      {
        sfen: "4k/5/2+r2/5/K4 b 2PGS 1",
        wants: "b20f76285cde373c",
      },
    ];
    for (const { sfen, wants } of testCases) {
      const wantsBigInt = Buffer.from(wants, "hex").readBigUInt64LE();
      expect(hash(sfen)).toBe(wantsBigInt);
    }
  });

  it("rejects 9x9 positions", () => {
    expect(() => hash("lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1")).toThrow(
      "Invalid SFEN",
    );
  });
});
