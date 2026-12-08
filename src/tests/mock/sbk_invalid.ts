// 5x5 の盤で解釈できない指し手を含む SBK ファイルをテスト用に作る。
// どちらも開く時にエラーになることを確かめるために使う (黙って指し手を捨てると、保存時にデータが失われる)。

import fs from "node:fs";
import { SBook } from "@/background/book/proto/sbk.js";
import { after2e1d, initialSfen } from "@/tests/mock/book_ops.js";

/**
 * ShogiGUI で作った 9x9 の SBK ファイルから、先頭の State の Position を取り除いたものを書き出す。
 * Position の無い先頭の State は 5五将棋の初期局面とみなすため、局面は解析できるが指し手は盤の外を指す。
 */
export function writeNineByNineSbkWithoutPosition(filePath: string): void {
  const book = SBook.decode(fs.readFileSync("src/tests/testdata/book/ninebynine/shogigui01.sbk"));
  if (
    book.BookStates[0].Position !==
    "lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1"
  ) {
    throw new Error("unexpected test data");
  }
  book.BookStates[0].Position = "";
  fs.writeFileSync(filePath, SBook.encode(book).finish());
}

// 先頭の State の最初の指し手 0x1002627 は、駒の種類 1 (歩)・移動先 2 筋 6 段・移動元 2 筋 7 段 (2g2f)
export const nineByNineSbkWithoutPositionError = `Invalid SBK move: 0x1002627 (${initialSfen})`;

/**
 * minishogi01.sbk の 2 番目の State (初期局面から 2e1d の後の局面) の最初の指し手を盤の外を指す指し手に置き換えたものを書き出す。
 */
export function writeSbkWithOffBoardMove(filePath: string): void {
  const book = SBook.decode(fs.readFileSync("src/tests/testdata/book/minishogi01.sbk"));
  if (
    book.BookStates[0].Moves[0].Move !== 0x6001425 ||
    book.BookStates[0].Moves[0].NextStateId !== 1
  ) {
    throw new Error("unexpected test data");
  }
  // 駒の種類 0x16 (後手の角)・移動先 9 筋 2 段・移動元 4 筋 1 段 (4a9b)
  book.BookStates[1].Moves[0].Move = 0x96009241 | 0;
  fs.writeFileSync(filePath, SBook.encode(book).finish());
}

export const sbkWithOffBoardMoveError = `Invalid SBK move: 0x96009241 (${after2e1d})`;
