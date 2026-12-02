// i18n.js — HTML の中の data-i18n="キー" を、ブラウザの言語に合った文言に置き換える。
// 文言そのものは _locales/en と _locales/ja の messages.json に書いてある。
(function () {
  'use strict';
  const JFF = (globalThis.JFF = globalThis.JFF || {});

  JFF.msg = (key, substitutions) => chrome.i18n.getMessage(key, substitutions) || key;

  JFF.localizePage = function () {
    for (const el of document.querySelectorAll('[data-i18n]')) {
      el.textContent = JFF.msg(el.dataset.i18n);
    }
    document.documentElement.lang = chrome.i18n.getUILanguage();
  };
})();
