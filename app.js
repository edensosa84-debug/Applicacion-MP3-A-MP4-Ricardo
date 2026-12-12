const CLAVE_PRIVADA = "2007";
const FB = "https://chat-clase-f7b1a-default-rtdb" + ".firebaseio.com";

const modalLogin = document.getElementById("modalLogin");
const listaEl = document.getElementById("listaAudios");
const inBuscar = document.getElementById("inBuscar");
const btnPermisos = document.getElementById("btnPermisos");

const playerBar = document.getElementById("playerBar");
const visorVideo = document.getElementById("visorVideo");
const mediaTag = document.getElementById("mediaTag");
const iconoDisco = document.getElementById("iconoDisco");
const pistaTitulo = document.getElementById("pistaTitulo");
const tActual = document.getElementById("tActual");
const tTotal = document.getElementById("tTotal");
const barraProgreso = document.getElementById("barraProgreso");
const btnPlay = document.getElementById("btnPlay");
const btnRestaurarVid = document.getElementById("btnRestaurarVid");

let pistas = [];
let indiceActual = -1;
let filtroTipo = "TODOS";
let expandido = false;

// Permisos
if (!("Notification" in window) || Notification.permission !== "default" || localStorage.getItem("mediaPermOk") === "1") {
  btnPermisos.style.display = "none";
}

btnPermisos.onclick = async () => {
  btnPermisos.style.display = "none";
  localStorage.setItem("mediaPermOk", "1");
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") await ctx.resume();
  } catch (e) {}
  if ("Notification" in window && Notification.permission === "default") {
    const res = await Notification.requestPermission();
    if (res === "granted") new Notification("Mi Reproductor", { body: "¡Permisos activados!" });
  }
};

function notificarCambioPista(pista) {
  if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
    new Notification("Reproduciendo ahora", { body: pista.titulo });
  }
}

// Acceso con clave 2007
function revisarAcceso() {
  modalLogin.style.display = sessionStorage.getItem("musicaAuth2007") === "ok" ? "none" : "flex";
}
revisarAcceso();

document.getElementById("formLogin").onsubmit = (e) => {
  e.preventDefault();
  if (document.getElementById("inClave").value === CLAVE_PRIVADA) {
    sessionStorage.setItem("musicaAuth2007", "ok");
    document.getElementById("inClave").value = "";
    revisarAcceso();
    renderizar();
  } else {
    alert("Contraseña incorrecta.");
  }
};

document.getElementById("btnSalir").onclick = () => {
  sessionStorage.removeItem("musicaAuth2007");
  cerrarTodoReproductor();
  revisarAcceso();
};

// Conexión a Firebase
const cdn = "https://www.gstatic" + ".com/firebasejs/10.12.2/";
const { initializeApp } = await import(cdn + "firebase-app.js");
const { getDatabase, ref, remove, onValue } = await import(cdn + "firebase-database.js");

const db = getDatabase(initializeApp({ databaseURL: FB }));
const mediaRef = ref(db, "mi_musica");

onValue(mediaRef, (snap) => {
  const data = snap.val();
  pistas = data ? Object.entries(data).map(([id, v]) => ({ id, ...v })).reverse() : [];
  renderizar();
});

// Pestañas MP3 / MP4
const botonesTab = document.querySelectorAll("#barraFiltros .tab");
botonesTab.forEach((btn) => {
  btn.addEventListener("click", () => {
    botonesTab.forEach((b) => b.classList.remove("activa"));
    btn.classList.add("activa");
    filtroTipo = btn.getAttribute("data-filtro");
    renderizar();
  });
});

function esArchivoVideo(item) {
  if (item.tipo === "MP3") return false;
  if (item.tipo === "MP4") return true;
  if (item.url && item.url.includes("mi_musica_mp3")) return false;
  return /\.(mp4|mov|webm|mkv)(\?|$)/i.test(item.url || "");
}

function renderizar() {
  if (sessionStorage.getItem("musicaAuth2007") !== "ok") return;
  const q = inBuscar.value.trim().toLowerCase();
  listaEl.innerHTML = "";

  const filtradas = pistas.filter((c) => {
    const tipoItem = esArchivoVideo(c) ? "MP4" : "MP3";
    const okTipo = filtroTipo === "TODOS" || tipoItem === filtroTipo;
    return okTipo && (c.titulo || "").toLowerCase().includes(q);
  });

  if (!filtradas.length) {
    listaEl.innerHTML = `<div class="vacio">No hay archivos disponibles en esta sección.</div>`;
    return;
  }

  filtradas.forEach((c) => {
    const idxReal = pistas.findIndex((item) => item.id === c.id);
    const activa = idxReal === indiceActual;
    const esVideo = esArchivoVideo(c);
    const div = document.createElement("div");
    div.className = "item" + (activa ? " activa" : "");

    div.innerHTML = `
      <div class="item-izq">
        <div class="icono-nota">${activa ? "🔊" : (esVideo ? "🎬" : "🎵")}</div>
        <div style="min-width:0">
          <div class="item-titulo">${esc(c.titulo)}</div>
          <div class="item-meta">
            <span class="badge-tipo ${esVideo ? "mp4" : ""}">${esVideo ? "MP4" : "MP3"}</span>
            <span>${c.fecha || ""}</span>
          </div>
        </div>
      </div>
      <button type="button" class="del-btn" title="Eliminar">🗑️</button>
    `;

    div.querySelector(".item-izq").onclick = () => tocarPista(idxReal);
    div.querySelector(".del-btn").onclick = (e) => {
      e.stopPropagation();
      if (confirm(`¿Eliminar "${c.titulo}"?`)) {
        if (activa) cerrarTodoReproductor();
        remove(ref(db, "mi_musica/" + c.id));
      }
    };

    listaEl.appendChild(div);
  });
}

inBuscar.oninput = renderizar;
// Reproducción y segundo plano
function configurarControlesPantallaBloqueo(pista, esVideo) {
  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: pista.titulo,
      artist: "Mi Biblioteca Privada",
      album: esVideo ? "Video MP4" : "Audio MP3"
    });
    navigator.mediaSession.setActionHandler("play", () => { mediaTag.play(); btnPlay.textContent = "⏸"; });
    navigator.mediaSession.setActionHandler("pause", () => { mediaTag.pause(); btnPlay.textContent = "▶"; });
    navigator.mediaSession.setActionHandler("previoustrack", () => document.getElementById("btnPrev").click());
    navigator.mediaSession.setActionHandler("nexttrack", () => document.getElementById("btnNext").click());
  }
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden && indiceActual !== -1 && !mediaTag.paused) {
    mediaTag.play().catch(() => {});
  }
});

function tocarPista(idx) {
  if (idx < 0 || idx >= pistas.length) return;
  indiceActual = idx;
  const pista = pistas[idx];
  const esVideo = esArchivoVideo(pista);

  playerBar.style.display = "flex";
  playerBar.style.transform = "translate(0, 0)";
  playerBar.style.opacity = "1";

  mediaTag.src = pista.url;
  pistaTitulo.textContent = pista.titulo;
  iconoDisco.textContent = esVideo ? "🎬" : "🎵";
  visorVideo.style.display = esVideo ? "block" : "none";
  btnRestaurarVid.style.display = "none";

  mediaTag.play();
  btnPlay.textContent = "⏸";
  configurarControlesPantallaBloqueo(pista, esVideo);
  notificarCambioPista(pista);
  renderizar();
}

// Cerrar y detener reproductor (botón ✕ o deslizando la barra)
function cerrarTodoReproductor() {
  if (expandido) btnFull.onclick();
  mediaTag.pause();
  mediaTag.removeAttribute("src");
  mediaTag.load();
  btnPlay.textContent = "▶";
  visorVideo.style.display = "none";
  btnRestaurarVid.style.display = "none";
  playerBar.style.display = "none";
  indiceActual = -1;
  renderizar();
}

document.getElementById("btnCerrarPlayer").onclick = cerrarTodoReproductor;

// Gesto de deslizar (swipe) para quitar la barra inferior
let startX = 0, startY = 0, moviendo = false;

playerBar.addEventListener("touchstart", (e) => {
  if (e.target.tagName === "INPUT" || e.target.tagName === "BUTTON") return;
  startX = e.touches[0].clientX;
  startY = e.touches[0].clientY;
  moviendo = true;
  playerBar.style.transition = "none";
}, { passive: true });

playerBar.addEventListener("touchmove", (e) => {
  if (!moviendo) return;
  const dx = e.touches[0].clientX - startX;
  const dy = Math.max(0, e.touches[0].clientY - startY);
  playerBar.style.transform = `translate(${dx}px, ${dy}px)`;
  playerBar.style.opacity = Math.max(0.2, 1 - (Math.abs(dx) + dy) / 220);
}, { passive: true });

playerBar.addEventListener("touchend", (e) => {
  if (!moviendo) return;
  moviendo = false;
  playerBar.style.transition = "transform .25s ease, opacity .25s ease";
  const dx = e.changedTouches[0].clientX - startX;
  const dy = e.changedTouches[0].clientY - startY;

  if (Math.abs(dx) > 90 || dy > 45) {
    playerBar.style.transform = `translate(${dx > 0 ? 300 : -300}px, ${dy}px)`;
    playerBar.style.opacity = "0";
    setTimeout(cerrarTodoReproductor, 220);
  } else {
    playerBar.style.transform = "translate(0, 0)";
    playerBar.style.opacity = "1";
  }
});

// Agrandar video
const btnFull = document.getElementById("btnFull");

btnFull.onclick = async () => {
  try {
    if (mediaTag.requestFullscreen) { await mediaTag.requestFullscreen(); return; }
    else if (mediaTag.webkitEnterFullscreen) { mediaTag.webkitEnterFullscreen(); return; }
    else if (mediaTag.webkitRequestFullscreen) { mediaTag.webkitRequestFullscreen(); return; }
  } catch (err) {}

  expandido = !expandido;
  if (expandido) {
    visorVideo.style.position = "fixed";
    visorVideo.style.inset = "0";
    visorVideo.style.zIndex = "300";
    visorVideo.style.display = "flex";
    visorVideo.style.alignItems = "center";
    mediaTag.style.maxHeight = "85dvh";
    btnFull.textContent = "✕ Reducir video";
  } else {
    visorVideo.style.position = "static";
    visorVideo.style.zIndex = "auto";
    visorVideo.style.display = "block";
    mediaTag.style.maxHeight = "380px";
    btnFull.textContent = "⛶ Agrandar video";
  }
};

document.getElementById("btnMinVideo").onclick = () => {
  if (expandido) btnFull.onclick();
  visorVideo.style.display = "none";
  btnRestaurarVid.style.display = "inline-block";
};

btnRestaurarVid.onclick = () => {
  visorVideo.style.display = "block";
  btnRestaurarVid.style.display = "none";
};

btnPlay.onclick = () => {
  if (!mediaTag.src && pistas.length) return tocarPista(0);
  if (mediaTag.paused) {
    mediaTag.play();
    btnPlay.textContent = "⏸";
  } else {
    mediaTag.pause();
    btnPlay.textContent = "▶";
  }
};

document.getElementById("btnNext").onclick = () => {
  if (pistas.length) tocarPista((indiceActual + 1) % pistas.length);
};

document.getElementById("btnPrev").onclick = () => {
  if (pistas.length) tocarPista((indiceActual - 1 + pistas.length) % pistas.length);
};

mediaTag.onended = () => {
  if (pistas.length) tocarPista((indiceActual + 1) % pistas.length);
};

mediaTag.ontimeupdate = () => {
  if (!mediaTag.duration) return;
  barraProgreso.value = (mediaTag.currentTime / mediaTag.duration) * 100;
  tActual.textContent = formatoTiempo(mediaTag.currentTime);
  tTotal.textContent = formatoTiempo(mediaTag.duration);
};

barraProgreso.oninput = () => {
  if (mediaTag.duration) {
    mediaTag.currentTime = (barraProgreso.value / 100) * mediaTag.duration;
  }
};

function formatoTiempo(seg) {
  const m = Math.floor(seg / 60);
  const s = Math.floor(seg % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function esc(s) {
  const p = document.createElement("p");
  p.textContent = s;
  return p.innerHTML;
}
