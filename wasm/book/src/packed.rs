//! 局面を 256 bit に詰めたキー (やねうら王の PackedSfen と同じ形式)。
//! src/background/book/packed_sfen.ts の移植。
//!
//! Mini ShogiHome 独自の方言: BOARD_SIZE x BOARD_SIZE (5x5) の局面は、9x9 の盤の 1〜5 筋・一〜五段
//! (USI の 1a〜5e) に置き、残りのマスを空きとした 9x9 の局面として、やねうら王の形式そのままで符号化する。
//! 9x9 の駒の総数のうち盤上にも持ち駒にも無い駒は駒箱に入る。復号では盤の外 (6〜9 筋または六〜九段) に
//! 駒がある場合は None を返す。詳しくは specs/packed-sfen-format.md を参照。

use crate::board::*;

pub type Packed = [u32; 8];

// (符号, ビット数) 駒の種類 1〜7 (歩〜飛)
const BOARD_HUFFMAN: [(u32, u32); 8] = [
    (0, 0),
    (0x01, 2),
    (0x03, 4),
    (0x0b, 4),
    (0x07, 4),
    (0x0f, 5),
    (0x1f, 6),
    (0x3f, 6),
];
const PIECEBOX_HUFFMAN: [(u32, u32); 8] = [
    (0, 0),
    (0x02, 2),
    (0x09, 4),
    (0x0d, 4),
    (0x0b, 4),
    (0x1b, 5),
    (0x2f, 6),
    (0x3f, 6),
];
/// 盤上の駒 (make_piece の値) → (符号, ビット数)。成りフラグと手番を含めた符号を 1 回で書き出すための表。
const BOARD_PIECE_CODE: [(u32, u32); 32] = {
    let mut t = [(0u32, 0u32); 32];
    let mut color = 0;
    while color < 2 {
        let mut pt = 1;
        while pt <= 14 {
            if pt != 8 {
                let base = match pt {
                    9 => 1,
                    10 => 2,
                    11 => 3,
                    12 => 4,
                    13 => 6,
                    14 => 7,
                    x => x,
                };
                let (code, bits) = BOARD_HUFFMAN[base as usize];
                let (value, len) = if base == 5 {
                    (code | ((color as u32) << bits), bits + 1)
                } else {
                    let promoted = (pt != base) as u32;
                    (code | (promoted << bits) | ((color as u32) << (bits + 1)), bits + 2)
                };
                t[(pt | (color << 4)) as usize] = (value, len);
            }
            pt += 1;
        }
        color += 1;
    }
    t
};

// 各駒の総数 (歩〜飛)
const PIECE_TOTAL: [i32; 8] = [0, 18, 4, 4, 4, 4, 2, 2];

/// 盤の外のマスを表す値
const OFF_BOARD: u8 = u8::MAX;

/// やねうら王のマス番号 ((筋 - 1) * 9 + (段 - 1)) → 盤のマス番号 (square_index)。盤の外は OFF_BOARD
const YANE_TO_SQUARE: [u8; 81] = {
    let mut t = [OFF_BOARD; 81];
    let mut yane = 0;
    while yane < 81 {
        let file = yane / 9 + 1;
        let rank = yane % 9 + 1;
        if file <= BOARD_SIZE && rank <= BOARD_SIZE {
            t[yane] = ((rank - 1) * BOARD_SIZE + (BOARD_SIZE - file)) as u8;
        }
        yane += 1;
    }
    t
};

/// 盤のマス番号 → やねうら王のマス番号
const fn square_to_yane(index: usize) -> u32 {
    let file = BOARD_SIZE - index % BOARD_SIZE;
    let rank = index / BOARD_SIZE + 1;
    ((file - 1) * 9 + (rank - 1)) as u32
}

/// 64 bit のアキュムレーターに溜めて 32 bit ずつ書き出す
struct BitWriter {
    words: Packed,
    index: usize,
    acc: u64,
    nbits: u32,
    overflow: bool,
}

impl BitWriter {
    #[inline(always)]
    fn write(&mut self, value: u32, bits: u32) {
        // value は bits ビットに収まっていること
        self.acc |= (value as u64) << self.nbits;
        self.nbits += bits;
        if self.nbits >= 32 {
            if self.index >= 8 {
                self.overflow = true;
                self.index = 7;
            }
            self.words[self.index] = self.acc as u32;
            self.index += 1;
            self.acc >>= 32;
            self.nbits -= 32;
        }
    }

    /// 書き出したビット数がちょうど 256 であれば結果を返す
    fn finish(self) -> Option<Packed> {
        if self.overflow || self.index != 8 || self.nbits != 0 {
            return None;
        }
        Some(self.words)
    }
}

struct BitReader<'a> {
    words: &'a Packed,
    cursor: u32,
}

impl BitReader<'_> {
    fn bit(&mut self) -> Option<u32> {
        if self.cursor >= 256 {
            return None;
        }
        let b = (self.words[(self.cursor >> 5) as usize] >> (self.cursor & 31)) & 1;
        self.cursor += 1;
        Some(b)
    }

    fn bits(&mut self, n: u32) -> Option<u32> {
        let mut v = 0;
        for i in 0..n {
            v |= self.bit()? << i;
        }
        Some(v)
    }
}

/// 局面をキーに変換する。キーとして一意に表せない局面 (玉が 2 枚以上ある・玉が無い・駒が多すぎる・
/// 持ち駒が負になっている) の場合は None を返す。
pub fn pack(board: &Board) -> Option<Packed> {
    let mut w = BitWriter {
        words: [0; 8],
        index: 0,
        acc: 0,
        nbits: 0,
        overflow: false,
    };
    let mut kings = [81u32; 2];
    for (index, &piece) in board.squares.iter().enumerate() {
        if piece_type(piece) == KING {
            let c = piece_color(piece) as usize;
            if kings[c] != 81 {
                return None;
            }
            kings[c] = square_to_yane(index);
        }
    }
    w.write(board.turn as u32, 1);
    w.write(kings[0], 7);
    w.write(kings[1], 7);
    let mut counts = [0i32; 8];
    for &sq in YANE_TO_SQUARE.iter() {
        let piece = if sq == OFF_BOARD { 0 } else { board.squares[sq as usize] };
        if piece == 0 {
            w.write(0, 1);
            continue;
        }
        let t = piece_type(piece);
        if t == KING {
            continue;
        }
        counts[unpromote(t) as usize] += 1;
        let (code, bits) = BOARD_PIECE_CODE[piece as usize];
        w.write(code, bits);
    }
    for color in 0..2u32 {
        for t in PAWN..=ROOK {
            let n = board.hands[color as usize][t as usize];
            if n < 0 || n > PIECE_TOTAL[t as usize] {
                return None;
            }
            counts[t as usize] += n;
            let (code, bits) = BOARD_HUFFMAN[t as usize];
            // 符号 + (金以外は成りフラグ 0) + 手番
            let (value, len) = if t == GOLD {
                ((code >> 1) | (color << (bits - 1)), bits)
            } else {
                ((code >> 1) | (color << bits), bits + 1)
            };
            for _ in 0..n {
                w.write(value, len);
            }
        }
    }
    for t in PAWN..=ROOK {
        let remaining = PIECE_TOTAL[t as usize] - counts[t as usize];
        if remaining < 0 {
            return None;
        }
        let (code, bits) = PIECEBOX_HUFFMAN[t as usize];
        let len = if t == GOLD { bits } else { bits + 1 };
        for _ in 0..remaining {
            w.write(code, len);
        }
    }
    w.finish()
}

/// packed_sfen.ts の positionToPackedSfen に相当する (持ち駒の負の値は 0 として扱う)
pub fn pack_position(board: &Board) -> Option<Packed> {
    if board.hands.iter().any(|h| h.iter().any(|&n| n < 0)) {
        return pack(&board.normalized());
    }
    pack(board)
}

/// packed_sfen.ts の sfenToPackedSfen に相当する。
/// SFEN の解析規則は tsshogi とは異なる (空白の連続を許す・持ち駒の枚数に 0 を許さないなど) ため、
/// packed_sfen.ts の規則に合わせている。
pub fn pack_sfen(sfen: &str) -> Option<Packed> {
    // sfen.split(/\s+/, 4)
    let mut parts = sfen.split(|c: char| c.is_whitespace() || c == '\u{feff}');
    let board_part = parts.next()?;
    // 連続する空白は 1 つの区切りとして扱う (先頭の空白は空の要素になる)
    let mut rest = parts.filter(|p| !p.is_empty());
    let turn_part = rest.next()?;
    let hands_part = rest.next()?;
    if board_part.is_empty() {
        return None;
    }
    let mut board = Board::empty();
    board.turn = match turn_part {
        "b" => BLACK,
        "w" => WHITE,
        _ => return None,
    };
    let ranks: Vec<&str> = board_part.split('/').collect();
    if ranks.len() != BOARD_SIZE {
        return None;
    }
    let mut kings = [false; 2];
    for (rank_index, rank) in ranks.iter().enumerate() {
        let bytes = rank.as_bytes();
        let mut file_index = 0usize;
        let mut i = 0;
        while i < bytes.len() {
            let c = bytes[i];
            if (b'1'..=b'9').contains(&c) {
                file_index += (c - b'0') as usize;
                i += 1;
                continue;
            }
            let mut promoted = false;
            let mut piece_char = c;
            if c == b'+' {
                i += 1;
                if i >= bytes.len() {
                    return None;
                }
                promoted = true;
                piece_char = bytes[i];
            }
            let piece = parse_sfen_piece(&[piece_char])?;
            let t = piece_type(piece);
            let color = piece_color(piece);
            if t == KING {
                if promoted || kings[color as usize] {
                    return None;
                }
                kings[color as usize] = true;
            } else if t == GOLD && promoted {
                return None;
            }
            if file_index < BOARD_SIZE {
                let pt = if promoted { promote(t) } else { t };
                board.squares[rank_index * BOARD_SIZE + file_index] = make_piece(color, pt);
            }
            file_index += 1;
            i += 1;
        }
        if file_index != BOARD_SIZE {
            return None;
        }
    }
    if hands_part != "-" {
        let mut num: Option<u64> = None;
        for c in hands_part.chars() {
            if c.is_ascii_digit() {
                let d = (c as u8 - b'0') as u64;
                num = Some(num.unwrap_or(0).saturating_mul(10).saturating_add(d));
                continue;
            }
            if !c.is_ascii() {
                return None;
            }
            let piece = parse_sfen_piece(&[c as u8])?;
            let t = piece_type(piece);
            if t == KING {
                return None;
            }
            let n = num.take().unwrap_or(1);
            if n == 0 || n > i32::MAX as u64 {
                return None;
            }
            let hand = &mut board.hands[piece_color(piece) as usize][t as usize];
            *hand = hand.saturating_add(n as i32);
        }
        if num.is_some() {
            return None;
        }
    }
    pack(&board)
}

fn read_board_piece(r: &mut BitReader) -> Option<u8> {
    // 戻り値: 0 = 空き, それ以外は駒 (make_piece の値)
    let mut code = 0;
    for bits in 1..=6 {
        code |= r.bit()? << (bits - 1);
        if bits == 1 && code == 0 {
            return Some(0);
        }
        for t in PAWN..=ROOK {
            if BOARD_HUFFMAN[t as usize] == (code, bits) {
                let promoted = if t != GOLD { r.bit()? == 1 } else { false };
                let color = r.bit()? as u8;
                return Some(make_piece(color, if promoted { promote(t) } else { t }));
            }
        }
    }
    None
}

/// (駒の種類, 手番, 駒箱かどうか)
fn read_hand_piece(r: &mut BitReader) -> Option<(u8, u8, bool)> {
    let mut code = 0;
    for bits in 1..=6 {
        code |= r.bit()? << (bits - 1);
        for t in PAWN..=ROOK {
            let (c, b) = BOARD_HUFFMAN[t as usize];
            if (c >> 1, b - 1) == (code, bits) {
                let promoted = if t != GOLD { r.bit()? == 1 } else { false };
                let color = r.bit()? as u8;
                return Some((t, color, promoted));
            }
        }
    }
    None
}

/// 復号する。盤の外 (BOARD_SIZE x BOARD_SIZE の外) のマスに駒がある場合は None を返す。
pub fn unpack(words: &Packed) -> Option<Board> {
    let mut r = BitReader { words, cursor: 0 };
    let mut board = Board::empty();
    board.turn = r.bit()? as u8;
    let mut king_squares = [81usize; 2];
    for color in 0..2 {
        let yane = r.bits(7)? as usize;
        if yane != 81 {
            // 範囲外・盤の外・2 つの玉が同じマス
            if yane > 81 || YANE_TO_SQUARE[yane] == OFF_BOARD || king_squares.contains(&yane) {
                return None;
            }
            king_squares[color] = yane;
            board.squares[YANE_TO_SQUARE[yane] as usize] = make_piece(color as u8, KING);
        }
    }
    for yane in 0..81 {
        if king_squares.contains(&yane) {
            continue;
        }
        let piece = read_board_piece(&mut r)?;
        let sq = YANE_TO_SQUARE[yane];
        if sq == OFF_BOARD {
            if piece != 0 {
                return None;
            }
        } else {
            board.squares[sq as usize] = piece;
        }
    }
    while r.cursor < 256 {
        let (t, color, piecebox) = read_hand_piece(&mut r)?;
        if !piecebox {
            board.hands[color as usize][t as usize] += 1;
        }
    }
    Some(board)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hex(p: &Packed) -> String {
        p.iter()
            .flat_map(|w| w.to_le_bytes())
            .map(|b| format!("{:02x}", b))
            .collect()
    }

    fn from_hex(s: &str) -> Packed {
        let mut p: Packed = [0; 8];
        for (i, w) in p.iter_mut().enumerate() {
            let mut bytes = [0u8; 4];
            for (j, b) in bytes.iter_mut().enumerate() {
                let k = (i * 4 + j) * 2;
                *b = u8::from_str_radix(&s[k..k + 2], 16).unwrap();
            }
            *w = u32::from_le_bytes(bytes);
        }
        p
    }

    // packed_sfen.spec.ts と同じ値 (各局面を 9x9 の盤の 1〜5 筋・一〜五段に置いた局面の PackedSfen)
    const CASES: [(&str, &str); 6] = [
        (STANDARD_SFEN, "5080e4075e7cc089033ef1c02f010000000020499224499294524aadb5b6d6de"),
        (
            "rbsgk/4p/P4/5/KGSBR w - 1",
            "5180e4075e7cc089033ef1c0af000000000020499224499294524aadb5b6d6de",
        ),
        (
            "rbsgk/4p/5/P4/KG2R b - 1",
            "5080e4075e8013e0130ffc12000000000092244992244929a5d45a6b6badbd5f",
        ),
        (
            "4k/5/5/5/K4 b 2R2B2G2S2P 1",
            "50000000000000000000000030c6398fc7e723499224499294524aadb5b6d6de",
        ),
        (
            "4k/5/5/5/K4 b 2r2b2g2s2p 1",
            "50000000000000000000000039e7bdcfe7f72b499224499294524aadb5b6d6de",
        ),
        (
            "r1s1k/2g1+B/1p3/5/KGS1R w Pb 1",
            "51802f7e00c0f97200e9815f0000000000e029499224499294524aadb5b6d6de",
        ),
    ];

    #[test]
    fn round_trip() {
        for (sfen, expected) in CASES {
            let b = Board::parse_sfen(sfen).unwrap();
            let p = pack(&b).unwrap_or_else(|| panic!("{}", sfen));
            assert_eq!(hex(&p), expected, "{}", sfen);
            assert_eq!(pack_sfen(sfen), Some(p), "{}", sfen);
            let b2 = unpack(&p).unwrap();
            assert_eq!(b2.to_sfen(), sfen);
        }
    }

    #[test]
    fn unpackable() {
        // 金が 5 枚 (9x9 の総数 4 枚を超える)
        let b = Board::parse_sfen("rbsgk/4p/5/P4/KGSBR b 3G 1").unwrap();
        assert!(pack(&b).is_none());
        assert!(pack_sfen("rbsgk/4p/5/P4/KGSBR b 3G 1").is_none());
        // 先手玉が無い (やねうら王の形式では両方の玉が盤上にあることを前提としている)
        let b = Board::parse_sfen("4k/5/5/5/5 b 2r2b2g2s2p 1").unwrap();
        assert!(pack(&b).is_none());
        // 先手玉が 2 枚
        let b = Board::parse_sfen("4k/5/5/5/KK3 b - 1").unwrap();
        assert!(pack(&b).is_none());
        // 9x9 の SFEN
        assert!(pack_sfen("lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1").is_none());
        // 9x9 の平手初期局面の PackedSfen は盤の外に駒があるため復号できない
        let hirate = from_hex("58a451220ceb67227e9653221caf447824c22b119e53221ceb6f223e9651220c");
        assert!(unpack(&hirate).is_none());
    }
}
