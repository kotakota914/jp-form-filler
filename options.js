// options.js — 設定画面(登録情報の入力・保存・削除)の動き。
// 保存先は chrome.storage.local だけ。ネットワークへの送信は一切行わない。
(function () {
  'use strict';
  const JFF = globalThis.JFF;

  // 登録する項目の id 一覧(options.html の input / select の id と同じ)。
  const FIELDS = [
    'lastName', 'firstName', 'lastKana', 'firstKana',
    'postal', 'prefecture', 'city', 'street', 'building',
    'phone', 'email',
  ];
  const $ = (id) => document.getElementById(id);

  function showStatus(text, isError) {
    const status = $('status');
    status.textContent = text;
    status.classList.toggle('error', !!isError);
    status.hidden = false;
  }

  // 保存されているデータを画面の欄に表示する。
  function render(profile) {
    for (const id of FIELDS) $(id).value = (profile && profile[id]) || '';
    // 郵便番号は 7桁で保存しているので、見やすいようにハイフンを入れて表示する。
    if (/^\d{7}$/.test($('postal').value)) $('postal').value = $('postal').value.replace(/^(\d{3})/, '$1-');
  }

  // 画面の入力を読み取り、形式をそろえる。問題があれば { error: メッセージのキー } を返す。
  function readForm() {
    const p = {};
    for (const id of FIELDS) p[id] = $(id).value.trim();

    for (const id of ['lastKana', 'firstKana']) {
      if (!JFF.isKana(p[id])) return { error: 'optErrKana', field: id };
      p[id] = JFF.toHiragana(p[id]); // ひらがなで統一して保存し、使うときに変換する
    }
    if (p.postal) {
      p.postal = JFF.normalizePostal(p.postal);
      if (!p.postal) return { error: 'optErrPostal', field: 'postal' };
    }
    if (p.phone) {
      p.phone = JFF.normalizePhone(p.phone);
      if (!p.phone) return { error: 'optErrPhone', field: 'phone' };
    }
    if (p.email) {
      p.email = JFF.toHalfWidth(p.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) return { error: 'optErrEmail', field: 'email' };
    }
    return { profile: p };
  }

  async function onSave(event) {
    event.preventDefault(); // フォーム本来の「送信」は止める(ページを移動させない)
    const result = readForm();
    if (result.error) {
      showStatus(JFF.msg(result.error), true);
      $(result.field).focus();
      return;
    }
    await chrome.storage.local.set({ profile: result.profile });
    render(result.profile);
    showStatus(JFF.msg('optSaved'));
  }

  async function onClear() {
    if (!confirm(JFF.msg('optConfirmClear'))) return;
    await chrome.storage.local.remove('profile');
    render(null);
    showStatus(JFF.msg('optCleared'));
  }

  async function init() {
    JFF.localizePage();
    document.title = JFF.msg('optTitle');

    // 都道府県の選択肢を作る(47都道府県の一覧は shared/convert.js にある)。
    const select = $('prefecture');
    select.add(new Option(JFF.msg('optPrefectureNone'), ''));
    for (const name of JFF.PREFECTURES) select.add(new Option(name, name));

    $('profile').addEventListener('submit', onSave);
    $('clear').addEventListener('click', onClear);
    $('sample').addEventListener('click', () => {
      render(JFF.SAMPLE_PROFILE);
      showStatus(JFF.msg('optSampleLoaded'));
    });

    const { profile } = await chrome.storage.local.get('profile');
    render(profile);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
