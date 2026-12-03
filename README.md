# JP Form Filler

**English** | [日本語](README.ja.md)

A Chrome extension that fills Japanese-style web forms with your saved name, address, phone number, and email, **only when you click its button**.
It handles the parts that make Japanese forms tedious: split boxes for postal codes and phone numbers, hiragana / katakana / half-width kana readings, and "full-width only" or "no hyphens" rules.

<p>
  <img src="docs/form-filled.png" alt="A test form after one click: every expected field is filled and outlined in green" width="560">
</p>
<p>
  <img src="docs/popup-en.png" alt="Popup showing how many fields were filled and which kinds of data were entered" width="300">
</p>

<sub>All data in the screenshots is fictional sample data.</sub>

**Status:** v0.1.0, an early version. Not published on the Chrome Web Store. Install it from source (see below).

## Why

Japanese forms ask for the same information in many shapes:

- a postal code as one box, or as 3 digits + 4 digits
- a phone number as one box, or as three boxes
- a name reading in hiragana, in katakana, or in half-width katakana (`ﾔﾏﾀﾞ`)
- digits that must be full-width (`１２３`) or half-width (`123`)
- numbers with hyphens, or strictly without

Chrome's built-in autofill covers a lot, and since April 2026 it also fills phonetic name fields ([Chrome blog](https://developer.chrome.com/blog/japanese-phonetic-name-autofill)). This extension does not try to replace it. It focuses on the cases listed below.

## What it does

| Case | This extension |
|---|---|
| Name reading in hiragana or katakana | Picks the script from the label and, in addition, from the placeholder example |
| Half-width kana fields (`ﾔﾏﾀﾞ`) | Reads the "half-width kana" instruction and converts |
| "Full-width only" / "half-width digits" instructions | Reads the label or placeholder and converts the width |
| Hyphens or no hyphens | Decides from the wording, `maxlength`, `pattern`, and the placeholder example |
| Postal code as 3 + 4 boxes, phone as 3 boxes | Splits the value across boxes that share one heading, using `maxlength`, example values such as `090`, and hyphens between the boxes to recognize a split field |
| Old table layouts where only a `<th>` describes the field | Also uses `<th>`, `<dt>`, and the text right before the field |
| Checking the result | Outlines filled fields in green for a few seconds and reports the count |

Chrome's documentation does not say whether the built-in autofill handles each of these cases, so no claim is made about it here. **A side-by-side comparison on real websites has not been done yet.**

## Safety by design

An autofill tool handles personal data, so it is built to do as little as possible.

- **It never submits a form.** It only puts values into fields. It does not click buttons.
- **It runs only when you click.** There are no background scripts and no access to any site in advance.
- **It does not overwrite.** A field that already has a value is left alone.
- **It skips what it cannot identify.** Company name, subject, message, birthday, password, FAX, coupon code, and similar fields are never touched. If a guess is uncertain, the field stays empty.
- **It skips hidden fields.** Fields that are invisible (`display: none`, off-screen, transparent, inside a hidden or clipped parent, read-only) are ignored, so that a page cannot quietly collect data through fields you cannot see. This is covered by tests.
- **It tells you what it entered.** After filling, the popup lists the kinds of data that went into the page (for example: name, postal code, address).
- **Your data stays in the browser.** It is saved in `chrome.storage.local` and is never sent anywhere by the extension.

Two things to keep in mind:

- Once a value is in a field, the website's own scripts can read it, even before you press submit. Use the button only on sites you intend to give that information to.
- No hidden-field check can catch every trick (for example, a field covered by another element). Review the list of entered data in the popup before you submit.

## Install from source

1. Download this repository: click **Code → Download ZIP** and unzip it, or run `git clone https://github.com/kotakota914/jp-form-filler.git`.
2. Open `chrome://extensions` in Chrome.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the repository folder (the one that contains `manifest.json`).

Requires Chrome 102 or later.

## Usage

1. Click the extension icon, then **Edit saved info**.
2. Enter your name, reading, postal code, address, phone number, and email, then **Save**. Write the phone number with hyphens (for example `000-1111-2222`), because the hyphens tell the extension how to split it into three boxes.
3. Open a page with a form, click the extension icon, then **Fill this page**.
4. Check every field, and the list of entered data in the popup, before you submit.

<p>
  <img src="docs/options-en.png" alt="Settings page with fictional sample data" width="480">
</p>

## Try it with the bundled test form

The repository includes a test form with 105 checks: fields that must be filled in a specific format, and fields that must stay empty.

1. In the settings page, click **Load fictional sample**, then **Save**.
2. Serve the repository folder locally:

   ```bash
   python3 -m http.server 8765
   ```

3. Open `http://localhost:8765/tests/test-form.html` in Chrome.
4. Click the extension icon, then **Fill this page**.
5. Click **結果を確認** (Check results) at the top of the page. It should report `105 / 105` and `送信回数: 0` (zero submissions).

## How it works

```mermaid
flowchart LR
  subgraph Options["Settings page"]
    O["options.js"]
  end
  S[("chrome.storage.local")]
  subgraph Popup["Popup"]
    P["popup.js"]
  end
  subgraph Page["Current tab (only after a click)"]
    C["convert.js"] --> D["detect.js"] --> F["fill.js"]
  end

  O -- "save" --> S
  S -- "read" --> P
  P -- "1. inject scripts" --> C
  P -- "2. pass saved info" --> F
  F -- "3. counts and kinds of data" --> P
```

| File | Role |
|---|---|
| `manifest.json` | Declares the extension: name, permissions, popup, and settings page. |
| `popup.html` / `popup.js` | The popup with the **Fill this page** button. Injects the scripts into the current tab and shows the result. |
| `options.html` / `options.js` | The settings page. Validates and saves your information. |
| `shared/convert.js` | Pure text conversion: hiragana ⇔ katakana, half-width kana, full-width ⇔ half-width, postal and phone normalization. |
| `content/detect.js` | Collects visible form fields and guesses what each one is for. |
| `content/fill.js` | Assigns split boxes, picks the format, and writes the values. |
| `shared/i18n.js` | Replaces `data-i18n` attributes with text in the browser's language. |
| `shared/sample-profile.js` | Fictional sample data for testing. |
| `_locales/` | UI text in English and Japanese. |
| `tests/` | Automated tests and the test form. |
| `tools/make_icons.py` | Regenerates the icons. Pure Python, no dependencies. |

## Design decisions

- **`activeTab` instead of content scripts.** A content script would run on every site and need a permanent "read and change all your data on all websites" permission. With `activeTab` and `scripting`, the extension can touch a page only after you click its icon, and only that tab.
- **Guess conservatively.** `detect.js` returns "unknown" unless the label, attributes, or `autocomplete` value clearly point to one kind of data. A long exclusion list (company, subject, password, and so on) wins over every other signal. A wrong value in a form is worse than an empty field.
- **Check visibility through the parents.** A field can look normal on its own while its parent is transparent or clipped to zero height. The check walks up the tree. A test proves it: with the check removed, two hidden trap fields in the test form receive the email address.
- **Phone numbers are saved with hyphens.** Area codes in Japan have different lengths, so `0312345678` cannot be split reliably. The saved hyphens define the three parts.
- **Readings are saved as hiragana** and converted to katakana or half-width kana when filling, so one saved value serves every form.
- **Values are set through the native setter, followed by `input` and `change` events**, so that forms built with frameworks such as React notice the change.
- **No build step, no dependencies.** Plain JavaScript, HTML, and CSS.

## Permissions

| Permission | Why it is needed |
|---|---|
| `activeTab` | Access the current tab, only when you click the extension icon. |
| `scripting` | Inject the bundled scripts that detect and fill the fields in that tab. |
| `storage` | Save your information in the browser. |

The extension requests no host permissions and has no background script.

## Privacy

- Your saved information is stored in `chrome.storage.local` in your browser. It is not synced and not sent anywhere by the extension.
- The extension has no analytics and makes no network requests.
- The stored data is not encrypted. Anyone who can use your browser profile can read it, as with other data saved by extensions.

The full policy is in [PRIVACY.md](PRIVACY.md).

## Development

No install step is needed. The tests use only what ships with Node.js (version 18 or later).

```bash
node --test
```

- `tests/convert.test.js` covers the text conversion, the sample data, the two locale files, and the manifest (including that no broad permission was added).
- `tests/form.test.js` starts Chrome in headless mode, opens the test form, runs the fill scripts, and reads back the result. It needs a real browser because visibility depends on layout. If Chrome is not found, these tests are skipped. Set `CHROME_PATH` to point to a Chromium-based browser.
- `tests/extension.test.js` loads the extension itself into a real Chrome with a throwaway profile and drives it the way a person would: save the sample in the settings page, open the test form, click the toolbar button, and press **Fill this page** once. This also exercises the manifest permissions, `popup.js`, and `options.js`. It needs a Chrome version that supports loading extensions through the DevTools protocol, and is skipped otherwise.

What has been checked so far:

| Check | How |
|---|---|
| Text conversion and configuration | 10 automated tests |
| Field detection and filling | 4 automated tests in headless Chrome against the test form: 105 of 105 checks pass, 0 submissions, a second run changes nothing |
| The extension end to end | 3 automated tests that load it into a real Chrome (Chrome 158, macOS): the settings page saves the sample, no field changes before the click, and one click fills the test form with 105 of 105 checks passing and 0 submissions |
| Hidden-field protection | Removing the check makes the test form fail (two hidden fields get filled) |
| Popup and settings page | Rendered with a mocked `chrome` API in both languages |
| Manifest | Accepted by Chrome 158 when packing the extension |
| Real forms | Ran on 11 real Japanese forms (contact, brochure request, sign-up) with the fictional sample only; 0 submissions or navigations. At first 71 of the 83 fields that should be filled were correct, with 10 kinds of misses (for example, every box of a three-box phone field got the whole number, and a company-name reading field got the personal reading). Each miss was reproduced in the test form, then the rules were fixed; on the same 11 forms all 83 fields are now correct |
| By hand | Loaded as an unpacked extension in Chrome and run on the test form: all 68 checks it had at the time pass, 0 submissions (the 37 checks added later are covered by the automated tests only) |

Not checked yet:

- Accuracy on sites it has not seen. The "83 of 83" above was measured on the same 11 forms the misses were found on, so it says nothing about other sites. The sample is small, and forms behind a login or on sites that refuse automated access (shops, banks) were not tried.
- A side-by-side comparison with Chrome's built-in autofill. Driving headless Chrome from outside did not trigger the built-in autofill, so no automated comparison was possible.

To regenerate the icons:

```bash
python3 tools/make_icons.py
```

## Known limitations

- Forms embedded from another site in an `<iframe>` cannot be filled, because `activeTab` does not reach them.
- Two-box phone fields, romaji names, birthdays, and gender are not supported.
- Only one set of information can be saved.
- The detection rules are heuristics. Expect misses on real sites, and always review before submitting.

## Roadmap

- Evaluate on kinds of sites not tried yet, such as shop and bank sign-up forms
- Compare with Chrome's built-in autofill
- Review the Chrome Web Store policy for extensions that store personal information before any store release

## License

[MIT](LICENSE)
