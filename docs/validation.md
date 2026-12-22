# 検証記録と成果物（第3段階）

担当: Codex（GPT-6、このセッション）。2026-12-23。委譲なし。
依頼: `episodes/exp-lab/_codex/009-demo-fix2.md` の6点の修正と再撮影。
変更は `tools/samples/snow-and-frost/` 内のみ。remote追加・pushなし。

## 修正と画像確認

- 窓の初期温度に各辺で位相が異なる2つの滑らかな波を重ね、soft-minで角をつないだ。冷たい帯の深さが辺ごと・場所ごとに変わり、角は二辺の冷却が重なって深くなる。枝のε̄・δ・j・雑音・芽・計算解像度は第2段階のまま。
- `frost-window.png` で、内側に長方形の直線がなく、主軸と密な横枝が残ることを確認。6000 / 12000 / 18000ステップの画像も更新。27000ステップの中央40%領域の凍結率0%、角10%領域は約57.1%。
- 冬だけ霜のαを `ice(.16+.42p^12)+rim*.12` に変更。合成後の不透明度は最大約.55。薄い部分を透明に、芯を明るくした。`winter.png` で下辺の霜越しに木の輪郭と丘が見えることを確認。
- 月を画面の(61%,32%)へ移動。完成した霜にも窓枠の十字にも重ならない空に配置。
- 雪のぼかし対象を画面高さ3.5%未満の小さい遠景に限定し、幅も1.1pxから.6pxへ縮小。大きい結晶は深度によらずぼかさない。冬の静止画で板の輪郭、樹枝、星の形を確認。
- 格子拡大は中心固定にし、樹枝290ステップ、半径13（直径約26マス）で撮影。6本の枝先すべて、青白い氷、黄色のふち、青い水蒸気を同時に見せる。表示範囲は半径16〜24。大きく育った後は中央部分の拡大になる。
- 水蒸気は色域の半分をρの70〜100%に、残り半分を0〜70%に平方根で割り当てる。70%未満を切り捨てた案では拡大図が一色になったため採用しなかった。樹枝4000ステップで枝の間のくぼみが暗く、枝先の外側が明るいことを確認。連続補間を維持し、横縞なし。
- 結晶5種のプリセットと計算規則は変更なし。headlessで全5種を再生成し、停止ステップ・半径・凍結セル数が第2段階と一致することを確認。

式・表示変換・温度場の詳細は [spec.md](spec.md)。

## 検査

- アプリの `npm run typecheck`、`npm test`（7件）、`npm run format:check`、`npm run build` 成功。`npm run headless` で全5種のPNGとテクスチャを再生成。
- CPU/GPU比較: 96×64、120ステップ、雑音あり。p最大差は1粒0.00000799、窓0.00001729。T最大差は0.00000591未満。変更した初期温度場で再比較。
- GPU: NVIDIA GeForce RTX 5070 / ANGLE D3D11。速度16.1ms/60ステップは1粒512×512の計算であり、高解像度の窓の速度ではない。
- UIのプリセット、再生/一時停止、窓への切替、冬のレイヤー、言語切替、390px幅、リセットの再現性を確認。
- 親リポジトリの `npm run lint` はESLint後のtscで失敗。対象外の既存箇所（exp-game-003のthree参照、farm-checkの.ts import、lec-fluidのキャプチャ、ThumbponProjectテスト等）に型エラーがある。依頼範囲外のため変更していない。

数値記録: [結晶](crystal-metrics.json) / [霜1粒](frost-single-metrics.json) / [窓](frost-window-metrics.json) / [CPU・GPU](gpu-validation.json) / [UI](ui-validation.json) / [動画](video-validation.json)。

## 撮影と制約

ビルド済みプレビュー（5200番）を撮影。4本とも1920×1080、30fps、300フレーム、10秒、H.264。
フレーム0は初期状態。結晶24、1粒20、窓・冬90ステップ/フレーム、ウォームアップ0。窓と冬の最終は26910ステップ。完成静止画は27000ステップ。
ffprobeで4本の形式・尺を検査。動画から0 / 149 / 299フレームを抽出し、圧縮後の映像とコンタクトシートを確認した。窓と冬は縁から成長し、最後も空の中央・月・下辺の木が見える。

```powershell
npm run headless
npm run build
# 別ターミナル
npm run preview -- --host 127.0.0.1 --port 5200
# 撮影側
$env:ORIGIN='http://127.0.0.1:5200'
npm run shots
npm run verify:ui
npm run capture -- --screen crystal --steps 24
npm run capture -- --screen frost --steps 20
npm run capture -- --screen frost --mode window --steps 90
npm run capture -- --screen winter --steps 90
node scripts/review.mjs
```

`verify:gpu` はORIGINを開発サーバー5199番にして実行する。
窓は高解像度で負荷が大きく、実時間の成長速度はGPUに依存する。機種間のbit一致や長時間の分岐の完全一致は保証しない。
Kobayashiの出版社PDFを取得できなかった点、原図の再現を検証していない点は第1段階と同じ。
[枝幅比較](branch-width-validation.json) は第1段階と第2段階の比較で、第3段階の測定値ではない。
MP4は `docs/videos/` にローカル保存（Git対象外）。

## 成果物のパス

アプリのルート `tools/samples/snow-and-frost/` からの相対パス。

| 内容                 | パス                                                                      |
| -------------------- | ------------------------------------------------------------------------- |
| 窓の霜               | [docs/images/frost-window.png](images/frost-window.png)                   |
| 冬の合成             | [docs/images/winter.png](images/winter.png)                               |
| 小さい結晶の格子拡大 | [docs/images/crystal-lattice.png](images/crystal-lattice.png)             |
| 水蒸気               | [docs/images/crystal-vapor.png](images/crystal-vapor.png)                 |
| 窓の成長3時点        | [docs/images/frost-window-growth.png](images/frost-window-growth.png)     |
| 動画4本の3時点比較   | [docs/images/video-contact-sheet.png](images/video-contact-sheet.png)     |
| 結晶5種              | [docs/images/crystal-contact-sheet.png](images/crystal-contact-sheet.png) |
| 結晶・10秒           | [docs/videos/crystal.mp4](videos/crystal.mp4)                             |
| 霜1粒・10秒          | [docs/videos/frost.mp4](videos/frost.mp4)                                 |
| 窓の霜・10秒         | [docs/videos/frost-window.mp4](videos/frost-window.mp4)                   |
| 冬の合成・10秒       | [docs/videos/winter.mp4](videos/winter.mp4)                               |

各動画に `<画面>.settings.json` を併置。抽出フレームは `docs/images/film-<画面>-000.png` / `149.png` / `299.png`。
窓の途中は `docs/images/frost-window-6000.png` / `12000.png` / `18000.png`。
既存の結晶5種PNG、霜1粒、温度表示、UI画像も同じ場所で更新。

## ?4???? WebGPU ???2026-12-23?

???4???????????????????????????????WebGPU?????????????????????????????Canvas2D??????CPU??headless??????WebGL?????????????WebGPU????????????????????CPU????????

`npm run verify:gpu`???5?51?51?120??????????0??????0.00001181??96?64?120??????????p???0.000001073?T???0.000000358???? `docs/webgpu-validation.json`?

???????????GPU????????: ??401??CPU 221?WebGPU 5714????/???512??WebGL2 1685?WebGPU 10714??4320?2430?WebGPU 371????/????????????????????????????FPS???????????????????????????????????????3D??????????????
