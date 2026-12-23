# 検証記録と成果物（第4段階）

担当: Codex（GPT-6、このセッション）。2026-12-23。委譲なし。
依頼: `episodes/exp-lab/_codex/009-demo-fix3.md`。
変更は `tools/samples/snow-and-frost/` 内のみ。remote追加・pushなし。

## ① WebGPUへの移行

- 2D結晶は拡散・凍結・付着・融解の4パス、霜はフラックス・更新の2パスでストレージバッファをピンポンする。CPU参照は `src/core/` に残した。
- 冬も夜景・結晶インスタンス・霜・窓枠・最終効果をWebGPUで描く。実行時のCanvas2D重ね描きを廃止。旧WebGL版は比較用のみ。
- WebGPUが使えない場合は画面に「WebGPU が必要です / WebGPU is required」と表示。CPUへの自動切替なし。
- 小格子のCPU/GPU比較: 結晶51×51・120ステップ・5種の付着セル不一致0、質量最大差0.00001181。霜96×64・120ステップ・雑音ありでp最大差0.000001073、T最大差0.000000358。
- 移行前後の計算速度: 結晶401²はCPU約221→WebGPU約5714ステップ/秒、霜512²はWebGL2約1685→WebGPU約10714。窓4320×2430は約371ステップ/秒。GPU完了待ちを含む。再計測値と方法は下のJSONを参照。

数値: [validation/webgpu-validation.json](validation/webgpu-validation.json)。①のコミット: `e8bbfdf`。

## ② 描画と画面

- PHYSARUMと同じ `ui/`・配色・フォント、reaction-diffusionと同じヘッダーCSSを移植。英字だけの太いタイトル、名前＋説明のタブ、左上のプリセット説明札。
- 右のパネルは再生→形→数値→表示。プリセットをボタンにし、数値を日英の言葉で説明。記号は後ろに小さく残す。長い数値名を省略せず、スライダーの上の行に置く。
- 再生／停止、1コマ、リセット、速さ、ステップ・氷のマス数・FPSを表示。Space／→／R／Mの操作、日英切替、390px幅、未対応WebGPU表示を検査。
- 結晶は描画画素で格子の値を連続補間し、紺→青→水色→白のpalette、氷の量の勾配による法線、芯と縁の光を使う。板の段差・枝の筋が明暗で見える。完成半径に合わせた表示倍率で短辺85%を使う。計算の係数と形を作る規則は変更していない。
- 霜はpのpalette・勾配の陰影・界面だけの小さいきらめき。紺のグラデーション背景。窓の芽・向き・枝幅・解像度・初期温度場は前段と同じ。
- 冬は霞む丘、雪が乗る針葉樹、実際に育てた5種の結晶、半透明の霜を合成。舞う結晶のテクスチャも連続補間し、セル間の穴を消した。最終パスで淡いブルームと周辺減光。
- PHYSARUMの `docs/images/2d.png` と新しい `ui-ja.png` を画像で比較。部品・配色・字体・札・数値名を確認。結晶5種contact sheet、霜1粒・窓・冬の完成画像を確認。

②のコミット: `ef1b753`。最終の画像・動画・検証記録は③にも含める。

### 長時間の数値差

[validation/crystal-webgpu-shapes.json](validation/crystal-webgpu-shapes.json) にCPUと同じ停止ステップでの比較を記録。半径は全て0〜1セルの差。付着セル数の差は樹枝約0.24%、星約0.80%、板約0.29%、角から枝約9.64%、細い枝約4.20%。Float64からFloat32への変更で閾値を通る時刻が変わり、長時間では分岐差が蓄積する。完全なセル一致ではなく、既存5種の形を保っていることを画像で確認した。短期の数値比較と長期の見た目の確認を区別する。

窓27000ステップでは中央40%の凍結率0%、角10%の凍結率約57.1%。霜の枝先は直線で切れず、月と空の中央が残り、下辺の木も霜越しに見える。

### 1080pの表示速度

1920×1080の描画、120フレーム、requestAnimationFrameとGPU完了待ちを含む。初回の測定:

| 画面   | ステップ/フレーム |  FPS |
| ------ | ----------------: | ---: |
| 結晶2D |                24 | 59.7 |
| 霜1粒  |                20 | 60.0 |
| 窓の霜 |                 2 | 54.5 |
| 冬     |                 2 | 54.9 |
| 結晶3D |                 2 | 55.8 |

最終版の再計測は [validation/ui-validation.json](validation/ui-validation.json)、3Dは [validation/crystal3-shapes.json](validation/crystal3-shapes.json)。窓・冬は4320×2430の細い枝を保つため、通常画面の初期速度を2に下げた。撮影の90ステップ/フレームは実時間で50fpsを出せる条件ではない。最初にFPSだけを上げて成長速度も同じと誤解させないよう、ステップ数を併記する。

## ③ 3D

- 201×201×101の積層六角格子。原典の平面／上下拡散、ドリフト、配置別の凍結・付着・融解、穴埋めの条件を実装。4種のプリセットは原典の図の数値。係数と出典は [spec.md](spec.md)。
- 近傍を加算する順序の丸め差と矩形境界で、長時間の六方向対称が崩れる問題を検出。六角柱の供給境界と反対向きの近傍の組を昇順に加算する方法へ修正。実数の更新式は同じ。
- 4種すべて、完成時の付着セルを60°回転したときの不一致0。板の横幅123セル・高さ17セルに対し、柱は横幅21セル・高さ81セル。画像でも厚みの違いを確認。
- GPUから面更新時だけ状態を読み、Workerでマーチングキューブの面と法線を作る。three.jsのWebGPURenderer、半透明の氷材質、屈折率1.31、環境照明と縁の反射。ドラッグ／ホイール操作とゆっくりした自動回転。
- 小格子21×21×15、100ステップ、ドリフトありのCPU/GPU比較は4種で付着不一致0、質量最大差0.000003934。201×201×101の計算は約523ステップ/秒。

数値: [validation/crystal3-gpu-validation.json](validation/crystal3-gpu-validation.json) / [validation/crystal3-shapes.json](validation/crystal3-shapes.json)。

### 原典との差・制約

- 原典の更新式・プリセット値を使用するが、原図の大きな格子・長い時刻を再現したものではない。有限格子の外側はρの供給境界とし、境界に近づく前に止める。原典の周期的な有限領域とは有限化が異なる。
- 原典の「半径2・厚さ1の六角形」は20 sitesと書かれているが、この格子の幾何では19セルになる。非対称な1セルを足さず、19セルの種を使った。
- 3Dの成長計算と描画はWebGPU、面抽出はWorker上のCPU。全格子の読戻しと面更新には費用が掛かるため、通常は120ステップごと。撮影は明示的に更新完了を待つ。
- Kobayashi出版社PDFを取得できなかった点、原図をそのまま再現していない点は前段と同じ。機種間のbit一致や長時間の分岐一致を保証しない。

## 検査と撮影

アプリのtypecheck、vitest、format:check、build、CPU/GPU比較、UI検査を実行。親リポジトリの `npm run lint` はESLint後のtscで既存エラー（exp-game-003のthree参照、farm-checkの.ts import、ThumbponProject等）により失敗。依頼範囲外のため変更していない。

ビルド済み画面を撮影。動画は1920×1080・30fps・300フレーム・10秒・H.264。4本は初期状態から結晶24、霜1粒20、窓と冬90ステップ/フレーム。3Dは樹枝を15000ステップまで進める指示（境界前で成長停止）で育て、その後は成長0で自動回転を撮る。ffprobeの検査と圧縮後の0／149／299フレームは [validation/video-validation.json](validation/video-validation.json) とcontact sheetに残す。

```powershell
npm run typecheck
npm test
npm run format:check
npm run verify:gpu
npm run verify:gpu3
npm run build
# 別ターミナル
npm run preview -- --host 127.0.0.1 --port 5201
# 撮影側
$env:ORIGIN='http://127.0.0.1:5201'
npm run shots:crystal
npm run shots:3d
npm run shots
npm run verify:ui
npm run capture -- --screen crystal --steps 24
npm run capture -- --screen frost --steps 20
npm run capture -- --screen frost --mode window --steps 90
npm run capture -- --screen winter --steps 90
npm run capture -- --screen crystal3 --preset dendrite --steps 0 --warmup 15000
node scripts/review.mjs
```

`verify:gpu` と `verify:gpu3` は開発サーバー5199番を指定する。`headless` は従来のCPU参照PNGと冬用セルデータを作る。現行の描画のPNGは、そのあと `shots:crystal` で撮る。

## 成果物のパス

アプリのルート `tools/samples/snow-and-frost/` からの相対パス。MP4と設定は `docs/videos/` にローカル保存（Git対象外）。

| 内容             | パス                                                                                                                                                                  |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 結晶5種          | [docs/images/validation/crystal-contact-sheet.png](images/validation/crystal-contact-sheet.png)                                                                       |
| 水蒸気・格子     | [docs/images/validation/crystal-vapor.png](images/validation/crystal-vapor.png) / [docs/images/validation/crystal-lattice.png](images/validation/crystal-lattice.png) |
| 霜1粒            | [docs/images/validation/frost-single.png](images/validation/frost-single.png)                                                                                         |
| 窓の霜           | [docs/images/frost-window.png](images/frost-window.png)                                                                                                               |
| 窓の成長3時点    | [docs/images/validation/frost-window-growth.png](images/validation/frost-window-growth.png)                                                                           |
| 冬               | [docs/images/winter.png](images/winter.png)                                                                                                                           |
| 日本語UI・結晶2D | [docs/images/ui-ja.png](images/ui-ja.png)                                                                                                                             |
| 日本語UI・結晶3D | [docs/images/validation/ui-crystal3-ja.png](images/validation/ui-crystal3-ja.png)                                                                                     |
| 日本語UI・霜     | [docs/images/validation/ui-frost-window-ja.png](images/validation/ui-frost-window-ja.png)                                                                             |
| 日本語UI・冬     | [docs/images/validation/ui-winter-ja.png](images/validation/ui-winter-ja.png)                                                                                         |
| 英語UI           | [docs/images/validation/ui-en.png](images/validation/ui-en.png)                                                                                                       |
| 3D・4種×3方向    | [docs/images/validation/crystal3d-contact-sheet.png](images/validation/crystal3d-contact-sheet.png)                                                                   |
| 3D・個別画像     | `docs/images/validation/crystal3d-{plate,dendrite,column,prism}-{oblique,side,top}.png`                                                                               |
| 動画5本の3時点   | [docs/images/validation/video-contact-sheet.png](images/validation/video-contact-sheet.png)                                                                           |
| 結晶2D・10秒     | [docs/videos/crystal.mp4](videos/crystal.mp4)                                                                                                                         |
| 霜1粒・10秒      | [docs/videos/frost.mp4](videos/frost.mp4)                                                                                                                             |
| 窓の霜・10秒     | [docs/videos/frost-window.mp4](videos/frost-window.mp4)                                                                                                               |
| 冬・10秒         | [docs/videos/winter.mp4](videos/winter.mp4)                                                                                                                           |
| 結晶3D・10秒回転 | [docs/videos/crystal3d.mp4](videos/crystal3d.mp4)                                                                                                                     |

各動画に `<画面>.settings.json` を併置。圧縮後の抽出画像は `docs/images/validation/film-<画面>-000.png` / `149.png` / `299.png`。

## 第 4 段階の仕上げ（Claude、2026-12-23）

Codex が使用量の上限で 3D の途中で止まったため、残りを Claude が仕上げた。

- 3D の結晶: カメラが育ち始めの小さい結晶に寄って画面いっぱいの塊になっていた。始めは距離 200 に固定し、結晶が画面からはみ出すときだけ引く（小さい結晶が小さく見え、育つのが分かる）
- 初期の速さ（1 フレームのステップ数）: 3D は 2 → 6、窓の霜・冬は 2 → 8。RTX 5070・ヘッドレスの Chrome で FPS を測って決めた（`scripts/probe-fps.mjs`）
  - 3D: 24 で 16fps、6 で 52fps／窓: 16 で 30fps、8 で 60fps／2D 結晶 24・霜 1 粒 20 は 60fps のまま
- 冬の絵の景色: WebGPU のシェーダーで描き直した木が段々のギザギザになり、小屋も消えていた。景色は動かないので、第 2 段階の Canvas2D の描き方（`WinterView.ts` の `drawLandscape`）で 1 回だけ描いて WebGPU のテクスチャに貼る形に戻した。毎フレーム GPU で描くのは雪と霜だけ
- 舞う結晶の色: 結晶の画面の palette（濃い水色）だと貼り絵のように浮いたので、白に近い薄い青に
- winter.png と winter.mp4 を撮り直した（`docs/images/film-winter-*.png`）

## 画面分割と描画の改善（2026-12-23）

Codex（GPT-6）が `009-refactor.md` を実施。比較元は `ea1e8c4`。4 画面を個別の view に置き、デバイス・計算パス・連続補間の描画を共通化した。

- 結晶 2D は氷の量と水の層から厚みを色に写し、質量勾配の陰影と反射で枝の筋や板の段差を見せる。
- 結晶 3D は小さい種から育ちが見える距離で始まり、育った面の投影が枠の横 72% か縦 80% に当たるまでカメラを寄せる。屈折・環境の反射・視線角で強まる縁の光を使い、頂点の法線を周囲と平均して段差の反射を和らげた。
- 冬の霜は窓の縁で強く、内側で透ける。舞う結晶は 130 個から 92 個に絞り、手前の 5 個のサイズを上げて枝先を見せた。
- 作業バッファには実際に使う成分だけを保持する。霜のフラックスは 2 成分。非表示の画面の格子や雪スプライト用バッファは確保しない。3D の面更新では表示用密度だけを読み戻し、Worker は氷の周囲の領域を切り出して面を作る。格子のサイズ、計算式、プリセットの値は従来と同じ。

### 性能の前後比較

Windows、RTX 5070（610.88）、ヘッドレス Chrome。1920×1080、DPR 1。既定のステップ数で 30 フレームをウォームアップした後、`requestAnimationFrame` と GPU 完了待ちを含めて 240 フレーム計測した。ステップ／秒は実際に進んだ格子ステップを使う。GPU バッファ量は、ブラウザ内で `GPUDevice.createBuffer` と `GPUBuffer.destroy` を記録した計測終了時のバッファ容量の合計。テクスチャ、ドライバー内の確保、JS ヒープは集計外。

| 画面    | ステップ/フレーム | FPS 前 → 後 | ステップ/秒 前 → 後 | GPU バッファ MiB 前 → 後 |
| ------- | ----------------: | ----------: | ------------------: | -----------------------: |
| 結晶 2D |                24 | 60.1 → 60.2 |         1424 → 1438 |               19.7 → 5.6 |
| 結晶 3D |                 6 | 56.8 → 59.4 |           341 → 356 |            194.3 → 186.9 |
| 霜 1 粒 |                20 | 60.0 → 60.1 |         1200 → 1202 |              31.7 → 10.0 |
| 窓の霜  |                 8 | 59.7 → 59.9 |           478 → 480 |            500.2 → 400.5 |
| 冬      |                 8 | 59.6 → 60.0 |           477 → 480 |            500.2 → 406.6 |

3D は計測区間の Worker 送信が前後とも 12 回。表示に必要な 1 成分へ絞ったため、1 回の転送は 62.3 → 15.6 MiB。送信から応答までは平均 49.1 → 6.6 ms。GPU バッファのピークは 256.6 → 186.9 MiB。120 ステップごとの更新条件は従来どおり。フレームレートが約 60 の画面は、主に GPU バッファ容量が減った。2D のステップ数には結晶が停止半径に達した時点の差も含まれる。

元データは [変更前](validation/refactor-before-validation.json) と [変更後](validation/refactor-after-validation.json)。同じサーバーに対して `node scripts/benchmark.mjs docs/validation/<出力名>.json` で採取できる。

### 検査と静止画

| 画面    | 通常 UI                                               | 撮影モードと前後比較                                                                                    |
| ------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 結晶 2D | [日本語 UI](images/ui-ja.png)                         | [5 種の比較](images/validation/before-after-crystal2d.png)                                              |
| 結晶 3D | [日本語 UI](images/validation/ui-crystal3-ja.png)     | [4 種×3 方向の比較](images/validation/before-after-crystal3d.png)                                       |
| 霜      | [日本語 UI](images/validation/ui-frost-window-ja.png) | [窓の霜の比較](images/validation/before-after-frost.png)、[霜 1 粒](images/validation/frost-single.png) |
| 冬      | [日本語 UI](images/validation/ui-winter-ja.png)       | [冬景色の比較](images/validation/before-after-winter.png)                                               |

`verify:gpu`、`verify:gpu3` のケースごとの比較値は `ea1e8c4` と一致。成長済みの 2D 5 種の半径・セル数、3D 4 種の範囲・セル数と 60° 回転時の付着セル不一致数（全て 0）、窓の霜の凍結率も一致した。4 画面を通常 UI と `?capture=1` で開く検査は `verify:ui` に含めた。

```powershell
npm run dev
# 別ターミナルで実行
npm run verify:gpu
npm run verify:gpu3
npm run shots:crystal
npm run shots:3d
npm run shots
npm run verify:ui
node scripts/compare-shots.mjs ea1e8c4
```

動画とその抜き出し画像は第 4 段階の記録。今回の撮り直しは静止画。

## 結晶のカメラと成長帯（009-refactor-fix1）

従来の 3D カメラも氷の表面を参照していた。注視点が原点に固定され、各頂点を画面中央からの距離で制限していた。今回は氷が占める範囲を表面メッシュの外接箱として求め、その中心へ注視点を移す。透視投影後の外接矩形が枠の横 72% か縦 80% に収まる距離を視点ごとに求める。撮影の斜めは仰角 42°、横は 12°。通常の画面では表面が更新されるたびに目標を更新し、カメラの位置と注視点を描画フレームごとに補間する。ホイール操作後は手動の距離を保つ。

### 3D の実測

1920×1080 の撮影 PNG で、左上の背景色から RGB のいずれかが 12 階調を超えて離れた画素の外接矩形を測った。各欄は横幅 × 高さと、枠の横・縦に対する割合。

最初は「矩形の長辺が短辺 1080 px の 77%」で合わせたが、16:9 の枠では板と樹枝が横幅の 43% ほどにしか見えなかった。
そこで、横 72%・縦 80% のどちらかに先に当たるまで寄せる（`crystalView.ts` の `FILL_WIDTH`・`FILL_HEIGHT`）。斜めの板と樹枝は、中心を外れた枝先が枠の 92% を越えない条件が先に効く。

| 形   |                    斜め |          横（仰角 12°） |                     上 |
| ---- | ----------------------: | ----------------------: | ---------------------: |
| 板   | 1195×795 px · 62% / 74% | 1383×409 px · 72% / 38% | 938×864 px · 49% / 80% |
| 樹枝 | 1195×789 px · 62% / 73% | 1382×357 px · 72% / 33% | 938×864 px · 49% / 80% |
| 柱   |  298×865 px · 16% / 80% |  223×864 px · 12% / 80% | 922×864 px · 48% / 80% |
| 角柱 |  768×865 px · 40% / 80% |  798×861 px · 42% / 80% | 936×864 px · 49% / 80% |

[3D の前後比較](images/validation/before-after-crystal3d.png) / [画素計測の元データ](validation/crystal3-shapes.json)

### 2D の配色と検査

セルが最初に付着したステップを GPU に記録する。古い芯は白に近く、新しい枝先は淡い水色になる。付着時刻の帯と氷の量の濃淡を重ね、輪郭は六方向の近傍から色をにじませる。水蒸気表示は既定でオン。結晶のそばで蒸気が減ると暗い輪が見える。配色は氷河・オーロラ・すみれの 3 種。

[2D の前後比較](images/validation/before-after-crystal2d.png) / [2D の日本語 UI](images/ui-ja.png) / [3D の README 画像](images/crystal3d-dendrite-oblique.png)

前後比較の Before は `ea1e8c4` の撮影画像から再生成し、`d280cc2` の比較画像の左半分とピクセル単位で一致することを確認した。CPU/GPU 比較値、2D の停止ステップ・半径・セル数、3D の停止ステップ・セル数・範囲は `d280cc2` と一致した。UI 検査は、3 種の配色で描画が切り替わることと、3D の成長中にホイールで拡大した後も手動の距離を保つことを含む。1080p の表示は 2D が 24 ステップ/フレームで 60.7 FPS、3D が 6 ステップ/フレームで 59.9 FPS。

```powershell
npm run shots:crystal
npm run shots:3d
npm run shots
npm run verify:ui
node scripts/compare-shots.mjs ea1e8c4 crystal2d crystal3d
```
