/* 時間軸筆記的儲存位置（批次 2：儲存層）。
   頁面前綴 RN_PK（例如 m1sb-）放頁面偏好：view、span、mode…；
   筆記內容放在 RN_NK：custom、img、setup、tpl、role、mt、import-undo。
   第一份筆記 RN_NK 就是頁面前綴，舊資料不搬。
   這支要在 <head> 同步載入，頁面引擎讀 localStorage 之前就決定好 RN_NK。 */
(function(){
'use strict';
var RN=window.RNNote=window.RNNote||{};
RN.boot=function(pk){
  window.RN_PK=pk;window.RN_NK=pk;
};
})();
