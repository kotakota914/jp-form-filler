// 入力スクリプト(content/detect.js と content/fill.js)のテスト。
// 欄が「見えているか」の判定には本物のブラウザの画面計算が必要なので、
// Chrome を画面なし(ヘッドレス)で起動して test/test-form.html?selftest を開き、結果を読み取る。
// Chrome が見つからない環境では、このテストだけ飛ばす。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ];
  return candidates.find((file) => file && fs.existsSync(file));
}

// テスト用フォームを Chrome で開き、ページが書き出した結果(JSON)を取り出す。
function runSelfTest(chrome) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'jff-test-')); // 普段の Chrome の設定とは別の、使い捨ての場所
  try {
    const url = pathToFileURL(path.join(root, 'tests', 'test-form.html')).href + '?selftest';
    const run = spawnSync(
      chrome,
      ['--headless=new', '--no-first-run', '--disable-gpu', `--user-data-dir=${profile}`, '--virtual-time-budget=3000', '--dump-dom', url],
      { encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024 }
    );
    const match = /<pre id="selftest-result">([\s\S]*?)<\/pre>/.exec(run.stdout || '');
    assert.ok(match, 'テスト用フォームから結果を読み取れませんでした');
    const json = match[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    return JSON.parse(json);
  } finally {
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

const chrome = findChrome();
let result = null;
const getResult = () => (result = result || runSelfTest(chrome));
const options = { skip: chrome ? false : 'Chrome が見つからないため実行しません(CHROME_PATH で場所を指定できます)' };

test('テスト用フォーム: すべての欄が期待どおりで、送信は 0 回', options, () => {
  const r = getResult();
  assert.equal(r.error, undefined, r.error);
  assert.deepEqual(r.check.failures, []);
  assert.equal(r.check.fail, 0);
  assert.ok(r.check.pass >= 100, `確認した欄が少なすぎます: ${r.check.pass}`);
  assert.equal(r.submitCount, 0);
});

test('入力した情報の種類を報告する', options, () => {
  const r = getResult();
  assert.ok(r.first.filled > 0);
  assert.deepEqual(r.first.kinds, ['name', 'kana', 'postal', 'addr', 'phone', 'email']);
  assert.equal(r.first.filled + r.first.kept + r.first.unknown, r.first.total);
});

test('もう一度実行しても、入力済みの欄は上書きしない', options, () => {
  const r = getResult();
  assert.equal(r.second.filled, 0);
  assert.deepEqual(r.second.kinds, []);
  assert.equal(r.recheck.fail, 0);
});

test('隠された欄は入力対象に数えない', options, () => {
  // 見えない欄(display:none、画面外、透明な親、切り取られた親など)は total に含まれない。
  const r = getResult();
  const html = fs.readFileSync(path.join(root, 'tests', 'test-form.html'), 'utf8');
  const hidden = ['email_hidden', 'email_offscreen', 'email_in_transparent_box', 'tel_in_hidden_box', 'email_in_clipped_box'];
  for (const name of hidden) assert.ok(html.includes(`name="${name}"`), `テスト用フォームに ${name} がありません`);
  const fillableInputs = (html.match(/<(input|select|textarea)\b/g) || []).length;
  assert.ok(r.first.total <= fillableInputs - hidden.length, `隠された欄が対象に入っています(total=${r.first.total})`);
});
