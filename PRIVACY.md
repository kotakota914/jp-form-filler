# Privacy Policy — JP Form Filler

Last updated: 2026-12-02

[日本語は下にあります](#プライバシーポリシー日本語)

JP Form Filler ("the extension") is an open-source browser extension. This policy describes what the extension does with your data.

## Summary

The extension does not transmit, sell, or share your data. The developer receives no data from the extension. It has no servers, no analytics, and no ads.

## What the extension stores

The information you type into the settings page:

- name and its reading (furigana)
- postal code and address
- phone number
- email address

It is stored in `chrome.storage.local`, which is storage provided by your browser on your device. It is not synced to other devices and not sent anywhere by the extension. The stored data is not encrypted, so anyone who can use your browser profile can read it.

## What the extension reads

When you click **Fill this page**, the extension looks at the form fields in the current tab: their labels, placeholders, and attributes such as `name` and `autocomplete`. It uses them only to decide which field is which. Nothing read from the page is stored or sent anywhere.

The extension cannot read any page unless you click its icon on that page.

## What happens when you fill a form

Your saved information is written into the matching fields on the page you are looking at. From that moment the website and its scripts can read those values, even before you submit the form. This is true of any autofill tool. Use the button only on sites you intend to give that information to.

The extension never submits a form and never clicks a button on the page.

## What the extension does not do

- It makes no network requests of its own.
- It has no analytics, tracking, or advertising.
- It does not load or run code from the internet.
- It does not request access to any website in advance.

## Deleting your data

Open the settings page and click **Delete saved info**. Removing the extension from Chrome also deletes everything it stored.

## Changes

Any change to this policy will be published in this file in the project repository.

## Contact

Questions and reports: https://github.com/kotakota914/jp-form-filler/issues

---

# プライバシーポリシー(日本語)

最終更新日:2026年12月2日

## 概要

この拡張機能は、あなたのデータを送信・販売・共有しません。開発者がデータを受け取ることもありません。サーバー、アクセス解析、広告はいずれも使っていません。

## 保存する情報

設定画面であなたが入力した次の情報です。

- 氏名とふりがな
- 郵便番号と住所
- 電話番号
- メールアドレス

保存先は、ブラウザが端末内に用意する `chrome.storage.local` です。ほかの端末とは同期されず、拡張機能が外部へ送信することもありません。保存データは暗号化されていないため、あなたのブラウザのプロフィールを操作できる人は読むことができます。

## 読み取る情報

**このページに入力する** を押したとき、開いているタブの入力欄について、ラベル、入力例(placeholder)、`name` や `autocomplete` などの属性を調べます。どの欄が何の欄かを判断するためだけに使い、ページから読み取った内容を保存したり送信したりすることはありません。

アイコンを押していないページを、拡張機能が読み取ることはできません。

## フォームに入力したときに起きること

登録情報は、表示中のページの該当する欄に書き込まれます。その時点から、そのサイトとサイトのスクリプトは値を読み取れます(フォームを送信する前でも同じです)。これは自動入力の道具すべてに共通する性質です。その情報を渡すつもりのあるサイトでだけ使ってください。

拡張機能がフォームを送信したり、ページ上のボタンを押したりすることはありません。

## 行わないこと

- 拡張機能自身が外部と通信することはありません。
- アクセス解析、追跡、広告は使いません。
- インターネット上のコードを読み込んで実行することはありません。
- どの Web サイトにも、事前にアクセス権限を要求しません。

## データの削除方法

設定画面を開き、**登録情報を削除** を押します。拡張機能を Chrome から削除した場合も、保存したデータはすべて消えます。

## ポリシーの変更

変更はこのファイルで公開します。

## 連絡先

https://github.com/kotakota914/jp-form-filler/issues に Issue を作成してください。
