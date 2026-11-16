#pragma once
#include <pgmspace.h>

const char WIFI_PORTAL_HTML[] PROGMEM = R"rawliteral(<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>MochiNote - Pengaturan Wi-Fi</title>
<style>
:root{
  --bg:#F6F5F0;
  --card:#FFFFFF;
  --surf:#EEF0ED;
  --ink:#16191D;
  --muted:#4B5563;
  --border:#DCE1E7;
  --ctrl:#6B7280;
  --acc:#0B7A57;
  --acc-h:#085C41;
  --acc-ink:#075E43;
  --acc-soft:#E6F4EF;
  --warn-ink:#92400E;
  --warn-soft:#FEF3C7;
  --err:#B91C1C;
  --err-soft:#FEF2F2;
  --rad:14px;
  --rad-sm:10px;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:var(--bg);color:var(--ink);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.45;-webkit-font-smoothing:antialiased}
button,input{font:inherit;color:inherit}
:focus-visible{outline:3px solid var(--acc);outline-offset:2px}
.wrap{max-width:780px;margin:0 auto;padding:16px 14px 36px}
.top{background:var(--card);border:1px solid var(--border);border-radius:var(--rad);padding:16px;margin-bottom:14px}
.brand-row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:12px;min-width:0}
.logo{width:42px;height:42px;border-radius:50%;background:var(--acc);color:#fff;display:grid;place-items:center;flex:0 0 auto}
.brand h1{margin:0;font-size:1.2rem;font-weight:700;letter-spacing:-0.01em}
.brand p{margin:2px 0 0;font-size:.875rem;color:var(--muted)}
.pill{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;font-size:.8125rem;font-weight:600;white-space:nowrap}
.pill.ok{background:var(--acc-soft);color:var(--acc-ink)}
.pill.warn{background:var(--warn-soft);color:var(--warn-ink)}
.pill .dot{width:8px;height:8px;border-radius:50%;background:currentColor;flex:0 0 auto}
.meta{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid var(--border)}
.meta-item{background:var(--surf);border-radius:var(--rad-sm);padding:10px 12px;min-width:0}
.meta-lbl{display:block;font-size:.75rem;color:var(--muted);font-weight:600;margin-bottom:2px}
.meta-val{display:block;font-size:.9rem;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}
.card{background:var(--card);border:1px solid var(--border);border-radius:var(--rad);padding:16px}
.card-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.card h2{margin:0;font-size:1.05rem;font-weight:700}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:44px;padding:0 14px;border-radius:var(--rad-sm);font-size:.9375rem;font-weight:600;cursor:pointer;border:1px solid transparent;transition:background-color .15s,border-color .15s}
.btn:disabled{opacity:.6;cursor:not-allowed}
.btn-pri{background:var(--acc);color:#fff;width:100%;min-height:48px}
.btn-pri:hover:not(:disabled){background:var(--acc-h)}
.btn-sec{background:var(--card);color:var(--ink);border-color:var(--ctrl)}
.btn-sec:hover:not(:disabled){background:var(--surf)}
.btn-danger{background:var(--card);color:var(--err);border-color:var(--err);min-height:44px;padding:0 12px;font-size:.875rem}
.btn-danger:hover:not(:disabled){background:var(--err-soft)}
.btn-sm{min-height:44px;padding:0 12px;font-size:.875rem}
.net-list,.saved-list{display:flex;flex-direction:column;gap:8px}
.net-btn{width:100%;min-height:52px;padding:10px 12px;border-radius:var(--rad-sm);border:1px solid var(--ctrl);background:var(--card);display:flex;align-items:center;justify-content:space-between;gap:10px;text-align:left;cursor:pointer}
.net-btn:hover{background:var(--surf)}
.net-btn[aria-pressed="true"]{background:var(--acc-soft);border:2px solid var(--acc);padding:9px 11px}
.net-main{min-width:0;flex:1}
.net-name{font-weight:600;font-size:.95rem;word-break:break-word}
.net-sub{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:3px;font-size:.78rem;color:var(--muted)}
.tag{display:inline-block;padding:1px 7px;border-radius:999px;font-size:.72rem;font-weight:600;background:var(--surf);color:var(--ink)}
.tag.acc{background:var(--acc-soft);color:var(--acc-ink)}
.net-sig{display:flex;align-items:center;gap:8px;flex:0 0 auto;color:var(--muted);font-size:.78rem;font-weight:600}
.field{margin-bottom:13px}
.field label{display:block;font-size:.875rem;font-weight:600;margin-bottom:5px}
.inp-wrap{position:relative;display:flex;align-items:center;gap:8px}
.inp{width:100%;min-height:46px;padding:10px 12px;border:1px solid var(--ctrl);border-radius:var(--rad-sm);background:var(--card);font-size:16px}
.inp::placeholder{color:var(--muted)}
.hint{margin:5px 0 0;font-size:.8rem;color:var(--muted)}
.alert{border-radius:var(--rad-sm);padding:11px 12px;font-size:.875rem;font-weight:500;margin-bottom:12px;display:flex;align-items:flex-start;gap:8px;border:1px solid transparent}
.alert.ok{background:var(--acc-soft);color:var(--acc-ink);border-color:var(--acc)}
.alert.err{background:var(--err-soft);color:var(--err);border-color:var(--err)}
.alert.warn{background:var(--warn-soft);color:var(--warn-ink);border-color:var(--warn-ink)}
.alert.info{background:var(--surf);color:var(--ink);border-color:var(--ctrl)}
.hidden{display:none!important}
.saved-card{margin-top:14px}
.saved-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid var(--border);border-radius:var(--rad-sm);background:var(--bg)}
.saved-info{min-width:0;flex:1}
.saved-ssid{font-weight:600;font-size:.9375rem;word-break:break-word}
.saved-meta{font-size:.78rem;color:var(--muted);margin-top:2px}
.empty{padding:18px 12px;border:1px dashed var(--ctrl);border-radius:var(--rad-sm);text-align:center;color:var(--muted);font-size:.875rem}
.footer-actions{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:14px;padding-top:14px;border-top:1px solid var(--border)}
.foot-note{font-size:.8125rem;color:var(--muted)}
.spin{animation:spin .9s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
@media (max-width:680px){
  .grid{grid-template-columns:1fr}
  .meta{grid-template-columns:1fr}
  .wrap{padding:12px 10px 28px}
}
</style>
</head>
<body>
<main class="wrap">
  <section class="top" aria-label="Status perangkat">
    <div class="brand-row">
      <div class="brand">
        <div class="logo" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="2"/>
            <circle cx="9" cy="10.5" r="1.4" fill="currentColor"/>
            <circle cx="15" cy="10.5" r="1.4" fill="currentColor"/>
            <path d="M9 14.2c.8 1.1 2 1.6 3 1.6s2.2-.5 3-1.6" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>
          </svg>
        </div>
        <div>
          <h1>MochiNote Wi-Fi Setup</h1>
          <p>Hubungkan robot ke Wi-Fi dan atur server transkripsi tanpa upload ulang program.</p>
        </div>
      </div>
      <span id="statusPill" class="pill warn">
        <span class="dot" aria-hidden="true"></span>
        <span id="statusPillText">Mode Setup (192.168.4.1)</span>
      </span>
    </div>
    <div class="meta">
      <div class="meta-item">
        <span class="meta-lbl">Koneksi Router / Hotspot</span>
        <span id="staInfo" class="meta-val">Memuat status...</span>
      </div>
      <div class="meta-item">
        <span class="meta-lbl">Server Transkripsi</span>
        <span id="srvInfo" class="meta-val">Memuat status...</span>
      </div>
    </div>
  </section>

  <div id="globalBanner" class="alert hidden" role="status" aria-live="polite"></div>

  <div class="grid">
    <section class="card" aria-labelledby="scanTitle">
      <div class="card-head">
        <h2 id="scanTitle">Jaringan Wi-Fi Terdekat</h2>
        <button id="scanBtn" type="button" class="btn btn-sec btn-sm">
          <svg id="scanIcon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M20 12a8 8 0 1 1-2.34-5.66" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
            <path d="M20 4v5h-5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
          <span id="scanBtnText">Pindai Ulang</span>
        </button>
      </div>
      <div id="scanContainer">
        <div class="empty">Memindai jaringan Wi-Fi di sekitar...</div>
      </div>
    </section>

    <section class="card" aria-labelledby="formTitle">
      <div class="card-head">
        <h2 id="formTitle">Pengaturan Koneksi</h2>
      </div>
      <form id="wifiForm" novalidate>
        <div class="field">
          <label for="ssidInput">Nama Wi-Fi (SSID)</label>
          <input id="ssidInput" class="inp" type="text" maxlength="32" autocomplete="off" placeholder="Ketik atau pilih dari daftar">
          <p class="hint">Ketuk jaringan di sebelah untuk mengisi otomatis, atau ketik manual untuk SSID tersembunyi.</p>
        </div>

        <div class="field">
          <label for="passInput">Kata Sandi Wi-Fi</label>
          <div class="inp-wrap">
            <input id="passInput" class="inp" type="password" maxlength="64" autocomplete="off" placeholder="Masukkan sandi Wi-Fi">
            <button id="togglePassBtn" type="button" class="btn btn-sec btn-sm" aria-pressed="false">Lihat</button>
          </div>
          <p class="hint">Kosongkan jika memilih jaringan Wi-Fi terbuka tanpa kata sandi.</p>
        </div>

        <div class="field">
          <label for="ngrokInput">URL Server Transkripsi (Ngrok Colab)</label>
          <div class="inp-wrap">
            <input id="ngrokInput" class="inp" type="url" inputmode="url" maxlength="160" autocomplete="off" placeholder="https://xxxx.ngrok-free.dev">
            <button id="clearNgrokBtn" type="button" class="btn btn-sec btn-sm">Hapus</button>
          </div>
          <p class="hint">Opsional. Kosongkan jika ingin memakai server default Supabase.</p>
        </div>

        <div id="formAlert" class="alert hidden" role="alert"></div>

        <button id="saveBtn" type="submit" class="btn btn-pri">Simpan &amp; Hubungkan</button>
      </form>
    </section>
  </div>

  <section class="card saved-card" aria-labelledby="savedTitle">
    <div class="card-head">
      <h2 id="savedTitle">Wi-Fi Tersimpan di Robot</h2>
      <span id="savedCount" class="tag">0 / 3 slot</span>
    </div>
    <div id="savedList" class="saved-list">
      <div class="empty">Memuat daftar Wi-Fi tersimpan...</div>
    </div>

    <div class="footer-actions">
      <span class="foot-note">Buka lagi menu ini kapan saja dengan klik 2x tombol pada layar teks atau tahan tombol saat dinyalakan.</span>
      <button id="exitBtn" type="button" class="btn btn-sec">Keluar Mode Setup</button>
    </div>
  </section>
</main>

<script>
(function(){
  var selectedSsid = "";
  var currentStaSsid = "";
  var initialNgrok = "";
  var savedSsids = [];
  var isScanning = false;
  var isSaving = false;
  var pollTimer = null;
  var pollCount = 0;

  var $ = function(id){ return document.getElementById(id); };
  var statusPill = $("statusPill");
  var statusPillText = $("statusPillText");
  var staInfo = $("staInfo");
  var srvInfo = $("srvInfo");
  var globalBanner = $("globalBanner");
  var scanBtn = $("scanBtn");
  var scanIcon = $("scanIcon");
  var scanBtnText = $("scanBtnText");
  var scanContainer = $("scanContainer");
  var ssidInput = $("ssidInput");
  var passInput = $("passInput");
  var togglePassBtn = $("togglePassBtn");
  var ngrokInput = $("ngrokInput");
  var clearNgrokBtn = $("clearNgrokBtn");
  var wifiForm = $("wifiForm");
  var formAlert = $("formAlert");
  var saveBtn = $("saveBtn");
  var savedList = $("savedList");
  var savedCount = $("savedCount");
  var exitBtn = $("exitBtn");

  function setAlert(el, kind, msg){
    if(!msg){
      el.className = "alert hidden";
      el.textContent = "";
      return;
    }
    el.className = "alert " + kind;
    el.textContent = msg;
  }

  function makeSignalSvg(rssi){
    var bars = 1;
    if(rssi >= -55) bars = 4;
    else if(rssi >= -67) bars = 3;
    else if(rssi >= -78) bars = 2;
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", "18");
    svg.setAttribute("height", "16");
    svg.setAttribute("viewBox", "0 0 18 16");
    svg.setAttribute("aria-hidden", "true");
    var heights = [4, 7, 10, 14];
    for(var i = 0; i < 4; i++){
      var r = document.createElementNS(ns, "rect");
      r.setAttribute("x", String(i * 4 + 1));
      r.setAttribute("y", String(15 - heights[i]));
      r.setAttribute("width", "3");
      r.setAttribute("height", String(heights[i]));
      r.setAttribute("rx", "1");
      r.setAttribute("fill", i < bars ? "#0B7A57" : "#CBD5E1");
      svg.appendChild(r);
    }
    return svg;
  }

  function makeLockSvg(){
    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("aria-hidden", "true");
    var p = document.createElementNS(ns, "path");
    p.setAttribute("d", "M7 11V8a5 5 0 0 1 10 0v3m-9 0h8a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z");
    p.setAttribute("stroke", "currentColor");
    p.setAttribute("stroke-width", "2");
    p.setAttribute("stroke-linecap", "round");
    svg.appendChild(p);
    return svg;
  }

  function updateButtonsHighlight(){
    var items = scanContainer.querySelectorAll(".net-btn");
    for(var i = 0; i < items.length; i++){
      var isSel = items[i].getAttribute("data-ssid") === ssidInput.value.trim() && ssidInput.value.trim() !== "";
      items[i].setAttribute("aria-pressed", isSel ? "true" : "false");
    }
  }

  function renderNetworks(nets){
    scanContainer.innerHTML = "";
    if(!nets || nets.length === 0){
      var empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Tidak ada jaringan Wi-Fi ditemukan. Coba dekatkan ke router/hotspot lalu pindai ulang.";
      scanContainer.appendChild(empty);
      return;
    }

    var list = document.createElement("div");
    list.className = "net-list";
    for(var i = 0; i < nets.length; i++){
      (function(net){
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "net-btn";
        btn.setAttribute("data-ssid", net.ssid);
        btn.setAttribute("aria-pressed", net.ssid === selectedSsid ? "true" : "false");

        var main = document.createElement("div");
        main.className = "net-main";

        var name = document.createElement("div");
        name.className = "net-name";
        name.textContent = net.ssid;
        main.appendChild(name);

        var sub = document.createElement("div");
        sub.className = "net-sub";
        if(net.ssid === currentStaSsid){
          var t1 = document.createElement("span");
          t1.className = "tag acc";
          t1.textContent = "Aktif";
          sub.appendChild(t1);
        } else if(savedSsids.indexOf(net.ssid) !== -1){
          var t2 = document.createElement("span");
          t2.className = "tag";
          t2.textContent = "Tersimpan";
          sub.appendChild(t2);
        }
        var sec = document.createElement("span");
        sec.textContent = net.open ? "Terbuka" : "Terkunci";
        sub.appendChild(sec);
        main.appendChild(sub);

        var sig = document.createElement("div");
        sig.className = "net-sig";
        if(!net.open) sig.appendChild(makeLockSvg());
        var dbm = document.createElement("span");
        dbm.textContent = net.rssi + " dBm";
        sig.appendChild(dbm);
        sig.appendChild(makeSignalSvg(net.rssi));

        btn.appendChild(main);
        btn.appendChild(sig);

        btn.addEventListener("click", function(){
          selectedSsid = net.ssid;
          ssidInput.value = net.ssid;
          updateButtonsHighlight();
          setAlert(formAlert, "", "");
          if(net.open){
            passInput.value = "";
            saveBtn.focus();
          } else {
            passInput.focus();
          }
        });
        list.appendChild(btn);
      })(nets[i]);
    }
    scanContainer.appendChild(list);
    updateButtonsHighlight();
  }

  function renderSaved(list){
    savedSsids = [];
    savedList.innerHTML = "";
    if(!list || list.length === 0){
      savedCount.textContent = "0 / 3 slot";
      var empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = "Belum ada jaringan Wi-Fi tersimpan di memori robot.";
      savedList.appendChild(empty);
      return;
    }

    savedCount.textContent = list.length + " / 3 slot";
    for(var i = 0; i < list.length; i++){
      (function(item){
        savedSsids.push(item.ssid);
        var row = document.createElement("div");
        row.className = "saved-row";

        var info = document.createElement("div");
        info.className = "saved-info";

        var ssidEl = document.createElement("div");
        ssidEl.className = "saved-ssid";
        ssidEl.textContent = item.ssid;

        var meta = document.createElement("div");
        meta.className = "saved-meta";
        var parts = ["Prioritas " + (item.index + 1)];
        if(item.ssid === currentStaSsid) parts.push("Sedang terhubung");
        if(item.hasPass) parts.push("Memakai kata sandi");
        else parts.push("Tanpa kata sandi");
        meta.textContent = parts.join(" - ");

        info.appendChild(ssidEl);
        info.appendChild(meta);

        var del = document.createElement("button");
        del.type = "button";
        del.className = "btn btn-danger";
        del.textContent = "Hapus";
        del.setAttribute("aria-label", "Hapus Wi-Fi " + item.ssid);
        del.addEventListener("click", function(){
          forgetWifi(item.index, item.ssid, del);
        });

        row.appendChild(info);
        row.appendChild(del);
        savedList.appendChild(row);
      })(list[i]);
    }
    updateButtonsHighlight();
  }

  function applyStatus(data, fillNgrok){
    currentStaSsid = data.staConnected ? (data.staSsid || "") : "";
    if(data.staConnected){
      statusPill.className = "pill ok";
      statusPillText.textContent = "Terhubung: " + data.staSsid;
      staInfo.textContent = data.staSsid + " (" + data.staIp + ")";
    } else {
      statusPill.className = "pill warn";
      statusPillText.textContent = "Mode Setup (192.168.4.1)";
      staInfo.textContent = "Belum terhubung ke router";
    }
    srvInfo.textContent = data.ngrokUrl ? data.ngrokUrl : "Default Supabase Edge Function";
    if(typeof data.ngrokUrl === "string"){
      initialNgrok = data.ngrokUrl;
      if(fillNgrok) ngrokInput.value = data.ngrokUrl;
    }
    renderSaved(data.saved || []);

    if(data.connectState === "connecting"){
      setAlert(globalBanner, "info", "Sedang menyambungkan ke " + (data.targetSsid || "Wi-Fi") + "... Periksa status di layar robot.");
    } else if(data.connectState === "connected"){
      setAlert(globalBanner, "ok", "Berhasil tersambung ke " + data.staSsid + " (" + data.staIp + "). Mode setup akan ditutup otomatis atau tekan Keluar.");
    } else if(data.connectState === "failed"){
      setAlert(globalBanner, "err", "Gagal tersambung ke " + (data.targetSsid || "Wi-Fi") + ". Periksa ulang nama Wi-Fi atau kata sandinya.");
    }
  }

  function pollConnection(){
    pollCount++;
    loadStatus(false).then(function(data){
      if(data && data.connectState === "connecting" && pollCount < 5){
        pollTimer = setTimeout(pollConnection, 2200);
      }
    });
  }

  function loadStatus(fillNgrok){
    return fetch("/api/status")
      .then(function(r){ return r.json(); })
      .then(function(data){
        applyStatus(data, fillNgrok);
        return data;
      })
      .catch(function(){
        staInfo.textContent = "Koneksi ke 192.168.4.1 terganggu";
      });
  }

  function scanWifi(){
    if(isScanning) return;
    isScanning = true;
    scanBtn.disabled = true;
    scanBtnText.textContent = "Memindai...";
    scanIcon.classList.add("spin");
    if(!scanContainer.querySelector(".net-list")){
      scanContainer.innerHTML = '<div class="empty">Memindai jaringan Wi-Fi di sekitar...</div>';
    }
    fetch("/api/scan")
      .then(function(r){ return r.json(); })
      .then(function(data){
        renderNetworks(data.networks || []);
      })
      .catch(function(){
        scanContainer.innerHTML = "";
        var box = document.createElement("div");
        box.className = "alert err";
        box.textContent = "Gagal memindai Wi-Fi. Pastikan HP masih tersambung ke Wi-Fi MochiNote-Setup lalu coba lagi.";
        scanContainer.appendChild(box);
      })
      .finally(function(){
        isScanning = false;
        scanBtn.disabled = false;
        scanBtnText.textContent = "Pindai Ulang";
        scanIcon.classList.remove("spin");
      });
  }

  function forgetWifi(idx, ssid, btn){
    btn.disabled = true;
    btn.textContent = "Menghapus...";
    var body = new URLSearchParams();
    body.set("index", String(idx));
    fetch("/api/forget", {
      method: "POST",
      headers: {"Content-Type":"application/x-www-form-urlencoded"},
      body: body.toString()
    })
      .then(function(r){ return r.json(); })
      .then(function(res){
        if(res.ok){
          setAlert(globalBanner, "ok", "Jaringan \"" + ssid + "\" berhasil dihapus dari robot.");
          loadStatus(false);
        } else {
          setAlert(globalBanner, "err", res.error || "Gagal menghapus Wi-Fi.");
          btn.disabled = false;
          btn.textContent = "Hapus";
        }
      })
      .catch(function(){
        setAlert(globalBanner, "err", "Gagal menghubungi robot.");
        btn.disabled = false;
        btn.textContent = "Hapus";
      });
  }

  togglePassBtn.addEventListener("click", function(){
    var show = passInput.type === "password";
    passInput.type = show ? "text" : "password";
    togglePassBtn.textContent = show ? "Sembunyi" : "Lihat";
    togglePassBtn.setAttribute("aria-pressed", show ? "true" : "false");
  });

  clearNgrokBtn.addEventListener("click", function(){
    ngrokInput.value = "";
    ngrokInput.focus();
  });

  ssidInput.addEventListener("input", function(){
    selectedSsid = ssidInput.value.trim();
    updateButtonsHighlight();
  });

  scanBtn.addEventListener("click", scanWifi);

  wifiForm.addEventListener("submit", function(ev){
    ev.preventDefault();
    if(isSaving) return;

    var ssid = ssidInput.value.trim();
    var pass = passInput.value;
    var ngrok = ngrokInput.value.trim();

    if(!ssid && ngrok === initialNgrok){
      setAlert(formAlert, "err", "Pilih jaringan Wi-Fi dari daftar atau ketik Nama Wi-Fi (SSID) terlebih dahulu.");
      ssidInput.focus();
      return;
    }

    if(ngrok && ngrok.indexOf("http://") !== 0 && ngrok.indexOf("https://") !== 0){
      setAlert(formAlert, "err", "URL Ngrok harus diawali dengan https:// atau http://");
      ngrokInput.focus();
      return;
    }

    isSaving = true;
    saveBtn.disabled = true;
    saveBtn.textContent = "Menyimpan...";
    setAlert(formAlert, "", "");

    var body = new URLSearchParams();
    body.set("ssid", ssid);
    body.set("password", pass);
    body.set("ngrok_url", ngrok);
    body.set("update_ngrok", "1");

    fetch("/api/save", {
      method: "POST",
      headers: {"Content-Type":"application/x-www-form-urlencoded"},
      body: body.toString()
    })
      .then(function(r){ return r.json(); })
      .then(function(res){
        if(!res.ok){
          setAlert(formAlert, "err", res.error || "Gagal menyimpan pengaturan.");
          return;
        }
        initialNgrok = ngrok;
        if(res.connecting){
          setAlert(formAlert, "ok", "Pengaturan tersimpan! Robot sedang menyambungkan ke \"" + ssid + "\". Pantau layar bulat MochiNote.");
          if(pollTimer) clearTimeout(pollTimer);
          pollCount = 0;
          pollTimer = setTimeout(pollConnection, 3500);
        } else {
          setAlert(formAlert, "ok", "Pengaturan server Ngrok berhasil disimpan.");
          loadStatus(true);
        }
      })
      .catch(function(){
        setAlert(formAlert, "err", "Koneksi ke robot terputus saat menyimpan. Cek layar MochiNote atau sambungkan ulang ke MochiNote-Setup.");
      })
      .finally(function(){
        isSaving = false;
        saveBtn.disabled = false;
        saveBtn.textContent = "Simpan & Hubungkan";
      });
  });

  exitBtn.addEventListener("click", function(){
    exitBtn.disabled = true;
    exitBtn.textContent = "Menutup...";
    fetch("/api/exit", { method: "POST" })
      .then(function(){
        setAlert(globalBanner, "ok", "Mode setup ditutup. Anda boleh memutus Wi-Fi MochiNote-Setup sekarang.");
      })
      .catch(function(){
        setAlert(globalBanner, "ok", "Perintah keluar dikirim ke MochiNote.");
      });
  });

  loadStatus(true).then(function(){ scanWifi(); });
})();
</script>
</body>
</html>
)rawliteral";
