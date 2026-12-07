/**
 * Màn hình Kho (nhập / xuất kho nội bộ) — dùng api() của app.js.
 *  - PIN kho (quyền 'kho') chỉ thấy màn này; PIN bán hàng (chủ) vào từ nút "📦 Nhập / xuất kho" ở màn chính.
 *  - Chọn món + SL ngay trên máy, chỉ gọi server khi bấm Ghi phiếu (khoGhi) / Lưu sửa / Hủy phiếu (khoSua).
 *  - Mỗi lần bấm gửi kèm id: mạng chập chờn bấm lại cũng không ghi trùng (server nhớ id).
 *  - Phiếu gần đây: chạm 1 phiếu để mở ra sửa SL / bỏ món / hủy cả phiếu.
 */
var KHO = null;  // { sp: [{nhan, nhom, loai, ton}], phieu: [{ma, kieu, tg, nguoi, mon: [{nhan, sl, ghiChu}]}] }
var kp = null;   // phiếu đang làm: { kieu, sl: {nhan: n}, sua: null | {ma, cu: {nhan: n}, gc: {nhan: ghiChu}, gcGop}, id, dangGui }
var kDong = [];  // dòng món trên màn hình (theo thứ tự KHO.sp)

function khoMo() {
  man('kho');
  $('kThoat').hidden = localStorage.getItem('quyen') === 'kho'; // nhân viên kho không có màn bán hàng để về
  $('kNguoi').value = localStorage.getItem('nguoiKho') || '';
  var c = localStorage.getItem('khoData');
  if (c && !KHO) apDungKho(JSON.parse(c));
  if (!kp) khoMoi();
  taiKho();
}
function taiKho() {
  api('khoInit').then(function (k) { luuKho(k); })
    .catch(function (e) { if (!KHO) toast(e.message); });
}
function luuKho(k) {
  var d = { sp: k.sp, phieu: k.phieu };
  localStorage.setItem('khoData', JSON.stringify(d));
  apDungKho(d);
}
function apDungKho(d) { KHO = d; veMonKho(); vePhieuKho(); }

/** Phiếu mới (giữ kiểu Nhập/Xuất đang chọn). */
function khoMoi() {
  kp = { kieu: kp ? kp.kieu : 'nhap', sl: {}, sua: null, id: null };
  $('kGhiChu').value = ''; $('kTim').value = '';
  veKhung(); if (KHO) veMonKho();
}

/* ---------- Vẽ ---------- */
function veKhung() {
  var sua = kp.sua;
  $('kLbl').textContent = sua ? 'Đang sửa phiếu' : 'Phiếu mới';
  $('kMa').textContent = sua ? sua.ma : 'Nhập / xuất kho';
  $('kHuy').hidden = !sua; $('kBoSua').hidden = !sua;
  [].forEach.call($('kKieu').children, function (b) {
    b.classList.toggle('on', b.getAttribute('data-k') === kp.kieu);
    b.disabled = !!sua; // phiếu cũ giữ nguyên Nhập / Xuất
  });
  capNhatKho();
}
function veMonKho() {
  var box = $('kDs'), nhom = null; box.innerHTML = ''; kDong = [];
  KHO.sp.forEach(function (m, i) {
    if (m.nhom !== nhom) { nhom = m.nhom; var h = document.createElement('div'); h.className = 'nhom'; h.textContent = nhom; box.appendChild(h); }
    var r = document.createElement('div'); r.className = 'item kitem';
    r.innerHTML = '<div><div class="ten"></div><div class="gia kton"></div></div>' +
      '<div class="step"><button>−</button><input type="text" inputmode="numeric" enterkeyhint="done"><button>+</button></div>';
    r.querySelector('.ten').textContent = m.loai || m.nhom;
    var b = r.querySelectorAll('button'), inp = r.querySelector('input');
    b[0].onclick = function () { datSl(m.nhan, (kp.sl[m.nhan] || 0) - 1); };
    b[1].onclick = function () { datSl(m.nhan, (kp.sl[m.nhan] || 0) + 1); };
    inp.onfocus = function () { inp.select(); };
    inp.oninput = function () { datSl(m.nhan, Number(inp.value.replace(/\D/g, '')) || 0, true); };
    inp.onkeydown = function (e) { if (e.key === 'Enter') inp.blur(); };
    box.appendChild(r); kDong.push(r);
  });
  locMon(); capNhatKho();
}
function vePhieuKho() {
  var box = $('kPhieu'); box.innerHTML = '';
  if (!KHO.phieu.length) { box.innerHTML = '<div class="gia">Chưa có phiếu nào</div>'; return; }
  KHO.phieu.forEach(function (p) {
    var r = document.createElement('div'); r.className = 'kph' + (p.kieu === 'Xuất' ? ' xuat' : '');
    r.innerHTML = '<div><b></b><span class="kk"></span></div><div class="gia"></div><div class="gia km"></div>';
    r.querySelector('b').textContent = p.ma;
    r.querySelector('.kk').textContent = p.kieu;
    r.querySelector('.gia').textContent = p.tg + ' · ' + p.nguoi;
    r.querySelector('.km').textContent = p.mon.map(function (x) { return x.nhan.replace(' | ', ' ') + ' ×' + x.sl; }).join(', ');
    r.onclick = function () { moPhieuKho(p); };
    box.appendChild(r);
  });
}

/* ---------- Số lượng + kiểm tra ngay trên máy ---------- */
function datSl(nhan, n, dangGo) {
  kp.sl[nhan] = Math.max(0, Math.min(n, 99999)); kp.id = null; // nội dung đổi -> lần gửi sau là phiếu mới
  capNhatKho(dangGo ? nhan : null);
}
function monCua(nhan) { return KHO && KHO.sp.find(function (m) { return m.nhan === nhan; }); }
/** Lỗi của 1 món (xuất quá tồn / không theo dõi tồn); tồn khả dụng khi sửa phiếu xuất = tồn + SL cũ của phiếu. */
function loiMon(m) {
  var sl = kp.sl[m.nhan] || 0, cu = kp.sua ? (kp.sua.cu[m.nhan] || 0) : 0;
  if (kp.kieu !== 'xuat' || sl <= cu) return '';
  if (m.ton === null) return 'không theo dõi tồn';
  return sl - cu > m.ton ? 'chỉ còn ' + (m.ton + cu) : '';
}
function capNhatKho(dangGo) {
  if (!KHO || !kp) return;
  var tong = 0, coLoi = false;
  KHO.sp.forEach(function (m, i) {
    var r = kDong[i], sl = kp.sl[m.nhan] || 0, loi = loiMon(m), inp = r.querySelector('input');
    tong += sl; coLoi = coLoi || !!loi;
    if (dangGo !== m.nhan) inp.value = sl; // đang gõ ô này thì không ghi đè
    r.classList.toggle('on', sl > 0); r.classList.toggle('loi', !!loi);
    var t = r.querySelector('.kton');
    t.textContent = loi || (m.ton === null ? 'không theo dõi tồn' : 'tồn ' + m.ton +
      (sl ? ' → ' + (m.ton + (kp.kieu === 'xuat' ? -1 : 1) * (sl - (kp.sua ? (kp.sua.cu[m.nhan] || 0) : 0))) : ''));
  });
  var b = $('kGhi');
  $('kTong').textContent = tong + ' cái';
  b.disabled = kp.dangGui || coLoi || (!tong && !kp.sua);
  b.textContent = kp.dangGui ? 'Đang ghi…' : coLoi ? 'Vượt tồn' : kp.sua ? 'Lưu sửa' : kp.kieu === 'xuat' ? 'Ghi phiếu xuất' : 'Ghi phiếu nhập';
  b.className = 'btn ' + (kp.kieu === 'xuat' ? 'btn-xuat' : 'btn-main');
}
function locMon() {
  var q = boDau($('kTim').value), nhom = null;
  KHO.sp.forEach(function (m, i) {
    kDong[i].hidden = !!q && boDau(m.nhan).indexOf(q) < 0 && !(kp.sl[m.nhan] > 0);
  });
  [].forEach.call($('kDs').querySelectorAll('.nhom'), function (h) {
    var e = h.nextElementSibling, co = false;
    while (e && !e.classList.contains('nhom')) { co = co || !e.hidden; e = e.nextElementSibling; }
    h.hidden = !co;
  });
}
$('kTim').addEventListener('input', locMon);
$('kNguoi').addEventListener('input', function () {
  localStorage.setItem('nguoiKho', $('kNguoi').value.trim()); $('kNguoi').classList.remove('sai');
});
$('kGhiChu').addEventListener('input', function () { if (kp) kp.id = null; });
[].forEach.call($('kKieu').children, function (b) {
  b.onclick = function () { if (kp.sua) return; kp.kieu = b.getAttribute('data-k'); kp.id = null; veKhung(); };
});

/* ---------- Ghi / sửa / hủy ---------- */
function monGui() {
  var gc = $('kGhiChu').value.trim(), s = kp.sua;
  return Object.keys(kp.sl).filter(function (n) { return kp.sl[n] > 0; }).map(function (n) {
    // sửa phiếu mà không đổi ghi chú -> giữ ghi chú riêng từng món như cũ
    return { nhan: n, sl: kp.sl[n], ghiChu: s && gc === s.gcGop ? (s.gc[n] || '') : gc };
  });
}
function guiKho(huy) {
  var nguoi = $('kNguoi').value.trim();
  if (!nguoi) { $('kNguoi').classList.add('sai'); $('kNguoi').focus(); toast('⛔ Chưa ghi phiếu: thiếu Người thực hiện'); return; }
  var mon = huy ? [] : monGui();
  if (!huy && !mon.length) { toast(kp.sua ? 'Phiếu trống: muốn bỏ cả phiếu thì bấm Hủy phiếu' : 'Chưa chọn món nào'); return; }
  var p = kp; p.id = p.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
  var body = p.sua ? { id: p.id, ma: p.sua.ma, nguoi: nguoi, mon: mon, huy: !!huy } : { id: p.id, kieu: p.kieu, nguoi: nguoi, mon: mon };
  p.dangGui = true; capNhatKho(); $('kHuy').disabled = true;
  api(p.sua ? 'khoSua' : 'khoGhi', body).then(function (k) {
    p.dangGui = false; $('kHuy').disabled = false;
    luuKho(k);
    if (kp === p) khoMoi();
    hienKetQua(k.msg, true);
  }).catch(function (e) {
    p.dangGui = false; $('kHuy').disabled = false; capNhatKho();
    hienKetQua(e.message, false);
  });
}
function khoGhi() { guiKho(false); }
function khoHuyPhieu() { if (confirm('Hủy cả phiếu ' + kp.sua.ma + '? Tồn kho sẽ được trả lại như trước khi ghi phiếu.')) guiKho(true); }
function hienKetQua(msg, ok) {
  var e = $('kKq'); e.textContent = msg; e.className = 'card kkq ' + (ok ? 'ok' : 'sai'); e.hidden = false;
  if (navigator.vibrate) navigator.vibrate(ok ? 60 : [60, 60, 60]);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/** Mở phiếu cũ ra sửa. */
function moPhieuKho(p) {
  if (kp && kp.dangGui) return;
  if (kp && !kp.sua && Object.keys(kp.sl).some(function (n) { return kp.sl[n] > 0; }) &&
    !confirm('Bỏ phiếu đang chọn dở để mở phiếu ' + p.ma + '?')) return;
  var cu = {}, gc = {}, ds = [];
  p.mon.forEach(function (x) {
    cu[x.nhan] = (cu[x.nhan] || 0) + x.sl; gc[x.nhan] = x.ghiChu;
    if (x.ghiChu && ds.indexOf(x.ghiChu) < 0) ds.push(x.ghiChu);
  });
  kp = { kieu: p.kieu === 'Xuất' ? 'xuat' : 'nhap', sl: Object.assign({}, cu), sua: { ma: p.ma, cu: cu, gc: gc, gcGop: ds.join('; ') }, id: null };
  $('kGhiChu').value = kp.sua.gcGop; $('kTim').value = ''; $('kKq').hidden = true;
  veKhung(); locMon(); window.scrollTo({ top: 0, behavior: 'smooth' });
  toast('Đang sửa ' + p.ma + ': đổi SL (về 0 = bỏ món) rồi bấm Lưu sửa');
}
function khoBoSua() { khoMoi(); $('kKq').hidden = true; }
function khoThoat() { if (kp && kp.dangGui) return; kp = null; man('home'); }
/** Đang có phiếu chọn dở / đang gửi -> app.js hoãn tự tải bản mới. */
function khoBan() { return !!kp && (kp.dangGui || !!kp.sua || Object.keys(kp.sl).some(function (n) { return kp.sl[n] > 0; })); }
