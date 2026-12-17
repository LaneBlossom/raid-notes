# #rnFoods 產生方式（bis-check.html）

在一個暫存資料夾執行，腳本讀同資料夾的下載檔：

1. 下載 XIVAPI ffxiv-datamining `csv/en/{Item,ItemAction,ItemFood,BaseParam}.csv`、`csv/ja/Item.csv`（存成 `ja-Item.csv`）。
2. 下載 beherw/FFXIV_Market `tw_dataminer/output/tw-items.json`（繁中名稱；沒有名稱代表繁中服 7.3 還沒有）。
3. 原表食物：XivGear static-bis-sets 各職 `ultimate/tea.json`（存成 `xg-<job>.json`，commit 同 bis-check.html 內連結）、ふうcだよ gearset 頁（`fuu/<id>.html`，id 列在 `fuu-ids.txt`）、Etro DRG 套裝 food 596 = 39872。
4. `node fooddb.mjs && node fuuparse.mjs && node mapfoods.mjs`，把 `rnFoods.json` 貼進 `<script id="rnFoods">`。

規則：食物加成 = min(上限, floor((裝備加成 + 等級基礎) × %))；信念、信仰用主屬性基礎，其他用副屬性基礎。
原表用的 7.4 食物繁中服沒有時，換成繁中服同屬性順序、裝等最高的食物，並在 `later` 留原表食物。
零式（cruiser）食物仍由喵叔分享連結解碼。
