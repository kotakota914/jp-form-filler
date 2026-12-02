// popup.js — ツールバーのアイコンを押すと出る小さな画面の動き。
// 「入力する」ボタンが押されたときだけ、いま開いているタブに入力スクリプトを送り込む。
(function () {
  'use strict';
  const JFF = globalThis.JFF;

  // ページに送り込むファイル(この順番で読み込む)。
  const CONTENT_FILES = ['shared/convert.js', 'content/detect.js', 'content/fill.js'];

  // 入力した情報の種類(fill.js が返す名前)と、表示用の文言のキーの対応。
  const KIND_LABELS = {
    name: 'kindName',
    kana: 'kindKana',
    postal: 'kindPostal',
    addr: 'kindAddress',
    phone: 'kindPhone',
    email: 'kindEmail',
  };

  function showStatus(text, isError) {
    const status = document.getElementById('status');
    status.textContent = text;
    status.classList.toggle('error', !!isError);
    status.hidden = false;
  }

  async function onFill() {
    const button = document.getElementById('fill');
    button.disabled = true;
    try {
      // 1. 登録情報を端末内の保存領域から読む。
      const { profile } = await chrome.storage.local.get('profile');
      if (!profile || !Object.values(profile).some(Boolean)) {
        showStatus(JFF.msg('popupNoProfile'), true);
        return;
      }
      // 2. いま見ているタブを調べる。
      //    activeTab 権限は「ユーザーが拡張のボタンを押したタブ」だけに一時的に効く。
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      let report;
      try {
        // 3. スクリプトを送り込み、登録情報を渡して入力させる。
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: CONTENT_FILES });
        const [injection] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: (p) => globalThis.JFF.fill(p),
          args: [profile],
        });
        report = injection.result;
      } catch (e) {
        showStatus(JFF.msg('popupCannotRun'), true);
        return;
      }
      // 4. 結果(何欄に入力したか)を表示する。
      if (!report || report.filled + report.kept === 0) {
        showStatus(JFF.msg('popupNothing'), true);
      } else {
        let text = JFF.msg('popupResult', [String(report.filled), String(report.unknown), String(report.kept)]);
        // 入力した情報の種類も表示する(例: 氏名、郵便番号、住所)。
        const kinds = (report.kinds || []).map((kind) => JFF.msg(KIND_LABELS[kind])).join(JFF.msg('listSeparator'));
        if (kinds) text += '\n' + JFF.msg('popupKinds', [kinds]);
        showStatus(text);
      }
    } finally {
      button.disabled = false;
    }
  }

  function init() {
    JFF.localizePage();
    document.getElementById('fill').addEventListener('click', onFill);
    document.getElementById('edit').addEventListener('click', () => chrome.runtime.openOptionsPage());
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
