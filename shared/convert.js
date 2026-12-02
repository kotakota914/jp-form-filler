// convert.js — 文字の変換だけを行う「純粋な関数」の集まり。
// ページ(DOM)には一切触れないので、設定画面と入力スクリプトの両方から使える。
// どのファイルからも globalThis.JFF という1つの入れ物(名前空間)経由で呼び出す。
(function () {
  'use strict';
  const JFF = (globalThis.JFF = globalThis.JFF || {});

  // ひらがなとカタカナは文字コードがちょうど 0x60 ずれているので、足し引きで変換できる。
  function toHiragana(s) {
    return String(s).replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  }
  function toKatakana(s) {
    return String(s).replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));
  }

  // 全角カタカナ → 半角カタカナ(ﾔﾏﾀﾞ)。
  // 半角カナは U+FF61 から下の文字列と同じ順番で並んでいるので、位置(番号)で対応づける。
  const FULL_KANA_ORDER =
    '。「」、・ヲァィゥェォャュョッーアイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン';
  function toHalfKana(s) {
    // NFD は「ガ」を「カ」+濁点に分解する正規化。半角カナは濁点が別の文字なので都合がよい。
    let out = '';
    for (const ch of toKatakana(s).normalize('NFD')) {
      const i = FULL_KANA_ORDER.indexOf(ch);
      if (i >= 0) out += String.fromCharCode(0xff61 + i);
      else if (ch === '\u3099') out += 'ﾞ';
      else if (ch === '\u309A') out += 'ﾟ';
      else if (ch === '\u3000') out += ' ';
      else out += ch;
    }
    return out;
  }

  // 全角の英数字・記号(Ａ１－)→ 半角(A1-)。こちらは 0xFEE0 ずれている。
  function toHalfWidth(s) {
    return String(s)
      .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replace(/\u3000/g, ' ');
  }
  // 半角の英数字・記号 → 全角。
  function toFullWidth(s) {
    return String(s)
      .replace(/[!-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0))
      .replace(/ /g, '\u3000');
  }

  // 数字とハイフンだけを半角で取り出す(「０３ー１２３４」→「03-1234」)。
  // ハイフンに見える文字は種類が多いので、まとめて '-' にそろえる。
  function normalizeDigits(s) {
    return toHalfWidth(s)
      .replace(/[‐‑‒–—―ー−ｰ－]/g, '-')
      .replace(/[^0-9-]/g, '');
  }

  // 郵便番号を7桁の数字にそろえる。7桁でなければ null(=不正)。
  function normalizePostal(s) {
    const d = normalizeDigits(s).replace(/-/g, '');
    return /^\d{7}$/.test(d) ? d : null;
  }

  // 電話番号を「数字-数字-数字」の形にそろえる。3つに区切られていなければ null。
  // 市外局番の桁数は地域で違い、機械的には区切れないので、ハイフン付きで登録してもらう。
  function normalizePhone(s) {
    const d = normalizeDigits(s);
    return /^\d{1,5}-\d{1,4}-\d{3,4}$/.test(d) ? d : null;
  }

  // ふりがなとして使える文字(ひらがな・カタカナ・長音・空白)だけかどうか。
  function isKana(s) {
    return /^[ぁ-ゖァ-ヺー\s]*$/.test(String(s));
  }

  // 47都道府県(設定画面の選択肢と、ページ側の都道府県欄の判定の両方で使う)。
  const PREFECTURES = [
    '北海道', '青森県', '岩手県', '宮城県', '秋田県', '山形県', '福島県', '茨城県', '栃木県', '群馬県',
    '埼玉県', '千葉県', '東京都', '神奈川県', '新潟県', '富山県', '石川県', '福井県', '山梨県', '長野県',
    '岐阜県', '静岡県', '愛知県', '三重県', '滋賀県', '京都府', '大阪府', '兵庫県', '奈良県', '和歌山県',
    '鳥取県', '島根県', '岡山県', '広島県', '山口県', '徳島県', '香川県', '愛媛県', '高知県', '福岡県',
    '佐賀県', '長崎県', '熊本県', '大分県', '宮崎県', '鹿児島県', '沖縄県',
  ];

  Object.assign(JFF, {
    PREFECTURES,
    toHiragana,
    toKatakana,
    toHalfKana,
    toHalfWidth,
    toFullWidth,
    normalizeDigits,
    normalizePostal,
    normalizePhone,
    isKana,
  });
})();
