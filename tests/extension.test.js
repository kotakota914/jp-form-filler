// 拡張機能「そのもの」のテスト(エンドツーエンド = 最初から最後まで通しで動かすテスト)。
// form.test.js は入力スクリプトをページに直接読み込むが、こちらは本物の Chrome に
// 拡張として読み込み、人が使うときと同じ順番で動かす:
//   設定画面でサンプルを保存 → テスト用フォームを開く → ツールバーの拡張ボタン →
//   ポップアップの「入力する」ボタンを1回 → 全欄が期待どおりか・送信されていないかを確認
// manifest.json の権限(activeTab / scripting / storage)や popup.js・options.js の動きも、ここで確かめられる。
//
// 普段使っている Chrome のデータには触れない(使い捨てのプロフィールを作り、終わったら消す)。
// Chrome が見つからない環境、拡張を外から操作する機能が無い古い Chrome では、このテストだけ飛ばす。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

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

// テスト用フォームを http://127.0.0.1 で配る小さなサーバー。
// (file:// のページは、拡張の設定で許可しない限り入力できないため)
function startServer() {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json' };
  const server = http.createServer((request, response) => {
    const file = path.join(root, decodeURIComponent(request.url.split('?')[0]));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' }).end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// Chrome を起動し、CDP(Chrome DevTools Protocol = Chrome を外から操作するための仕組み)で通しの操作を行う。
async function runExtension(chromePath) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'jff-e2e-'));
  const server = await startServer();
  const chrome = spawn(
    chromePath,
    [
      '--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--disable-sync', '--lang=ja',
      '--remote-debugging-pipe', '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`, 'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] } // 4番目と5番目のパイプで CDP のメッセージをやり取りする
  );

  // CDP は「JSON + 区切りの \0」を1通として送受信する。id で質問と答えを対応づける。
  let nextId = 1;
  let buffer = '';
  const pending = new Map();
  chrome.stdio[4].on('data', (chunk) => {
    buffer += chunk.toString('utf8');
    for (let end = buffer.indexOf('\0'); end >= 0; end = buffer.indexOf('\0')) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const waiting = pending.get(message.id);
      if (!waiting) continue;
      pending.delete(message.id);
      if (message.error) waiting.reject(new Error(message.error.message));
      else waiting.resolve(message.result);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => pending.delete(id) && reject(new Error('応答がありません: ' + method)), 15000);
      pending.set(id, { resolve: (v) => (clearTimeout(timer), resolve(v)), reject: (e) => (clearTimeout(timer), reject(e)) });
      chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  const open = async (url) => {
    const { targetId } = await send('Target.createTarget', { url });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await sleep(800);
    return { targetId, sessionId };
  };
  // ページの中で JavaScript を実行し、結果を受け取る。
  const evaluate = async (sessionId, expression) => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (reply.exceptionDetails) throw new Error('ページ内のエラー: ' + (reply.exceptionDetails.exception?.description || reply.exceptionDetails.text));
    return reply.result.value;
  };

  const out = {};
  try {
    // 0. 拡張を「パッケージ化されていない拡張機能」として読み込む
    let id;
    try {
      ({ id } = await send('Extensions.loadUnpacked', { path: root }));
    } catch (error) {
      out.unsupported = 'この Chrome は拡張の読み込み操作に対応していません: ' + error.message;
      return out;
    }

    // 1. 設定画面で架空のサンプルを入れて保存する
    const options = await open(`chrome-extension://${id}/options.html`);
    out.options = await evaluate(
      options.sessionId,
      `(async () => {
        const untranslated = [...document.querySelectorAll('[data-i18n]')].filter((el) => !el.textContent.trim()).length;
        document.getElementById('sample').click();
        document.getElementById('profile').requestSubmit();
        await new Promise((resolve) => setTimeout(resolve, 400));
        const stored = (await chrome.storage.local.get('profile')).profile || {};
        return { untranslated, statusIsError: document.getElementById('status').classList.contains('error'), stored };
      })()`
    );

    // 2. テスト用フォームを開く。この時点では、拡張はページに何もしていないはず
    const address = `http://127.0.0.1:${server.address().port}/tests/test-form.html`;
    const form = await open(address);
    await send('Target.activateTarget', { targetId: form.targetId });
    out.before = await evaluate(
      form.sessionId,
      `({ injected: typeof globalThis.JFF !== 'undefined', changed: [...document.querySelectorAll('[data-expect]')].filter((el) => el.value !== el.defaultValue && el.tagName !== 'SELECT').length })`
    );

    // 3. ツールバーの拡張ボタンを押す(activeTab の権限はここで初めて付く)→ ポップアップが開く
    const tabs = (await send('Target.getTargets', { filter: [{ type: 'tab' }] })).targetInfos;
    const tab = tabs.find((target) => target.url === address);
    assert.ok(tab, 'テスト用フォームのタブが見つかりません');
    try {
      await send('Extensions.triggerAction', { id, targetId: tab.targetId });
    } catch (error) {
      out.unsupported = 'この Chrome は拡張ボタンを押す操作に対応していません: ' + error.message;
      return out;
    }
    let popup;
    for (let i = 0; i < 20 && !popup; i++) {
      await sleep(250);
      popup = (await send('Target.getTargets')).targetInfos.find((target) => target.url.includes(`${id}/popup.html`));
    }
    assert.ok(popup, 'ポップアップが開きませんでした');
    const popupSession = (await send('Target.attachToTarget', { targetId: popup.targetId, flatten: true })).sessionId;

    // 4. ポップアップの「このページに入力する」を1回だけ押す
    out.popup = await evaluate(
      popupSession,
      `(async () => {
        document.getElementById('fill').click();
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const status = document.getElementById('status');
        return { status: status.textContent, hidden: status.hidden, isError: status.classList.contains('error') };
      })()`
    );

    // 5. フォーム側で、各欄が期待どおりかを確かめる
    out.check = await evaluate(form.sessionId, `(() => { const r = window.runCheck(); return { pass: r.pass, fail: r.fail, failures: r.failures, submitCount: window.submitCount }; })()`);
    return out;
  } finally {
    chrome.kill();
    server.close();
    await sleep(300);
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

const chromePath = findChrome();
let running = null;
const getResult = () => (running = running || runExtension(chromePath));
const options = { skip: chromePath ? false : 'Chrome が見つからないため実行しません(CHROME_PATH で場所を指定できます)', timeout: 90000 };
// 対応していない Chrome では、失敗ではなく「飛ばした」と記録する。
const unsupported = (t, r) => (r.unsupported ? (t.skip(r.unsupported), true) : false);

test('拡張として読み込み: 設定画面でサンプルを保存できる', options, async (t) => {
  const r = await getResult();
  if (unsupported(t, r)) return;
  assert.equal(r.options.untranslated, 0, '文言が入っていない要素があります');
  assert.equal(r.options.statusIsError, false);
  const sample = fs.readFileSync(path.join(root, 'shared', 'sample-profile.js'), 'utf8');
  for (const [key, value] of Object.entries(r.options.stored)) {
    assert.ok(sample.includes(`'${value}'`), `保存された ${key} がサンプルと違います: ${value}`);
  }
  assert.ok(Object.keys(r.options.stored).length >= 11, '保存された項目が足りません');
});

test('拡張として読み込み: ボタンを押す前はページに何もしない', options, async (t) => {
  const r = await getResult();
  if (unsupported(t, r)) return;
  assert.equal(r.before.injected, false, 'ボタンを押す前からスクリプトが入っています');
  assert.equal(r.before.changed, 0);
});

test('拡張として読み込み: ボタン1回で全欄が期待どおり、送信は 0 回', options, async (t) => {
  const r = await getResult();
  if (unsupported(t, r)) return;
  assert.equal(r.popup.hidden, false, 'ポップアップに結果が表示されていません');
  assert.equal(r.popup.isError, false, r.popup.status);
  assert.deepEqual(r.check.failures, []);
  assert.equal(r.check.fail, 0);
  assert.ok(r.check.pass >= 100, `確認した欄が少なすぎます: ${r.check.pass}`);
  assert.equal(r.check.submitCount, 0);
});
