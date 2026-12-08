import { BOARD_SIZE } from "tsshogi";

// SFEN の先後を反転させる。
// 正規化された SFEN にしか使用できない。
export function flippedSFEN(sfen: string): string {
  const sections = sfen.split(" ");

  // 盤
  const board = [] as string[];
  for (let i = sections[0].length - 1; i >= 0; i--) {
    let c = sections[0][i];
    c = c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase();
    if (i > 0 && sections[0][i - 1] === "+") {
      board.push("+");
      i--;
    }
    board.push(c);
  }
  sections[0] = board.join("");

  // 手番
  sections[1] = sections[1] === "b" ? "w" : "b";

  // 持ち駒
  let blackHandLength = sections[2].length;
  for (; blackHandLength >= 1; blackHandLength--) {
    const char = sections[2][blackHandLength - 1];
    if (char !== char.toLowerCase()) {
      break;
    }
  }
  sections[2] =
    sections[2].slice(blackHandLength).toUpperCase() +
    sections[2].slice(0, blackHandLength).toLowerCase();

  return sections.join(" ");
}

// USI の筋 (1〜BOARD_SIZE) と段 (a〜) を盤の中心について反転させる。
function flippedUSIChar(c: string): string {
  if (c >= "1" && c <= "9") {
    const file = Number(c);
    return file <= BOARD_SIZE ? String(BOARD_SIZE + 1 - file) : c;
  }
  const rank = c.charCodeAt(0) - "a".charCodeAt(0) + 1;
  if (c.length === 1 && rank >= 1 && rank <= BOARD_SIZE) {
    return String.fromCharCode("a".charCodeAt(0) + BOARD_SIZE - rank);
  }
  return c;
}

// USI 形式の指し手の先後を反転させる (盤を 180 度回転させたマスに置き換える)。
export function flippedUSIMove(usi: string): string {
  let flipped = "";
  for (let i = 0; i < usi.length; i++) {
    flipped += flippedUSIChar(usi[i]);
  }
  return flipped;
}
