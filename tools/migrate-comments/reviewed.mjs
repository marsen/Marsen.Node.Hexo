// 逐則看過的結果。匯出檔裡不在這份清單的留言會標「新的，要人看過」，並擋下寫入

const TEST = 'Marsen 自己的測試留言';
const NOT_FOUND_PAGE = '404 頁不屬於任何文章，內容是已解決的故障回報，留在匯出備份';

/** Disqus 留言編號 → 搬不搬 */
export const DISQUS_REVIEWED = {
  3706962010: { move: true, reason: '真人留言' },
  4141367402: { move: true, reason: '真人留言' },
  4509119363: { move: true, reason: '真人留言' },
  4514933303: { move: true, reason: '真人留言，回覆上一則' },
  4941368706: { move: true, reason: '補充資料' },
  5688918858: { move: false, reason: TEST },
  5813306667: { move: false, reason: NOT_FOUND_PAGE },
  5818745270: { move: false, reason: NOT_FOUND_PAGE },
  5818746688: { move: false, reason: NOT_FOUND_PAGE },
  5818769819: { move: false, reason: NOT_FOUND_PAGE },
  6671203980: { move: true, reason: '真人留言' },
  6673320662: { move: true, reason: '真人留言' },
};

/** Gitalk 的 issue。move 為 true 的由 Marsen 在網頁轉成 Discussion，腳本只補標題和 sha1 */
export const GITALK_ISSUES = [
  { issue: 4, slug: '2021/book_tdd_by_example', move: false, reason: TEST },
  { issue: 84, slug: '2022/golang_di_WIRE_and_Goland_setting', move: true, reason: '跟著 issue 轉換' },
  { issue: 102, slug: '2023/websocket', move: true, reason: '跟著 issue 轉換' },
  { issue: 136, slug: '2025/ai-breezyvoice', move: true, reason: '跟著 issue 轉換' },
];
