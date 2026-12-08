//! 局面の表現と SFEN の読み書き。
//!
//! 定跡ファイルの読み書きで JavaScript 版 (tsshogi) と同じ結果を得るため、
//! SFEN の検証規則・出力形式・指し手の適用方法は tsshogi の実装に合わせている。
//!
//! Mini ShogiHome では盤は 5五将棋の 5x5 で、盤の大きさに依存する値はすべて
//! `BOARD_SIZE` から導く (tsshogi の src/tsshogi/config.ts の BOARD_SIZE と一致させる)。

/// 盤の一辺のマス数 (tsshogi の BOARD_SIZE)
pub const BOARD_SIZE: usize = 5;

/// 盤のマス数 (tsshogi の SQUARE_COUNT)
pub const SQUARE_COUNT: usize = BOARD_SIZE * BOARD_SIZE;

/// 指し手を数値で表すときに駒打ちの移動元に使う基準値。
/// マス番号 (0〜SQUARE_COUNT-1) の次の値から `DROP_BASE + 駒の種類` で表す。
pub const DROP_BASE: u32 = SQUARE_COUNT as u32;

pub const BLACK: u8 = 0;
pub const WHITE: u8 = 1;

// 駒の種類 (tsshogi の PieceType に対応する)
pub const PAWN: u8 = 1;
pub const LANCE: u8 = 2;
pub const KNIGHT: u8 = 3;
pub const SILVER: u8 = 4;
pub const GOLD: u8 = 5;
pub const BISHOP: u8 = 6;
pub const ROOK: u8 = 7;
pub const KING: u8 = 8;
pub const PROM_PAWN: u8 = 9;
pub const PROM_LANCE: u8 = 10;
pub const PROM_KNIGHT: u8 = 11;
pub const PROM_SILVER: u8 = 12;
pub const HORSE: u8 = 13;
pub const DRAGON: u8 = 14;

/// 盤上の駒は `種類 | (手番 << 4)` で表し、0 は空きマスを表す。
pub fn make_piece(color: u8, piece_type: u8) -> u8 {
    piece_type | (color << 4)
}

pub fn piece_type(piece: u8) -> u8 {
    piece & 0x0f
}

pub fn piece_color(piece: u8) -> u8 {
    piece >> 4
}

pub fn promote(piece_type: u8) -> u8 {
    match piece_type {
        PAWN => PROM_PAWN,
        LANCE => PROM_LANCE,
        KNIGHT => PROM_KNIGHT,
        SILVER => PROM_SILVER,
        BISHOP => HORSE,
        ROOK => DRAGON,
        t => t,
    }
}

pub fn unpromote(piece_type: u8) -> u8 {
    match piece_type {
        PROM_PAWN => PAWN,
        PROM_LANCE => LANCE,
        PROM_KNIGHT => KNIGHT,
        PROM_SILVER => SILVER,
        HORSE => BISHOP,
        DRAGON => ROOK,
        t => t,
    }
}

/// 持ち駒になれる種類かどうか (歩〜飛)
pub fn is_hand_type(piece_type: u8) -> bool {
    (PAWN..=ROOK).contains(&piece_type)
}

/// 5五将棋にある駒の種類かどうか (香・桂とその成駒は無い。tsshogi の isMinishogiPieceType)
pub fn is_minishogi_piece_type(piece_type: u8) -> bool {
    !matches!(piece_type, LANCE | KNIGHT | PROM_LANCE | PROM_KNIGHT)
}

const SFEN_CHARS: [&str; 15] = [
    "", "P", "L", "N", "S", "G", "B", "R", "K", "+P", "+L", "+N", "+S", "+B", "+R",
];

/// tsshogi の pieceTypeToSFEN (先手の表記)
pub fn piece_type_to_sfen(piece_type: u8) -> &'static str {
    SFEN_CHARS.get(piece_type as usize).copied().unwrap_or("")
}

fn sfen_letter_to_type(c: u8) -> Option<u8> {
    match c.to_ascii_uppercase() {
        b'P' => Some(PAWN),
        // mini-shogihome: 香 (L)・桂 (N) は 5五将棋に無いため読み込まない (tsshogi の SFEN の読み込みと同じ)
        b'S' => Some(SILVER),
        b'G' => Some(GOLD),
        b'B' => Some(BISHOP),
        b'R' => Some(ROOK),
        b'K' => Some(KING),
        _ => None,
    }
}

/// tsshogi の Piece.newBySFEN に相当する。`+` 付きの表記にも対応する。
pub fn parse_sfen_piece(s: &[u8]) -> Option<u8> {
    let (promoted, c) = match s {
        [c] => (false, *c),
        [b'+', c] => (true, *c),
        _ => return None,
    };
    let base = sfen_letter_to_type(c)?;
    let color = if c.is_ascii_uppercase() { BLACK } else { WHITE };
    let t = if promoted {
        // "+G" や "+K" は不正
        if base == GOLD || base == KING {
            return None;
        }
        promote(base)
    } else {
        base
    };
    Some(make_piece(color, t))
}

/// 筋と段が盤上のマスを指しているかどうか (tsshogi の Square.valid)
pub fn is_valid_square(file: u8, rank: u8) -> bool {
    (1..=BOARD_SIZE as u8).contains(&file) && (1..=BOARD_SIZE as u8).contains(&rank)
}

/// マス番号 (tsshogi の Square.index と同じ: (段 - 1) * BOARD_SIZE + (BOARD_SIZE - 筋))。
/// 筋と段は盤上のマスでなければならない (`is_valid_square` で確かめてから呼ぶ)。
pub fn square_index(file: u8, rank: u8) -> usize {
    debug_assert!(is_valid_square(file, rank), "invalid square: {} {}", file, rank);
    (rank as usize - 1) * BOARD_SIZE + (BOARD_SIZE - file as usize)
}

pub fn square_file(index: usize) -> u8 {
    (BOARD_SIZE - index % BOARD_SIZE) as u8
}

pub fn square_rank(index: usize) -> u8 {
    (index / BOARD_SIZE + 1) as u8
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Board {
    pub squares: [u8; SQUARE_COUNT],
    /// 持ち駒の枚数。[手番][種類] (種類は 1〜7 を使う)。
    /// tsshogi と同様に一時的に負の値を取りうる。
    pub hands: [[i32; 8]; 2],
    pub turn: u8,
}

/// 5五将棋の初期局面 (tsshogi の InitialPositionSFEN.STANDARD)
pub const STANDARD_SFEN: &str = "rbsgk/4p/5/P4/KGSBR b - 1";

impl Board {
    pub fn empty() -> Board {
        Board {
            squares: [0; SQUARE_COUNT],
            hands: [[0; 8]; 2],
            turn: BLACK,
        }
    }

    /// tsshogi の Position.newBySFEN に相当する。
    pub fn parse_sfen(sfen: &str) -> Option<Board> {
        // tsshogi は 1 文字の空白で区切る (連続する空白は空のセクションになる)
        let mut sections: Vec<&str> = sfen.split(' ').collect();
        if (sections.len() == 5 || sections.len() == 4) && sections[0] == "sfen" {
            sections.remove(0);
        }
        if sections.len() != 4 && sections.len() != 3 {
            return None;
        }
        let mut board = Board::empty();
        if !parse_board(sections[0], &mut board.squares) {
            return None;
        }
        board.turn = match sections[1] {
            "b" => BLACK,
            "w" => WHITE,
            _ => return None,
        };
        if !parse_hands(sections[2], &mut board.hands) {
            return None;
        }
        if sections.len() == 4 && !sections[3].bytes().any(|c| c.is_ascii_digit()) {
            return None;
        }
        Some(board)
    }

    /// tsshogi の Position.sfen (手数は常に 1) と同じ文字列を返す。
    pub fn to_sfen(&self) -> String {
        let mut s = String::with_capacity(64);
        for rank in 0..BOARD_SIZE {
            let mut empty = 0;
            for x in 0..BOARD_SIZE {
                let piece = self.squares[rank * BOARD_SIZE + x];
                if piece == 0 {
                    empty += 1;
                    continue;
                }
                if empty > 0 {
                    s.push((b'0' + empty) as char);
                    empty = 0;
                }
                push_piece(&mut s, piece_type(piece), piece_color(piece));
            }
            if empty > 0 {
                s.push((b'0' + empty) as char);
            }
            if rank != BOARD_SIZE - 1 {
                s.push('/');
            }
        }
        s.push(' ');
        s.push(if self.turn == BLACK { 'b' } else { 'w' });
        s.push(' ');
        let before = s.len();
        for color in [BLACK, WHITE] {
            for t in [ROOK, BISHOP, GOLD, SILVER, KNIGHT, LANCE, PAWN] {
                let n = self.hands[color as usize][t as usize].max(0);
                if n == 0 {
                    continue;
                }
                if n != 1 {
                    push_number(&mut s, n as u32);
                }
                push_piece(&mut s, t, color);
            }
        }
        if s.len() == before {
            s.push('-');
        }
        s.push_str(" 1");
        s
    }

    pub fn at(&self, index: usize) -> u8 {
        self.squares[index]
    }

    /// 負の持ち駒を 0 として扱った局面 (SFEN に出力される内容と同じ局面) を返す。
    pub fn normalized(&self) -> Board {
        let mut b = self.clone();
        for hand in b.hands.iter_mut() {
            for n in hand.iter_mut() {
                if *n < 0 {
                    *n = 0;
                }
            }
        }
        b
    }
}

fn push_piece(s: &mut String, piece_type: u8, color: u8) {
    for c in piece_type_to_sfen(piece_type).bytes() {
        s.push(if color == BLACK { c } else { c.to_ascii_lowercase() } as char);
    }
}

fn push_number(s: &mut String, n: u32) {
    if n >= 10 {
        push_number(s, n / 10);
    }
    s.push((b'0' + (n % 10) as u8) as char);
}

/// tsshogi の Board.isValidSFEN と resetBySFEN に相当する。
/// 空きマスの数は 1〜BOARD_SIZE だけを受け付ける (tsshogi の sfenCharToNumber)。
fn parse_board(sfen: &str, squares: &mut [u8; SQUARE_COUNT]) -> bool {
    let rows: Vec<&[u8]> = sfen.split('/').map(|r| r.as_bytes()).collect();
    if rows.len() != BOARD_SIZE {
        return false;
    }
    for (y, row) in rows.iter().enumerate() {
        let mut x = 0usize;
        let mut i = 0usize;
        while i < row.len() {
            let c = row[i];
            if (b'1'..=b'0' + BOARD_SIZE as u8).contains(&c) {
                x += (c - b'0') as usize;
                i += 1;
                continue;
            }
            let token: &[u8] = if c == b'+' {
                if i + 1 >= row.len() {
                    return false;
                }
                &row[i..i + 2]
            } else {
                &row[i..i + 1]
            };
            let piece = match parse_sfen_piece(token) {
                Some(p) => p,
                None => return false,
            };
            if x < BOARD_SIZE {
                squares[y * BOARD_SIZE + x] = piece;
            }
            x += 1;
            i += token.len();
        }
        if x != BOARD_SIZE {
            return false;
        }
    }
    true
}

/// tsshogi の Hand.isValidSFEN と Hand.parseSFEN に相当する。
/// 検証は `^(?:[0-9]{0,2}[PLNSGBRplnsgbr])+$`。
fn parse_hands(sfen: &str, hands: &mut [[i32; 8]; 2]) -> bool {
    if sfen == "-" {
        return true;
    }
    let bytes = sfen.as_bytes();
    if bytes.is_empty() {
        return false;
    }
    let mut i = 0;
    while i < bytes.len() {
        let start = i;
        while i < bytes.len() && bytes[i].is_ascii_digit() {
            i += 1;
        }
        if i - start > 2 || i >= bytes.len() {
            return false;
        }
        let c = bytes[i];
        let t = match sfen_letter_to_type(c) {
            Some(t) if t != KING => t,
            _ => return false,
        };
        let n: i32 = if i > start {
            let mut v = 0;
            for &d in &bytes[start..i] {
                v = v * 10 + (d - b'0') as i32;
            }
            v
        } else {
            1
        };
        let color = if c.is_ascii_uppercase() { BLACK } else { WHITE };
        hands[color as usize][t as usize] += n;
        i += 1;
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn standard() {
        let b = Board::parse_sfen(STANDARD_SFEN).unwrap();
        assert_eq!(b.to_sfen(), STANDARD_SFEN);
        // 5一 (index 0) に後手の飛車、1五 (index 24) に先手の飛車
        assert_eq!(b.at(0), make_piece(WHITE, ROOK));
        assert_eq!(b.at(square_index(1, 1)), make_piece(WHITE, KING));
        assert_eq!(b.at(square_index(1, 2)), make_piece(WHITE, PAWN));
        assert_eq!(b.at(square_index(5, 4)), make_piece(BLACK, PAWN));
        assert_eq!(b.at(square_index(5, 5)), make_piece(BLACK, KING));
        assert_eq!(b.at(SQUARE_COUNT - 1), make_piece(BLACK, ROOK));
        assert_eq!(b.squares.iter().filter(|&&p| p != 0).count(), 12);
    }

    #[test]
    fn square_helpers() {
        // tsshogi の Square.index: 0 = 5一, 4 = 1一, 5 = 5二, 24 = 1五
        assert_eq!(square_index(5, 1), 0);
        assert_eq!(square_index(1, 1), 4);
        assert_eq!(square_index(5, 2), 5);
        assert_eq!(square_index(5, 3), 10);
        assert_eq!(square_index(5, 4), 15);
        assert_eq!(square_index(1, 5), 24);
        for index in 0..SQUARE_COUNT {
            let (file, rank) = (square_file(index), square_rank(index));
            assert!(is_valid_square(file, rank));
            assert_eq!(square_index(file, rank), index);
        }
        assert!(!is_valid_square(0, 1));
        assert!(!is_valid_square(6, 1));
        assert!(!is_valid_square(1, 0));
        assert!(!is_valid_square(1, 6));
        assert!(!is_valid_square(9, 9));
        assert_eq!(DROP_BASE as usize, SQUARE_COUNT);
    }

    #[test]
    fn hands() {
        let sfen = "rbsgk/4p/5/P4/KGSBR w 2RB10Pg3p 12";
        let b = Board::parse_sfen(sfen).unwrap();
        assert_eq!(b.to_sfen(), "rbsgk/4p/5/P4/KGSBR w 2RB10Pg3p 1");
        assert_eq!(b.hands[BLACK as usize][ROOK as usize], 2);
        assert_eq!(b.hands[BLACK as usize][PAWN as usize], 10);
        assert_eq!(b.hands[WHITE as usize][GOLD as usize], 1);
        assert_eq!(b.hands[WHITE as usize][PAWN as usize], 3);
    }

    #[test]
    fn promoted_and_sfen_prefix() {
        let b = Board::parse_sfen("sfen +R3k/2+b2/5/1+P3/K4 b - 1").unwrap();
        assert_eq!(b.to_sfen(), "+R3k/2+b2/5/1+P3/K4 b - 1");
        assert_eq!(b.at(square_index(5, 1)), make_piece(BLACK, DRAGON));
        assert_eq!(b.at(square_index(3, 2)), make_piece(WHITE, HORSE));
        assert_eq!(b.at(square_index(4, 4)), make_piece(BLACK, PROM_PAWN));
        // 手数を省略した形式
        assert!(Board::parse_sfen("4k/5/5/5/K4 w -").is_some());
    }

    #[test]
    fn invalid() {
        // 段の数が足りない・多い
        assert!(Board::parse_sfen("rbsgk/4p/5/P4 b - 1").is_none());
        assert!(Board::parse_sfen("rbsgk/4p/5/P4/KGSBR/5 b - 1").is_none());
        // 手番が不正
        assert!(Board::parse_sfen("rbsgk/4p/5/P4/KGSBR x - 1").is_none());
        // 筋の数が足りない・多い
        assert!(Board::parse_sfen("rbsgk/4p/5/P4/KGSB b - 1").is_none());
        assert!(Board::parse_sfen("rbsgk/4p/5/P4/KGSBRP b - 1").is_none());
        assert!(Board::parse_sfen("rbsgk/4p/6/P4/KGSBR b - 1").is_none());
        // 持ち駒・手数が不正
        assert!(Board::parse_sfen("rbsgk/4p/5/P4/KGSBR b 100P 1").is_none());
        assert!(Board::parse_sfen("rbsgk/4p/5/P4/KGSBR b - x").is_none());
        // 成れない駒
        assert!(Board::parse_sfen("rbs+gk/4p/5/P4/KGSBR b - 1").is_none());
        assert!(Board::parse_sfen("rbsgk/4p/5/P4/KGSBR+ b - 1").is_none());
        // 本将棋 (9x9) の局面
        assert!(
            Board::parse_sfen("lnsgkgsnl/1r5b1/ppppppppp/9/9/9/PPPPPPPPP/1B5R1/LNSGKGSNL b - 1")
                .is_none()
        );
    }
}

#[cfg(test)]
mod tests_minishogi_pieces {
    use super::*;

    #[test]
    fn parse_sfen_rejects_lance_and_knight() {
        assert!(Board::parse_sfen(STANDARD_SFEN).is_some());
        assert!(Board::parse_sfen("rbsgk/4p/5/P3L/KGSBR b - 1").is_none());
        assert!(Board::parse_sfen("rbsgk/4p/5/P3n/KGSBR b - 1").is_none());
        assert!(Board::parse_sfen("rbsgk/4p/5/P2+L1/KGSBR b - 1").is_none());
        assert!(Board::parse_sfen("rbsgk/4p/5/P4/KGSBR b L 1").is_none());
        assert!(Board::parse_sfen("rbsgk/4p/5/P4/KGSBR b 2n 1").is_none());
        assert!(!is_minishogi_piece_type(LANCE));
        assert!(!is_minishogi_piece_type(PROM_KNIGHT));
        assert!(is_minishogi_piece_type(PROM_SILVER));
    }
}
