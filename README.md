[English](README.en.md) | 日本語

# Snow & Frost — 雪の結晶と窓の霜

水蒸気から雪の結晶が育ち、冷えた窓に霜が広がるシミュレーションです。\
雪の結晶は Gravner–Griffeath の格子モデル、窓の霜は小林亮のフェーズフィールド法で計算します。\
形は描いておらず、マスに持たせた値と 1 ステップのルールをくり返すだけで、六方向の枝が生まれます。\
画面上部のメニューで、雪の結晶 2D・3D、窓の霜、冬の絵を切り替えて遊べます。

- **ブラウザで触る**:
  - [lab.elekibear.com/demos/snow-and-frost/](https://lab.elekibear.com/demos/snow-and-frost/)

|                                            |                                                            |
| ------------------------------------------ | ---------------------------------------------------------- |
| ![雪の結晶 2D](docs/images/ui-ja.png)      | ![雪の結晶 3D](docs/images/crystal3d-dendrite-oblique.png) |
| **雪の結晶 2D** — 水蒸気から育つ六方向の枝 | **雪の結晶 3D** — 積み重なった六角形のマスに育つ枝         |
| ![窓の霜](docs/images/frost-window.png)    | ![冬の絵](docs/images/winter.png)                          |
| **窓の霜** — 冷たい窓の縁から伸びる細い枝  | **冬の絵** — 雪景色・舞う結晶・窓の霜を重ねた絵            |

## できること

- **雪の結晶 2D**
  - プリセット: 羊歯の樹枝・広い枝の星・六角形の板・板の角から枝・細い六本の枝
  - 表示: 水蒸気の濃淡・マスの拡大
  - 色: 氷河・オーロラ・すみれ
- **雪の結晶 3D**
  - プリセット: 六角形の板・六方向の樹枝・中空の角柱・面がくぼむ角柱
  - ドラッグで回転・ホイールで拡大
- **窓の霜**
  - 中央の 1 粒と、窓の縁や傷から育つ霜を切り替え
  - 表示: 氷・温度
- **冬の絵**
  - 雪景色・舞う結晶・窓の霜の 3 層を、それぞれ表示・非表示
- **操作**
  - 再生・停止・1 コマ進む・リセット（Space / → / R）
  - 画面の切り替え（M）

## 技術構成

- React 19
- TypeScript
- Vite
- WebGPU（WGSL）
- Three.js
- Vitest
- Prettier

## 起動方法

**必要なもの**

- [Node.js](https://nodejs.org/) 24 以上
- WebGPU が使えるブラウザ（Chrome・Edge など）

リポジトリのフォルダで、次のコマンドを実行します。

```bash
npm install
npm run dev
```

表示された URL（`http://127.0.0.1:5199/`）をブラウザで開きます。

右上の「JA | EN」を押すか、URL に `?lang=en` を付けると英語で表示します。\
URL の最後に `#crystal`・`#crystal3`・`#frost`・`#winter` を付けると、その画面を直接開きます。

## フォルダ構成

```
src/
  core/        雪の結晶と霜のコアロジック（CPU 版と、同じ計算の WGSL）。まずここを読む
  data/        結晶のプリセットと出典
  view2d/      雪の結晶 2D の画面
  view3d/      雪の結晶 3D の画面
  viewFrost/   窓の霜の画面
  viewWinter/  冬の絵の画面
  ui/          画面の共通部品
  shared/      WebGPU の共通処理・霜の表示・言語・色・キーボード操作
tests/         テストコード
scripts/       CPU と GPU の比較・撮影
```

## コードの読みどころ

計算は `src/core/` にまとまっています。TypeScript の CPU 版と、同じ順に同じ式を書いた WGSL（GPU 版）が並んでいます。\
画面に依存しないので、まず CPU 版を読むと仕組みが分かります。

### 雪の結晶（Gravner–Griffeath）

1. **[`src/core/crystal.ts`](src/core/crystal.ts)** — 拡散 → 凍結 → 付着 → 融解。`step` がこの 4 つを順に呼びます
2. **[`src/core/crystal.wgsl`](src/core/crystal.wgsl)** — 同じ 4 つを GPU の 4 パスで計算します
3. **[`src/core/crystal3.ts`](src/core/crystal3.ts)** — 3D 版。六角形のマスを積み重ね、上下の拡散が加わります
4. **[`src/data/presets.ts`](src/data/presets.ts)** — 形ごとの係数（論文の値）と出典

マスは六角形で、それぞれが 4 つの値を持ちます。
「結晶にくっついたか」「水蒸気 `d`」「薄い水の層 `b`」「氷 `c`」です。\
結晶のとなりのマスでは、届いた水蒸気が薄い水の層と氷に分かれ（凍結）、水の層が十分たまるとくっつきます（付着）。

```ts
// 3. 付着: となりの結晶が 4 つ以上、1〜2 つで水の層が β 以上、
//    3 つで水の層が 1 以上か、α 以上で周りの水蒸気が θ 未満なら、結晶にくっつく
const attaches =
  attachedNeighbors >= 4 ||
  (attachedNeighbors <= 2 && layer >= beta) ||
  (attachedNeighbors === 3 && (layer >= 1 || (layer >= alpha && nearbyVapor < theta)));
```

となりの結晶が 1〜2 つしかない「角」は、外へ突き出ているので水蒸気がよく届き、早く β に届きます。\
角が先に伸びるほどさらに突き出て、六角形の角から枝が伸びていきます。\
係数を変えると、樹枝・星・板などの形に分かれます。

### 窓の霜（フェーズフィールド法）

1. **[`src/core/frost.ts`](src/core/frost.ts)** — `createFrost` が氷の芽と最初の温度を置き、`stepFrost` が 1 ステップ進めます
2. **[`src/core/frost.wgsl`](src/core/frost.wgsl)** — 同じ式を GPU の 2 パス（`flux` → `evolve`）で計算します
3. **[`src/shared/frost/frostDisplay.wgsl`](src/shared/frost/frostDisplay.wgsl)** — 氷の割合と温度を色にします

マスは四角で、氷の割合 `p`（0 が水、1 が氷）と温度 `T` を持ちます。\
1 ステップで、凍る → 熱が出る → 熱が広がる、が起きます。

```ts
// 冷たいマスほど凍りやすい（driving が大きい）。p(1 − p) は境目でだけ 0 でない
const reaction = value * (1 - value) * (value - 0.5 + driving) + /* 揺らぎ */;
nextPhase[index] = Math.min(1, Math.max(0, value + change));
// 熱が広がり、新しく凍った分だけ熱（潜熱）が出る
nextTemperature[index] =
  temperature[index] + timestep * laplacian + parameters.latentHeat * (nextPhase[index] - value);
```

凍ると熱が出て、周りが温まると凍りにくくなります。\
外へ突き出た先端は熱が周りへ逃げやすいので速く進み、枝分かれが生まれます。\
`frostFlux` は、結晶の向き（6 方向）に沿った方が伸びやすくなる項です。\
窓の霜は、縁ほど冷たくなるように最初の温度を決め、縁と傷に氷の芽を置いています。

## 参考

- Janko Gravner, David Griffeath, "Modeling snow crystal growth II: A mesoscopic lattice map with plausible dynamics", _Physica D_ 237 (2008)（[著者公開原稿](https://www.math.ucdavis.edu/~gravner/papers/h2l.pdf)）
- Janko Gravner, David Griffeath, "Modeling snow-crystal growth: A three-dimensional mesoscopic approach", _Physical Review E_ 79 (2009)（[著者公開原稿](https://www.math.ucdavis.edu/static/research/infovault/gravner/Phy_Rev_E-79-2009.pdf)）
- Ryo Kobayashi, "Modeling and numerical simulations of dendritic crystal growth", _Physica D_ 63 (1993)（[DOI](<https://doi.org/10.1016/0167-2789(93)90120-P>)）

## ドキュメント

- [コードガイド](docs/code_guide.md) — 手を入れるときの決まり
- [数値仕様](docs/spec.md) — 式とプリセットの数値
- [検証と撮影](docs/validation.md) — CPU と GPU の比較・撮影の手順

## ライセンス

[LICENSE](LICENSE) を参照してください。
