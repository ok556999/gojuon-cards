# gojuon-cards

Learning japanese — 日本 50 音學習卡.

Live site: https://ok556999.github.io/gojuon-cards/

GitHub Pages serves this repository’s `main` branch at `/` (the built `index.html` and `assets/`). There is no project Actions workflow. `npm run build` writes `dist/` and copies that production build back to the repository root.

Source lives in `app/`. Example-word speak buttons use the Web Speech API (`ja-JP`) and utter the kana reading, such as `しょくじ` for `食事（しょくじ）`.

```bash
npm test
npm run build
npm run test:e2e
npm run dev
```
