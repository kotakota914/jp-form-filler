// sample-profile.js — 動作確認用の「架空の」登録データ。実在の人物・住所・電話番号ではない。
//   郵便番号 000-xxxx と、000 で始まる電話番号は日本には存在しない番号。
//   example.com は「例示用」として予約されているドメイン。
// test/test-form.html の「期待する値」は、このデータを登録した前提で書いてある。
(function () {
  'use strict';
  const JFF = (globalThis.JFF = globalThis.JFF || {});

  JFF.SAMPLE_PROFILE = {
    lastName: '山田',
    firstName: '太郎',
    lastKana: 'やまだ',
    firstKana: 'たろう',
    postal: '0001234',
    prefecture: '東京都',
    city: '架空市',
    street: '見本町1-2-3',
    building: 'サンプルビル101',
    phone: '000-1111-2222',
    email: 'taro.yamada@example.com',
  };
})();
