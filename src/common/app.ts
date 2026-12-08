/**
 * このアプリ (5五将棋版) の名前。
 *
 * 本家 ShogiHome と区別するため、このアプリ自身を指す表示 (ウィンドウタイトル、User-Agent、
 * ショートカットの説明など) にはこの名前を使う。本家のプロジェクトやその成果物
 * (ライセンス表記、コメントの形式名、本家のドキュメントへのリンクなど) を指す表示には使わない。
 */
export const appName = "Mini ShogiHome";

/** User-Agent の製品名 (トークンには空白を含められないため appName から空白を除いたもの)。 */
export const userAgentProduct = appName.replace(/ /g, "");
