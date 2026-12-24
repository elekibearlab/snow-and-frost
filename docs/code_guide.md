# コードガイド

雪の結晶と霜の式を、画面や GPU の準備を読む前に追えるようにする。数値・記号・出典は [数値仕様](spec.md) に記載する。

## 構成

```text
src/
  core/                 DOM・React・Three.js を知らない計算
    crystal.ts          六角格子の拡散・凍結・付着・融解
    crystal3.ts         積層格子の拡散・配置別の凍結・付着・融解
    frost.ts            初期温度と方位、熱拡散と異方性フラックス
    *.wgsl              同じ式の WebGPU 版（CPU 版と同じ段階・同じ順）
  data/
    presets.ts          2D の論文値と名前
    presets3d.ts        3D の論文値と名前
  view2d/               2D 結晶
  view3d/               3D 結晶と面の抽出
  viewFrost/            1 粒と窓の霜
  viewWinter/           夜景・舞う結晶・霜の合成
  ui/                   React の共通部品と再生操作
  shared/               GPU・霜の共通処理・言語・キーボード・色
  App.tsx               タイトル、タブ、URL の画面切り替え
tests/                  Vitest。core を直接検査
scripts/                CPU/GPU 比較、計測、撮影
```

## 依存方向

```text
App → view*/ → data/ → core/
             → ui/ → shared/
             → shared/ → core/
```

- 各画面の TSX はパネルと描画領域を組み立てる。 `components/` は画面固有の React 部品、`scene/` は格子と WebGPU や Three.js の描画を持つ。
- 画面どうしは直接 import しない。窓の霜と冬で同じ更新を使うため、霜の GPU 計算と表示シェーダーは `shared/frost/` に置く。
- デバイスや計算パスは `shared/gpu/` で組み立てる。各モデルの式とパラメータの並びは `core/` の CPU・WGSL を照合する。
- 格子と描画ループは React の外に置く。UI で使う統計は定期的に反映する。撮影時は `window.captureFrame(steps)` からステップと描画を進める。

## 計算と表示

- 2D は拡散 → 凍結 → 付着 → 融解 → 揺らぎの順に読む。隣の状態を参照するので、更新の段階ごとに全セルを処理する。
- 3D は上下方向が加わり、平面と上下の付着セルの数を使う。表示用の密度を GPU から Worker に渡し、マーチングキューブで面を取り出す。
- 霜は氷の割合 `p` と温度 `T` を更新する。異方性フラックスを先に計算し、発散と反応から新しい `p`、潜熱と熱拡散から新しい `T` を求める。
- 表示の補間・描画の色・カメラは計算格子へ書き戻さない。式や境界条件を手直ししたら `verify:gpu` と `verify:gpu3` で CPU/GPU を比較する。

## 命名・コメント・書式

- 計算、データ、描画のモジュールは camelCase、React 部品は PascalCase。 `if` の本体は必ず波括弧で囲む。
- 変数は意味で命名する。式の記号を使うときは、型と数値仕様から意味を追えるようにする。
- コメントは英語で理由を書く。React 部品には Props 型を付け、文言は `t({ ja, en })` を通す。
- Prettier に整形を任せる。検証用の JSON・画像・動画は生成した形式で保存する。
- WGSL は Prettier の対象外なので手で整える。1 行に 1 文、インデントは 2 スペース、`if` の本体は波括弧で囲む。
  パスの関数（`@compute fn`）は CPU 版の段階と同じ名前・同じ順にし、冒頭に何をする段階かを 1〜2 行で書く。
  ユニフォームの並びは struct に名前で書き、TS 側で詰める所にも同じ順を明記する。シェーダーを TS の文字列に埋め込まず `.wgsl` に置く。
- 式の順（足し算・掛け算の結合）を変えると、GPU の丸めが変わって CPU/GPU の比較がずれる。読みやすくするための書き換えでは順を保つ。

## 確認

```bash
npm run typecheck
npm test
npm run format:check
npm run build
```

GPU 比較と撮影のコマンドは [検証と撮影](validation.md) に記載する。
