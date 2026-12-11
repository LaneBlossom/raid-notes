# Raid Notes 稱號圖示：給繪圖 AI 的 prompt

## 怎麼用

1. 先把「共通風格」整段貼給 AI，請它記住。
2. 再一次貼一組（例如「坦」那幾個），請它每個稱號各畫一張。
3. 畫好後把檔名改成表格裡的「檔名」，例如 `tank.png`，整包丟給我就好。

## 共通風格（每次都先貼）

```
Design a set of game achievement badge icons. All icons must share the same style:
- Circular badge, flat vector style with a subtle inner shadow, thick clean outline, no text or letters anywhere.
- Transparent background, square canvas 512x512, badge fills ~90% of canvas, centered.
- One simple, bold symbol in the middle that is still readable when shrunk to 20x20 pixels. Avoid tiny details.
- Color theme per category (use it for the badge rim and background):
  Tank = blue (#2563eb), Healer = green (#16a34a), DPS = red (#dc2626),
  All-rounder = gold (#eab308), Single-job = purple (#7c3aed), Beginner = light green (#65a30d).
- Top-tier badges get a small star or laurel on the rim; normal badges do not.
- Fantasy MMO feel, playful and slightly humorous, but no copyrighted characters, logos, or game UI.
Output one PNG per icon, same lighting and same angle for all.
```

## 坦（藍）

| 稱號 | 檔名 | 中間畫什麼（prompt） |
|---|---|---|
| 護國神盾 | `tank.png` | A big sturdy kite shield standing upright, glowing edge. |
| 真・護國神盾（頂級） | `tank2.png` | Two crossed shields in front of a castle wall, small star on the rim. |

## 補（綠）

| 稱號 | 檔名 | 中間畫什麼（prompt） |
|---|---|---|
| 血條保母 | `pure.png` | A baby bottle filled with glowing green liquid, a heart-shaped health bar above it. |
| 預防勝於治療 | `shield.png` | A translucent bubble barrier around a small figure silhouette, raindrops bouncing off it. |
| 人間活菩薩 | `both.png` | A serene glowing halo floating above folded praying hands, soft light rays. |
| 救世主（頂級） | `heal4.png` | A phoenix-like bird of green-gold flame rising with wings spread, small star on the rim. |

## 輸出（紅）

| 稱號 | 檔名 | 中間畫什麼（prompt） |
|---|---|---|
| 再貪一下 | `melee2.png` | A hand reaching for one more coin from a pile while a red warning circle glows on the floor. |
| 專精千年殺 | `melee.png` | Two hands making a pointing "finger poke" gesture from behind, with a comic impact burst. |
| 你不要過來啊 | `range.png` | A bow and arrow aimed backwards while running footprints flee, a sweat drop. |
| 愛讀SB條 | `caster.png` | A long glowing cast bar being filled, a magic staff beside it. Do not write any letters on the bar. |
| 我其實挺猛? | `dps2.png` | A flexing arm with a small question mark floating above it. |
| 三路精通 | `dps3.png` | A sword, a bow, and a magic wand fanned out together like a hand of cards. |
| 包C戰神（頂級） | `dps13.png` | A warrior helmet with a crown on top and a pile of weapons behind it, small star on the rim. |

## 全能（金）

| 稱號 | 檔名 | 中間畫什麼（prompt） |
|---|---|---|
| 小水晶公 | `crys1.png` | A small single crystal shard glowing gold. |
| 水晶公（頂級） | `crys.png` | A tall crystal tower made of gold-blue crystal shards, small star on the rim. Do not draw any character or person. |

## 新手（嫩綠）

| 稱號 | 檔名 | 中間畫什麼（prompt） |
|---|---|---|
| 豆芽初見 | `sprout.png` | A tiny bean sprout with two leaves popping out of soil, cute and shy. |

## 單一職業（紫）

| 職業 | 稱號 | 檔名 | 中間畫什麼（prompt） |
|---|---|---|---|
| 騎士 | 給你一對翅膀 | `one-pld.png` | A pair of white angel wings unfolding behind a shield. |
| 戰士 | 自己奶自己 | `one-war.png` | A big axe with a green healing plus sign glowing on its blade. |
| 暗黑騎士 | 大劍就是浪漫 | `one-drk.png` | A huge dark greatsword planted in the ground with a purple aura and sparkles of romance. |
| 絕槍戰士 | 子彈不夠用 | `one-gnb.png` | A gunblade with an empty bullet cartridge falling out, one sad spark. |
| 白魔法師 | 無情投石機 | `one-whm.png` | A white flower petal being launched from a small catapult, comic motion lines. |
| 學者 | 仙女才是本體 | `one-sch.png` | A tiny glowing fairy sitting on top of an open book, the fairy is bigger and brighter than the book. |
| 占星術士 | 再吵不發牌 | `one-ast.png` | A hand holding a tarot card close to the chest, refusing to deal it, with a small grumpy puff cloud. |
| 賢者 | 浮游炮駕駛員 | `one-sge.png` | Four floating crystal blades orbiting around a small steering wheel. |
| 武僧 | 阿就打不到 | `one-mnk.png` | A fist punching at a boss silhouette that has moved away, with a "whoosh" miss trail and a sweat drop. |
| 龍騎士 | 跳跳虎 | `one-drg.png` | A spear jumping high into the sky leaving a long motion trail, cartoon "boing" spring under it. |
| 忍者 | 結印到抽筋 | `one-nin.png` | Two hands making a ninja hand seal, with little sweat drops and cramp lines. |
| 武士 | Hasaki! | `one-sam.png` | A katana mid-slash releasing a swirling wind blade. No character. |
| 釤鐮客 | 死神本人 | `one-rpr.png` | A large scythe with a ghostly skull-shaped wisp floating behind it. |
| 蝰蛇劍士 | もっと速く！ | `one-vpr.png` | Twin blades crossed, with heavy speed lines and a coiled snake silhouette. |
| 吟遊詩人 | 街頭藝人 | `one-brd.png` | A harp-bow next to an open hat on the ground with coins in it. |
| 機工士 | Warning!窩檸 | `one-mch.png` | A mechanical gun overheating, glowing red with steam and a flashing warning light. No characters, no text. |
| 舞者 | 舞伴死了就改嫁 | `one-dnc.png` | Two throwing rings (chakrams) with a broken heart and a new heart beside it, playful. |
| 黑魔法師 | 移動是什麼 | `one-blm.png` | A pointed wizard hat with feet glued to the ground by a magic circle, fire and ice orbs floating. |
| 召喚師 | 我的蠻神有點大 | `one-smn.png` | A small summoning book with a giant glowing silhouette of a summoned beast towering over it, comically oversized. |
| 赤魔法師 | 赤菩薩 | `one-rdm.png` | A rapier with a red halo above it and soft holy light. |
| 繪靈法師 | 慧玲法師 | `one-pct.png` | A paintbrush and palette with a magic circle painted in the air. |
