# コードガイド

## 構成と依存方向

```text
src/core/           DOM・React・GPU を知らない計算
  Crystal.ts        六角格子、4 段階の更新、再現可能な揺らぎ
  Frost.ts          初期状態、異方性フラックス、CPU の 1 ステップ
src/data/          プリセットの値・出典
src/render/        WebGPU 計算・描画、three.js 3D、シーンの状態
src/shared/        言語（既存サンプルから移植）
src/ui/            共通 React 部品（既存サンプルから移植）
src/App.tsx        URL の画面選択、操作パネル
tests/             core の不変条件の検査
scripts/           Node で画像生成、ブラウザで GPU 比較と撮影
```

依存は core → data/render → App。core から逆方向に import しない。
React は操作を担当し、数値配列とステップ処理は React state に入れない。
CPU と WGSL の式は同じ順序に保ち、両者を変更したら `npm run verify:gpu` を通す。
CPU は Float32 に丸める箇所を GPU のテクスチャ保存と合わせる。

## 命名と書式

- 新しい TypeScript のモジュールは PascalCase。移植した `ui/` と `shared/i18n.ts` は元の名前を保つ。
- `if` の本体は必ず `{}`。変数・関数の名前は意味が分かるように書く。論文の p/T などはデータの項目名で意味を補う。
- コメントは英語で「なぜその方法を使うか」を書く。
- コンポーネントの引数に Props の型を付け、`React.FC` を使わない。
- UI の文言は `t({ ja, en })`。表示の切り替えは計算を変更しない。
- 計算パラメータは `data/Presets.ts` または `core/Frost.ts` に置き、spec.md にも数値・由来・調整を残す。
- Prettier に整形を任せる。画像・動画・数値の生成物は整形しない。

## 検証

```bash
npm run typecheck
npm test
npm run format:check
npm run build
npm run headless
# 別ターミナルで npm run dev を実行した状態で:
npm run verify:gpu
npm run shots
npm run capture -- --screen winter --seconds 10
```

撮影では実時間を使わず `window.captureFrame(steps)` で進める。
パラメータと乱数 seed が同じなら同一環境で再現可能。ただし GPU の浮動小数点の最下位ビットまで機種間で一致するとは限らない。

3Dの計算は `Crystal3.wgsl` の6パス。`Crystal3.ts` は独立したCPU参照。`SurfaceWorker.ts` がGPUから読んだ状態からMarchingCubesの面・法線を作り、`Crystal3View.ts` のWebGPURendererが描く。表示の補間値を計算格子に書き戻さない。2Dの統計はGPUで集計し16バイトだけを読む。3Dの読戻しは面更新時のみ。旧 `FrostWebGL.ts` は移行前の比較専用。
