import { detectRecordFormat, Record, RecordFormatType } from "tsshogi";
import api from "@/renderer/ipc/api.js";

const usiSpecialMoves = ["resign", "rep_draw", "draw", "timeout", "break", "win"];

// USI の "moves" 以降に含まれる指し手の数を数える。
// 特殊な指し手 (resign など) は 1 手として数え、それより後ろは読み込まれないので数えない。
function countUSIMoves(usi: string): number {
  const sections = usi.split(" ").filter((section) => section !== "");
  const movesIndex = sections.indexOf("moves");
  if (movesIndex < 0) {
    return 0;
  }
  let count = 0;
  for (const section of sections.slice(movesIndex + 1)) {
    count++;
    if (usiSpecialMoves.includes(section)) {
      break;
    }
  }
  return count;
}

export class StartPositionList {
  private usiList: string[] = [];
  private maxRepeat: number = 1;
  private index = 0;
  private repeat = 0;

  clear(): void {
    this.usiList = [];
    this.maxRepeat = 1;
    this.index = 0;
    this.repeat = 0;
  }

  async reset(params: {
    filePath: string;
    swapPlayers: boolean;
    order: "sequential" | "shuffle";
    maxGames: number;
    ply?: number;
  }): Promise<void> {
    // load SFEN file
    const usiList = await api.loadSFENFile(params.filePath);
    if (params.order === "shuffle") {
      for (let i = usiList.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [usiList[i], usiList[j]] = [usiList[j], usiList[i]];
      }
    }
    const maxPositions = Math.ceil(params.maxGames / (params.swapPlayers ? 2 : 1));
    if (usiList.length > maxPositions) {
      usiList.length = maxPositions;
    }

    // add "sfen " prefix to simple SFEN strings
    for (let i = 0; i < usiList.length; i++) {
      if (
        !usiList[i].startsWith("sfen ") &&
        detectRecordFormat(usiList[i]) === RecordFormatType.SFEN
      ) {
        usiList[i] = `sfen ${usiList[i]}`;
      }
    }

    // validate USI and extract position at specified ply
    if (usiList.length === 0) {
      throw new Error("No available positions in the list.");
    }
    for (let i = 0; i < usiList.length; i++) {
      const record = Record.newByUSI(usiList[i]);
      if (!(record instanceof Record)) {
        throw record;
      }
      // mini-shogihome: 解釈できない指し手 (9x9 の座標など) があると、その手の前で読み込みが
      // 打ち切られることがあるので、読み込めた手数と USI の指し手の数を比較する。
      const expectedMoves = countUSIMoves(usiList[i]);
      if (record.moves.length - 1 !== expectedMoves) {
        throw new Error(
          `Invalid USI: unparseable move at ply ${record.moves.length}: ${usiList[i]}`,
        );
      }
      if (params.ply !== undefined) {
        record.goto(params.ply - 1);
        usiList[i] = record.getUSI();
      }
    }

    this.usiList = usiList;
    this.maxRepeat = params.swapPlayers ? 2 : 1;
    this.index = 0;
    this.repeat = 0;
  }

  next(): string {
    if (this.usiList.length === 0) {
      return "position startpos";
    }
    if (this.repeat < this.maxRepeat) {
      this.repeat++;
    } else {
      this.index++;
      this.repeat = 1;
      if (this.index >= this.usiList.length) {
        this.index = 0;
      }
    }
    return this.usiList[this.index];
  }
}
