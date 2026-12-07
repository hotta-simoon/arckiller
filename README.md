# ArcKiller

Chrome のサイドパネルに、Arc のような「スペースの切り替え・フォルダで整理したブックマーク・重複しないタブ」を出す自作の拡張機能。

- 要件：[requirements.md](requirements.md)
- 設計と進捗：[docs/mvp-design.md](docs/mvp-design.md)

## 別の PC で使う

前提：Node.js（v20 以上）と git。Chrome に同じ Google アカウントでログインし、ブックマークの同期をオンにしておく。

リポジトリは非公開なので、先に GitHub CLI でログインしておく（GitHub はパスワードでの clone を受け付けない）。

```bash
brew install gh      # Mac。Windows は winget install GitHub.cli
gh auth login        # GitHub.com → HTTPS → Git の認証にも使う: Yes → ブラウザでログイン
gh repo clone hotta-simoon/arckiller
cd arckiller
npm install
npm run build
```

1. Chrome で `chrome://extensions` を開き、右上の「デベロッパーモード」をオンにする
2. 「パッケージ化されていない拡張機能を読み込む」で `dist` フォルダを選ぶ
3. 拡張機能の ID が `dijhgffbjjhdjfjanbldbceinnelciji` になっていることを確かめる（どの PC でも同じ）
4. `chrome://extensions/shortcuts` でショートカットを確かめる（Chrome が自動で割り当てないことがある）
5. サイドパネルを左に出す場合は、`chrome://settings/appearance` の「サイドパネル」で「左側に表示」

### 同期されるもの

| データ | 他の PC へ |
| --- | --- |
| スペース・フォルダ・ブックマーク | Chrome のブックマーク同期で届く |
| スペースとフォルダの色、開閉、設定 | 拡張機能の ID が同じなので、Chrome の同期で届く |
| タブとスペースの対応 | その PC だけ |

### 更新するとき

```bash
git pull
npm run build
```

そのあと `chrome://extensions` で ArcKiller の ↻ を押す。

## 開発

```bash
npm run build   # dist を作る
npm run watch   # 変更のたびに作り直す
npm test        # 単体テスト（vitest）
npm run check   # 型チェック（svelte-check）
```

`public/manifest.json` の `key` は拡張機能の ID を固定するための公開鍵。対になる秘密鍵 `arckiller-key.pem` はリポジトリに入れない（`.gitignore` 済み）。ウェブストアに出すときに使うので、なくさないよう手元に保管する。
