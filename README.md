[English](README.en.md) | 日本語

# Snow & Frost

水蒸気から雪の結晶が育ち、冷えた窓に霜が広がるシミュレーションです。 \
雪には Gravner–Griffeath の格子モデル、霜には Kobayashi のフェーズフィールドモデルを使います。 \
4 つの画面から、氷の形と、その形をつくる水蒸気や温度の分布を観察できます。

**ブラウザで触る** \
[lab.elekibear.com/demos/snow-and-frost/](https://lab.elekibear.com/demos/snow-and-frost/)

|                                         |                                                            |
| --------------------------------------- | ---------------------------------------------------------- |
| ![雪の結晶 2D](docs/images/ui-ja.png)   | ![雪の結晶 3D](docs/images/crystal3d-dendrite-oblique.png) |
| **2D**　水蒸気から育つ六方向の枝        | **3D**　積層した六角格子に育つ樹枝                         |
| ![窓の霜](docs/images/frost-window.png) | ![冬の絵](docs/images/winter.png)                          |
| **窓の霜**　冷たい縁から伸びる細い枝    | **冬の絵**　月と雪景色の前を舞う結晶                       |

## できること

- **雪の結晶 2D**　樹枝・星・六角板など 5 種。氷の厚み、水蒸気の濃淡、拡大した六角格子を表示。
- **雪の結晶 3D**　板・樹枝・柱・角柱の先に板がついた形の 4 種。ドラッグで回転、ホイールで拡大。
- **窓の霜**　中央の 1 粒と、窓の縁や傷から育つ霜を切り替え。氷の割合と温度を観察。
- **冬の絵**　雪景色、育てた結晶が舞う雪、窓の霜を重ねて表示。各層を切り替え。
- 再生・停止・1 コマ進む・リセットに対応。Space／→／R で操作、M で画面を切り替え。

## 技術構成

- React 19、TypeScript、Vite
- WebGPU / WGSL で成長を計算し、Three.js で 3D の氷を描画
- Vitest、Prettier

## 起動方法

Node.js 24 以上と、WebGPU が使えるブラウザが必要です。

```bash
npm install
npm run dev
```

`http://127.0.0.1:5199/` を開きます。右上の JA / EN または `?lang=en` で言語を切り替えられます。 \
URL に `#crystal`、`#crystal3`、`#frost`、`#winter` を付けると各画面を直接開けます。

## フォルダ構成

```text
src/
  core/        CPU の計算式と対応する WGSL
  data/        結晶のプリセットと出典
  view2d/      雪の結晶 2D
  view3d/      雪の結晶 3D
  viewFrost/   窓の霜
  viewWinter/  冬の絵
  ui/          共通の操作部品
  shared/      WebGPU の処理、言語、色、キーボード操作
tests/         計算モデルのテスト
scripts/       CPU/GPU 比較と撮影
```

## コードの読みどころ

1. [core/crystal.ts](src/core/crystal.ts) で、拡散 → 凍結 → 付着 → 融解の順に読みます。GPU 版は [core/crystal.wgsl](src/core/crystal.wgsl) です。
2. [core/crystal3.ts](src/core/crystal3.ts) では、上下の拡散と、平面・上下の隣接数で変わる付着条件を追えます。
3. [core/frost.ts](src/core/frost.ts) では、氷の割合と温度を一緒に更新します。結晶方位によって界面が伸びる向きが変わります。
4. [data/presets.ts](src/data/presets.ts) と [data/presets3d.ts](src/data/presets3d.ts) で、形ごとの係数と出典を確認できます。

2D の凍結では、氷の隣にあるマスの水蒸気 `d` を薄い水の層 `b` と氷 `c` に分けます。氷になる割合が `κ` です。

```text
b ← b + (1 − κ)d
c ← c + κd
d ← 0
```

続く付着では、隣の氷が 1〜2 マスなら `b ≥ β` で凍ったマスになります。その後は水蒸気が結晶を回り込むため、枝先とくぼみで届く量に差が生まれます。

## 参考

- Gravner & Griffeath, _Modeling snow crystal growth II_, Physica D 237 (2008). [著者公開原稿](https://www.math.ucdavis.edu/~gravner/papers/h2l.pdf)
- Gravner & Griffeath, _Modeling snow-crystal growth: A three-dimensional mesoscopic approach_, Physical Review E 79 (2009). [著者公開原稿](https://www.math.ucdavis.edu/static/research/infovault/gravner/Phy_Rev_E-79-2009.pdf)
- Kobayashi, _Modeling and numerical simulations of dendritic crystal growth_, Physica D 63 (1993). [DOI](<https://doi.org/10.1016/0167-2789(93)90120-P>)

## ドキュメント

- [コードガイド](docs/code_guide.md)
- [式とプリセットの数値仕様](docs/spec.md)
- [検証結果と撮影手順](docs/validation.md)

## ライセンス

[MIT License](LICENSE)
