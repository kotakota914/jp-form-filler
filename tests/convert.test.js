// 文字変換(shared/convert.js)と、設定ファイル・文言の整合性のテスト。
// 実行方法: リポジトリの一番上で `node --test`(Node.js に最初から入っている機能だけを使う)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(read(file));

// convert.js はブラウザ用の書き方なので、空の「箱」の中で読み込み、できあがった JFF を取り出す。
function loadConvert() {
  const box = vm.createContext({});
  vm.runInContext(read('shared/convert.js'), box);
  return box.JFF;
}
const JFF = loadConvert();

test('ひらがな ⇔ カタカナ', () => {
  assert.equal(JFF.toKatakana('やまだ たろう'), 'ヤマダ タロウ');
  assert.equal(JFF.toHiragana('ヤマダ タロウ'), 'やまだ たろう');
  assert.equal(JFF.toKatakana('さとう・ジョン'), 'サトウ・ジョン'); // カタカナや記号はそのまま
  assert.equal(JFF.toHiragana('ラーメン'), 'らーめん'); // 長音記号は変えない
});

test('半角カナ: 濁点・半濁点は別の文字になる', () => {
  assert.equal(JFF.toHalfKana('やまだ'), 'ﾔﾏﾀﾞ');
  assert.equal(JFF.toHalfKana('ヤマダ タロウ'), 'ﾔﾏﾀﾞ ﾀﾛｳ');
  assert.equal(JFF.toHalfKana('ぱんだ'), 'ﾊﾟﾝﾀﾞ');
  assert.equal(JFF.toHalfKana('きょうこ'), 'ｷｮｳｺ'); // 小さい「ょ」
  assert.equal(JFF.toHalfKana('ヤマダ　タロウ'), 'ﾔﾏﾀﾞ ﾀﾛｳ'); // 全角スペースは半角に
});

test('全角 ⇔ 半角(英数字・記号)', () => {
  assert.equal(JFF.toFullWidth('1-2-3 A'), '１－２－３　Ａ');
  assert.equal(JFF.toHalfWidth('１－２－３　Ａ'), '1-2-3 A');
  assert.equal(JFF.toFullWidth('見本町1-2-3'), '見本町１－２－３'); // 日本語はそのまま
});

test('郵便番号: 7桁にそろえる。7桁でなければ null', () => {
  assert.equal(JFF.normalizePostal('000-1234'), '0001234');
  assert.equal(JFF.normalizePostal('０００ー１２３４'), '0001234'); // 全角と長音記号のハイフン
  assert.equal(JFF.normalizePostal('〒000-1234'), '0001234');
  assert.equal(JFF.normalizePostal('000-123'), null);
  assert.equal(JFF.normalizePostal(''), null);
});

test('電話番号: 3つに区切られた形だけを受け付ける', () => {
  assert.equal(JFF.normalizePhone('000-1111-2222'), '000-1111-2222');
  assert.equal(JFF.normalizePhone('０００－１１１１－２２２２'), '000-1111-2222');
  assert.equal(JFF.normalizePhone('00011112222'), null); // 区切りがないと分割欄に入れられない
  assert.equal(JFF.normalizePhone('000-1111'), null);
});

test('ふりがなの判定', () => {
  assert.equal(JFF.isKana('やまだ'), true);
  assert.equal(JFF.isKana('ヤマダ タロウ'), true);
  assert.equal(JFF.isKana(''), true); // 未入力は許す
  assert.equal(JFF.isKana('山田'), false);
  assert.equal(JFF.isKana('yamada'), false);
});

test('都道府県は 47 個で重複がない', () => {
  assert.equal(JFF.PREFECTURES.length, 47);
  assert.equal(new Set(JFF.PREFECTURES).size, 47);
});

test('サンプルデータは架空の値だけでできている', () => {
  const box = vm.createContext({});
  vm.runInContext(read('shared/sample-profile.js'), box);
  const sample = box.JFF.SAMPLE_PROFILE;
  assert.match(sample.postal, /^000/); // 000 で始まる郵便番号は存在しない
  assert.match(sample.phone, /^000-/); // 000 で始まる電話番号は存在しない
  assert.match(sample.email, /@example\.com$/); // example.com は例示用に予約されたドメイン
});

test('文言: 英語と日本語でキーがそろい、すべてコードのどこかで使われている', () => {
  const en = readJson('_locales/en/messages.json');
  const ja = readJson('_locales/ja/messages.json');
  assert.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());

  const sources = ['manifest.json', 'popup.html', 'popup.js', 'options.html', 'options.js'].map(read).join('\n');
  for (const key of Object.keys(en)) {
    const used = new RegExp(`['"]${key}['"]|__MSG_${key}__`).test(sources);
    assert.ok(used, `使われていない文言です: ${key}`);
  }
  // 逆向き: コードが使っているキーが、文言ファイルに存在するか。
  const wanted = new Set();
  for (const m of sources.matchAll(/JFF\.msg\('(\w+)'|data-i18n="(\w+)"|__MSG_(\w+)__|(?:error|kind\w*): '(\w+)'/g)) {
    wanted.add(m[1] || m[2] || m[3] || m[4]);
  }
  for (const key of wanted) assert.ok(en[key], `文言がありません: ${key}`);
});

test('manifest: 参照しているファイルが存在し、名前と説明文がストアの上限内', () => {
  const manifest = readJson('manifest.json');
  const files = [...Object.values(manifest.icons), manifest.action.default_popup, manifest.options_ui.page];
  for (const file of files) assert.ok(fs.existsSync(path.join(root, file)), `ありません: ${file}`);
  for (const locale of ['en', 'ja']) {
    const messages = readJson(`_locales/${locale}/messages.json`);
    assert.ok(messages.extName.message.length <= 75, `${locale} の名前が長すぎます`);
    assert.ok(messages.extDescription.message.length <= 132, `${locale} の説明文が長すぎます`);
  }
  // 権限は最小限のまま(全サイトへの常時アクセスを足していないこと)。
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'scripting', 'storage']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
});
