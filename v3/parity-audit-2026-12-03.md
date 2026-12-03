# v3.0 / v2.41 機能互換性確認（2026-12-03）

## 対象と分離
- 安定版: `index.html` (v2.41、保存キー `mahjongPrototypeV1`)
- v3統合プレビュー: `v3/play-v241-preview.html` (保存キー `mahjongV3Trial`)
- クラウドUI: `v3/cloud.html`
- 回帰テスト: `tests/v3-integrity.test.mjs`
- 既存の12半荘を含むクラウドデータ、安定版の保存領域、Supabaseスキーマは変更しない。

## コード上の確認
| 区分 | 確認結果 | 根拠 |
| --- | --- | --- |
| 対局・ロン/ツモ等の計算 | v2.41関数の同一性を自動テストで確認する設計 | `Parity preview preserves...` の `calcHand` セグメント比較 |
| ルール・精算 | v2.41関数の同一性を自動テストで確認する設計 | `MATCH_RULES` セグメント比較、ルールUIの存在検査 |
| 成績集計 | フィルタ関数の同一性を自動テストで確認する設計 | `statsReadFilters` セグメント比較 |
| Excel | Excel関連の一部関数の同一性、UIおよび `exportExcel()` の存在を検査 | `xlsLoad` と `xlsPeriodBounds` の比較 |
| ユーザーデータ保護 | v2.41とv3で保存キーを分離する設計 | `mahjongPrototypeV1` / `mahjongV3Trial` の検査 |
| クラウド同期 | 競合拒否、同期基準、復旧の単体試験が存在 | `tests/v3-integrity.test.mjs` |
| 端末間同期 | 手順書と隔離テスト用JSONが存在。実機確認は別途必要 | `v3/dual-device-manual-test.md` |

## 注意
これはリポジトリのソースと既存テスト定義の確認結果であり、今回の作業で実ブラウザや二端末で新たに実行・成功確認したという意味ではない。
同一性テストで覆われない Excel 全体、表示、端末依存の保存・復旧動作は実ブラウザ検証を継続する。

## 次の安全な手順
1. 隔離ブラウザで既存データが見えないことを確認し、統合プレビューの対局・成績・Excel・ルールの一連の操作を確認。
2. `v3/dual-device-manual-test.md` に従いテスト専用ルームだけを使用してPC・スマホ同期を確認。
3. 差分があればv3側のみ修正して回帰テストを追加。安定版の変更や本番切替はしない。
