import {
  positionToPackedSfen,
  sfenToPackedSfen,
  packedSfenToSfen,
} from "@/background/book/packed_sfen.js";
import { Position } from "tsshogi";

function wordsToHex(words: Uint32Array): string {
  return Buffer.from(new Uint8Array(words.buffer)).toString("hex");
}

function hexToWords(hex: string): Uint32Array {
  const bytes = Buffer.from(hex, "hex");
  return new Uint32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + 32));
}

// 5x5 の局面は 9x9 の盤の 1〜5 筋・一〜五段に置いて、やねうら王の PackedSfen で符号化する。
// 期待値は、各局面を 9x9 の SFEN (コメントに記載) に置き換えて、5x5 対応前の (9x9 の)
// packed_sfen.ts で符号化した値である。
const testCases = [
  {
    // 4rbsgk/8p/9/4P4/4KGSBR/9/9/9/9 b - 1
    sfen: "rbsgk/4p/5/P4/KGSBR b - 1",
    expected: "5080e4075e7cc089033ef1c02f010000000020499224499294524aadb5b6d6de",
  },
  {
    // 4rbsgk/8p/9/4P4/4KGSBR/9/9/9/9 w - 1
    sfen: "rbsgk/4p/5/P4/KGSBR w - 1",
    expected: "5180e4075e7cc089033ef1c02f010000000020499224499294524aadb5b6d6de",
  },
  {
    // 4rbsgk/8p/4P4/9/4KGSBR/9/9/9/9 w - 1
    sfen: "rbsgk/4p/P4/5/KGSBR w - 1",
    expected: "5180e4075e7cc089033ef1c0af000000000020499224499294524aadb5b6d6de",
  },
  {
    // 二枚落ち: 4rbsgk/8p/9/4P4/4KG2R/9/9/9/9 b - 1
    sfen: "rbsgk/4p/5/P4/KG2R b - 1",
    expected: "5080e4075e8013e0130ffc12000000000092244992244929a5d45a6b6badbd5f",
  },
  {
    // 全て先手の持ち駒: 8k/9/9/9/4K4/9/9/9/9 b 2R2B2G2S2P 1
    sfen: "4k/5/5/5/K4 b 2R2B2G2S2P 1",
    expected: "50000000000000000000000030c6398fc7e723499224499294524aadb5b6d6de",
  },
  {
    // 全て後手の持ち駒: 8k/9/9/9/4K4/9/9/9/9 b 2r2b2g2s2p 1
    sfen: "4k/5/5/5/K4 b 2r2b2g2s2p 1",
    expected: "50000000000000000000000039e7bdcfe7f72b499224499294524aadb5b6d6de",
  },
  {
    // 玉のみ: 8k/9/9/9/4K4/9/9/9/9 b - 1
    sfen: "4k/5/5/5/K4 b - 1",
    expected: "50000000000000000000008024499224499294524aadb5b6d65a7beffd7afd7e",
  },
  {
    // 成駒と持ち駒: 4r1s1k/6g1+B/5p3/9/4KGS1R/9/9/9/9 w Pb 1
    sfen: "r1s1k/2g1+B/1p3/5/KGS1R w Pb 1",
    expected: "51802f7e00c0f97200e9815f0000000000e029499224499294524aadb5b6d6de",
  },
];

describe("background/book/packed_sfen", () => {
  it("packs", () => {
    for (const { sfen, expected } of testCases) {
      const words = sfenToPackedSfen(sfen);
      expect(wordsToHex(words)).toBe(expected);
    }
  });

  it("reversibility", () => {
    for (const { sfen, expected } of testCases) {
      const packed = sfenToPackedSfen(sfen);
      expect(packed.length).toBe(8);
      expect(packedSfenToSfen(packed)).toBe(sfen);
      expect(packedSfenToSfen(hexToWords(expected), 5)).toBe(sfen.replace(/ 1$/, " 5"));
    }
  });

  it("too many pieces", () => {
    // 金が 5 枚 (9x9 の総数 4 枚を超える)
    const sfen = "rbsgk/4p/5/P4/KGSBR b 3G 1";
    expect(() => sfenToPackedSfen(sfen)).toThrow("Invalid SFEN: too many G pieces");
  });

  it("rejects SFEN of other board sizes", () => {
    expect(() =>
      sfenToPackedSfen("lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1"),
    ).toThrow("Invalid SFEN board: expected 5 ranks but got 9");
    expect(() => sfenToPackedSfen("rbsgk/4p/6/P4/KGSBR b - 1")).toThrow(
      "Invalid SFEN board rank width at rank 3: 6",
    );
  });

  it("rejects packed sfen of 9x9 positions", () => {
    // 9x9 の平手初期局面 (lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1)
    const hirate = hexToWords("58a451220ceb67227e9653221caf447824c22b119e53221ceb6f223e9651220c");
    expect(() => packedSfenToSfen(hirate)).toThrow(
      "Invalid packed sfen: piece outside the 5x5 board",
    );
  });

  it("packs from immutable position as same as sfen", () => {
    for (const { sfen } of testCases) {
      const pos = Position.newBySFEN(sfen);
      if (!pos) {
        throw new Error("failed to create position for test");
      }
      const fromSfen = sfenToPackedSfen(sfen);
      const fromPosition = positionToPackedSfen(pos);
      expect(wordsToHex(fromPosition)).toBe(wordsToHex(fromSfen));
    }
  });
});
