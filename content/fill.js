// fill.js — detect.js の分類結果をもとに、登録データから「入れる文字」を作って入力する。
// フォームの送信(submit)や、ボタンのクリックは一切行わない。値を入れるだけ。
(function () {
  'use strict';
  const JFF = (globalThis.JFF = globalThis.JFF || {});

  // ---------------------------------------------------------------- 分割欄の割り当て

  // 同じ種類の欄が連続していたら「分割入力欄」とみなす(姓・名 / 郵便番号 3桁・4桁 / 電話 3分割)。
  const RUN_LIMIT = { name: 2, kana: 2, postal: 2, phone: 3 };

  function assignRunParts(run) {
    if (run.length === 0) return;
    const kind = run[0].cls.kind;
    const firstMax = run[0].el.maxLength > 0 ? run[0].el.maxLength : Infinity;
    let parts;
    if (kind === 'name' || kind === 'kana') {
      parts = run.length === 2 ? ['last', 'first'] : ['full'];
    } else if (kind === 'postal') {
      // 1つ目に7文字以上入るなら、分割ではなく「郵便番号欄が2つある」と考える。
      parts = run.length === 2 && firstMax < 7 ? [0, 1] : run.map(() => 'full');
    } else {
      // 電話: 3連続なら分割。2連続は「自宅と携帯」のような別々の欄であることが多い。
      parts = run.length === 3 && firstMax < 10 ? [0, 1, 2] : run.map(() => 'full');
    }
    run.forEach((f, i) => (f.cls.part = parts[i]));
  }

  function resolveRuns(fields) {
    let run = [];
    const flush = () => {
      assignRunParts(run);
      run = [];
    };
    for (const f of fields) {
      const open = f.cls && RUN_LIMIT[f.cls.kind] && f.cls.part == null;
      if (!open) {
        flush();
        continue;
      }
      const head = run[0];
      const continues =
        head &&
        head.cls.kind === f.cls.kind &&
        run.length < RUN_LIMIT[f.cls.kind] &&
        head.el.form === f.el.form &&
        (!f.labelEl || f.labelEl === head.labelEl); // 別の見出しを持つ欄は別グループ
      if (!continues) flush();
      run.push(f);
    }
    flush();
  }

  // ---------------------------------------------------------------- 住所の割り振り

  const ADDRESS_ORDER = ['pref', 'city', 'street', 'building'];

  // 「住所」「住所1 / 住所2」のように中身が明示されていない欄へ、
  // 他の欄(都道府県の選択欄など)でまだ使われていない部分を前から順に配る。
  function resolveAddress(fields) {
    const byForm = new Map();
    for (const f of fields) {
      if (!f.cls || f.cls.kind !== 'addr') continue;
      const key = f.el.form || document;
      if (!byForm.has(key)) byForm.set(key, []);
      byForm.get(key).push(f);
    }
    for (const list of byForm.values()) {
      const covered = new Set(list.flatMap((f) => f.cls.comps || []));
      const generic = list.filter((f) => !f.cls.comps);
      if (generic.length === 0) continue;
      let rest = ADDRESS_ORDER.filter((c) => !covered.has(c));
      const slots = generic.map(() => []);
      let n = slots.length;
      // 欄が2つ以上あれば、最後の欄は建物名用とみなす(住所2 = 建物名、がよくある形)。
      if (n >= 2 && rest.includes('building')) {
        slots[n - 1] = ['building'];
        rest = rest.filter((c) => c !== 'building');
        n -= 1;
      }
      // 残りを前から1つずつ。欄が足りないときは最初の欄にまとめて入れる。
      while (rest.length > n) slots[0].push(rest.shift());
      for (let i = 0; i < n && rest.length; i++) slots[i].push(rest.shift());
      generic.forEach((f, i) => (f.cls.comps = slots[i]));
    }
  }

  // ---------------------------------------------------------------- 書式の読み取り

  // ラベルや placeholder から「全角で」「半角で」の指定を読む。
  function widthHint(f) {
    for (const raw of [f.ownRaw, f.groupRaw]) {
      const full = /全角/.test(raw);
      const half = /半角/.test(raw);
      if (full !== half) return full ? 'full' : 'half';
    }
    return /[０-９]/.test(f.placeholder) ? 'full' : null; // 例が全角数字なら全角
  }

  // ふりがなを ひらがな / カタカナ / 半角カナ のどれで入れるか。
  function kanaScript(f) {
    const own = f.ownRaw;
    const all = own + ' | ' + f.groupRaw;
    if (/[ｦ-ﾟ]/.test(all) || /半角\s*(カナ|カタカナ)/.test(all)) return 'hankaku';
    if (/ひらがな|平仮名/.test(all)) return 'hira';
    if (/カタカナ|片仮名|全角\s*カナ/.test(all)) return 'kata';
    // 入力例(placeholder)がいちばん直接的な手がかり。
    if (/[ァ-ヶ]/.test(f.placeholder)) return 'kata';
    if (/[ぁ-ゖ]/.test(f.placeholder)) return 'hira';
    for (const raw of [own, f.groupRaw]) {
      if (/フリガナ|カナ|ヨミ|セイ|メイ/.test(raw)) return 'kata';
      if (/ふりがな|かな|よみ|せい|めい/.test(raw)) return 'hira';
    }
    const attr = ((f.el.getAttribute('name') || '') + ' ' + f.el.id).toLowerCase();
    if (/hira/.test(attr)) return 'hira';
    return 'kata'; // 手がかりが無ければ、日本のフォームで多いカタカナにする
  }

  // 姓と名を1つの欄に入れるときの区切り(スペースあり/なし、全角/半角)。
  function nameSeparator(f) {
    const raw = f.ownRaw + ' | ' + f.groupRaw;
    if (/スペース(なし|無し|不要|を入れず|は入れない|を空けず)|詰めて|続けて/.test(raw)) return '';
    if (/\S\u3000\S/.test(f.placeholder) || /全角スペース/.test(raw)) return '\u3000';
    if (/\S \S/.test(f.placeholder) || /半角スペース/.test(raw)) return ' ';
    return widthHint(f) === 'full' ? '\u3000' : ' ';
  }

  // 郵便番号・電話番号をハイフン付きで入れるか、数字だけで入れるか。
  function pickHyphen(f, withHyphen) {
    const el = f.el;
    const plain = withHyphen.replace(/-/g, '');
    const raw = f.ownRaw + ' | ' + f.groupRaw;
    if (el.type === 'number') return plain;
    if (/ハイフン\s*[(（]?\s*[-－‐ー]?\s*[)）]?\s*(なし|無し|不要|抜き|を除|は除|を入れず|は入れず|は入力しない)|数字のみ/.test(raw)) return plain;
    if (/ハイフン\s*[(（]?\s*[-－‐ー]?\s*[)）]?\s*(あり|有り|付き|つき|を入れ|必須|込み)/.test(raw)) return withHyphen;
    // pattern 属性(入力チェック用の正規表現)があれば、通る方を選ぶ。
    const pattern = el.getAttribute('pattern');
    if (pattern) {
      try {
        const re = new RegExp('^(?:' + pattern + ')$');
        if (re.test(withHyphen) !== re.test(plain)) return re.test(withHyphen) ? withHyphen : plain;
      } catch (e) {
        /* 正規表現として読めない pattern は無視する */
      }
    }
    if (el.maxLength > 0 && el.maxLength < withHyphen.length) return plain;
    const example = JFF.normalizeDigits(f.placeholder);
    if (/\d{3,}/.test(example)) return example.includes('-') ? withHyphen : plain;
    return withHyphen;
  }

  // ---------------------------------------------------------------- 入れる値を作る

  function valueFor(f, p) {
    const c = f.cls;
    const width = widthHint(f);
    const widen = (s) => (width === 'full' ? JFF.toFullWidth(s) : s);

    if (c.kind === 'email') return p.email || '';

    if (c.kind === 'name' || c.kind === 'kana') {
      let last = c.kind === 'name' ? p.lastName : p.lastKana;
      let first = c.kind === 'name' ? p.firstName : p.firstKana;
      if (c.kind === 'kana') {
        const script = kanaScript(f);
        const conv = script === 'hira' ? JFF.toHiragana : script === 'hankaku' ? JFF.toHalfKana : JFF.toKatakana;
        last = conv(last || '');
        first = conv(first || '');
        if (script === 'hankaku') return c.part === 'last' ? last : c.part === 'first' ? first : [last, first].filter(Boolean).join(' ');
      }
      if (c.part === 'last') return last || '';
      if (c.part === 'first') return first || '';
      return [last, first].filter(Boolean).join(nameSeparator(f));
    }

    if (c.kind === 'postal') {
      if (!/^\d{7}$/.test(p.postal || '')) return '';
      if (c.part === 0) return widen(p.postal.slice(0, 3));
      if (c.part === 1) return widen(p.postal.slice(3));
      return widen(pickHyphen(f, p.postal.slice(0, 3) + '-' + p.postal.slice(3)));
    }

    if (c.kind === 'phone') {
      const parts = (p.phone || '').split('-');
      if (parts.length !== 3) return '';
      if (typeof c.part === 'number') return widen(parts[c.part]);
      return widen(pickHyphen(f, p.phone));
    }

    if (c.kind === 'addr') {
      const comps = c.comps || [];
      const data = { pref: p.prefecture, city: p.city, street: p.street, building: p.building };
      let out = '';
      for (const comp of comps) {
        const v = data[comp];
        if (!v) continue;
        out += (comp === 'building' && out ? ' ' : '') + v; // 建物名の前だけ空白を入れる
      }
      return widen(out);
    }
    return '';
  }

  // ---------------------------------------------------------------- 入力する

  // 値を入れたあと input / change イベントを出す。
  // React などで作られたフォームは、イベントが無いと「入力された」と気づかないため。
  function setValue(el, value) {
    const proto =
      el.tagName === 'SELECT' ? HTMLSelectElement.prototype : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.value === value;
  }

  // 都道府県の <select> から、登録した都道府県に合う選択肢を探す(「東京」表記にも対応)。
  function findOptionValue(select, pref) {
    const short = pref.replace(/[都府県]$/, '');
    for (const o of select.options) {
      const text = JFF.norm(o.text);
      if (text === pref || text === short || o.value === pref) return o.value;
    }
    return null;
  }

  // 入力した欄を数秒だけ緑の枠で示す(送信前に目で確認しやすくするため)。
  function highlight(el) {
    const before = el.style.outline;
    el.style.outline = '2px solid #2e9d5b';
    setTimeout(() => (el.style.outline = before), 4000);
  }

  // 報告に並べる順番(氏名 → ふりがな → 郵便番号 → 住所 → 電話番号 → メール)。
  const KIND_ORDER = ['name', 'kana', 'postal', 'addr', 'phone', 'email'];

  // ポップアップから呼ばれる入口。profile = 設定画面で登録したデータ。
  function fill(profile) {
    const fields = JFF.collectFields(document);
    resolveRuns(fields);
    resolveAddress(fields);

    const report = { filled: 0, kept: 0, unknown: 0, total: fields.length, kinds: [] };
    const filledKinds = new Set();
    for (const f of fields) {
      const el = f.el;
      let value = f.cls ? valueFor(f, profile || {}) : '';
      if (value && el.tagName === 'SELECT') value = findOptionValue(el, value);
      // 推測できない / 登録が無い / 欄に収まらない → 何もしない
      if (!value || (el.maxLength > 0 && value.length > el.maxLength)) {
        report.unknown++;
        continue;
      }
      // すでに何か入っている欄は上書きしない。
      // (<select> は先頭の「選択してください」のままなら未入力とみなす)
      const untouched = el.tagName === 'SELECT' ? el.selectedIndex <= 0 : el.value === '';
      if (!untouched) {
        report.kept++;
        continue;
      }
      if (setValue(el, value)) {
        report.filled++;
        filledKinds.add(f.cls.kind);
        highlight(el);
      } else {
        report.unknown++;
      }
    }
    // どの種類の情報をページに入れたかを報告する。
    // 目で見つけにくい欄に入った場合でも、利用者が「何を渡したか」を把握できるようにするため。
    report.kinds = KIND_ORDER.filter((kind) => filledKinds.has(kind));
    return report;
  }

  JFF.fill = fill;
})();
