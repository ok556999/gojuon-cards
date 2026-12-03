# gojuon-cards

Learning japanese — 日本 50 音學習卡.

Live site: https://ok556999.github.io/gojuon-cards/

GitHub Pages uses GitHub Actions (`build_type: workflow`), so a push to `main` does not run the built-in branch publisher. `.github/workflows/pages.yml` uploads the committed `index.html` and `assets/` and deploys them to https://ok556999.github.io/gojuon-cards/. `npm run build` writes `dist/` and copies that production build back to the repository root; those root files are what the workflow publishes.

Source lives in `app/`. Example-word speak buttons use the Web Speech API (`ja-JP`) and utter the kana reading, such as `しょくじ` for `食事（しょくじ）`.

```bash
npm test
npm run build
npm run test:e2e
npm run dev
```
