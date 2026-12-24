const canvas = document.getElementById("gameCanvas");
// alpha:false -> browser tidak perlu ngeblend canvas dgn konten di belakangnya
// (canvas kita selalu digambar penuh/opaque tiap frame, jadi ini aman & lebih ringan).
// desynchronized:true -> kurangi latensi antara tap & gambar update di browser yg dukung,
// kerasa lebih responsif pas main pakai jari di HP.
const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });

const scoreEl = document.getElementById("score");
const messageEl = document.getElementById("message");
const badgeEl = document.getElementById("status-badge");

// Sound elements
const flapSound = document.getElementById("flapSound");
const scoreSound = document.getElementById("scoreSound");
const hitSound = document.getElementById("hitSound");
const missileSound = document.getElementById("missileSound"); // suara rudal meluncur (tiap spawn)
const missileHitSound = document.getElementById("missileHitSound"); // suara khusus kalau kena rudal

// Musik latar, beda tiap stage (pipa vs rudal)
const pipeMusic = document.getElementById("pipeMusic");
const missileMusic = document.getElementById("missileMusic");
const DEFAULT_MUSIC_VOLUME = 0.35; // dipakai kalau belum pernah diatur / localStorage kosong
const MUSIC_VOLUME_STORAGE_KEY = "wirdbird-music-volume";

// Efek suara rudal (suara meluncur + suara kena rudal) - kategori terpisah dari sfx gameplay biasa
const DEFAULT_MISSILE_SFX_VOLUME = 1; // 100% = volume basis yang sudah di-tuning per efek
const MISSILE_SFX_VOLUME_STORAGE_KEY = "wirdbird-missile-sfx-volume";

// Efek suara gameplay umum (kepak sayap, dapat skor, nabrak pipa/tanah)
const DEFAULT_GAMEPLAY_SFX_VOLUME = 1;
const GAMEPLAY_SFX_VOLUME_STORAGE_KEY = "wirdbird-gameplay-sfx-volume";

// Ambil volume yang tersimpan dari sesi sebelumnya (kalau ada & valid), atau pakai default
function loadSavedVolume(storageKey, defaultValue) {
  try {
    const saved = parseFloat(localStorage.getItem(storageKey));
    return Number.isFinite(saved) && saved >= 0 && saved <= 1
      ? saved
      : defaultValue;
  } catch (e) {
    return defaultValue; // localStorage bisa nggak tersedia (mode privat dsb)
  }
}

let musicVolume = loadSavedVolume(
  MUSIC_VOLUME_STORAGE_KEY,
  DEFAULT_MUSIC_VOLUME,
); // 0..1, bisa diubah lewat panel pengaturan
let missileSfxVolume = loadSavedVolume(
  MISSILE_SFX_VOLUME_STORAGE_KEY,
  DEFAULT_MISSILE_SFX_VOLUME,
);
let gameplaySfxVolume = loadSavedVolume(
  GAMEPLAY_SFX_VOLUME_STORAGE_KEY,
  DEFAULT_GAMEPLAY_SFX_VOLUME,
);

if (pipeMusic) pipeMusic.volume = musicVolume;
if (missileMusic) missileMusic.volume = musicVolume;

// ==================== MUSIK LATAR (BEDA TIAP STAGE) ====================
// Mainkan musik sesuai stage ("pipe"/"missile"), otomatis hentikan musik stage lain
function playStageMusic(stage) {
  const target = stage === "missile" ? missileMusic : pipeMusic;
  const other = stage === "missile" ? pipeMusic : missileMusic;

  if (other) {
    other.pause();
    other.currentTime = 0;
  }

  if (target) {
    target.currentTime = 0;
    target.volume = musicVolume;
    target.play().catch(() => {});
  }
}

// Hentikan semua musik latar (dipanggil waktu game over / reset)
function stopStageMusic() {
  [pipeMusic, missileMusic].forEach((track) => {
    if (!track) return;
    track.pause();
    track.currentTime = 0;
  });
}
// ==================== END MUSIK LATAR ====================

// ==================== PANEL PENGATURAN VOLUME ====================
// Tombol speaker + panel kecil (dibuat lewat JS, sama seperti banner-banner
// lain) buat kustom volume musik latar, efek suara rudal, & efek suara
// gameplay umum secara terpisah. Bisa dibuka kapan saja, baik di start
// screen maupun pas lagi main, dan nilainya disimpan di localStorage.
const settingsButton = document.createElement("button");
settingsButton.id = "settings-button";
settingsButton.type = "button";
settingsButton.setAttribute("aria-label", "Pengaturan suara");
document.body.appendChild(settingsButton);

const settingsPanel = document.createElement("div");
settingsPanel.id = "settings-panel";
settingsPanel.innerHTML = `
  <div id="settings-panel-title">Pengaturan Suara</div>

  <div class="volume-row">
    <div class="volume-row-label">
      <span>Musik</span>
      <span id="music-volume-value">0%</span>
    </div>
    <input type="range" id="music-volume-slider" min="0" max="100" step="1" />
  </div>

  <div class="volume-row">
    <div class="volume-row-label">
      <span>Efek Rudal</span>
      <span id="missile-volume-value">0%</span>
    </div>
    <input type="range" id="missile-volume-slider" min="0" max="100" step="1" />
  </div>

  <div class="volume-row">
    <div class="volume-row-label">
      <span>Efek Gameplay</span>
      <span id="gameplay-volume-value">0%</span>
    </div>
    <input type="range" id="gameplay-volume-slider" min="0" max="100" step="1" />
  </div>
`;
document.body.appendChild(settingsPanel);

const settingsStyle = document.createElement("style");
settingsStyle.textContent = `
#settings-button {
  position: fixed;
  bottom: calc(18px + env(safe-area-inset-bottom));
  right: calc(18px + env(safe-area-inset-right));
  z-index: 2000;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  border: 1px solid rgba(148, 163, 184, 0.6);
  background: rgba(15, 23, 42, 0.9);
  color: #f9fafb;
  font-size: 17px;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 18px rgba(0, 0, 0, 0.35);
  transition: transform 0.15s ease, background 0.15s ease;
}
#settings-button:hover {
  transform: scale(1.08);
  background: rgba(30, 41, 59, 0.95);
}
#settings-panel {
  position: fixed;
  bottom: calc(70px + env(safe-area-inset-bottom));
  right: calc(18px + env(safe-area-inset-right));
  z-index: 2000;
  min-width: 220px;
  padding: 14px 16px;
  border-radius: 14px;
  background: rgba(15, 23, 42, 0.94);
  border: 1px solid rgba(148, 163, 184, 0.4);
  box-shadow: 0 14px 30px rgba(0, 0, 0, 0.45);
  opacity: 0;
  transform: translateY(8px);
  pointer-events: none;
  transition: opacity 0.2s ease, transform 0.2s ease;
}
#settings-panel.show {
  opacity: 1;
  transform: translateY(0);
  pointer-events: auto;
}
#settings-panel-title {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  color: #cbd5e1;
  margin-bottom: 12px;
  text-transform: uppercase;
}
.volume-row {
  margin-bottom: 14px;
}
.volume-row:last-child {
  margin-bottom: 0;
}
.volume-row-label {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 12px;
  color: #e5e7eb;
  margin-bottom: 4px;
}
.volume-row-label span:last-child {
  font-size: 11px;
  color: #94a3b8;
}
.volume-row input[type="range"] {
  width: 100%;
  accent-color: #fb8500;
  cursor: pointer;
}
`;
document.head.appendChild(settingsStyle);

const musicVolumeSlider = settingsPanel.querySelector("#music-volume-slider");
const musicVolumeValueEl = settingsPanel.querySelector("#music-volume-value");
const missileVolumeSlider = settingsPanel.querySelector(
  "#missile-volume-slider",
);
const missileVolumeValueEl = settingsPanel.querySelector(
  "#missile-volume-value",
);
const gameplayVolumeSlider = settingsPanel.querySelector(
  "#gameplay-volume-slider",
);
const gameplayVolumeValueEl = settingsPanel.querySelector(
  "#gameplay-volume-value",
);

// Ganti ikon tombol sesuai level volume musik sekarang (mute/pelan/kencang)
function updateSpeakerIcon() {
  settingsButton.textContent =
    musicVolume === 0 ? "🔇" : musicVolume < 0.5 ? "🔉" : "🔊";
}

// seting musik latar,,
// dan simpan ke localStorage .
function setMusicVolume(value) {
  musicVolume = Math.min(1, Math.max(0, value));

  [pipeMusic, missileMusic].forEach((track) => {
    if (track) track.volume = musicVolume;
  });

  updateSpeakerIcon();

  try {
    localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, String(musicVolume));
  } catch (e) {
    // localStorage bisa gagal (mode privat dsb), aman diabaikan
  }
}

// seting volume efek suara rudal (suara meluncur + suara kena rudal).
function setMissileSfxVolume(value) {
  missileSfxVolume = Math.min(1, Math.max(0, value));

  try {
    localStorage.setItem(
      MISSILE_SFX_VOLUME_STORAGE_KEY,
      String(missileSfxVolume),
    );
  } catch (e) {
    // localStorage bisa gagal (mode privat dsb), aman diabaikan
  }
}

// seting volume efek suara gameplay umum (kepak sayap, skor, nabrak pipa/tanah)
function setGameplaySfxVolume(value) {
  gameplaySfxVolume = Math.min(1, Math.max(0, value));

  try {
    localStorage.setItem(
      GAMEPLAY_SFX_VOLUME_STORAGE_KEY,
      String(gameplaySfxVolume),
    );
  } catch (e) {
    // localStorage bisa gagal (mode privat dsb), aman diabaikan
  }
}

// Inisialisasi ketiga slider & ikon sesuai volume yang tersimpan/default
musicVolumeSlider.value = Math.round(musicVolume * 100);
musicVolumeValueEl.textContent = `${musicVolumeSlider.value}%`;
updateSpeakerIcon();

missileVolumeSlider.value = Math.round(missileSfxVolume * 100);
missileVolumeValueEl.textContent = `${missileVolumeSlider.value}%`;

gameplayVolumeSlider.value = Math.round(gameplaySfxVolume * 100);
gameplayVolumeValueEl.textContent = `${gameplayVolumeSlider.value}%`;

musicVolumeSlider.addEventListener("input", () => {
  const percent = Number(musicVolumeSlider.value);
  musicVolumeValueEl.textContent = `${percent}%`;
  setMusicVolume(percent / 100);
});

missileVolumeSlider.addEventListener("input", () => {
  const percent = Number(missileVolumeSlider.value);
  missileVolumeValueEl.textContent = `${percent}%`;
  setMissileSfxVolume(percent / 100);
});

gameplayVolumeSlider.addEventListener("input", () => {
  const percent = Number(gameplayVolumeSlider.value);
  gameplayVolumeValueEl.textContent = `${percent}%`;
  setGameplaySfxVolume(percent / 100);
});

settingsButton.addEventListener("click", () => {
  settingsPanel.classList.toggle("show");
});

// Tutup panel kalau klik/tap di luar tombol & panelnya
document.addEventListener("pointerdown", (e) => {
  if (
    settingsPanel.classList.contains("show") &&
    !settingsPanel.contains(e.target) &&
    e.target !== settingsButton
  ) {
    settingsPanel.classList.remove("show");
  }
});
// ==================== END PANEL PENGATURAN VOLUME ====================

// Menu start
const startScreen = document.getElementById("startScreen");
const startButton = document.getElementById("startButton");

// Nyawa
const livesDisplay = document.getElementById("livesDisplay");

// Video rudal (dipakai sebagai tekstur obstacle mulai skor 20)
const missileVideo = document.getElementById("missileVideo");

// Cache frame terakhir video rudal yang valid.
// Kenapa perlu: tiap kali video loop balik ke MISSILE_VIDEO_LOOP_START, video sempat
// "seeking" sesaat dan readyState-nya drop di bawah 2. Tanpa cache ini, drawMissile()
// bakal jatuh ke fallback oval jingga polos selama momen itu -> muncul kedipan
// oval jingga yang aneh tiap beberapa detik. Dengan cache, kita tetap gambar frame
// terakhir yang valid selama video sedang seeking, jadi tidak ada kedipan lagi.
const missileFrameCanvas = document.createElement("canvas");
let missileFrameCtx = null;
let missileFrameReady = false;

// Konstanta game
const GRAVITY = 0.35;
const FLAP_STRENGTH = -7;
const BIRD_X = 80;
const BIRD_RADIUS = 16;

const PIPE_WIDTH = 60;
const PIPE_GAP = 150;
const PIPE_SPEED = 3;
const PIPE_SPAWN_INTERVAL = 1000; // ms

//logic obs//st1,2//
const MISSILE_STAGE_SCORE = 8;
const MISSILE_SPEED = 11;
const MISSILE_TURN_RATE = 0.018;
const MISSILE_RADIUS = 8; //AO FIRE
const MISSILE_DRAW_WIDTH = 108; //SIZE CANVAS MISILE
const MISSILE_DRAW_HEIGHT = 60;
const MISSILE_SPAWN_INTERVAL = 1000; // wide obs pipe
const MISSILE_SIDES = ["front", "bottom", "top"];

//size layer misile//
missileFrameCanvas.width = MISSILE_DRAW_WIDTH;
missileFrameCanvas.height = MISSILE_DRAW_HEIGHT;
missileFrameCtx = missileFrameCanvas.getContext("2d");

//original misile asset//speed//timer hit//
const MISSILE_VIDEO_LOOP_START = 1.2;
const MISSILE_VIDEO_LOOP_END = 6.3;
// END STAGE//

// State game
let birdY;
let birdVelY;
let obstacles; // array rintangan: pipa (stage awal) atau rudal (mulai skor 20)
let score;
let running = false;
let gameEnded = false; // true selama jeda setelah tabrakan, sampai resetGame() dipanggil
let lastTime = 0;
let lastSpawnTime = 0;
let lastPromotedScore = 0; // skor terakhir saat banner promosi ditampilkan
let currentStage = "pipe"; // "pipe" atau "missile", berubah sekali & tidak balik lagi per sesi

let lives = 0; // nyawa cadangan, didapat tiap kelipatan LIFE_SCORE_INTERVAL
let lastLifeScoreAwarded = 0; // skor terakhir saat nyawa diberikan
let invulnerableUntil = 0; // timestamp (performance.now) sampai kapan bird kebal setelah pakai nyawa

// ==================== SISTEM PROMOSI (RANGKA) ====================
// Muncul tiap kelipatan PROMOTION_INTERVAL (20, 40, 60, ...), gambar di tengah atas
const PROMOTION_INTERVAL = 2;
const PROMOTION_DURATION = 2200; // ms banner tampil sebelum fade out

// gambar promosi gambar. Lewat level 5, ulang lagi dari cat.png (lihat showPromotion)
// biar tidak pernah nampilkan gambar rusak.
const promotionImages = {
  1: "assets/images/cat.png",
  2: "assets/images/cat2.png",
  3: "assets/images/cat3.png",
  4: "assets/images/cat4.png",
  5: "assets/images/cat5.png",
};

// Elemen banner dibuat lewat JS supaya tidak perlu ubah HTML
const promoBanner = document.createElement("div");
promoBanner.id = "promo-banner";
promoBanner.innerHTML = `
  <img id="promo-image" src="" alt="Promoted" />
  <div id="promo-text"></div>
`;
document.body.appendChild(promoBanner);

// Style banner (posisi tengah atas + animasi slide & fade)
const promoStyle = document.createElement("style");
promoStyle.textContent = `
#promo-banner {
  position: fixed;
  top: -160px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  z-index: 1000;
  opacity: 0;
  pointer-events: none;
  transition: top 0.5s ease-out, opacity 0.5s ease-out;
}
#promo-banner.show {
  top: 30px;
  opacity: 1;
}
#promo-image {
  width: 110px;
  height: 110px;
  object-fit: contain;
  filter: drop-shadow(0 4px 10px rgba(0,0,0,0.5));
}
#promo-text {
  color: #fff;
  font-family: sans-serif;
  font-weight: bold;
  font-size: 18px;
  letter-spacing: 2px;
  text-shadow: 0 2px 4px rgba(0,0,0,0.8);
  background: rgba(0,0,0,0.55);
  padding: 4px 18px;
  border-radius: 6px;
}
`;
document.head.appendChild(promoStyle);

let promoTimeout = null;

// Tampilkan banner promosi untuk level tertentu
function showPromotion(level) {
  const img = promoBanner.querySelector("#promo-image");
  const text = promoBanner.querySelector("#promo-text");
  const cycledLevel = ((level - 1) % 5) + 1; // level 6 -> 1, level 7 -> 2, dst
  const src = promotionImages[cycledLevel];

  img.src = src;
  text.textContent = `PROMOTED - RANK ${level}`;

  clearTimeout(promoTimeout);
  // paksa reflow biar animasi ulang kalau banner sebelumnya belum selesai fade out
  promoBanner.classList.remove("show");
  void promoBanner.offsetWidth;
  promoBanner.classList.add("show");

  promoTimeout = setTimeout(() => {
    promoBanner.classList.remove("show");
  }, PROMOTION_DURATION);
}

// Cek apakah skor sekarang menyentuh kelipatan promosi
function checkPromotion() {
  if (
    score > 0 &&
    score % PROMOTION_INTERVAL === 0 &&
    score !== lastPromotedScore
  ) {
    lastPromotedScore = score;
    const level = score / PROMOTION_INTERVAL;
    showPromotion(level);
  }
}
// ==================== END SISTEM PROMOSI ====================

// ==================== SISTEM NYAWA ====================
// Setiap kelipatan LIFE_SCORE_INTERVAL skor, player dapat 1 nyawa cadangan.
// Kalau nabrak pipa/tanah dan masih punya nyawa, nyawa itu jadi "taruhan":
// dipakai otomatis supaya bisa lanjut main tanpa mengulang dari skor 0.
const LIFE_SCORE_INTERVAL = 10;
const REVIVE_INVULNERABLE_MS = 1500; // waktu kebal sesaat setelah nyawa dipakai
const LIFE_TOAST_DURATION = 1800; // ms toast nyawa tampil sebelum fade out

// Toast kecil buat notifikasi dapat/pakai nyawa (dibuat lewat JS, sama seperti banner promosi)
const lifeToast = document.createElement("div");
lifeToast.id = "life-toast";
document.body.appendChild(lifeToast);

const lifeToastStyle = document.createElement("style");
lifeToastStyle.textContent = `
#life-toast {
  position: fixed;
  top: 68px;
  left: 50%;
  transform: translateX(-50%) translateY(-10px);
  z-index: 1200;
  padding: 9px 18px;
  border-radius: 999px;
  font-family: "Press Start 2P", system-ui, sans-serif;
  font-size: 11px;
  letter-spacing: 0.04em;
  color: #fff;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(148, 163, 184, 0.5);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.4);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s ease, transform 0.3s ease;
  white-space: nowrap;
}
#life-toast.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}
#life-toast.gain {
  border-color: rgba(34, 197, 94, 0.75);
  box-shadow: 0 8px 20px rgba(34, 197, 94, 0.35);
}
#life-toast.used {
  border-color: rgba(239, 68, 68, 0.75);
  box-shadow: 0 8px 20px rgba(239, 68, 68, 0.35);
}
`;
document.head.appendChild(lifeToastStyle);

let lifeToastTimeout = null;

// Tampilkan toast singkat di bawah HUD
function showLifeToast(text, type) {
  lifeToast.textContent = text;
  lifeToast.classList.remove("gain", "used");
  lifeToast.classList.add(type);

  clearTimeout(lifeToastTimeout);
  lifeToast.classList.remove("show");
  void lifeToast.offsetWidth; // paksa reflow biar animasi ulang kalau toast sebelumnya belum selesai
  lifeToast.classList.add("show");

  lifeToastTimeout = setTimeout(() => {
    lifeToast.classList.remove("show");
  }, LIFE_TOAST_DURATION);
}

// Update angka nyawa di HUD + kasih efek "pop" singkat
function updateLivesDisplay() {
  livesDisplay.innerHTML = `&#10084; x${lives}`;
  livesDisplay.classList.remove("gained");
  void livesDisplay.offsetWidth;
  livesDisplay.classList.add("gained");
}

// Bird sedang kebal sesaat (habis pakai nyawa) -> tabrakan diabaikan
function isInvulnerable() {
  return performance.now() < invulnerableUntil;
}

// Cek apakah skor sekarang menyentuh kelipatan pemberian nyawa
function checkLifeReward() {
  if (
    score > 0 &&
    score % LIFE_SCORE_INTERVAL === 0 &&
    score !== lastLifeScoreAwarded
  ) {
    lastLifeScoreAwarded = score;
    lives++;
    updateLivesDisplay();
    showLifeToast("+1 NYAWA!", "gain");
  }
}

// Mainkan suara benturan yang sesuai. Kalau sumbernya rudal ("missile") dan
// missileHitSound ada, pakai itu (skala volume Efek Rudal); selain itu
// (pipa/tanah) pakai hitSound biasa (skala volume Efek Gameplay).
function playImpactSound(sourceType, volume) {
  const isMissileHit = sourceType === "missile" && missileHitSound;
  const sound = isMissileHit ? missileHitSound : hitSound;
  if (!sound) return;

  const groupVolume = isMissileHit ? missileSfxVolume : gameplaySfxVolume;

  sound.currentTime = 0;
  sound.volume = volume * groupVolume;
  sound.play().catch(() => {});
}

// Dipanggil setiap kali bird menabrak pipa, tanah, atau rudal.
// sourceType: "missile" kalau yang nabrak rudal, dikosongkan/lainnya buat pipa & tanah.
// Kalau masih punya nyawa, nyawa itu "dipertaruhkan" dipakai otomatis buat lanjut main.
// Kalau nyawa habis, baru benar-benar game over seperti biasa.
function handleCollision(sourceType) {
  if (isInvulnerable()) return; // masih dalam masa kebal, abaikan tabrakan ini

  if (sourceType === "missile") {
    spawnExplosion(BIRD_X, birdY); // ledakan muncul persis di posisi bird kena rudal
  }

  if (lives > 0) {
    reviveWithLife(sourceType);
  } else {
    gameOver(sourceType);
  }
}

// Pakai 1 nyawa: bird dipindah ke posisi aman & dikasih waktu kebal sesaat
function reviveWithLife(sourceType) {
  lives--;
  updateLivesDisplay();

  invulnerableUntil = performance.now() + REVIVE_INVULNERABLE_MS;

  birdY = canvas.height / 2;
  birdVelY = FLAP_STRENGTH * 0.6;

  setBadge("NYAWA DIPAKAI!", "warning");
  showLifeToast(`NYAWA DIPAKAI! Sisa ${lives}`, "used");

  playImpactSound(sourceType, 0.4);

  setTimeout(() => {
    if (running) setBadge("GO", "warning");
  }, 700);
}
// ==================== END SISTEM NYAWA ====================

// ==================== EFEK LEDAKAN (KENA RUDAL) ====================
// GANTI DI SINI kalau kamu udah punya aset ledakan sendiri:
// - EXPLOSION_SPRITE_SRC -> path ke gambar sprite sheet kamu, taruh filenya di
//   assets/images/explosion.png (atau ganti path-nya kalau namanya beda)
// - EXPLOSION_SHEET_COLS / ROWS -> jumlah kolom & baris frame di gambar itu
// - EXPLOSION_FRAME_COUNT -> total frame animasi yang dipakai (boleh lebih
//   sedikit dari cols*rows kalau ada sel kosong yang gak dipakai)
// - EXPLOSION_FRAME_DURATION -> lama tiap frame ditampilkan (ms)
// - EXPLOSION_DRAW_SIZE -> ukuran ledakan digambar di canvas (px)
//
// Sebelum aset kamu terpasang / kalau gambarnya gagal dimuat, otomatis jatuh ke
// fallback lingkaran oranye yang membesar & memudar, jadi fitur ini tetap
// kelihatan & bisa dites dari sekarang tanpa nunggu asetnya jadi.
const EXPLOSION_SPRITE_SRC = "assets/images/explosion.png"; // TODO: ganti/taruh aset kamu di sini
const EXPLOSION_SHEET_COLS = 8; // jumlah kolom di sprite sheet
const EXPLOSION_SHEET_ROWS = 1; // jumlah baris di sprite sheet
const EXPLOSION_FRAME_COUNT = 8; // total frame animasi yang dipakai
const EXPLOSION_FRAME_DURATION = 45; // ms per frame (8 frame ~ 360ms total)
const EXPLOSION_DRAW_SIZE = 90; // ukuran ledakan pas digambar (px)

const explosionSprite = new Image();
let explosionSpriteReady = false;
explosionSprite.addEventListener("load", () => {
  explosionSpriteReady = true;
});
explosionSprite.addEventListener("error", () => {
  explosionSpriteReady = false; // aman: drawExplosions() otomatis pakai fallback
});
explosionSprite.src = EXPLOSION_SPRITE_SRC;

let explosions = []; // ledakan yang lagi aktif di layar: {x, y, startTime}

// Munculin 1 ledakan baru di posisi (x, y). Kalau game loop utama sedang
// berhenti (misal pas jeda "Game Over" sebelum resetGame()), nyalakan loop
// gambar kecil terpisah biar animasi ledakan tetap kelihatan penuh, bukan
// cuma nge-freeze di frame pertama.
function spawnExplosion(x, y) {
  explosions.push({ x, y, startTime: performance.now() });
}

// Gambar semua ledakan aktif (dipanggil dari draw()) & buang yang sudah selesai
function drawExplosions() {
  if (explosions.length === 0) return;

  const now = performance.now();
  const spriteOk =
    explosionSpriteReady &&
    explosionSprite.naturalWidth > 0 &&
    explosionSprite.naturalHeight > 0;
  const frameW = spriteOk
    ? explosionSprite.naturalWidth / EXPLOSION_SHEET_COLS
    : 0;
  const frameH = spriteOk
    ? explosionSprite.naturalHeight / EXPLOSION_SHEET_ROWS
    : 0;

  for (let i = explosions.length - 1; i >= 0; i--) {
    const exp = explosions[i];
    const elapsed = now - exp.startTime;
    const frameIndex = Math.floor(elapsed / EXPLOSION_FRAME_DURATION);

    if (frameIndex >= EXPLOSION_FRAME_COUNT) {
      explosions.splice(i, 1);
      continue;
    }

    if (spriteOk) {
      const col = frameIndex % EXPLOSION_SHEET_COLS;
      const row = Math.floor(frameIndex / EXPLOSION_SHEET_COLS);

      ctx.drawImage(
        explosionSprite,
        col * frameW,
        row * frameH,
        frameW,
        frameH, // area sumber: crop 1 frame dari sprite sheet
        exp.x - EXPLOSION_DRAW_SIZE / 2,
        exp.y - EXPLOSION_DRAW_SIZE / 2,
        EXPLOSION_DRAW_SIZE,
        EXPLOSION_DRAW_SIZE,
      );
    } else {
      // Fallback: lingkaran oranye yang membesar & memudar. Tetap kepakai
      // otomatis kalau explosion.png belum ada / belum sempat kemuat.
      const progress = frameIndex / EXPLOSION_FRAME_COUNT;
      const radius = (EXPLOSION_DRAW_SIZE / 2) * (0.3 + progress * 0.7);

      ctx.save();
      ctx.globalAlpha = 1 - progress;
      ctx.fillStyle = "#f97316";
      ctx.beginPath();
      ctx.arc(exp.x, exp.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

// Loop gambar kecil & mandiri, khusus buat nerusin animasi ledakan pas game
// loop utama (yang butuh `running === true`) sudah berhenti -- contohnya pas
// player kena rudal dan nyawa habis, gameOver() langsung menghentikan loop
// utama, padahal animasi ledakan masih pengen jalan ~350ms sebelum diam.
let explosionAnimRunning = false;

function ensureExplosionAnimationRunning() {
  if (explosionAnimRunning) return; // udah ada loop yang jalan, gak perlu dobel
  explosionAnimRunning = true;

  function tick() {
    draw(); // draw() sudah otomatis manggil drawExplosions() di dalamnya

    if (explosions.length > 0) {
      requestAnimationFrame(tick);
    } else {
      explosionAnimRunning = false; // berhenti sendiri begitu semua ledakan selesai
    }
  }

  requestAnimationFrame(tick);
}
// ==================== END EFEK LEDAKAN ====================

// ==================== PERUBAHAN STAGE (PIPA -> RUDAL) ====================
// Banner peringatan gede di tengah layar waktu stage berubah
const stageBanner = document.createElement("div");
stageBanner.id = "stage-banner";
stageBanner.innerHTML = `<div id="stage-banner-text"></div>`;
document.body.appendChild(stageBanner);

const stageBannerStyle = document.createElement("style");
stageBannerStyle.textContent = `
#stage-banner {
  position: fixed;
  top: 38%;
  left: 50%;
  transform: translate(-50%, -50%) scale(0.85);
  z-index: 1800;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.4s ease, transform 0.4s ease;
}
#stage-banner.show {
  opacity: 1;
  transform: translate(-50%, -50%) scale(1);
}
#stage-banner-text {
  font-family: "Press Start 2P", system-ui, sans-serif;
  font-size: 15px;
  color: #fff;
  text-align: center;
  padding: 16px 20px;
  border-radius: 14px;
  background: rgba(127, 29, 29, 0.92);
  border: 2px solid rgba(248, 113, 113, 0.9);
  box-shadow: 0 0 30px rgba(239, 68, 68, 0.7);
  animation: stage-banner-pulse 1s ease-in-out infinite;
  max-width: 300px;
  line-height: 1.6;
}
@keyframes stage-banner-pulse {
  0%, 100% { box-shadow: 0 0 30px rgba(239, 68, 68, 0.7); }
  50% { box-shadow: 0 0 46px rgba(239, 68, 68, 1); }
}
`;
document.head.appendChild(stageBannerStyle);

let stageBannerTimeout = null;

function showStageBanner(text) {
  const el = stageBanner.querySelector("#stage-banner-text");
  el.textContent = text;

  clearTimeout(stageBannerTimeout);
  stageBanner.classList.remove("show");
  void stageBanner.offsetWidth;
  stageBanner.classList.add("show");

  stageBannerTimeout = setTimeout(() => {
    stageBanner.classList.remove("show");
  }, 2600);
}

// Cek apakah skor sekarang sudah cukup buat pindah ke stage rudal (satu arah, tidak balik ke pipa lagi)
function checkStageTransition() {
  if (currentStage === "pipe" && score >= MISSILE_STAGE_SCORE) {
    currentStage = "missile";
    showStageBanner("Be alert!\nfor missiles attacking from all directions!");
    playStageMusic("missile"); // ganti musik latar ke musik rudal
  }
}

// Nilai acak bantu buat spawn rudal
function randomRange(min, max) {
  return Math.random() * (max - min) + min;
}

// Setup video rudal: putar loop di rentang yang stabil (skip animasi peluncuran awal)
if (missileVideo) {
  missileVideo.currentTime = MISSILE_VIDEO_LOOP_START;

  missileVideo.addEventListener("timeupdate", () => {
    if (missileVideo.currentTime >= MISSILE_VIDEO_LOOP_END) {
      missileVideo.currentTime = MISSILE_VIDEO_LOOP_START;
    }
  });

  const tryPlayMissileVideo = () => missileVideo.play().catch(() => {});
  tryPlayMissileVideo();
  // fallback kalau autoplay video diblokir browser: coba lagi begitu ada interaksi pertama
  document.addEventListener("pointerdown", tryPlayMissileVideo, { once: true });
  document.addEventListener("keydown", tryPlayMissileVideo, { once: true });
}
// ==================== END PERUBAHAN STAGE ====================

// ==================== MENU START ====================
function showStartScreen() {
  startScreen.classList.remove("hidden");
}

function hideStartScreen() {
  startScreen.classList.add("hidden");
}
// ==================== END MENU START ====================

// Resize canvas agar selalu full window (pakai visualViewport kalau ada,
// karena di HP itu lebih akurat pas address bar muncul/hilang)
function resizeCanvas() {
  const vv = window.visualViewport;
  canvas.width = vv ? Math.round(vv.width) : window.innerWidth;
  canvas.height = vv ? Math.round(vv.height) : window.innerHeight;
}

// Inisialisasi / restart game
function resetGame() {
  birdY = canvas.height / 2;
  birdVelY = 0;
  obstacles = [];
  explosions = []; // pastikan gak ada ledakan sesi lama yang nyangkut
  score = 0;
  scoreEl.textContent = score;
  lastSpawnTime = 0;
  lastTime = 5;
  running = false;
  gameEnded = false; // buka kunci lagi, siap main baru
  lastPromotedScore = 0;
  clearTimeout(promoTimeout);
  promoBanner.classList.remove("show"); // pastikan banner promosi tidak nyangkut dari sesi sebelumnya

  currentStage = "pipe";
  clearTimeout(stageBannerTimeout);
  stageBanner.classList.remove("show");
  stopStageMusic(); // pastikan musik latar berhenti & siap dimulai lagi dari stage pipa

  lives = 0;
  lastLifeScoreAwarded = 0;
  invulnerableUntil = 0;
  clearTimeout(lifeToastTimeout);
  lifeToast.classList.remove("show");
  updateLivesDisplay();

  messageEl.textContent = "";
  setBadge("READY", "default");
  showStartScreen(); // tampilkan menu start yang lebih proper

  draw(); // gambar posisi awal
}

// Spawn rintangan sesuai stage sekarang (pipa atau rudal)
function spawnObstacle() {
  if (currentStage === "missile") {
    createMissileObstacle();
  } else {
    createPipeObstacle();
  }
}

// Fungsi buat pipe baru (stage awal, skor 0-19)
function createPipeObstacle() {
  const minTop = 50;
  const maxTop = canvas.height - PIPE_GAP - 100; // sisakan tanah
  const topHeight = Math.floor(Math.random() * (maxTop - minTop + 1)) + minTop;

  obstacles.push({
    type: "pipe",
    x: canvas.width,
    topHeight: topHeight,
    scored: false,
  });
}

// Ratakan sudut ke rentang -PI..PI biar perhitungan belok selalu ambil arah terpendek
function normalizeAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Bikin rudal "homing": tiap frame belok sedikit demi sedikit (dibatasi MISSILE_TURN_RATE)
// mengarah ke posisi bird SAAT itu, kecepatannya tetap konstan, cuma arahnya yang berubah.
function homeMissileTowardBird(obs) {
  const desiredAngle = Math.atan2(birdY - obs.y, BIRD_X - obs.x);
  const currentAngle = Math.atan2(obs.vy, obs.vx);
  const diff = normalizeAngle(desiredAngle - currentAngle);
  const turn = Math.max(-MISSILE_TURN_RATE, Math.min(MISSILE_TURN_RATE, diff));
  const newAngle = currentAngle + turn;

  const speed = Math.hypot(obs.vx, obs.vy) || MISSILE_SPEED;
  obs.vx = Math.cos(newAngle) * speed;
  obs.vy = Math.sin(newAngle) * speed;
}

// Hitung vektor kecepatan dari titik spawn (x,y) supaya rudal terbang
// lurus menuju posisi bird SAAT itu (dikunci di awal spawn, bukan homing terus-menerus)
function aimAtBird(x, y) {
  const dx = BIRD_X - x;
  const dy = birdY - y;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;

  return {
    vx: (dx / dist) * MISSILE_SPEED,
    vy: (dy / dist) * MISSILE_SPEED,
  };
}

// Fungsi buat rudal baru (stage kedua, skor >= 20), datang dari 3 arah acak:
// "front" = dari kanan layar kayak pipa, "bottom" = dari bawah nembak ke atas,
// "top" = dari atas nembak ke bawah. Rudal "bottom"/"top" mengarah ke posisi bird.
function createMissileObstacle() {
  const groundHeight = 80;
  const side = MISSILE_SIDES[Math.floor(Math.random() * MISSILE_SIDES.length)];
  let x, y, vx, vy;

  if (side === "front") {
    x = canvas.width + 60;
    y = randomRange(60, canvas.height - groundHeight - 60);
    vx = -MISSILE_SPEED;
    vy = 0;
  } else if (side === "bottom") {
    x = randomRange(canvas.width * 0.55, canvas.width - 60);
    y = canvas.height - groundHeight + 40;
    ({ vx, vy } = aimAtBird(x, y));
  } else {
    // top
    x = randomRange(canvas.width * 0.55, canvas.width - 60);
    y = -40;
    ({ vx, vy } = aimAtBird(x, y));
  }

  obstacles.push({
    type: "missile",
    x,
    y,
    vx,
    vy,
    radius: MISSILE_RADIUS,
    scored: false,
  });

  // Suara rudal meluncur, tiap ada rudal baru muncul (bisa overlap kalau
  // beberapa rudal terbang bersamaan, lihat playMissileLaunchSound di bawah)
  playMissileLaunchSound();
}

// Pool suara rudal meluncur: dibanding bikin elemen <audio> baru (cloneNode)
// tiap kali rudal muncul -- yang artinya decode + alokasi baru tiap spawn, lumayan
// berat buat HP low-end -- kita siapin beberapa instance sekali di awal terus
// dipakai bergantian (round-robin). Masih bisa overlap kalau ada beberapa rudal
// hampir bersamaan, cuma jumlah instance-nya dibatasi & tidak terus2an nyampah GC.
const MISSILE_LAUNCH_POOL_SIZE = 4;
let missileLaunchPool = [];
let missileLaunchPoolIndex = 0;

function getMissileLaunchPool() {
  if (missileLaunchPool.length === 0 && missileSound) {
    for (let i = 0; i < MISSILE_LAUNCH_POOL_SIZE; i++) {
      missileLaunchPool.push(missileSound.cloneNode(true));
    }
  }
  return missileLaunchPool;
}

function playMissileLaunchSound() {
  if (!missileSound) return;

  const pool = getMissileLaunchPool();
  if (pool.length === 0) return;

  const instance = pool[missileLaunchPoolIndex];
  missileLaunchPoolIndex = (missileLaunchPoolIndex + 1) % pool.length;

  instance.currentTime = 0;
  instance.volume = 0.55 * missileSfxVolume;
  instance.play().catch(() => {});
}

// Input: keyboard & mouse
document.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    // Kalau lagi fokus di input (misal slider volume), biarkan input yang nanganin
    // spasi, jangan sampai malah trigger flap pas cuma lagi atur volume
    if (e.target && e.target.tagName === "INPUT") return;

    e.preventDefault(); // cegah scroll & cegah double-trigger lewat tombol start yang fokus
    flap();
  }
});

canvas.addEventListener("mousedown", () => {
  flap();
});

// Input sentuh (HP/tablet): preventDefault supaya browser tidak scroll/zoom
// dan supaya event mousedown "bayangan" yang biasanya menyusul touchstart
// tidak ikut memicu flap() kedua kalinya (double-flap).
canvas.addEventListener(
  "touchstart",
  (e) => {
    e.preventDefault();
    flap();
  },
  { passive: false },
);

// Cegah menu konteks (long-press) muncul di atas canvas di sebagian browser Android
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

// Cegah pinch-zoom (2 jari) di seluruh halaman selagi main
document.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length > 1) e.preventDefault();
  },
  { passive: false },
);

// Cegah double-tap-to-zoom ala Safari iOS (jaga-jaga di luar dukungan viewport meta)
let lastTouchEndTime = 0;
document.addEventListener(
  "touchend",
  (e) => {
    const now = Date.now();
    if (now - lastTouchEndTime <= 300) e.preventDefault();
    lastTouchEndTime = now;
  },
  { passive: false },
);

// Tombol MULAI di menu start
startButton.addEventListener("click", () => {
  flap();
  startButton.blur();
});

// Fungsi flap (lompat)
function flap() {
  // Kalau sedang dalam jeda game over, kunci total input sampai resetGame() jalan
  if (gameEnded) return;

  if (!running) {
    running = true;
    messageEl.textContent = "";
    setBadge("GO", "warning");
    hideStartScreen();
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
    playStageMusic(currentStage); // mulai musik latar (stage pipa di awal)
  }

  birdVelY = FLAP_STRENGTH;

  if (flapSound) {
    flapSound.currentTime = 0;
    flapSound.volume = 0.7 * gameplaySfxVolume;
    flapSound.play().catch(() => {});
  }
}

// Game loop
function gameLoop(timestamp) {
  if (!running) return;

  const deltaTime = timestamp - lastTime;
  lastTime = timestamp;

  update(deltaTime);
  draw();

  if (running) {
    requestAnimationFrame(gameLoop);
  }
}

// Nambah skor + jalankan semua efek yang nempel ke skor (promosi, nyawa, ganti stage, suara)
function incrementScore() {
  score++;
  scoreEl.textContent = score;
  checkPromotion(); // cek apakah skor ini menyentuh kelipatan promosi
  checkLifeReward(); // cek apakah skor ini dapat nyawa tambahan
  checkStageTransition(); // cek apakah skor ini masuk ke stage rudal

  if (scoreSound) {
    scoreSound.currentTime = 0;
    scoreSound.volume = 0.7 * gameplaySfxVolume;
    scoreSound.play().catch(() => {});
  }
}

// Update logika game
function update(deltaTime) {
  birdVelY += GRAVITY;
  birdY += birdVelY;

  // Batas atas
  if (birdY - BIRD_RADIUS < 0) {
    birdY = BIRD_RADIUS;
    birdVelY = 0;
  }

  // Batas bawah (tanah)
  const groundHeight = 80;
  if (birdY + BIRD_RADIUS > canvas.height - groundHeight) {
    birdY = canvas.height - groundHeight - BIRD_RADIUS;
    birdVelY = 0;

    if (!isInvulnerable()) {
      handleCollision();
      return; // hentikan update lebih lanjut di frame ini (sudah game over atau baru revive)
    }
  }

  // Spawn rintangan sesuai interval stage sekarang
  lastSpawnTime += deltaTime;
  const spawnInterval =
    currentStage === "missile" ? MISSILE_SPAWN_INTERVAL : PIPE_SPAWN_INTERVAL;
  if (lastSpawnTime > spawnInterval) {
    spawnObstacle();
    lastSpawnTime = 0;
  }

  // Gerakkan & cek semua rintangan (pipa ATAU rudal, tergantung stage)
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const obs = obstacles[i];

    if (obs.type === "pipe") {
      // Stage sudah pindah ke rudal -> buang pipa sisa seketika, tidak boleh ada yang nyangkut
      if (currentStage !== "pipe") {
        obstacles.splice(i, 1);
        continue;
      }

      obs.x -= PIPE_SPEED;

      // Jika pipa lewat di belakang bird dan belum dihitung
      if (!obs.scored && obs.x + PIPE_WIDTH < BIRD_X) {
        obs.scored = true;
        incrementScore();
      }

      // Hapus pipa yang sudah keluar layar
      if (obs.x + PIPE_WIDTH < 0) {
        obstacles.splice(i, 1);
        continue;
      }

      // Cek collision dengan bird
      if (checkPipeCollision(obs, groundHeight) && !isInvulnerable()) {
        handleCollision();
        break;
      }
    } else {
      // rudal: homing, tiap frame membelok dikit ke arah bird sebelum bergerak
      homeMissileTowardBird(obs);
      obs.x += obs.vx;
      obs.y += obs.vy;

      const offscreen =
        obs.x < -80 ||
        obs.x > canvas.width + 80 ||
        obs.y < -80 ||
        obs.y > canvas.height + 80;

      if (offscreen) {
        // berhasil dihindari begitu keluar layar tanpa kena
        if (!obs.scored) {
          obs.scored = true;
          incrementScore();
        }
        obstacles.splice(i, 1);
        continue;
      }

      if (checkMissileCollision(obs) && !isInvulnerable()) {
        handleCollision("missile");
        break;
      }
    }
  }
}

// Cek tabrakan bird dengan satu pasang pipe
function checkPipeCollision(obs, groundHeight) {
  const inPipeX =
    BIRD_X + BIRD_RADIUS > obs.x && BIRD_X - BIRD_RADIUS < obs.x + PIPE_WIDTH;

  if (!inPipeX) return false;

  const gapTop = obs.topHeight;
  const gapBottom = obs.topHeight + PIPE_GAP;

  const hitTop = birdY - BIRD_RADIUS < gapTop;
  const hitBottom =
    birdY + BIRD_RADIUS > gapBottom &&
    birdY + BIRD_RADIUS < canvas.height - groundHeight;

  return hitTop || hitBottom;
}

// Cek tabrakan bird dengan rudal (deteksi lingkaran sederhana)
function checkMissileCollision(obs) {
  const dx = BIRD_X - obs.x;
  const dy = birdY - obs.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  return dist < BIRD_RADIUS + obs.radius;
}

// Cache gradient background: bikin objek gradient baru tiap frame (60x/detik)
// itu alokasi yang gak perlu -- warnanya cuma berubah pas ganti stage atau resize.
// Jadi kita simpan & pakai ulang, cuma bikin ulang kalau memang perlu.
let cachedBgGradient = null;
let cachedBgGradientKey = "";

function getBackgroundGradient(isMissileStage) {
  const key = `${isMissileStage}-${canvas.width}-${canvas.height}`;
  if (cachedBgGradient && cachedBgGradientKey === key) {
    return cachedBgGradient;
  }

  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  if (isMissileStage) {
    gradient.addColorStop(0, "#1f2937");
    gradient.addColorStop(0.45, "#3f2d3d");
    gradient.addColorStop(1, "#57291f");
  } else {
    gradient.addColorStop(0, "#87ceeb");
    gradient.addColorStop(0.4, "#b3f0ff");
    gradient.addColorStop(1, "#98fb98");
  }

  cachedBgGradient = gradient;
  cachedBgGradientKey = key;
  return gradient;
}

// Gambar semua elemen
function draw() {
  const isMissileStage = currentStage === "missile";

  // background langit (berubah jadi lebih genting waktu masuk stage rudal)
  ctx.fillStyle = getBackgroundGradient(isMissileStage);
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // awan sederhana (cuma di stage pipa, biar stage rudal kelihatan lebih genting)
  if (!isMissileStage) {
    drawCloud(70, 80, 18);
    drawCloud(canvas.width - 140, 60, 22);
    drawCloud(canvas.width - 60, 140, 15);
  }

  // tanah
  const groundHeight = 80;
  ctx.fillStyle = isMissileStage ? "#4b5563" : "#d2b48c";
  ctx.fillRect(0, canvas.height - groundHeight, canvas.width, groundHeight);

  ctx.fillStyle = isMissileStage ? "#374151" : "#c28b59";
  ctx.fillRect(0, canvas.height - groundHeight, canvas.width, 10);

  // bird (kedip singkat kalau sedang kebal habis pakai nyawa)
  const birdVisible =
    !isInvulnerable() || Math.floor(performance.now() / 120) % 2 === 0;

  if (birdVisible) {
    ctx.beginPath();
    ctx.arc(BIRD_X, birdY, BIRD_RADIUS, 0, Math.PI * 2);
    ctx.fillStyle = "yellow";
    ctx.fill();
    ctx.closePath();

    ctx.strokeStyle = "#000";
    ctx.lineWidth = 2;
    ctx.stroke();

    // mata
    ctx.beginPath();
    ctx.arc(BIRD_X + 6, birdY - 4, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#000";
    ctx.fill();
    ctx.closePath();

    // paruh
    ctx.fillStyle = "orange";
    ctx.beginPath();
    ctx.moveTo(BIRD_X + BIRD_RADIUS, birdY);
    ctx.lineTo(BIRD_X + BIRD_RADIUS + 10, birdY - 4);
    ctx.lineTo(BIRD_X + BIRD_RADIUS + 10, birdY + 4);
    ctx.closePath();
    ctx.fill();
  }

  // Update cache frame video rudal SEKALI per frame (bukan per rudal -- lihat
  // catatan di updateMissileFrameCache). Cukup dilakukan kalau memang lagi
  // stage rudal, biar gak nge-draw video ke canvas offscreen sia-sia di stage pipa.
  if (isMissileStage) {
    updateMissileFrameCache();
  }

  // rintangan (pipa atau rudal, tergantung stage). Pakai for-loop biasa (bukan
  // .forEach) biar gak bikin closure/fungsi baru tiap frame.
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    if (obs.type === "pipe") {
      drawPipe(obs, groundHeight);
    } else {
      drawMissile(obs);
    }
  }

  // efek ledakan (kalau ada) digambar paling atas, nutupin bird & rudal
  drawExplosions();
}

// Gambar satu pasang pipa
function drawPipe(obs, groundHeight) {
  ctx.fillStyle = "#2ecc71";
  ctx.fillRect(obs.x, 0, PIPE_WIDTH, obs.topHeight);

  ctx.fillRect(
    obs.x,
    obs.topHeight + PIPE_GAP,
    PIPE_WIDTH,
    canvas.height - obs.topHeight - PIPE_GAP - groundHeight,
  );

  ctx.fillStyle = "#27ae60";
  ctx.fillRect(obs.x - 4, obs.topHeight - 10, PIPE_WIDTH + 8, 10);
  ctx.fillRect(obs.x - 4, obs.topHeight + PIPE_GAP, PIPE_WIDTH + 8, 10);
}

// Ambil frame video rudal saat ini & simpan ke canvas offscreen (missileFrameCanvas).
// PENTING: dipanggil SEKALI per frame di draw(), bukan di dalam drawMissile().
// Alasannya: kalau dipanggil di dalam drawMissile(), pas ada 2-3 rudal bareng di
// layar, kita nge-decode & nge-draw video yang SAMA berkali-kali per frame --
// padahal semua rudal berbagi 1 cache gambar yang sama. Motong ini jadi 1x per
// frame lumayan ringanin kerja GPU/CPU pas stage rudal makin ramai di HP.
//
// Update cache tiap kali video punya frame valid (readyState >= 2). Ini yang
// bikin loop video (reset currentTime tiap ~5 detik) tidak lagi kelihatan
// sebagai kedipan oval jingga: selama video sesaat "seeking", kita tetap pakai
// frame terakhir yang sempat valid dari cache ini.
function updateMissileFrameCache() {
  if (missileVideo && missileVideo.readyState >= 2 && missileFrameCtx) {
    missileFrameCtx.clearRect(0, 0, MISSILE_DRAW_WIDTH, MISSILE_DRAW_HEIGHT);
    missileFrameCtx.drawImage(
      missileVideo,
      0,
      0,
      MISSILE_DRAW_WIDTH,
      MISSILE_DRAW_HEIGHT,
    );
    missileFrameReady = true;
  }
}

// Gambar satu rudal pakai video, diputar mengikuti arah geraknya.
// Background hitam video "dihilangkan" pakai blend mode lighten, jadi cuma
// api/rudalnya yang kelihatan menyatu di atas langit.
function drawMissile(obs) {
  // Video rudal aslinya menghadap ke KIRI (moncong di kiri, api di kanan),
  // jadi arah gerak perlu diputar +180° biar moncongnya betulan mengarah
  // ke arah terbang, bukan kebalik/mundur.
  const angle = Math.atan2(obs.vy, obs.vx) + Math.PI;

  ctx.save();
  ctx.translate(obs.x, obs.y);
  ctx.rotate(angle);

  if (missileFrameReady) {
    ctx.globalCompositeOperation = "lighten";
    ctx.drawImage(
      missileFrameCanvas,
      -MISSILE_DRAW_WIDTH / 2,
      -MISSILE_DRAW_HEIGHT / 2,
      MISSILE_DRAW_WIDTH,
      MISSILE_DRAW_HEIGHT,
    );
    ctx.globalCompositeOperation = "source-over";
  } else {
    // fallback sederhana, cuma kepakai sekali di awal SEBELUM video pernah
    // sempat render frame sama sekali (misal koneksi lambat pas load pertama)
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.ellipse(
      0,
      0,
      MISSILE_DRAW_WIDTH / 2,
      MISSILE_DRAW_HEIGHT / 2,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  ctx.restore();
}

// Awan sederhana
function drawCloud(x, y, radius) {
  ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.arc(x + radius, y + 4, radius * 0.9, 0, Math.PI * 2);
  ctx.arc(x - radius, y + 4, radius * 0.9, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
}

// Badge helper
function setBadge(text, type) {
  badgeEl.textContent = text;
  badgeEl.classList.remove("badge-warning", "badge-danger");

  if (type === "warning") {
    badgeEl.classList.add("badge-warning");
  } else if (type === "danger") {
    badgeEl.classList.add("badge-danger");
  }
}

// Game over
function gameOver(sourceType) {
  if (!running) return;

  running = false;
  gameEnded = true; // kunci input sampai resetGame() dipanggil
  setBadge("DAYUM U HIT SOMETHING", "danger");

  stopStageMusic(); // musik langsung berhenti pas mati, nggak nunggu resetGame()
  playImpactSound(sourceType, 0.8);

  messageEl.textContent = "Game Over! Tunggu sebentar...";

  // Kalau ada ledakan yang lagi aktif (kena rudal), pastikan animasinya tetap
  // jalan walau game loop utama sudah berhenti (lihat catatan di
  // ensureExplosionAnimationRunning).
  ensureExplosionAnimationRunning();

  setTimeout(resetGame, 2000);
}

// Event resize (termasuk saat address bar HP muncul/hilang & rotasi layar)
window.addEventListener("resize", () => {
  resizeCanvas();
  draw();
});

window.addEventListener("orientationchange", () => {
  // Beri sedikit jeda: dimensi window kadang belum update tepat saat event ini
  // ditembak (khususnya di beberapa browser Android/iOS).
  setTimeout(() => {
    resizeCanvas();
    draw();
  }, 100);
});

if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", () => {
    resizeCanvas();
    draw();
  });
}

// Hemat baterai/CPU pas app di-background (pindah app lain, kunci layar, dst):
// pause video rudal & musik latar, lalu lanjutkan pas balik lagi -- daripada
// dibiarkan terus decode video/audio yang toh tidak kelihatan/kedengaran.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    if (missileVideo) missileVideo.pause();
    if (pipeMusic && !pipeMusic.paused) pipeMusic.pause();
    if (missileMusic && !missileMusic.paused) missileMusic.pause();
  } else {
    if (missileVideo) missileVideo.play().catch(() => {});
    if (running) {
      const track = currentStage === "missile" ? missileMusic : pipeMusic;
      if (track) track.play().catch(() => {});
    }
  }
});

// Start
resizeCanvas();
resetGame();
