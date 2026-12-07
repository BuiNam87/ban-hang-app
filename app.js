/**
 * App bán hàng: giao diện chạy sẵn trên máy, chỉ gọi server (Google Apps Script) khi cần:
 *  - init: bảng giá + tài khoản + thống kê (lưu cache, lần sau mở hiện ngay rồi cập nhật ngầm)
 *  - taoMa: cấp mã đơn (gọi ngầm ngay khi bấm Tạo đơn, không chặn màn hình)
 *  - luu: ghi đơn vào sheet DuLieuBanHang
 *  - kiemTra: hỏi số tiền bot Telegram đã báo về cho mã đơn (khi đang mở QR)
 * Màn hình Kho (nhập / xuất kho) ở kho.js. PIN kho (quyền 'kho') chỉ vào được màn Kho.
 */
var API = 'https://script.google.com/macros/s/AKfycbyJHWINKR4S8ANnk0cqKGxvDwEJLRFLQcP7YYbkZsCMHXX4FPN0_2uKf8g8VwESufMm/exec';
var DATA = null, don = null, dongSp = [];

function $(id) { return document.getElementById(id); }
function fmt(n) { return Number(n).toLocaleString('vi-VN'); }
function toast(t) { var e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(e._t); e._t = setTimeout(function () { e.hidden = true; }, 2800); }
function man(id) { $('home').hidden = id !== 'home'; $('form').hidden = id !== 'form'; $('kho').hidden = id !== 'kho'; }

/** Gọi API: POST text/plain (không bị chặn CORS). Sai PIN -> quay lại màn nhập PIN. */
function api(action, data) {
  var body = Object.assign({ pin: localStorage.getItem('pin') || '', action: action }, data || {});
  return fetch(API, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' })
    .then(function (r) { return r.json(); })
    .catch(function () { throw new Error('Không kết nối được, kiểm tra mạng rồi thử lại'); })
    .then(function (k) {
      if (k.ok) return k;
      if (k.loi === 'SAI_PIN') { localStorage.removeItem('pin'); localStorage.removeItem('quyen'); hoiPin('Mã PIN không đúng, nhập lại'); }
      throw new Error(k.loi === 'SAI_PIN' ? 'Sai mã PIN' : k.loi);
    });
}

/* ---------- Mã PIN ---------- */
function hoiPin(msg) {
  $('manChinh').hidden = true; $('qr').hidden = true; $('manPin').hidden = false;
  if (msg) $('pinMsg').textContent = msg;
  $('pinInput').value = ''; $('pinInput').focus();
}
function luuPin() {
  var p = $('pinInput').value.trim();
  if (!p) return;
  localStorage.setItem('pin', p);
  // Hỏi quyền của PIN: 'chu' (bán hàng + kho) hay 'kho' (chỉ màn Kho)
  api('quyen').then(function (k) {
    localStorage.setItem('quyen', k.quyen);
    $('manPin').hidden = true; khoiDong();
  }).catch(function (e) { if (e.message !== 'Sai mã PIN') $('pinMsg').textContent = e.message; });
}
$('pinInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') luuPin(); });

/* ---------- Khởi động: hiện cache ngay, tải mới ngầm ---------- */
function apDungDuLieu(d) {
  DATA = d;
  var sel = $('tk'), cu = sel.value;
  sel.innerHTML = '';
  d.tk.forEach(function (t, i) { var o = document.createElement('option'); o.value = i; o.textContent = t.goiNho || (t.nh + ' - ' + t.stk); sel.appendChild(o); });
  if (cu && cu < d.tk.length) sel.value = cu;
  $('btnTao').disabled = !d.sp.length || !d.tk.length;
  if (d.stats) hienThongKe(d.stats);
  veDsKhach();
  d.tk.forEach(function (t) { new Image().src = qrUrl(t, 0, ''); }); // làm nóng kết nối tới vietqr
}
function hienThongKe(s) { $('stats').textContent = 'Hôm nay: ' + s.soDon + ' đơn · ' + fmt(s.tong) + ' đ'; }

function khoiDong() {
  if (!localStorage.getItem('pin')) { hoiPin(); return; }
  $('manChinh').hidden = false;
  if (localStorage.getItem('quyen') === 'kho') { $('stats').hidden = true; khoMo(); return; } // nhân viên kho: chỉ màn Kho
  var cache = localStorage.getItem('data');
  if (cache) { apDungDuLieu(JSON.parse(cache)); khoiPhucDon(); }
  taiDuLieu(!!cache);
}
/** Tải bảng giá (kèm tồn kho) + tài khoản + khách từ server; gọi lúc mở app và sau mỗi đơn xong / hủy. */
function taiDuLieu(coCache) {
  api('init').then(function (k) {
    var d = { sp: k.sp, tk: k.tk, stats: k.stats, kh: k.kh || [] };
    localStorage.setItem('data', JSON.stringify(d));
    if (!don) { apDungDuLieu(d); khoiPhucDon(); } else { DATA.tk = d.tk; DATA.kh = d.kh; hienThongKe(d.stats); veDsKhach(); }
    if (!k.sp.length) toast('Chưa có sản phẩm ở sheet BangGia');
  }).catch(function (e) {
    if (coCache) return; // có dữ liệu cũ thì vẫn dùng được, lỗi mạng tạm thời bỏ qua
    if (e.message.indexOf('PIN') >= 0) { localStorage.removeItem('pin'); hoiPin(e.message); } else toast(e.message);
  });
}

/* ---------- Nhớ đơn đang làm dở trên máy: F5 / tắt app mở lại vẫn còn đơn để Hủy hoặc thu tiền tiếp ---------- */
function nhoDon() {
  if (!don) { localStorage.removeItem('donDo'); return; }
  localStorage.setItem('donDo', JSON.stringify({ ma: don.ma, sl: don.sl, gia: don.gia, kh: don.kh, tk: $('tk').value,
    coTrenSheet: !!don.coTrenSheet, daNhan: don.daNhan || 0, qr: !$('qr').hidden }));
}
function khoiPhucDon() {
  var s = localStorage.getItem('donDo');
  if (don || !s || !DATA) return;
  var o = JSON.parse(s);
  don = { ma: o.ma || '', sl: o.sl || {}, gia: o.gia || {}, kh: o.kh || { ten: '', sdt: '' }, coTrenSheet: o.coTrenSheet, daNhan: o.daNhan };
  if (o.tk < DATA.tk.length) $('tk').value = o.tk;
  $('khSdt').value = don.kh.sdt; $('khTen').value = don.kh.ten;
  $('ma').textContent = don.ma || 'đang lấy mã…';
  veSanPham(); man('form');
  if (!don.ma) layMa(don);
  else if (o.qr && don.tong > 0) xuatQr(); // đang mở QR -> mở lại, dò tiền tiếp
  toast('Đã mở lại đơn đang làm dở' + (don.ma ? ' ' + don.ma : ''));
}

/* ---------- Tạo đơn ---------- */
function taoDon() {
  don = { ma: '', sl: {}, gia: {}, kh: { ten: '', sdt: '' } }; // gia: giá sửa riêng cho đơn này (theo tên SP), không có -> giá bảng
  $('ma').textContent = 'đang lấy mã…'; $('tk').value = 0;
  $('khSdt').value = ''; $('khTen').value = ''; tuDien = '';
  veSanPham(); man('form');
  layMa(don);
}
function layMa(d) {
  api('taoMa').then(function (k) {
    if (don !== d) return; // đơn đã hủy
    d.ma = k.ma; $('ma').textContent = k.ma; capNhat();
  }).catch(function (e) {
    if (don !== d) return;
    $('ma').textContent = 'lỗi – chạm để thử lại'; $('ma').onclick = function () { $('ma').onclick = null; $('ma').textContent = 'đang lấy mã…'; layMa(d); };
    toast(e.message);
  });
}

function veSanPham() {
  var box = $('ds'), nhom = null; box.innerHTML = ''; dongSp = [];
  DATA.sp.forEach(function (p, i) {
    if (p.nhom !== nhom) { nhom = p.nhom; var h = document.createElement('div'); h.className = 'nhom'; h.textContent = nhom; box.appendChild(h); }
    var r = document.createElement('div'); r.className = 'item';
    r.innerHTML = '<div><div class="ten"></div><div class="gia"></div></div><div class="step"><button>−</button><span>0</span><button>+</button></div><div class="tt">—</div>';
    r.querySelector('.ten').textContent = p.loai || p.nhom;
    if (p.ton !== null && p.ton !== undefined) { // có theo dõi kho -> hiện "còn X", hết hàng tô đỏ (vẫn cho bán)
      var t = document.createElement('span'); t.className = 'ton' + (p.ton <= 0 ? ' het' : '');
      t.textContent = p.ton <= 0 ? 'hết hàng' : 'còn ' + p.ton; r.querySelector('.ten').appendChild(t);
    }
    r.querySelector('.gia').onclick = function () { suaGia(i); };
    var b = r.querySelectorAll('button');
    b[0].onclick = function () { doiSl(i, -1); }; b[1].onclick = function () { doiSl(i, 1); };
    box.appendChild(r); dongSp.push(r); hienGia(i);
  });
  capNhat();
}

/* ---------- Giá không cố định: chạm vào giá để sửa riêng cho đơn này ---------- */
function giaCua(p) { return (don && don.gia[p.ten]) || p.gia; }
function hienGia(i) {
  var p = DATA.sp[i], o = dongSp[i].querySelector('.gia'), g = giaCua(p);
  o.textContent = fmt(g) + ' đ ✎';
  o.classList.toggle('doi', g !== p.gia); // khác giá bảng -> tô màu cho dễ thấy
}
function suaGia(i) {
  var p = DATA.sp[i], o = dongSp[i].querySelector('.gia');
  if (o.querySelector('input')) return;
  o.innerHTML = '<input type="text" inputmode="numeric" enterkeyhint="done">';
  var inp = o.firstChild; inp.value = giaCua(p); inp.focus(); inp.select();
  inp.onclick = function (e) { e.stopPropagation(); };
  inp.onkeydown = function (e) { if (e.key === 'Enter') inp.blur(); };
  inp.onblur = function () {
    var cu = giaCua(p), moi = Number(String(inp.value).replace(/\D/g, '')); // "1.350.000" -> 1350000
    if (moi > 0 && moi !== cu) {
      if (moi === p.gia) delete don.gia[p.ten]; else don.gia[p.ten] = moi;
      canLuuLai();
    }
    hienGia(i); capNhat();
  };
}

function doiSl(i, d) { var k = DATA.sp[i].ten; don.sl[k] = Math.max(0, (don.sl[k] || 0) + d); canLuuLai(); capNhat(); }
/** Đơn đổi (số lượng / tài khoản) -> lần Xuất QR sau ghi đè lại trên sheet. */
function canLuuLai() { if (don) { don.luu = null; don.daLuu = false; } }
$('tk').addEventListener('change', function () { canLuuLai(); nhoDon(); });

/* ---------- Khách hàng: gõ SĐT khách cũ -> tự điền tên; gõ tên khách cũ -> tự điền SĐT ----------
 * DATA.kh = [[sdt, ten]] lấy từ sheet KhachHang lúc init (có thể thiếu 1 trong 2).
 * Thiếu 1 trong 2 thì cứ gõ thêm: đơn trả xong, server tự bổ sung vào khách đó. */
var tuDien = ''; // ô đang do app tự điền: 'ten' | 'sdt' (gõ lại ô nguồn thì ô này được thay theo)
function boDau(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
}
function dienKhach(nguon) {
  if (!don) return;
  var sdt = $('khSdt').value.replace(/\D/g, ''), ten = boDau($('khTen').value), ds = (DATA && DATA.kh) || [];
  var laSdt = nguon === 'sdt', dich = laSdt ? 'khTen' : 'khSdt', loai = laSdt ? 'ten' : 'sdt';
  var tim = ds.filter(function (k) { return laSdt ? (sdt && k[0] === sdt && k[1]) : (ten && boDau(k[1]) === ten && k[0]); });
  if (tuDien === nguon) tuDien = ''; // người dùng sửa ô đã tự điền -> thành của họ
  var gt = tim.length === 1 ? tim[0][laSdt ? 1 : 0] : ''; // trùng tên nhiều khách -> không đoán
  if (gt && (!$(dich).value || tuDien === loai)) { $(dich).value = gt; tuDien = loai; }
  else if (!gt && tuDien === loai) { $(dich).value = ''; tuDien = ''; }
  don.kh = { sdt: $('khSdt').value.trim(), ten: $('khTen').value.trim() };
  canLuuLai(); nhoDon();
}
$('khSdt').addEventListener('input', function () { dienKhach('sdt'); });
$('khTen').addEventListener('input', function () { dienKhach('ten'); });
/** Gợi ý tên khách cũ khi gõ ô Tên. */
function veDsKhach() {
  $('dsKhach').innerHTML = ((DATA && DATA.kh) || []).filter(function (k) { return k[1]; })
    .map(function (k) { var o = document.createElement('option'); o.value = k[1]; if (k[0]) o.label = k[0]; return o.outerHTML; }).join('');
}

function capNhat() {
  var tong = 0;
  DATA.sp.forEach(function (p, i) {
    var sl = don.sl[p.ten] || 0, tt = sl * giaCua(p), r = dongSp[i]; tong += tt;
    r.querySelector('.step span').textContent = sl;
    r.querySelector('.tt').textContent = tt ? fmt(tt) : '—';
    r.classList.toggle('on', sl > 0);
  });
  don.tong = tong; $('tong').textContent = fmt(tong) + ' đ';
  $('btnQr').disabled = tong <= 0 || !don.ma;
  nhoDon();
}

/* ---------- QR + lưu ---------- */
function qrUrl(t, tien, ma) {
  return 'https://img.vietqr.io/image/' + encodeURIComponent(t.nh) + '-' + encodeURIComponent(t.stk) +
    '-qr_only.png?amount=' + tien + '&addInfo=' + encodeURIComponent(ma) + '&accountName=' + encodeURIComponent(t.ten);
}
function xuatQr() {
  veQr();
  $('qOk').hidden = true; $('qr').hidden = false;
  batDauDo();
  baoManHinh(true); nhoDon();
  luuDonHienTai().catch(function (e) { toast('Chưa lưu được đơn: ' + e.message); }); // lưu đơn ngay để bot khớp được tiền
}

/** Màn hình khách (điện thoại cũ mở khach.html): báo đơn đang hiện QR, hoặc xóa khi xong / hủy / sửa đơn. */
function baoManHinh(hien) {
  if (!don || !don.ma) return;
  if (!hien && !don.manHinh) return; // chưa từng hiện thì không cần xóa
  don.manHinh = hien;
  var t = DATA.tk[$('tk').value];
  api('hienQr', { qr: hien ? { ma: don.ma, tong: don.tong, nh: t.nh, stk: t.stk, ten: t.ten } : null })
    .catch(function () {}); // màn hình khách chỉ là phụ, lỗi mạng không làm phiền người bán
}
/** Vẽ QR cho số tiền CÒN THIẾU (khách đã chuyển một phần thì QR tự đổi sang phần còn lại, giữ nguyên mã đơn). */
function veQr() {
  var t = DATA.tk[$('tk').value], nhan = don.daNhan || 0, con = Math.max(don.tong - nhan, 0);
  $('qImg').src = qrUrl(t, con, don.ma);
  $('qLbl').textContent = nhan > 0 ? 'Đã nhận ' + fmt(nhan) + ' đ · quét để chuyển nốt' : 'Quét để thanh toán';
  $('qTien').textContent = fmt(con) + ' đ'; $('qMa').textContent = 'Nội dung: ' + don.ma;
  $('qNh').textContent = t.nh; $('qStk').textContent = t.stk; $('qTen').textContent = t.ten;
  if (nhan > 0) hienCk('thieu', con);
}
function dongQr() { dungDo(); $('qr').hidden = true; baoManHinh(false); nhoDon(); }

/* ---------- Dò thanh toán: bot Telegram báo giao dịch về server, app hỏi lại mỗi 3 giây ---------- */
var doTT = null; // phiên dò đang chạy: { ma, tien, het, timer }
function batDauDo() {
  dungDo();
  var phien = doTT = { ma: don.ma, tien: don.tong, het: Date.now() + 15 * 60000 };
  if (don.daNhan > 0) hienCk('thieu', don.tong - don.daNhan); else hienCk('cho');
  (function hoi() {
    if (doTT !== phien) return;
    if (Date.now() > phien.het) { hienCk('dung'); return; }
    api('kiemTra', { ma: phien.ma }).then(function (k) {
      if (doTT !== phien) return;
      if (k.nhan >= phien.tien) return thanhToanXong(k.nhan);
      if (k.nhan > 0 && k.nhan !== don.daNhan) { don.daNhan = k.nhan; veQr(); } // nhận một phần -> QR phần còn lại
      phien.timer = setTimeout(hoi, 3000);
    }).catch(function (e) {
      if (doTT !== phien) return;
      if (e.message.indexOf('PIN') >= 0) return dungDo();
      phien.timer = setTimeout(hoi, 5000); // mất mạng tạm thời -> thử lại chậm hơn
    });
  })();
}
function dungDo() { if (doTT) clearTimeout(doTT.timer); doTT = null; }
function hienCk(kieu, thieu) {
  var el = $('qCk');
  el.className = 'ck ' + kieu; el.onclick = null;
  $('qCkTxt').textContent = kieu === 'thieu' ? 'Còn thiếu ' + fmt(thieu) + ' đ · đang chờ chuyển nốt…'
    : kieu === 'dung' ? 'Đã dừng tự dò · chạm để dò tiếp' : 'Đang chờ khách chuyển khoản…';
  if (kieu === 'dung') el.onclick = batDauDo;
}
function thanhToanXong(nhan) {
  dungDo();
  $('qOkM').textContent = fmt(nhan) + ' đ'; $('qOkS').textContent = 'Đang lưu đơn ' + don.ma + '…';
  $('qOk').hidden = false;
  if (navigator.vibrate) navigator.vibrate([80, 60, 180]);
  luuDonHienTai().then(function (k) { $('qOkS').textContent = 'Đã lưu đơn ' + k.ma + ' vào sheet'; })
    .catch(function (e) { $('qOkS').textContent = e.message + ' · bấm Xong để lưu lại'; });
}
function xongThanhToan() {
  if (don.daLuu) return veHome();
  var b = $('btnOk'); b.disabled = true; $('qOkS').textContent = 'Đang lưu đơn…';
  luuDonHienTai().then(function (k) { b.disabled = false; veHome('Đã lưu đơn ' + k.ma); })
    .catch(function (e) { b.disabled = false; $('qOkS').textContent = e.message; });
}

/* ---------- Lưu đơn: lúc Xuất QR (server ghi đè nếu đã có), khi nhận đủ tiền, khi bấm Đã xong (xong = đã thu tay) ---------- */
function luuDonHienTai(xong) {
  var d = don;
  if (d.luu && !xong) return d.luu; // đã lưu / đang lưu bản này -> dùng lại, không gửi trùng
  var items = DATA.sp.filter(function (p) { return d.sl[p.ten] > 0; }).map(function (p) { return { ten: p.ten, sl: d.sl[p.ten], gia: d.gia[p.ten] || p.gia }; });
  var luu = d.luu = api('luu', { don: { ma: d.ma, tk: DATA.tk[$('tk').value].goiNho, items: items, kh: d.kh, xong: !!xong } }).then(function (k) {
    d.coTrenSheet = true; if (don === d) nhoDon();
    if (d.luu === luu) d.daLuu = true;
    hienThongKe(k.stats); return k;
  }, function (e) { if (d.luu === luu) d.luu = null; throw e; });
  return luu;
}
function veHome(msg) {
  baoManHinh(false); localStorage.removeItem('donDo'); // đơn đã xong / hủy -> không mở lại nữa
  if (canTaiLai) { setTimeout(function () { location.reload(); }, 800); return; } // có bản mới tải về lúc đang lập đơn (đợi báo màn hình khách xong)
  dungDo(); $('qr').hidden = true; $('qOk').hidden = true; don = null; man('home'); if (msg) toast(msg);
  taiDuLieu(true); // cập nhật tồn kho + danh sách khách sau đơn vừa xong
}

function daXong() {
  var b = $('btnXong'); b.disabled = true; b.textContent = 'Đang lưu…';
  luuDonHienTai(true).then(function (k) {
    b.disabled = false; b.textContent = '✓ Đã xong';
    veHome('Đã lưu đơn ' + k.ma + ' · ' + fmt(k.tong) + ' đ');
  }).catch(function (e) { b.disabled = false; b.textContent = '✓ Đã xong'; toast(e.message); });
}

/** Hủy: đơn đã lưu lúc xuất QR thì xóa trên sheet (server chặn nếu khách đã chuyển tiền). */
function huy() {
  var d = don;
  if (!confirm('Hủy đơn ' + (d.ma || '') + '?')) return;
  Promise.resolve(d.luu).catch(function () {}).then(function () {
    return d.coTrenSheet ? api('huy', { ma: d.ma }) : null;
  }).then(function (k) {
    if (k) hienThongKe(k.stats);
    if (don === d) veHome('Đã hủy đơn ' + d.ma);
  }).catch(function (e) { toast(e.message); });
}

/* Có bản app mới -> tự tải lại 1 lần (đang lập dở đơn thì đợi về màn hình chính, không mất đơn). */
var canTaiLai = false;
if ('serviceWorker' in navigator) {
  var coBanCu = !!navigator.serviceWorker.controller; // lần cài đầu tiên thì không cần tải lại
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (!coBanCu) return;
    if (don || (typeof khoBan === 'function' && khoBan())) canTaiLai = true; else location.reload();
  });
  navigator.serviceWorker.register('sw.js');
}
window.addEventListener('DOMContentLoaded', khoiDong); // đợi kho.js nạp xong
