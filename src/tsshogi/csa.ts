// CSA file format (.csa)
// See http://www2.computer-shogi.org/protocol/record_v22.html

import { appendLine } from "./helpers/string.js";
import {
  InvalidLineError,
  InvalidMoveError,
  InvalidPieceNameError,
  InvalidTurnError,
  PieceNotExistsError,
} from "./errors.js";
import { Color } from "./color.js";
import { ImmutableHand } from "./hand.js";
import { anySpecialMove, Move, specialMove, SpecialMove, SpecialMoveType } from "./move.js";
import {
  isMinishogiHandPieceType,
  isMinishogiPieceType,
  Piece,
  PieceType,
  promotedPieceType,
} from "./piece.js";
import {
  Position,
  countNotExistingPieces,
  ImmutablePosition,
  InitialPositionSFEN,
} from "./position.js";
import {
  ImmutableRecord,
  ImmutableRecordMetadata,
  Record,
  RecordMetadata,
  RecordMetadataKey,
  getBlackPlayerName,
  getWhitePlayerName,
} from "./record.js";
import { Square } from "./square.js";
import { BOARD_SIZE } from "./config.js";

enum LineType {
  VERSION,
  EXTENDED_COMMENT,
  COMMENT,
  BLACK_NAME,
  WHITE_NAME,
  METADATA,
  POSITION,
  RANK,
  INVALID_BOARD,
  PIECES,
  FIRST_TURN,
  MOVE,
  SPECIAL_MOVE,
  ELAPSED,
}

enum SectionType {
  HEADER,
  MOVE,
  NEUTRAL,
}

const linePatterns: {
  pattern: RegExp;
  type: LineType;
  sectionType: SectionType;
}[] = [
  {
    pattern: /^V/,
    type: LineType.VERSION,
    sectionType: SectionType.HEADER,
  },
  {
    pattern: /^'\*(.+)$/,
    type: LineType.EXTENDED_COMMENT,
    sectionType: SectionType.NEUTRAL,
  },
  {
    pattern: /^'(.+)$/,
    type: LineType.COMMENT,
    sectionType: SectionType.NEUTRAL,
  },
  {
    pattern: /^N\+(.+)$/,
    type: LineType.BLACK_NAME,
    sectionType: SectionType.HEADER,
  },
  {
    pattern: /^N-(.+)$/,
    type: LineType.WHITE_NAME,
    sectionType: SectionType.HEADER,
  },
  {
    pattern: /^\$([^:]+):(.+)$/,
    type: LineType.METADATA,
    sectionType: SectionType.HEADER,
  },
  {
    pattern: /^PI([1-9]{2}[A-Z]{2})*$/,
    type: LineType.POSITION,
    sectionType: SectionType.HEADER,
  },
  {
    pattern: new RegExp(`^P[1-${BOARD_SIZE}]( \\* ?|[-+][A-Z][A-Z]){${BOARD_SIZE}}$`),
    type: LineType.RANK,
    sectionType: SectionType.HEADER,
  },
  {
    // mini-shogihome: 上のどれにも当てはまらない局面の行 (9 列の P1〜P9 など)。
    // 黙って読み飛ばすと空の盤や壊れた局面になるため、エラーにする。
    pattern: /^P[0-9I]/,
    type: LineType.INVALID_BOARD,
    sectionType: SectionType.HEADER,
  },
  {
    pattern: /^P[-+]([0-9]{2}[A-Z]{2})*/,
    type: LineType.PIECES,
    sectionType: SectionType.HEADER,
  },
  {
    pattern: /^[-+]$/,
    type: LineType.FIRST_TURN,
    sectionType: SectionType.HEADER,
  },
  {
    pattern: /^[-+][0-9]{4}[A-Z]{2}/,
    type: LineType.MOVE,
    sectionType: SectionType.MOVE,
  },
  {
    pattern: /^%[-+A-Z_]+/,
    type: LineType.SPECIAL_MOVE,
    sectionType: SectionType.MOVE,
  },
  {
    pattern: /^T([0-9]+(?:\.[0-9]*)?)/,
    type: LineType.ELAPSED,
    sectionType: SectionType.MOVE,
  },
];

type Line = {
  type: LineType;
  line: string;
  args: string[];
  sectionType: SectionType;
};

function parseLine(line: string): Line[] {
  const results = [];
  const lines = /^['N$]/.test(line) ? [line] : line.split(",");
  for (const line of lines) {
    for (let i = 0; i < linePatterns.length; i++) {
      const matched = linePatterns[i].pattern.exec(line);
      if (matched) {
        results.push({
          type: linePatterns[i].type,
          line: line,
          args: matched.slice(1),
          sectionType: linePatterns[i].sectionType,
        });
        break;
      }
    }
  }
  return results;
}

const csaNameToRecordMetadataKey: { [key: string]: RecordMetadataKey } = {
  EVENT: RecordMetadataKey.TITLE,
  SITE: RecordMetadataKey.PLACE,
  START_TIME: RecordMetadataKey.START_DATETIME,
  END_TIME: RecordMetadataKey.END_DATETIME,
  TIME_LIMIT: RecordMetadataKey.TIME_LIMIT,
  TIME: RecordMetadataKey.TIME_LIMIT,
  "TIME+": RecordMetadataKey.BLACK_TIME_LIMIT,
  "TIME-": RecordMetadataKey.WHITE_TIME_LIMIT,
  OPENING: RecordMetadataKey.STRATEGY,
  MAX_MOVES: RecordMetadataKey.MAX_MOVES,
  JISHOGI: RecordMetadataKey.JISHOGI,
  NOTE: RecordMetadataKey.NOTE,
};

const csaNameToPieceType: { [name: string]: PieceType } = {
  FU: PieceType.PAWN,
  KY: PieceType.LANCE,
  KE: PieceType.KNIGHT,
  GI: PieceType.SILVER,
  KI: PieceType.GOLD,
  KA: PieceType.BISHOP,
  HI: PieceType.ROOK,
  OU: PieceType.KING,
  TO: PieceType.PROM_PAWN,
  NY: PieceType.PROM_LANCE,
  NK: PieceType.PROM_KNIGHT,
  NG: PieceType.PROM_SILVER,
  UM: PieceType.HORSE,
  RY: PieceType.DRAGON,
};

/**
 * CSA 形式の駒の名前を駒の種類に変換します。
 * mini-shogihome: 5五将棋に存在しない駒 (KY / KE / NY / NK) は undefined を返します。
 */
function parseCSAPieceName(name: string): PieceType | undefined {
  const pieceType = csaNameToPieceType[name];
  return pieceType && isMinishogiPieceType(pieceType) ? pieceType : undefined;
}

function parsePosition(line: string, position: Position): Error | undefined {
  position.resetBySFEN(InitialPositionSFEN.STANDARD);
  for (let i = 2; i + 4 <= line.length; i += 4) {
    const file = Number(line[i]);
    const rank = Number(line[i + 1]);
    const square = new Square(file, rank);
    // mini-shogihome: 盤外のマスや、平手の局面に無い駒を落とす指定は受け付けない。
    // (9x9 の駒落ち "PI82HI22KA" などが別のマスの駒を取り除いてしまうのを防ぐ)
    const pieceType = parseCSAPieceName(line.slice(i + 2, i + 4));
    if (!square.valid || !pieceType || position.board.at(square)?.type !== pieceType) {
      return new InvalidLineError(line);
    }
    position.board.remove(square);
  }
}

function parseRank(line: string, position: Position): Error | undefined {
  const rank = Number(line[1]);
  if (rank < 1 || rank > BOARD_SIZE) {
    return new InvalidLineError(line);
  }
  let begin = 2;
  for (let x = 0; x < BOARD_SIZE; x += 1) {
    const file = BOARD_SIZE - x;
    const section = line.slice(begin, begin + 3);

    // 次のマス目は通常3文字先になる。
    // ただし " *  * " のように空きマスが続いた時にメールやHTML上で連続する空白がまとめられて " * * " となることがある。
    // これはCSAの仕様といては正しいデータではないが、現実に存在するので配慮する。
    // 3文字先へ進めるが、次の文字が "*" であれば1文字戻る。
    begin += 3;
    if (line[begin] === "*") {
      begin -= 1;
    }

    if (section[0] === " ") {
      continue;
    }

    const color = section[0] === "+" ? Color.BLACK : Color.WHITE;
    const pieceType = parseCSAPieceName(section.slice(1));
    if (!pieceType) {
      return new InvalidPieceNameError(section);
    }
    position.board.set(new Square(file, rank), new Piece(color, pieceType));
  }
}

function parsePieces(line: string, position: Position): Error | undefined {
  const color = line[1] === "+" ? Color.BLACK : Color.WHITE;
  for (let begin = 2; begin + 4 <= line.length; begin += 4) {
    const section = line.slice(begin, begin + 4);
    if (section === "00AL") {
      const counts = countNotExistingPieces(position);
      if (color === Color.BLACK) {
        position.blackHand.forEach((pieceType) => {
          position.blackHand.add(pieceType, counts[pieceType]);
        });
      } else {
        position.whiteHand.forEach((pieceType) => {
          position.whiteHand.add(pieceType, counts[pieceType]);
        });
      }
      return;
    }
    const file = Number(section[0]);
    const rank = Number(section[1]);
    const pieceType = parseCSAPieceName(section.slice(2));
    if (!pieceType) {
      return new InvalidPieceNameError(section);
    }
    if (file !== 0 || rank !== 0) {
      // mini-shogihome: 盤外のマス (9x9 の座標など) は受け付けない。
      const square = new Square(file, rank);
      if (!square.valid) {
        return new InvalidLineError(line);
      }
      position.board.set(square, new Piece(color, pieceType));
    } else if (!isMinishogiHandPieceType(pieceType)) {
      // mini-shogihome: 持ち駒にできるのは FU / GI / KI / KA / HI だけ。
      return new InvalidPieceNameError(section);
    } else if (color === Color.BLACK) {
      position.blackHand.add(pieceType, 1);
    } else {
      position.whiteHand.add(pieceType, 1);
    }
  }
}

function parseMove(line: string, position: ImmutablePosition): Move | Error {
  const color = line[0] === "+" ? Color.BLACK : Color.WHITE;
  if (color != position.color) {
    return new InvalidTurnError(line);
  }
  const fromFile = Number(line[1]);
  const fromRank = Number(line[2]);
  const toFile = Number(line[3]);
  const toRank = Number(line[4]);
  const pieceType = parseCSAPieceName(line.slice(5, 7));
  if (!pieceType) {
    return new InvalidPieceNameError(line);
  }
  const from = fromFile === 0 && fromRank === 0 ? pieceType : new Square(fromFile, fromRank);
  const to = new Square(toFile, toRank);
  // mini-shogihome: 盤外のマス (9x9 の座標など) を含む指し手は受け付けない。
  // 検査しないとインデックスが盤の配列の外を指したり、別のマスに化けたりする。
  if (!to.valid || (from instanceof Square && !from.valid)) {
    return new InvalidMoveError(line);
  }
  let move = position.createMove(from, to);
  if (!move) {
    return new InvalidMoveError(line);
  }
  if (from instanceof Square) {
    const basePiece = position.board.at(from);
    if (!basePiece) {
      return new PieceNotExistsError(line);
    }
    if (basePiece.type !== pieceType) {
      if (basePiece.promoted().type === pieceType) {
        move = move.withPromote();
      } else {
        return new PieceNotExistsError(line);
      }
    }
  }
  return move;
}

/**
 * CSA形式の特殊な指し手の名前をSpecialMoveTypeに変換します。
 * @param name 先頭の % 記号を含めない名前をしていします。
 * @param color 手番を指定します。 +ILLEGAL_ACTION や -ILLEGAL_ACTION の読み取りに使用します。
 */
export function getSpecialMoveByName(name: string, color: Color): SpecialMove {
  switch (name) {
    case "CHUDAN":
      return specialMove(SpecialMoveType.INTERRUPT);
    case "TORYO":
      return specialMove(SpecialMoveType.RESIGN);
    case "MAX_MOVES":
      return specialMove(SpecialMoveType.MAX_MOVES);
    case "JISHOGI":
      return specialMove(SpecialMoveType.IMPASS);
    case "HIKIWAKE":
      return specialMove(SpecialMoveType.DRAW);
    case "SENNICHITE":
      return specialMove(SpecialMoveType.REPETITION_DRAW);
    case "TSUMI":
      return specialMove(SpecialMoveType.MATE);
    case "FUZUMI":
      return specialMove(SpecialMoveType.NO_MATE);
    case "TIME_UP":
      return specialMove(SpecialMoveType.TIMEOUT);
    case "ILLEGAL_MOVE":
      return specialMove(SpecialMoveType.FOUL_LOSE);
    case "+ILLEGAL_ACTION":
      return specialMove(
        color == Color.BLACK ? SpecialMoveType.FOUL_LOSE : SpecialMoveType.FOUL_WIN,
      );
    case "-ILLEGAL_ACTION":
      return specialMove(
        color == Color.WHITE ? SpecialMoveType.FOUL_LOSE : SpecialMoveType.FOUL_WIN,
      );
    case "KACHI":
      return specialMove(SpecialMoveType.ENTERING_OF_KING);
  }
  return anySpecialMove(name);
}

/**
 * CSA形式の指し手を読み取ります。
 * @param position
 * @param line
 */
export function parseCSAMove(position: ImmutablePosition, line: string): Move | Error {
  return parseMove(line, position);
}

/**
 * CSA形式の棋譜を読み取ります。
 * @param data
 */
export function importCSA(data: string): Record | Error {
  const metadata = new RecordMetadata();
  const record = new Record();
  const position = new Position();
  position.resetBySFEN(InitialPositionSFEN.EMPTY);
  let preMoveComment = "";
  let inMoveSection = false;
  const lines = data.replace(/\r?\n\/(\r?\n[\s\S]*)?$/, "").split(/\r?\n/);
  for (const line of lines) {
    for (const parsed of parseLine(line)) {
      if (parsed.sectionType === SectionType.MOVE && !inMoveSection) {
        return new InvalidLineError(parsed.line);
      }
      // NOTE:
      //   WCSC の棋譜中継ではファイルの末尾に $END_TIME が書かれる。
      //   V2.2 の仕様上は認められないはずだが、エラーにすると実用上困るので無視する。
      if (parsed.sectionType === SectionType.HEADER && inMoveSection) {
        continue;
      }
      switch (parsed.type) {
        case LineType.VERSION:
          break;
        case LineType.EXTENDED_COMMENT:
          if (inMoveSection) {
            record.current.comment = appendLine(record.current.comment, parsed.args[0]);
          } else {
            preMoveComment = appendLine(preMoveComment, parsed.args[0]);
          }
          break;
        case LineType.COMMENT:
          break;
        case LineType.BLACK_NAME:
          metadata.setStandardMetadata(RecordMetadataKey.BLACK_NAME, parsed.args[0]);
          break;
        case LineType.WHITE_NAME:
          metadata.setStandardMetadata(RecordMetadataKey.WHITE_NAME, parsed.args[0]);
          break;
        case LineType.METADATA: {
          const key = csaNameToRecordMetadataKey[parsed.args[0]];
          if (key) {
            metadata.setStandardMetadata(key, parsed.args[1]);
          } else {
            metadata.setCustomMetadata(parsed.args[0], parsed.args[1]);
          }
          break;
        }
        case LineType.POSITION: {
          const error = parsePosition(parsed.line, position);
          if (error) {
            return error;
          }
          break;
        }
        case LineType.INVALID_BOARD:
          return new InvalidLineError(parsed.line);
        case LineType.RANK: {
          const error = parseRank(parsed.line, position);
          if (error) {
            return error;
          }
          break;
        }
        case LineType.PIECES: {
          const error = parsePieces(parsed.line, position);
          if (error) {
            return error;
          }
          break;
        }
        case LineType.FIRST_TURN:
          if (parsed.line[0] === "+") {
            position.setColor(Color.BLACK);
          } else {
            position.setColor(Color.WHITE);
          }
          record.clear(position);
          record.first.comment = preMoveComment;
          inMoveSection = true;
          break;
        case LineType.MOVE: {
          const moveOrError = parseMove(parsed.line, record.position);
          if (moveOrError instanceof Error) {
            return moveOrError;
          }
          record.append(moveOrError, { ignoreValidation: true });
          break;
        }
        case LineType.SPECIAL_MOVE: {
          const specialMove = getSpecialMoveByName(parsed.line.slice(1), record.position.color);
          record.append(specialMove, { ignoreValidation: true });
          break;
        }
        case LineType.ELAPSED:
          record.current.setElapsedMs(Number(parsed.args[0]) * 1e3);
          break;
      }
    }
  }
  if (!inMoveSection) {
    record.clear(position);
    record.first.comment = preMoveComment;
  }
  record.goto(0);
  record.resetAllBranchSelection();
  record.metadata = metadata;
  return record;
}

const timeRegExpV2 = /^[0-9]+:[0-9]{2}\+[0-9]+$/;
const timeRegExpV3 = /^[0-9.]+\+[0-9.]+\+[0-9.]+$/;

export type CSAV3Options = {
  encoding?: "UTF-8" | "SHIFT_JIS";
  milliseconds?: boolean;
};

export type CSAExportOptions = {
  returnCode?: string;
  v3?: CSAV3Options;
  comment?: string;
};

function formatMetadata(metadata: ImmutableRecordMetadata, options?: CSAExportOptions): string {
  let ret = "";
  const returnCode = options?.returnCode || "\n";
  const blackName = getBlackPlayerName(metadata);
  if (blackName) {
    ret += "N+" + blackName + returnCode;
  }
  const whiteName = getWhitePlayerName(metadata);
  if (whiteName) {
    ret += "N-" + whiteName + returnCode;
  }
  const event =
    metadata.getStandardMetadata(RecordMetadataKey.TOURNAMENT) ||
    metadata.getStandardMetadata(RecordMetadataKey.TITLE) ||
    metadata.getStandardMetadata(RecordMetadataKey.OPUS_NAME) ||
    metadata.getStandardMetadata(RecordMetadataKey.PUBLISHED_BY);
  if (event) {
    ret += "$EVENT:" + event + returnCode;
  }
  const site = metadata.getStandardMetadata(RecordMetadataKey.PLACE);
  if (site) {
    ret += "$SITE:" + site + returnCode;
  }
  const startTime =
    metadata.getStandardMetadata(RecordMetadataKey.START_DATETIME) ||
    metadata.getStandardMetadata(RecordMetadataKey.DATE);
  if (startTime) {
    // 年月日 YYYY/MM/DD (10文字) については KIF 形式と共通
    ret += "$START_TIME:" + startTime.slice(10) + returnCode;
  }
  const endTime = metadata.getStandardMetadata(RecordMetadataKey.DATE);
  if (endTime) {
    ret += "$END_TIME:" + endTime.slice(10) + returnCode;
  }
  const opening = metadata.getStandardMetadata(RecordMetadataKey.STRATEGY);
  if (opening) {
    ret += "$OPENING:" + opening + returnCode;
  }
  const timeLimit = metadata.getStandardMetadata(RecordMetadataKey.TIME_LIMIT);
  if (timeLimit && timeRegExpV2.test(timeLimit)) {
    ret += "$TIME_LIMIT:" + timeLimit + returnCode;
  } else if (timeLimit && timeRegExpV3.test(timeLimit)) {
    ret += "$TIME:" + timeLimit + returnCode;
  }
  const blackTimeLimit = metadata.getStandardMetadata(RecordMetadataKey.BLACK_TIME_LIMIT);
  if (blackTimeLimit && timeRegExpV3.test(blackTimeLimit)) {
    ret += "$TIME+:" + blackTimeLimit + returnCode;
  }
  const whiteTimeLimit = metadata.getStandardMetadata(RecordMetadataKey.WHITE_TIME_LIMIT);
  if (whiteTimeLimit && timeRegExpV3.test(whiteTimeLimit)) {
    ret += "$TIME-:" + whiteTimeLimit + returnCode;
  }
  const maxMoves = metadata.getStandardMetadata(RecordMetadataKey.MAX_MOVES);
  if (maxMoves) {
    ret += "$MAX_MOVES:" + maxMoves + returnCode;
  }
  const jishogi = metadata.getStandardMetadata(RecordMetadataKey.JISHOGI);
  if (jishogi) {
    ret += "$JISHOGI:" + jishogi + returnCode;
  }
  const note = metadata.getStandardMetadata(RecordMetadataKey.NOTE);
  if (note) {
    ret += "$NOTE:" + note + returnCode;
  }
  return ret;
}

const pieceTypeToString: {
  [pieceType in PieceType]: string;
} = {
  king: "OU",
  rook: "HI",
  dragon: "RY",
  bishop: "KA",
  horse: "UM",
  gold: "KI",
  silver: "GI",
  promSilver: "NG",
  knight: "KE",
  promKnight: "NK",
  lance: "KY",
  promLance: "NY",
  pawn: "FU",
  promPawn: "TO",
};

function formatHand(hand: ImmutableHand): string {
  let ret = "";
  hand.forEach((pieceType, n) => {
    for (let i = 0; i < n; i++) {
      ret += "00" + pieceTypeToString[pieceType];
    }
  });
  return ret;
}

// mini-shogihome: PI は 5五将棋の初期局面を表す。
const sfenToPCommand: { [sfen: string]: [string, string] } = {
  [InitialPositionSFEN.STANDARD]: ["PI", "+"],
  [InitialPositionSFEN.HANDICAP_LANCE]: ["PI21KI", "-"],
  [InitialPositionSFEN.HANDICAP_RIGHT_LANCE]: ["PI31GI", "-"],
  [InitialPositionSFEN.HANDICAP_BISHOP]: ["PI41KA", "-"],
  [InitialPositionSFEN.HANDICAP_ROOK]: ["PI51HI", "-"],
  [InitialPositionSFEN.HANDICAP_ROOK_LANCE]: ["PI51HI12FU", "-"],
  [InitialPositionSFEN.HANDICAP_2PIECES]: ["PI51HI41KA", "-"],
  [InitialPositionSFEN.HANDICAP_4PIECES]: ["PI51HI41KA31GI", "-"],
  [InitialPositionSFEN.HANDICAP_6PIECES]: ["PI51HI41KA31GI21KI", "-"],
  [InitialPositionSFEN.HANDICAP_8PIECES]: ["PI51HI41KA31GI21KI12FU", "-"],
};

function formatPosition(position: ImmutablePosition, options?: CSAExportOptions): string {
  const returnCode = options?.returnCode || "\n";

  const p = sfenToPCommand[position.sfen];
  if (p) {
    return p[0] + returnCode + p[1] + returnCode;
  }

  let ret = "";
  for (let rank = 1; rank <= BOARD_SIZE; rank += 1) {
    ret += "P" + rank;
    for (let file = BOARD_SIZE; file >= 1; file -= 1) {
      const piece = position.board.at(new Square(file, rank));
      if (!piece) {
        ret += " * ";
      } else if (piece.color === Color.BLACK) {
        ret += "+" + pieceTypeToString[piece.type];
      } else {
        ret += "-" + pieceTypeToString[piece.type];
      }
    }
    ret += returnCode;
  }
  ret += "P+" + formatHand(position.blackHand) + returnCode;
  ret += "P-" + formatHand(position.whiteHand) + returnCode;
  ret += (position.color === Color.BLACK ? "+" : "-") + returnCode;
  return ret;
}

function formatSquare(square: Square | PieceType): string {
  return square instanceof Square ? `${square.file}${square.rank}` : "00";
}

/**
 * 特殊な指し手のCSA形式文字列を取得します。
 * 先頭の % は含みません。
 * @param move
 * @param color 手番を指定します。 +ILLEGAL_ACTION や -ILLEGAL_ACTION の出力に使用します。
 */
export function getCSASpecialMoveName(move: SpecialMove, color: Color): string | undefined {
  switch (move.type) {
    case SpecialMoveType.INTERRUPT:
      return "CHUDAN";
    case SpecialMoveType.RESIGN:
      return "TORYO";
    case SpecialMoveType.MAX_MOVES:
      return "MAX_MOVES";
    case SpecialMoveType.IMPASS:
      return "JISHOGI";
    case SpecialMoveType.DRAW:
      return "HIKIWAKE";
    case SpecialMoveType.REPETITION_DRAW:
      return "SENNICHITE";
    case SpecialMoveType.MATE:
      return "TSUMI";
    case SpecialMoveType.NO_MATE:
      return "FUZUMI";
    case SpecialMoveType.TIMEOUT:
      return "TIME_UP";
    case SpecialMoveType.FOUL_LOSE:
      return "ILLEGAL_MOVE";
    case SpecialMoveType.FOUL_WIN:
      return color == Color.BLACK ? "-ILLEGAL_ACTION" : "+ILLEGAL_ACTION";
    case SpecialMoveType.ENTERING_OF_KING:
      return "KACHI";
  }
}

/**
 * CSA形式の指し手を出力します。
 * @param move
 */
export function formatCSAMove(move: Move): string {
  return (
    (move.color === Color.BLACK ? "+" : "-") +
    formatSquare(move.from) +
    formatSquare(move.to) +
    pieceTypeToString[move.promote ? promotedPieceType(move.pieceType) : move.pieceType]
  );
}

/**
 * CSA形式の棋譜を出力します。
 * @param record
 * @param options
 */
export function exportCSA(record: ImmutableRecord, options?: CSAExportOptions): string {
  const returnCode = options?.returnCode || "\n";
  let ret = "";
  if (options?.v3) {
    ret += "'CSA encoding=" + (options.v3.encoding || "UTF-8") + returnCode;
  }
  if (options?.comment) {
    for (const line of options.comment.split("\n")) {
      ret += "'" + line + returnCode;
    }
  }
  ret += (options?.v3 ? "V3.0" : "V2.2") + returnCode;
  ret += formatMetadata(record.metadata, options);
  ret += formatPosition(record.initialPosition, options);
  record.moves.forEach((node) => {
    if (node.ply !== 0) {
      let move: string | undefined;
      if (node.move instanceof Move) {
        move = formatCSAMove(node.move);
      } else {
        const name = getCSASpecialMoveName(node.move, node.nextColor);
        if (name) {
          move = "%" + name;
        }
      }
      if (move) {
        ret += move + returnCode;
        if (options?.v3?.milliseconds && node.elapsedMs % 1e3 !== 0) {
          ret += "T" + node.elapsedMs / 1e3 + returnCode;
        } else {
          ret += "T" + Math.floor(node.elapsedMs / 1e3) + returnCode;
        }
      }
    }
    if (node.comment) {
      const comment = node.comment.endsWith("\n") ? node.comment.slice(0, -1) : node.comment;
      comment.split("\n").forEach((line) => {
        ret += "'*" + line + returnCode;
      });
    }
  });
  return ret;
}
