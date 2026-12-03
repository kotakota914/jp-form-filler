// detect.js — ページ内の入力欄を集め、「これは何の欄か」を推測する。
// 手がかりは name / id / autocomplete 属性と、ラベル・placeholder・表の見出しなどの文字。
// 推測に自信が持てない欄は null(=触らない)にするのが基本方針。
(function () {
  'use strict';
  const JFF = (globalThis.JFF = globalThis.JFF || {});

  // 入力してよい <input> の種類。password や date、checkbox などは対象外。
  const INPUT_TYPES = new Set(['text', 'tel', 'email', 'number']);
  const CONTROLS = 'input, select, textarea';

  const PREFECTURES = JFF.PREFECTURES; // 47都道府県の一覧(shared/convert.js)

  // ---------------------------------------------------------------- 文字の取り出し

  // 比較しやすいようにそろえる(NFKC: 全角英数→半角、半角カナ→全角カナ。さらに小文字化)。
  function norm(s) {
    return String(s || '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  }

  // 要素の中の文字を取り出す。<select> の選択肢や入力欄の中身は「ラベル」ではないので除く。
  function textOf(node) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.trim();
    let out = '';
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode;
      if (t.parentElement && t.parentElement.closest('select, textarea, script, style, button')) continue;
      out += t.nodeValue + ' ';
    }
    return out.replace(/\s+/g, ' ').trim().slice(0, 80);
  }

  // 画面に出ない hidden の欄は「入力欄」に数えない(〒 と郵便番号欄の間に挟まっていることがある)。
  const SHOWN_CONTROLS = 'input:not([type="hidden" i]), select, textarea';

  function hasControl(node) {
    return node.nodeType === Node.ELEMENT_NODE && (node.matches(SHOWN_CONTROLS) || !!node.querySelector(SHOWN_CONTROLS));
  }

  // 段落や見出しのように、それだけで1行を作る要素。欄の説明の「区切り」として扱う。
  const BLOCKS = 'p, div, ul, ol, dl, table, section, h1, h2, h3, h4, h5, h6';

  // 「姓 [    ] 名 [    ]」のように、入力欄のすぐ前に書かれた短い文字を拾う。
  function precedingText(el) {
    let node = el;
    for (let level = 0; level < 2; level++) {
      let text = '';
      let skippedBreak = false;
      for (let prev = node.previousSibling; prev; prev = prev.previousSibling) {
        if (hasControl(prev)) break; // 手前の別の入力欄より前は、その欄の説明なので見ない
        const isElement = prev.nodeType === Node.ELEMENT_NODE;
        if (isElement && prev.matches('br, hr')) {
          // 「市区町村<br>[   ]」のように、ラベルが1行上にある形だけは改行を1つまたいで探す。
          if (text.trim() || skippedBreak || prev.matches('hr')) break;
          skippedBreak = true;
          continue;
        }
        const piece = textOf(prev);
        if (isElement && prev.matches(BLOCKS)) {
          // すでに欄のすぐ前の文字を拾っていれば、その先の段落は前の欄の注意書きなので見ない。
          if (text.trim()) break;
          if (!piece) continue; // 空の箱(エラー表示用の <div> など)は読み飛ばす
          // 長い文章の箱はラベルではなく本文なので使わない。
          if ((prev.textContent || '').trim().length <= 60) text = piece;
          break;
        }
        text = piece + ' ' + text;
      }
      text = text.trim();
      if (text) return text.slice(-30);
      // <span><input></span> のように包まれているだけなら、1段だけ外側でも探す
      const parent = node.parentElement;
      if (!parent || parent.querySelectorAll(CONTROLS).length !== 1 || parent.matches('td, th, dd, li, form, fieldset')) break;
      node = parent;
    }
    return '';
  }

  // その欄「専用」の手がかり(ラベル、placeholder、直前の文字)。
  function ownHints(el) {
    const parts = [];
    let labelEl = null;
    if (el.labels && el.labels.length) {
      labelEl = el.labels[0];
      for (const l of el.labels) parts.push(textOf(l));
    }
    const aria = el.getAttribute('aria-label');
    if (aria) parts.push(aria);
    const labelledby = el.getAttribute('aria-labelledby');
    if (labelledby) {
      for (const id of labelledby.split(/\s+/)) parts.push(textOf(document.getElementById(id)));
    }
    const placeholder = el.getAttribute('placeholder') || '';
    if (el.title) parts.push(el.title);
    const before = precedingText(el);
    if (before) parts.push(before);
    return { labelEl, placeholder, labelText: parts.filter(Boolean).join(' | ') };
  }

  // 複数の欄で共有される見出し(表の <th>、<dt>、<legend> など)。
  function groupHints(el) {
    const td = el.closest('td');
    if (td && td.parentElement) {
      const row = td.parentElement;
      const th = row.querySelector('th') || (row.cells[0] !== td && !hasControl(row.cells[0]) ? row.cells[0] : null);
      if (th) return { el: th, text: textOf(th) };
    }
    const dd = el.closest('dd');
    if (dd) {
      let dt = dd.previousElementSibling;
      while (dt && dt.tagName !== 'DT') dt = dt.previousElementSibling;
      if (dt) return { el: dt, text: textOf(dt) };
    }
    // <div class="form-group"><label>電話番号</label><div>[ ]-[ ]-[ ]</div></div> のような形。
    // 「見出しが1つだけ・入力欄が4つ以下」の小さなまとまりに限って、その見出しを使う。
    let anc = el.parentElement;
    for (let level = 0; level < 3 && anc && !anc.matches('form, body'); level++, anc = anc.parentElement) {
      const heads = [...anc.querySelectorAll('label, legend, dt, th, h2, h3, h4, h5, h6, [class*="label" i], [class*="title" i]')].filter(
        (h) => !hasControl(h) && !h.contains(el) && textOf(h)
      );
      if (heads.length === 0) continue;
      const before = h => !!(h.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      if (heads.length === 1 && before(heads[0]) && anc.querySelectorAll(CONTROLS).length <= 4) {
        return { el: heads[0], text: textOf(heads[0]) };
      }
      break;
    }
    const legend = el.closest('fieldset')?.querySelector('legend');
    if (legend) return { el: legend, text: textOf(legend) };
    return { el: null, text: '' };
  }

  // name="lastName" や id="user_last-name" を単語に分ける → ["last", "name"]。
  function attrTokens(el) {
    const raw = [el.getAttribute('name') || '', el.id || ''].join(' ');
    const tokens = raw
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .map((t) => t.replace(/\d+$/, '')) // tel1, zip2 の数字は外す
      .filter(Boolean);
    // name="郵便番号" のように日本語で書かれた属性は、ラベルと同じように読める手がかりになる。
    const jp = /[\u3040-\u30ff\u4e00-\u9fff]/.test(raw) ? raw : '';
    return { tokens: new Set(tokens), attr: raw.toLowerCase(), jp };
  }

  // 画面に見えていて、編集できる欄だけを対象にする(隠し欄・読み取り専用は触らない)。
  function isFillable(el) {
    if (el.disabled || el.readOnly) return false;
    if (el.tagName === 'INPUT' && !INPUT_TYPES.has((el.getAttribute('type') || 'text').toLowerCase())) return false;
    // ブラウザ自身に「見えているか」を尋ねる(親要素の display:none / visibility:hidden / opacity:0 も見てくれる)。
    // オプション名は Chrome の版で違うので、新旧どちらの名前も渡している。
    if (
      typeof el.checkVisibility === 'function' &&
      !el.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true })
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (el.getClientRects().length === 0 || rect.width < 2 || rect.height < 2) return false;
    if (rect.right + window.scrollX < 0 || rect.bottom + window.scrollY < 0) return false; // 画面外に隠された欄
    if (getComputedStyle(el).visibility === 'hidden') return false;
    // 親要素をたどり、「ほぼ透明」や「高さ0の箱に押し込めて切り取る」形で隠された欄も除く。
    // 見えない欄に個人情報を入れさせて抜き取る、という悪用を防ぐための確認。
    for (let node = el; node && node.nodeType === Node.ELEMENT_NODE; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (Number(style.opacity) < 0.1) return false;
      if (node !== el && style.overflow !== 'visible') {
        const box = node.getBoundingClientRect();
        if (box.width < 2 || box.height < 2) return false;
      }
    }
    return true;
  }

  // ---------------------------------------------------------------- 種類の推測

  // 個人のプロフィールでは埋められない欄。1つでも当てはまれば触らない。
  const EXCLUDE =
    /会社|御社|貴社|社名|企業名|事業者|事業所|法人|団体|組織|勤務先|所属|部署|役職|学校|高校|中学|大学|在籍|在学|出身|卒業|学部|店舗|屋号|fax|ファックス|ファクス|カード|card|パスワード|password|passwd|暗証|生年月日|誕生|年齢|性別|クーポン|coupon|キャンペーン|紹介|検索|search|captcha|認証|確認コード|ログイン|login|ユーザー?id|ユーザー?名|アカウント|ニックネーム|nickname|ハンドル|company|corp|organi[sz]ation|office|school|birth|gender|ペット|お子様|子供|子ども|保護者|配偶者|家族|緊急|代理|件名|subject|題名|タイトル|内容|message|comment|備考|要望|質問|url|ホームページ|website|銀行|口座|支店|bank/;

  const JP = '぀-ヿ一-鿿々'; // ひらがな・カタカナ・漢字
  const KANA_TEXT = new RegExp(
    `フリガナ|ふりがな|カナ|かな|よみがな|ヨミガナ|よみ|読み|ひらがな|カタカナ|(^|[^${JP}])(セイ|メイ|せい|めい)(?![${JP}])`
  );
  const KANA_ATTR = /kana|furi|yomi|ruby|phonetic|hiragana|katakana/;
  const ADDRESSISH = /住所|所在地|address|addr|市区|番地|建物|都道府県/;

  function isKanaField(text, attr) {
    return KANA_TEXT.test(text) || KANA_ATTR.test(attr || '');
  }

  // 姓の欄か、名の欄か、両方(フルネーム)か。
  function namePart(text, tokens, attr) {
    // 「氏名」「お名前」などに含まれる「名」を姓名の「名」と誤解しないよう、先に取り除く。
    const t = text.replace(/氏名|姓名|お?名前|フリガナ|ふりがな|よみがな|ヨミガナ|ひらがな|カタカナ|full ?name/g, '|');
    const lastT = new RegExp(`苗字|名字|(^|[^${JP}])(姓|氏|セイ|せい)(?![${JP}])|last ?name|family ?name|surname`).test(t);
    const firstT = new RegExp(`(^|[^${JP}])(名|メイ|めい)(?![${JP}])|first ?name|given ?name`).test(t);
    if (lastT || firstT) return lastT && firstT ? 'full' : lastT ? 'last' : 'first';

    const has = (...names) => names.some((n) => tokens.has(n));
    const lastA = has('last', 'family', 'sei', 'surname', 'lastname', 'familyname', 'lname', 'myoji') || /last_?name|family_?name|sur_?name/.test(attr);
    const firstA = has('first', 'given', 'mei', 'firstname', 'givenname', 'fname') || /first_?name|given_?name/.test(attr);
    if (lastA || firstA) return lastA && firstA ? 'full' : lastA ? 'last' : 'first';
    return null;
  }

  // autocomplete 属性は HTML の標準で意味が決まっているので、いちばん信頼できる。
  const AUTOCOMPLETE = {
    name: { kind: 'name', part: 'full' },
    'family-name': { kind: 'name', part: 'last' },
    'given-name': { kind: 'name', part: 'first' },
    email: { kind: 'email' },
    'postal-code': { kind: 'postal', part: null },
    'address-level1': { kind: 'addr', comps: ['pref'] },
    'address-level2': { kind: 'addr', comps: ['city'] },
    'address-line1': { kind: 'addr', comps: ['street'] },
    'address-line2': { kind: 'addr', comps: ['building'] },
    'street-address': { kind: 'addr', comps: ['street', 'building'] },
    tel: { kind: 'phone', part: null },
    'tel-national': { kind: 'phone', part: null },
    'tel-area-code': { kind: 'phone', part: 0 },
    'tel-local-prefix': { kind: 'phone', part: 1 },
    'tel-local-suffix': { kind: 'phone', part: 2 },
  };

  function isPrefectureSelect(el) {
    if (el.tagName !== 'SELECT') return false;
    const texts = [...el.options].map((o) => o.text.trim());
    return PREFECTURES.filter((p) => texts.some((t) => t === p || t === p.replace(/[都府県]$/, ''))).length >= 40;
  }

  // メール・郵便番号・電話・住所を見分ける(氏名以外)。
  function detectOther(text, tokens, attr, el) {
    const has = (...names) => names.some((n) => tokens.has(n));

    if ((el && el.type === 'email') || /e-?mail|メール|メアド/.test(text) || /mail/.test(attr)) return { kind: 'email' };

    if (/郵便|〒|\bzip\b|postal|post ?code/.test(text) || /zip|postal|post_?code|yuu?bin/.test(attr)) {
      let part = null;
      if (/(上|前|最初の?)\s*3\s*(桁|けた)/.test(text)) part = 0;
      else if (/(下|後|最後の?)\s*4\s*(桁|けた)/.test(text)) part = 1;
      return { kind: 'postal', part };
    }

    if (
      (el && el.type === 'tel') ||
      /電話|携帯|\btel\b|phone|モバイル/.test(text) ||
      has('tel', 'phone', 'telephone', 'mobile', 'cell', 'cellphone', 'keitai', 'denwa') ||
      /phone|denwa|keitai/.test(attr)
    ) {
      let part = null;
      if (/市外局番/.test(text)) part = 0;
      else if (/市内局番/.test(text)) part = 1;
      else if (/加入者番号/.test(text)) part = 2;
      return { kind: 'phone', part };
    }

    // 住所は「都道府県」「市区町村」「番地」「建物」のどれを書く欄かを集める。
    const comps = [];
    if (/都道府県/.test(text) || has('pref', 'prefecture', 'state', 'region', 'province', 'todofuken') || (el && isPrefectureSelect(el))) comps.push('pref');
    if (/市区町村|市町村|市区郡|区市町村/.test(text) || has('city', 'locality', 'municipality', 'shiku', 'shikuchoson', 'shikuchouson', 'shichoson')) comps.push('city');
    if (/番地|町名|丁目|町域/.test(text) || has('street', 'banchi', 'town', 'chome')) comps.push('street');
    if (/建物|マンション|アパート|ビル名|部屋|号室/.test(text) || has('building', 'bldg', 'tatemono', 'apartment', 'apt', 'room', 'mansion')) comps.push('building');
    if (comps.length) return { kind: 'addr', comps };
    // どの部分かは書かれていない「住所」欄。中身は fill.js で他の欄との兼ね合いを見て決める。
    if (/住所|所在地|address/.test(text) || /addr|juu?sho|jyusho/.test(attr)) return { kind: 'addr', comps: null };
    return null;
  }

  // name 属性だけで氏名と判断してよい単語の組み合わせ(item_name などを誤って埋めないため)。
  const NAME_OK = new Set([
    'name', 'your', 'full', 'customer', 'contact', 'person', 'applicant', 'shipping', 'billing', 'delivery',
    'order', 'member', 'profile', 'kanji', 'data', 'form', 'input', 'field', 'entry', 'txt', 'text',
  ]);

  function detectName(text, tokens, attr) {
    const part = namePart(text, tokens, attr);
    const fullText = /氏名|姓名|名前|ご芳名|フルネーム|full ?name|your ?name|(^|\| ?)name( ?\||$)/.test(text);
    if (part) return { kind: 'name', part: part === 'full' ? null : part };
    if (fullText) return { kind: 'name', part: null };
    const has = (...names) => names.some((n) => tokens.has(n));
    if (has('fullname', 'shimei', 'namae', 'onamae')) return { kind: 'name', part: null };
    if (tokens.has('name') && [...tokens].every((t) => NAME_OK.has(t))) return { kind: 'name', part: null };
    return null;
  }

  // 1つの欄を分類する。own = その欄専用の手がかり、group = 共有の見出し。
  function classify(el, own, groupText) {
    const { tokens, attr, jp } = attrTokens(el);
    const ownText = norm(own.labelText + ' | ' + own.placeholder + ' | ' + jp);
    const group = norm(groupText);
    const all = ownText + ' | ' + group;

    if (EXCLUDE.test(all + ' ' + attr)) return null;

    const ac = (el.getAttribute('autocomplete') || '').toLowerCase().split(/\s+/);
    let byAc = ac.map((token) => AUTOCOMPLETE[token]).find(Boolean) || null;
    // 画面のラベルが「姓」なのに autocomplete が given-name(名)、という食い違ったフォームがある。
    // 人が読むのはラベルなので、はっきり 姓 / 名 と書かれていればラベルの方を信じる。
    if (byAc && byAc.kind === 'name' && byAc.part !== 'full') {
      const seen = namePart(ownText, new Set(), '');
      if ((seen === 'last' || seen === 'first') && seen !== byAc.part) byAc = { kind: 'name', part: seen };
    }

    const otherOwn = detectOther(ownText, tokens, attr, el);
    const kanaOwn = isKanaField(ownText, attr);
    const kanaGroup = isKanaField(group, '') && !otherOwn && (!byAc || byAc.kind === 'name');
    let result;
    if (otherOwn && otherOwn.kind === 'email') {
      result = otherOwn;
    } else if (kanaOwn || kanaGroup) {
      // 「住所フリガナ」のような欄は、登録データが無いので触らない。
      if (ADDRESSISH.test(all) || otherOwn) return null;
      const part = namePart(ownText, tokens, attr);
      result = { kind: 'kana', part: part === 'full' ? null : part };
    } else {
      result =
        (byAc && { ...byAc }) ||
        otherOwn ||
        detectName(ownText, tokens, attr) ||
        detectOther(group, new Set(), '', null) ||
        detectName(group, new Set(), '');
    }
    if (!result) return null;

    // <select> は都道府県だけ、<textarea> は住所だけを対象にする。
    if (el.tagName === 'SELECT' && !(result.kind === 'addr' && result.comps && result.comps.includes('pref'))) return null;
    if (el.tagName === 'TEXTAREA' && result.kind !== 'addr') return null;
    return result;
  }

  // ページ内の入力できる欄をすべて集めて、分類結果を付けて返す(文書に出てくる順)。
  function collectFields(root) {
    const fields = [];
    for (const el of (root || document).querySelectorAll(CONTROLS)) {
      if (!isFillable(el)) continue;
      const own = ownHints(el);
      const group = groupHints(el);
      fields.push({
        el,
        cls: classify(el, own, group.text),
        labelEl: own.labelEl || group.el, // 「同じ見出しを共有しているか」の判定に使う
        placeholder: own.placeholder,
        ownRaw: own.labelText + ' | ' + own.placeholder, // 全角/半角などの指定を読むための生の文字
        groupRaw: group.text,
      });
    }
    return fields;
  }

  Object.assign(JFF, { collectFields, norm });
})();
