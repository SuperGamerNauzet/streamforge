import "./style.css";
import {
  Room, RoomEvent, Track, createLocalTracks
} from "livekit-client";

const app = document.querySelector("#app");
let room = null;
let localTracks = [];
let role = "host";
let roomName = "";

app.innerHTML = `
  <div class="shell">
    <header class="topbar">
      <a class="brand" href="#"><span class="brand-mark">S</span> STREAMFORGE</a>
      <div class="top-status"><span class="pulse"></span> ESTUDIO EN VIVO</div>
      <div class="avatar">SF</div>
    </header>
    <main>
      <section class="hero">
        <div>
          <div class="eyebrow">TU ESCENARIO. TUS REGLAS.</div>
          <h1>Tu directo,<br><span>sin límites.</span></h1>
          <p>Invita a otras personas, mezcla sus cámaras y controla tu emisión desde un solo estudio.</p>
        </div>
        <div class="hero-orb"><div class="orb-inner">SF</div></div>
      </section>

      <section class="setup panel">
        <div class="section-head">
          <div><div class="eyebrow">CENTRO DE CONTROL</div><h2>Entrar al estudio</h2></div>
          <span class="tag">BETA · 0.1</span>
        </div>
        <div class="form-grid">
          <label>Nombre de la sala<input id="room" value="mi-primer-directo" maxlength="64"></label>
          <label>Tu nombre<input id="identity" value="Streamer" maxlength="40"></label>
          <label>Modo<select id="role"><option value="host">Streamer / Director</option><option value="guest">Invitado</option><option value="viewer">Espectador</option></select></label>
        </div>
        <div class="actions">
          <button class="primary" id="join">Entrar al estudio <span>↗</span></button>
          <button class="secondary" id="copyInvite">Copiar enlace de invitado</button>
        </div>
        <p class="hint" id="status">Conecta una sala para empezar. El servidor multimedia debe estar iniciado.</p>
      </section>

      <section class="studio panel">
        <div class="section-head">
          <div><div class="eyebrow">REALIZACIÓN</div><h2>Monitor de fuentes</h2></div>
          <div class="live-pill"><span></span> PREVIEW</div>
        </div>
        <div class="stage" id="stage">
          <div class="stage-empty"><div class="play-icon">▶</div><strong>Tu escenario aparecerá aquí</strong><small>Conecta cámaras o invitados para empezar</small></div>
        </div>
        <div class="studio-bottom">
          <div><strong>Fuentes conectadas</strong><small id="sourceCount">0 fuentes</small></div>
          <div class="source-list" id="sources"><span class="empty-source">Esperando fuentes…</span></div>
        </div>
      </section>

      <section class="tools-grid">
        <article class="panel tool-card">
          <div class="tool-icon">♫</div><div class="eyebrow">MEZCLADOR</div><h3>Control de audio</h3>
          <p>La base para controlar por separado el volumen de cada participante.</p>
          <div class="mixer-placeholder"><span>MICRÓFONO</span><div class="meter"><i></i></div><b>—</b></div>
          <div class="mixer-placeholder"><span>INVITADOS</span><div class="meter"><i class="short"></i></div><b>—</b></div>
        </article>
        <article class="panel tool-card">
          <div class="tool-icon">▦</div><div class="eyebrow">REALIZACIÓN</div><h3>Escenas</h3>
          <p>Prepara distintas composiciones y cambia entre ellas durante el directo.</p>
          <div class="scene-row"><span class="scene active">01 · Principal</span><span class="scene">02 · Entrevista</span><span class="scene">＋</span></div>
        </article>
        <article class="panel tool-card">
          <div class="tool-icon">⇧</div><div class="eyebrow">INVITACIONES</div><h3>Trae a alguien</h3>
          <p>Comparte el enlace de sala para que tus invitados conecten sus dispositivos.</p>
          <button class="secondary full" id="copyInvite2">Copiar enlace</button>
        </article>
      </section>
      <footer>STREAMFORGE <span>Construyendo una nueva forma de emitir.</span></footer>
    </main>
  </div>
`;

const $ = (id) => document.getElementById(id);
const setStatus = (message, error = false) => {
  $("status").textContent = message;
  $("status").className = error ? "hint error" : "hint";
};

function inviteUrl() {
  const room = $("room").value.trim();
  const url = new URL(location.href);
  url.searchParams.set("room", room);
  url.searchParams.set("role", "guest");
  return url.toString();
}
async function copyInvite() {
  try {
    await navigator.clipboard.writeText(inviteUrl());
    setStatus("Enlace de invitado copiado. Compártelo con quien quieras invitar.");
  } catch {
    setStatus("No se pudo copiar automáticamente. Copia la dirección del navegador y añade ?room=NOMBRE&role=guest.", true);
  }
}
$("copyInvite").addEventListener("click", copyInvite);
$("copyInvite2").addEventListener("click", copyInvite);

const params = new URLSearchParams(location.search);
if (params.get("room")) $("room").value = params.get("room");
if (params.get("role") === "guest") $("role").value = "guest";

$("join").addEventListener("click", async () => {
  roomName = $("room").value.trim();
  const identity = $("identity").value.trim();
  role = $("role").value;
  if (!roomName || !identity) return setStatus("Escribe un nombre de sala y tu nombre.", true);
  $("join").disabled = true;
  setStatus("Conectando con el servidor…");
  try {
    const response = await fetch("/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room: roomName, identity, role })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Error al solicitar acceso.");
    room = new Room({ adaptiveStream: true, dynacast: true });
    room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
      attachTrack(track, participant.identity);
      renderSources();
    });
    room.on(RoomEvent.TrackUnsubscribed, (track) => {
      track.detach().forEach(el => el.remove());
      renderSources();
    });
    room.on(RoomEvent.ParticipantConnected, renderSources);
    room.on(RoomEvent.ParticipantDisconnected, renderSources);
    room.on(RoomEvent.Disconnected, () => setStatus("Te has desconectado."));
    await room.connect(data.url, data.token);
    if (role !== "viewer") {
      localTracks = await createLocalTracks({ audio: true, video: true });
      for (const track of localTracks) {
        await room.localParticipant.publishTrack(track);
        if (track.kind === Track.Kind.Video) attachTrack(track, identity);
      }
    }
    $("join").textContent = "Conectado ✓";
    setStatus(`Conectado a "${roomName}" como ${role}. Comparte el enlace para invitar participantes.`);
    renderSources();
  } catch (error) {
    console.error(error);
    setStatus(`${error.message} Comprueba que LiveKit y el servidor estén iniciados.`, true);
    $("join").disabled = false;
  }
});

function attachTrack(track, label) {
  if (track.kind !== Track.Kind.Video) return;
  const video = track.attach();
  video.className = "video-tile";
  video.autoplay = true;
  video.playsInline = true;
  const wrap = document.createElement("div");
  wrap.className = "video-wrap";
  wrap.append(video);
  const caption = document.createElement("span");
  caption.className = "video-label";
  caption.textContent = label;
  wrap.append(caption);
  $("stage").querySelector(".stage-empty")?.remove();
  $("stage").append(wrap);
}
function renderSources() {
  const participants = room ? [room.localParticipant, ...room.remoteParticipants.values()] : [];
  $("sourceCount").textContent = `${participants.length} participantes`;
  $("sources").innerHTML = "";
  for (const p of participants) {
    const item = document.createElement("span");
    item.className = "source-chip";
    item.textContent = p.identity;
    $("sources").append(item);
  }
  if (!participants.length) $("sources").innerHTML = '<span class="empty-source">Esperando fuentes…</span>';
}
