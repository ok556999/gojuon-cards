# gojuon-cards

Learning japanese — 日本 50 音學習卡.

Live site: https://ok556999.github.io/gojuon-cards/

GitHub Pages uses GitHub Actions (`build_type: workflow`), so a push to `main` does not run the built-in branch publisher. `.github/workflows/pages.yml` uploads the committed `index.html` and `assets/` and deploys them to https://ok556999.github.io/gojuon-cards/. `npm run build` writes `dist/` and copies that production build back to the repository root; those root files are what the workflow publishes.

Source lives in `app/`. The 發音 buttons play bundled MP3 clips: the card mora, and the kana reading of each example word (`しょくじ` for `食事（しょくじ）`). Hiragana and katakana of the same sound share one clip.

The clips were synthesized offline with [VOICEVOX ENGINE](https://github.com/VOICEVOX/voicevox_engine) 0.26.2, speaker 四国めたん（ノーマル）, then encoded to mono MP3. No API key and no server is required to play them. Credit, where the audio is used:

**VOICEVOX:四国めたん**

That credit is on the start screen and in `audio/NOTICE.txt`. The voice library allows commercial and non-commercial use when the credit is shown somewhere a listener can find (for an app, the introduction screen). Redistributing the clips requires the next person to keep that credit and to pass on the same requirement. See `audio/NOTICE.txt` and https://zunko.jp/con_ongen_kiyaku.html. Do not use the clips for the purposes that page prohibits.

`scripts/generate-speech.py` regenerates `app/public/audio/` from a local VOICEVOX engine at `http://127.0.0.1:50021`. `npm run build` copies those files to `audio/` at the repository root, which is what Pages publishes. The current set is 673 clips, about 3.8 MB.

```bash
npm test
npm run build
npm run test:e2e
npm run dev
```
