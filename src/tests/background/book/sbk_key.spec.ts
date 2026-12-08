import { PieceType, Position } from "tsshogi";
import { positionToSbkKey, sfenToSbkKey } from "@/background/book/sbk_key.js";

function hex(key: Uint32Array | undefined): string[] | undefined {
  return key && Array.from(key).map((w) => w.toString(16).padStart(8, "0"));
}

describe("background/book/sbk_key", () => {
  it("encodes positions", () => {
    // wasm/book/src/sbk.rs の position_key_matches_ts と同じ値
    // 5a の後手の飛 ((1 << 4) | 7 = 0b10111) と 4a の後手の角 ((1 << 4) | 6 = 0b10110) が下位 10 bit に入る
    expect(hex(sfenToSbkKey("rbsgk/4p/5/P4/KGSBR b - 1"))).toEqual([
      "018ad2d7",
      "00022000",
      "00000800",
      "07310a80",
      "00000000",
      "00000000",
      "00000000",
      "80000000",
    ]);
    expect(hex(sfenToSbkKey("r1s1k/2g1+B/1p3/5/KGS1R w Pb 12"))).toEqual([
      "01805017",
      "0881a0a8",
      "00000000",
      "67010a80",
      "00000000",
      "00000000",
      "40000000",
      "80000000",
    ]);
    // 先手の歩 2 枚は bit 126-133、後手の飛 3 枚は bit 230-237 に入る
    expect(hex(sfenToSbkKey("4k/5/5/5/5 b 2P3r 1"))).toEqual([
      "01800000",
      "00000000",
      "00000000",
      "80000000",
      "00000000",
      "00000000",
      "00000000",
      "800000c0",
    ]);
  });

  it("distinguishes turn", () => {
    const black = sfenToSbkKey("rbsgk/4p/5/P4/KGSBR b - 1");
    const white = sfenToSbkKey("rbsgk/4p/5/P4/KGSBR w - 1");
    expect(hex(black)).not.toEqual(hex(white));
    // 手数はキーに含まない
    expect(hex(sfenToSbkKey("rbsgk/4p/5/P4/KGSBR b - 9"))).toEqual(hex(black));
  });

  it("rejects invalid positions", () => {
    expect(
      sfenToSbkKey("lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1"),
    ).toBeUndefined();
    expect(sfenToSbkKey("invalid")).toBeUndefined();
  });

  it("rejects too many pieces in hand", () => {
    const position = Position.newBySFEN("4k/5/5/5/K4 b - 1")!;
    position.blackHand.set(PieceType.PAWN, 255);
    expect(() => positionToSbkKey(position)).not.toThrow();
    position.whiteHand.set(PieceType.ROOK, 256);
    expect(() => positionToSbkKey(position)).toThrow("Too many pieces in hand: ");
  });
});
