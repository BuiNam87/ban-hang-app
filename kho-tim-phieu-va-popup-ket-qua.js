/**
 * Màn hình Kho — phần phụ (dùng biến / hàm của kho.js, app.js):
 *  - Ô tìm phiếu cũ để sửa / hủy: gõ mã (NK0005, hoặc chỉ "5"), tên món, người… -> danh sách thả xuống, chạm để mở.
 *  - Popup kết quả sau khi ghi / sửa / hủy: bảng Món | SL | Tồn trước → sau; lỗi thì liệt kê từng lỗi.
 */
var K_TOI_DA = 8; // số phiếu hiện khi chưa gõ gì

/* ---------- Tìm phiếu cũ ---------- */
function chuoiTimPhieu(p) {
  return boDau([p.ma, p.ma.replace(/^(NK|XK)0*/, ''), p.kieu, p.tg, p.nguoi].concat(p.mon.map(function (x) { return x.nhan; })).join(' '));
}
function vePhieuKho() {
  var box = $('kPhieu'), q = boDau($('kTimPhieu').value.trim());
  box.innerHTML = '';
  if (!KHO) return;
  var ds = KHO.phieu.filter(function (p) { return !q || chuoiTimPhieu(p).indexOf(q) >= 0; });
  var het = ds.length;
  ds = ds.slice(0, q ? 30 : K_TOI_DA);
  if (!ds.length) {
    box.innerHTML = '<div class="kph gia">' + (KHO.phieu.length ? 'Không có phiếu nào khớp' : 'Chưa có phiếu nào') + '</div>';
  }
  ds.forEach(function (p) {
    var r = document.createElement('div'); r.className = 'kph' + (p.kieu === 'Xuất' ? ' xuat' : '');
    r.innerHTML = '<div><b></b><span class="kk"></span></div><div class="gia km"></div>';
    r.querySelector('b').textContent = p.ma;
    r.querySelector('.kk').textContent = p.kieu + ' · ' + p.tg + ' · ' + p.nguoi;
    r.querySelector('.km').textContent = p.mon.map(function (x) { return x.nhan.replace(' | ', ' ') + ' ×' + x.sl; }).join(', ');
    // mousedown (trước blur của ô tìm) để chạm 1 lần là mở được
    r.onmousedown = function (e) { e.preventDefault(); chonPhieu(p); };
    box.appendChild(r);
  });
  if (het > ds.length) {
    var m = document.createElement('div'); m.className = 'kph gia';
    m.textContent = 'Còn ' + (het - ds.length) + ' phiếu nữa — gõ mã để tìm';
    box.appendChild(m);
  }
}
function chonPhieu(p) {
  $('kTimPhieu').value = ''; $('kPhieu').hidden = true; $('kTimPhieu').blur();
  moPhieuKho(p);
}
$('kTimPhieu').addEventListener('focus', function () { vePhieuKho(); $('kPhieu').hidden = false; });
$('kTimPhieu').addEventListener('input', function () { vePhieuKho(); $('kPhieu').hidden = false; });
$('kTimPhieu').addEventListener('blur', function () { $('kPhieu').hidden = true; });
$('kTimPhieu').addEventListener('keydown', function (e) {
  if (e.key !== 'Enter' || !KHO) return;
  var q = $('kTimPhieu').value.trim().toUpperCase().replace(/^PN(?=\d)/, 'NK').replace(/^PX(?=\d)/, 'XK'), qd = boDau(q);
  var dung = KHO.phieu.filter(function (p) { return p.ma === q; });
  var khop = dung.length ? dung : KHO.phieu.filter(function (p) { return chuoiTimPhieu(p).indexOf(qd) >= 0; });
  if (khop.length === 1) chonPhieu(khop[0]);
  else toast(khop.length ? 'Có ' + khop.length + ' phiếu khớp — chạm để chọn' : 'Không có phiếu nào khớp');
});

/* ---------- Popup kết quả ---------- */
function oChu(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; e.textContent = txt; return e; }
/** "24 → 25" (null = không theo dõi tồn). */
function chuTon(a, b) { return (a === null ? '—' : a) + ' → ' + (b === null ? '—' : b); }

/** k: kết quả server { ma, viec, kieu, tg, nguoi, bang } (ok) hoặc câu báo lỗi (chuỗi). */
function hienKetQua(k, ok) {
  var noi = $('kpNoi'); noi.innerHTML = '';
  $('kpIcon').className = 'kpi' + (ok ? '' : ' sai');
  $('kpIcon').textContent = ok ? '✓' : '!';
  if (ok) {
    $('kpTieuDe').textContent = (k.viec === 'huy' ? 'Đã hủy phiếu ' : k.viec === 'sua' ? 'Đã sửa phiếu ' : 'Đã ghi phiếu ') + k.ma;
    $('kpPhu').textContent = k.kieu + ' kho · ' + k.tg + ' · ' + k.nguoi;
    noi.appendChild(bangKetQua(k));
  } else {
    var s = String(k || 'Có lỗi'), loi = s.indexOf('CHƯA GHI PHIẾU') >= 0;
    $('kpTieuDe').textContent = loi ? 'Chưa ghi phiếu' : 'Chưa lưu được';
    $('kpPhu').textContent = loi ? 'Phiếu chưa có hiệu lực — sửa lại rồi bấm lại' : '';
    var ul = oChu('ul', 'kloi', '');
    s.replace(/^.*?CHƯA GHI PHIẾU \(không có hiệu lực\) — /, '').replace(/^[⚠ℹ⛔]\s*/, '').split('; ')
      .forEach(function (x) { ul.appendChild(oChu('li', '', x)); });
    noi.appendChild(ul);
  }
  $('kOv').hidden = false;
  if (navigator.vibrate) navigator.vibrate(ok ? 60 : [60, 60, 60]);
}
function bangKetQua(k) {
  var t = document.createElement('table'); t.className = 'kbang';
  var h = t.insertRow();
  ['Món', 'SL', 'Tồn kho'].forEach(function (x, i) { var c = oChu('th', i ? 'so' : '', x); h.appendChild(c); });
  var nhap = k.kieu === 'Nhập', tong = 0;
  (k.bang || []).forEach(function (d) {
    var r = t.insertRow();
    r.insertCell().textContent = d.nhan.replace(' | ', ' ');
    var sl = r.insertCell(); sl.className = 'so';
    sl.textContent = k.viec === 'ghi' ? (nhap ? '+' : '−') + d.moi : d.cu + ' → ' + d.moi;
    var ton = r.insertCell(), doi = (d.sau || 0) - (d.truoc || 0);
    ton.className = 'so ' + (doi > 0 ? 'tang' : doi < 0 ? 'giam' : '');
    ton.textContent = chuTon(d.truoc, d.sau);
    tong += d.moi;
  });
  if (k.viec !== 'huy') {
    var f = t.insertRow(); f.className = 'ktong';
    f.insertCell().textContent = 'Tổng trong phiếu';
    var c = f.insertCell(); c.className = 'so'; c.textContent = tong;
    f.insertCell();
  }
  return t;
}
function dongKq() { $('kOv').hidden = true; }
$('kOv').addEventListener('click', function (e) { if (e.target === $('kOv')) dongKq(); });
