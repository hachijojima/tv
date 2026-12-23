# 17時の「ごじのうた」と「ごじすぎのうた」

2026年12月23日、17時の枠を2曲の連続放送に変更した。

1. **ごじのうた**: 17:00 JSTから、[VOCAL PASSION](https://www.youtube.com/@VOCALPASSION-no9hp/videos)の公開動画10本から1本を独立にランダム抽選して全尺で放送する。同じ曲が連日選ばれることもある。
2. **ごじすぎのうた**: 1曲目の終了直後から、これまで「ごじのうた」に入っていた27曲の中から1本を全尺で放送する。既存のシャッフルキューの選び方を引き継ぐ。

ライブラリのfamilyは、それぞれ `five_o_clock_song` と `after_five_o_clock_song`。既存27曲のID・動画情報・尺・権利欄は維持し、familyだけを移す。新しい10本の権利欄は未設定。公開画面・埋め込みのNOW/NEXTには番組名を表示し、管理画面では2つのfamilyを追加・編集・絞り込みできる。

動画はどちらも1本10分以内。2曲を途中で切らずに続けるため、SUNSETの判定には従来の17:00–17:10の予約時間を保ち、2曲の合計が10分を超える日はその終了まで延長する。重なった日のSUNSETは、従来と同じく17時の歌を優先して休止する。他の通常編成・DAWN・22:30のTOKYO RELAYの規則は引き継ぐ。

確定済みの番組表は、今後の17時枠だけを修正する。既に選ばれていた旧曲を2曲目として保持し、新曲1曲を前置する。追加尺に当たる通常番組の冒頭部分だけを消費し、残りの再生位置と枠終了時刻を保持する。全体の再抽選は行わない。

## VOCAL PASSIONの登録一覧

動画タブの全件一覧を確認し、Shorts・ライブタブがないこと、全10本が公開・埋め込み可能であることを確認した。全10本をtvの埋め込みプレーヤーでも実再生確認済み。

| 動画 | 尺 |
| --- | ---: |
| [スタンド・バイ・ミー](https://www.youtube.com/watch?v=q9KTi1TdBgM) | 2:53 |
| [キミロマン](https://www.youtube.com/watch?v=hL86PZXz7v8) | 2:57 |
| [マリーゴールド](https://www.youtube.com/watch?v=w_GX5i9s-84) | 5:08 |
| [Far Away](https://www.youtube.com/watch?v=KWBrMoaW5TY) | 3:40 |
| [おんがく♪MUSIC](https://www.youtube.com/watch?v=JjFgF8xoS5o) | 4:56 |
| [It's My Life](https://www.youtube.com/watch?v=gC0w-w5QCjk) | 4:38 |
| [Firework](https://www.youtube.com/watch?v=G9TzraGDaSs) | 5:08 |
| [チェリー](https://www.youtube.com/watch?v=rokJ9PaYIas) | 3:26 |
| [3月9日](https://www.youtube.com/watch?v=KNQJigTiMRs) | 4:26 |
| [Starting Now ～新しい私へ～](https://www.youtube.com/watch?v=NG0aJvk96hU) | 4:07 |

移行SQL: `supabase/migrations/0020_pair_five_o_clock_songs.sql`。
検証: `supabase/tests/paired-five-o-clock.mjs`。移行の原子性・再実行・既存番組表の保持と、389通りの日付・尺で2曲の順序、全尺、SUNSET優先処理、22:30枠、番組表の連続性を確認する。
