import { Room, RoomEvent, Track, createLocalTracks, createLocalVideoTrack } from "livekit-client";

const $ = (id) => app.querySelector("#" + id);
const node = (tag, cls, text) => { const n=document.createElement(tag); if(cls)n.className=cls; if(text!==undefined)n.textContent=text; return n; };
const uid = () => Math.random().toString(36).slice(2,10);

export function mountStudio({app,user,profile,api,onBack}) {
  app.innerHTML = '<div class="obs-app"><header class="obs-top"><div class="obs-brand"><b>SF</b><span>STREAMFORGE <small>STUDIO</small></span></div><div class="obs-top-center"><span class="obs-live-dot"></span><span id="obs-status">SIN EMISIÓN</span></div><div class="obs-top-actions"><button class="obs-btn" id="obs-back">← Volver</button><button class="obs-btn obs-danger" id="obs-end" disabled>Finalizar emisión</button></div></header><main class="obs-workspace"><section class="obs-main"><div class="obs-panel obs-preview-panel"><div class="obs-panel-head"><div><b>VISTA PREVIA</b><small>Composición de salida</small></div><span class="obs-resolution">16:9 · 1080p</span></div><div class="obs-stage-wrap"><div class="obs-stage" id="obs-stage"><div class="obs-stage-empty">Añade una fuente o inicia una emisión para empezar.</div></div></div><div class="obs-preview-foot"><span id="obs-scene-label">Escena: Escena 1</span><span id="obs-source-count">0 fuentes</span></div></div><div class="obs-panel obs-controls-panel"><div class="obs-panel-head"><div><b>CONTROLES DE EMISIÓN</b><small>Conexión LiveKit</small></div><span id="obs-connection" class="obs-connection">DESCONECTADO</span></div><div class="obs-stream-form"><label>Título<input id="obs-title" maxlength="80" placeholder="Mi directo"></label><label>Categoría<input id="obs-category" maxlength="40" value="General"></label></div><div class="obs-action-row"><button class="obs-btn obs-primary" id="obs-start">● Iniciar emisión</button><button class="obs-btn" id="obs-pause" disabled>Ⅱ Pausar</button><button class="obs-btn" id="obs-invite" disabled>Copiar invitación</button><button class="obs-btn" id="obs-screen" disabled>▣ Compartir pantalla</button></div><p id="obs-notice" class="obs-notice">Prepara tus escenas y fuentes antes de emitir.</p></div></section><aside class="obs-side"><section class="obs-panel obs-scenes-panel"><div class="obs-panel-head"><div><b>ESCENAS</b><small>Organiza tus composiciones</small></div><button class="obs-mini-btn" id="obs-add-scene">＋</button></div><div id="obs-scenes" class="obs-scene-list"></div><div class="obs-inline-actions"><button class="obs-text-btn" id="obs-rename-scene">Renombrar</button><button class="obs-text-btn" id="obs-delete-scene">Eliminar</button></div><div class="obs-transition"><label>Transición<select id="obs-transition"><option value="cut">Corte</option><option value="fade">Fundido</option></select></label><label>Duración<input id="obs-duration" type="number" min="0" max="2000" step="100" value="300"> <small>ms</small></label></div></section><section class="obs-panel obs-sources-panel"><div class="obs-panel-head"><div><b>FUENTES</b><small id="obs-source-subtitle">Fuentes de la escena</small></div><button class="obs-mini-btn" id="obs-add-source">＋ Añadir</button></div><div id="obs-sources" class="obs-source-list"><div class="obs-empty">Todavía no hay fuentes.</div></div><div class="obs-source-menu" id="obs-source-menu" hidden><button data-source="camera">Cámara</button><button data-source="image">Imagen</button><button data-source="video">Vídeo</button><button data-source="audio">Audio</button></div></section><section class="obs-panel obs-mixer-panel"><div class="obs-panel-head"><div><b>MEZCLADOR DE AUDIO</b><small>Volumen independiente por fuente</small></div></div><div id="obs-mixer" class="obs-mixer"><div class="obs-empty">Las fuentes de audio aparecerán aquí.</div></div></section><section class="obs-panel obs-guests-panel"><div class="obs-panel-head"><div><b>PARTICIPANTES</b><small>Streamer e invitados</small></div></div><div id="obs-participants" class="obs-empty">Aún no hay participantes conectados.</div></section></aside></main><footer class="obs-footer"><span>STREAMFORGE STUDIO</span><span>Estudio web · LiveKit</span></footer><input id="obs-file" type="file" accept="image/*,video/*,audio/*" hidden></div>';
  const stage=$("obs-stage"), scenesEl=$("obs-scenes"), sourcesEl=$("obs-sources"), mixerEl=$("obs-mixer"), notice=$("obs-notice");
  let scenes=[{id:uid(),name:"Escena 1",sourceIds:[]}], currentScene=scenes[0].id, sources=[], room=null, streamRoom=null, localTracks=[], paused=false, mediaUrl=null, outputCanvas=null, outputTrack=null, outputFrame=0;
  const scene=()=>scenes.find(s=>s.id===currentScene)||scenes[0];
  const say=(t,bad=false)=>{notice.textContent=t;notice.className="obs-notice"+(bad?" is-error":"");};
  const sourceFor=(id)=>sources.find(s=>s.id===id);
  const sceneSources=()=>scene().sourceIds.map(sourceFor).filter(Boolean);
  function renderScenes(){
    scenesEl.innerHTML="";
    scenes.forEach(s=>{const b=node("button","obs-scene"+(s.id===currentScene?" active":""));b.type="button";const name=node("b","",s.name);const count=node("small","",s.sourceIds.length+" fuentes");b.append(name,count);b.onclick=()=>switchScene(s.id);scenesEl.append(b);});
    $("obs-scene-label").textContent="Escena: "+scene().name;
  }
  function renderStage(){
    stage.innerHTML="";
    const list=sceneSources().filter(s=>s.visible&&s.type!=="audio");
    if(!list.length){stage.append(node("div","obs-stage-empty","Esta escena está vacía. Añade fuentes con el botón ＋."));}
    list.forEach((s,i)=>{
      const wrap=node("div","obs-canvas-source source-"+s.type);wrap.dataset.id=s.id;const pos=s.transform||{x:10,y:10,w:80,h:80};wrap.style.left=pos.x+"%";wrap.style.top=pos.y+"%";wrap.style.width=pos.w+"%";wrap.style.height=pos.h+"%";wrap.style.zIndex=String(i+1);wrap.style.position="absolute";wrap.style.flex="none";wrap.style.cursor="move";wrap.onpointerdown=e=>{if(e.target.closest(".obs-resize-handle"))return;e.preventDefault();const bounds=stage.getBoundingClientRect();const startX=e.clientX,startY=e.clientY,baseX=pos.x,baseY=pos.y;wrap.setPointerCapture(e.pointerId);const move=ev=>{const p=s.transform||(s.transform={...pos});p.x=Math.max(0,Math.min(100-p.w,baseX+(ev.clientX-startX)/bounds.width*100));p.y=Math.max(0,Math.min(100-p.h,baseY+(ev.clientY-startY)/bounds.height*100));wrap.style.left=p.x+"%";wrap.style.top=p.y+"%";};const up=()=>{wrap.removeEventListener("pointermove",move);wrap.removeEventListener("pointerup",up);};wrap.addEventListener("pointermove",move);wrap.addEventListener("pointerup",up);};
      ["nw","ne","sw","se","n","s","e","w"].forEach(dir=>{const h=node("span","obs-resize-handle handle-"+dir);h.onpointerdown=e=>{e.preventDefault();e.stopPropagation();const bounds=stage.getBoundingClientRect(),startX=e.clientX,startY=e.clientY,base={...pos};h.setPointerCapture(e.pointerId);const move=ev=>{const dx=(ev.clientX-startX)/bounds.width*100,dy=(ev.clientY-startY)/bounds.height*100,p=s.transform||(s.transform={...base});let left=base.x,top=base.y,right=base.x+base.w,bottom=base.y+base.h;if(dir.includes("e"))right=Math.max(left+3,Math.min(100,right+dx));if(dir.includes("s"))bottom=Math.max(top+3,Math.min(100,bottom+dy));if(dir.includes("w"))left=Math.max(0,Math.min(right-3,left+dx));if(dir.includes("n"))top=Math.max(0,Math.min(bottom-3,top+dy));p.x=left;p.y=top;p.w=right-left;p.h=bottom-top;wrap.style.left=p.x+"%";wrap.style.top=p.y+"%";wrap.style.width=p.w+"%";wrap.style.height=p.h+"%";};const up=()=>{h.removeEventListener("pointermove",move);h.removeEventListener("pointerup",up);};h.addEventListener("pointermove",move);h.addEventListener("pointerup",up);};wrap.append(h);});
      if(s.type==="image"||s.type==="video"||s.type==="camera"||s.type==="guest"||s.type==="screen"){const media=s.element;if(media){media.classList.add("obs-media");wrap.append(media);} }
      const label=node("span","obs-canvas-label",s.name);wrap.append(label);wrap.style.zIndex=String(i+1);stage.append(wrap);
    });
    $("obs-source-count").textContent=list.length+" visibles · "+sceneSources().length+" fuentes";
    renderSources();renderMixer();
  }
  function renderSources(){
    sourcesEl.innerHTML="";
    const list=sceneSources().slice().reverse();
    if(!list.length){sourcesEl.append(node("div","obs-empty","Todavía no hay fuentes en esta escena."));return;}
    list.forEach(s=>{
      const row=node("div","obs-source-row"+(s.visible?"":" muted"));const eye=node("button","obs-icon-btn",s.visible?"◉":"○");eye.title="Mostrar u ocultar";eye.onclick=()=>{s.visible=!s.visible;renderStage();};
      const icon=node("span","obs-source-icon",({camera:"▣",screen:"▤",image:"▧",video:"▶",audio:"♫",guest:"◎"}[s.type]||"•"));
      const name=node("span","obs-source-name",s.name);const up=node("button","obs-icon-btn","↑");up.title="Subir capa";up.onclick=()=>moveSource(s.id,1);const down=node("button","obs-icon-btn","↓");down.title="Bajar capa";down.onclick=()=>moveSource(s.id,-1);const del=node("button","obs-icon-btn obs-remove","×");del.title="Eliminar fuente";del.onclick=()=>removeSource(s.id);
      row.append(eye,icon,name,up,down,del);sourcesEl.append(row);
    });
  }
  function renderMixer(){
    mixerEl.innerHTML="";const audioSources=sceneSources().filter(s=>s.audioTrack||s.type==="audio");
    if(!audioSources.length){mixerEl.append(node("div","obs-empty","Las fuentes de audio aparecerán aquí."));return;}
    audioSources.forEach(s=>{
      const row=node("div","obs-mix-row");const head=node("div","obs-mix-head");head.append(node("b","",s.name));const val=node("small","","100%");const range=node("input","obs-volume");range.type="range";range.min="0";range.max="100";range.value=String(Math.round((s.volume??1)*100));range.oninput=()=>{s.volume=Number(range.value)/100;val.textContent=range.value+"%";if(s.audioTrack&&s.audioTrack.setVolume)s.audioTrack.setVolume(s.volume);if(s.audioEl)s.audioEl.volume=s.volume;if(s.volume===0&&s.audioTrack?.mute)s.audioTrack.mute();else if(s.audioTrack?.unmute)s.audioTrack.unmute();};const mute=node("button","obs-text-btn",s.muted?"ACTIVAR":"SILENCIO");mute.onclick=()=>{s.muted=!s.muted;if(s.audioTrack){if(s.muted&&s.audioTrack.mute)s.audioTrack.mute();else if(!s.muted&&s.audioTrack.unmute)s.audioTrack.unmute();}if(s.audioEl)s.audioEl.muted=s.muted;mute.textContent=s.muted?"ACTIVAR":"SILENCIO";};head.append(val);row.append(head,range,mute);mixerEl.append(row);
    });
  }
  function renderParticipants(){
    const el=$("obs-participants");if(!room){el.textContent="Aún no hay participantes conectados.";el.className="obs-empty";return;}
    const people=[room.localParticipant,...room.remoteParticipants.values()];el.className="obs-participant-list";el.innerHTML="";
    people.forEach(p=>{const row=node("div","obs-person");row.append(node("span","obs-person-dot"),node("span","",p.name||p.identity));const canPublish=p.permissions?.canPublish;const badge=node("small","",p===room.localParticipant?"TÚ":canPublish===false?"ESPECTADOR":canPublish===true?"INVITADO":"CONECTADO");row.append(badge);el.append(row);});
  }
  function renderAll(){renderScenes();renderStage();renderParticipants();}
  function switchScene(id){
    if(id===currentScene)return;const duration=$("obs-duration").value;const fade=$("obs-transition").value==="fade"&&Number(duration)>0;
    if(fade)stage.classList.add("is-fading");
    setTimeout(()=>{currentScene=id;renderAll();if(fade){stage.classList.add("is-fading");requestAnimationFrame(()=>stage.classList.remove("is-fading"));}},fade?Math.min(2000,Number(duration)):0);
  }
  function moveSource(id,dir){const ids=scene().sourceIds;const i=ids.indexOf(id),j=i+dir;if(i<0||j<0||j>=ids.length)return;[ids[i],ids[j]]=[ids[j],ids[i]];renderStage();}
  function addSource(s){s.id=uid();s.visible=true;s.volume=1;s.muted=false;s.transform={x:10+(sceneSources().length%3)*5,y:10+(sceneSources().length%3)*5,w:80,h:80};if(!s.name)s.name="Fuente";sources.push(s);scene().sourceIds.push(s.id);renderStage();say("Fuente añadida: "+s.name);}
  function removeSource(id){const s=sourceFor(id);if(!s)return;scenes.forEach(x=>{x.sourceIds=x.sourceIds.filter(v=>v!==id);});sources=sources.filter(x=>x.id!==id);if(s.objectUrl)URL.revokeObjectURL(s.objectUrl);if(s.localStream){s.localStream.getTracks().forEach(t=>t.stop());}if(s.publishedTrack&&room){try{room.localParticipant.unpublishTrack(s.publishedTrack);s.publishedTrack.stop();}catch{}}if(s.localTrack){try{s.localTrack.stop();}catch{}}if(s.element&&s.element.srcObject)s.element.srcObject=null;renderStage();}
  function addTrackSource(track,participant,name,type){
    const isAudio=track.kind===Track.Kind.Audio;const element=track.attach();const s={name:name||participant?.name||"Invitado",type:type||(isAudio?"audio":"guest"),element:isAudio?null:element,audioTrack:isAudio?track:null,audioEl:isAudio?element:null,participant};
    if(isAudio){element.autoplay=true;element.playsInline=true;element.className="obs-hidden-audio";app.append(element);}
    addSource(s);return s;
  }
  async function connect(roomId,role){
    const data=await api("/api/token",{room:roomId,role,identity:profile?.displayName||user.displayName||user.email});
    room=new Room({adaptiveStream:true,dynacast:true});
    room.on(RoomEvent.TrackSubscribed,(track,pub,p)=>{if(role==="guest"&&(pub.trackName||pub.name)==="Streamforge Scene Output")return;addTrackSource(track,p,pub.name||p.name||p.identity);renderParticipants();});
    room.on(RoomEvent.TrackUnsubscribed,(track)=>{const s=sources.find(x=>x.audioTrack===track||x.element===track.attachedElements?.[0]);if(s)removeSource(s.id);track.detach().forEach(x=>x.remove());renderParticipants();});
    room.on(RoomEvent.ParticipantConnected,renderParticipants);room.on(RoomEvent.ParticipantDisconnected,renderParticipants);
    room.on(RoomEvent.LocalTrackPublished,(pub)=>{const t=pub.track;if(!t||t===outputTrack)return;const exists=sources.some(s=>s.publishedTrack===t);if(exists)return;const el=t.kind===Track.Kind.Video?t.attach():null;const s={name:t.kind===Track.Kind.Video?"Cámara local":"Micrófono local",type:t.kind===Track.Kind.Audio?"audio":(t.source===Track.Source.ScreenShare?"screen":"camera"),element:el,audioTrack:t.kind===Track.Kind.Audio?t:null,publishedTrack:t};if(el)el.autoplay=true;addSource(s);});
    room.on(RoomEvent.Disconnected,()=>{$("obs-connection").textContent="DESCONECTADO";});
    await room.connect(data.url,data.token);
    if(role!=="viewer"){
      localTracks=await createLocalTracks({audio:true,video:false});
      for(const t of localTracks)await room.localParticipant.publishTrack(t);
      const camera=await createLocalVideoTrack();const cameraElement=camera.attach();cameraElement.autoplay=true;cameraElement.playsInline=true;addSource({name:"Cámara",type:"camera",element:cameraElement,localTrack:camera});localTracks.push(camera);
      outputCanvas=document.createElement("canvas");outputCanvas.width=1280;outputCanvas.height=720;outputCanvas.className="obs-output-canvas";app.append(outputCanvas);const ctx=outputCanvas.getContext("2d");
      const draw=()=>{if(!outputCanvas||!room)return;ctx.fillStyle="#080a12";ctx.fillRect(0,0,1280,720);for(const s of sceneSources().filter(x=>x.visible&&x.type!=="audio")){const el=s.element;if(!el)continue;const p=s.transform||{x:10,y:10,w:80,h:80};const x=p.x*12.8,y=p.y*7.2,w=p.w*12.8,h=p.h*7.2;try{if(el.readyState!==undefined&&el.readyState<2)continue;if(el.naturalWidth===0&&el.videoWidth===0)continue;const sw=el.videoWidth||el.naturalWidth||w,sh=el.videoHeight||el.naturalHeight||h;const scale=Math.min(w/sw,h/sh),dw=sw*scale,dh=sh*scale;ctx.drawImage(el,x+(w-dw)/2,y+(h-dh)/2,dw,dh);}catch{}}outputFrame=requestAnimationFrame(draw);};draw();const stream=outputCanvas.captureStream(30);outputTrack=stream.getVideoTracks()[0];await room.localParticipant.publishTrack(outputTrack,{name:"Streamforge Scene Output"});
    }
    $("obs-connection").textContent="CONECTADO";$("obs-status").textContent="EN DIRECTO";$("obs-status").classList.add("live");$("obs-pause").disabled=false;$("obs-screen").disabled=false;$("obs-invite").disabled=false;renderAll();
  }
  $("obs-back").onclick=onBack;
  $("obs-add-scene").onclick=()=>{const n=scenes.length+1;const s={id:uid(),name:"Escena "+n,sourceIds:[]};scenes.push(s);switchScene(s.id);renderScenes();};
  $("obs-rename-scene").onclick=()=>{const value=prompt("Nombre de la escena:",scene().name);if(value&&value.trim()){scene().name=value.trim().slice(0,32);renderScenes();}};
  $("obs-delete-scene").onclick=()=>{if(scenes.length===1){say("Debe existir al menos una escena.",true);return;}const old=currentScene;scenes=scenes.filter(s=>s.id!==old);currentScene=scenes[0].id;renderAll();};
  $("obs-add-source").onclick=()=>{$("obs-source-menu").hidden=!$("obs-source-menu").hidden;};
  $("obs-source-menu").addEventListener("click",async e=>{const type=e.target.dataset.source;if(!type)return;$("obs-source-menu").hidden=true;if(type==="camera"){if(!room){say("Conecta primero el estudio iniciando una emisión.",true);return;}try{const t=await createLocalVideoTrack();await room.localParticipant.publishTrack(t);const el=t.attach();addSource({name:"Cámara adicional",type:"camera",element:el,publishedTrack:t});}catch(err){say("No se pudo acceder a la cámara: "+err.message,true);}return;} $("obs-file").dataset.kind=type;$("obs-file").click();});
  $("obs-file").onchange=async e=>{
    const file=e.target.files[0];if(!file)return;const type=$("obs-file").dataset.kind;const url=URL.createObjectURL(file);let el,s;
    if(type==="image"){el=node("img","obs-media");el.src=url;s={name:file.name,type:"image",element:el,objectUrl:url};}
    else if(type==="video"||type==="audio"){
      el=node(type,"obs-media-file");el.src=url;el.controls=true;el.loop=true;el.autoplay=true;el.playsInline=true;
      s={name:file.name,type,element:type==="video"?el:null,audioTrack:null,audioEl:type==="audio"?el:null,objectUrl:url};
      if(type==="video")s.element=el;
      if(room){try{const capture=el.captureStream?el.captureStream():el.mozCaptureStream?.();if(capture){for(const tr of capture.getTracks())await room.localParticipant.publishTrack(tr);s.publishedTracks=capture.getTracks();}else say("Tu navegador no permite emitir este archivo como fuente. Se mantiene la previsualización.",true);}catch(err){say("No se pudo publicar el archivo: "+err.message,true);}}
      if(type==="audio"){el.className="obs-hidden-audio";app.append(el);s.audioEl=el;}
    }
    addSource(s);e.target.value="";
  };
  $("obs-start").onclick=async()=>{
    try{if(!user.emailVerified){await user.reload();if(!user.emailVerified)throw Error("Verifica tu correo electrónico antes de emitir.");}
      $("obs-start").disabled=true;
      const started=await api("/api/stream/start",{title:$("obs-title").value,category:$("obs-category").value,displayName:profile?.displayName||user.displayName});
      streamRoom=started.room;await connect(streamRoom,"host");$("obs-end").disabled=false;say("Emisión iniciada. Ya puedes compartir el enlace con tus invitados.");
    }catch(err){say(err.message,true);$("obs-start").disabled=false;}
  };
  $("obs-end").onclick=async()=>{try{if(room){await room.disconnect();room=null;}sources.filter(s=>s.localStream).forEach(s=>removeSource(s.id));localTracks.forEach(t=>t.stop());localTracks=[];if(outputFrame)cancelAnimationFrame(outputFrame);if(outputCanvas){outputCanvas.remove();outputCanvas=null;}if(outputTrack){try{room?.localParticipant?.unpublishTrack(outputTrack);}catch{}outputTrack.stop();outputTrack=null;}await api("/api/stream/stop",{room:streamRoom});streamRoom=null;$("obs-end").disabled=true;$("obs-start").disabled=false;$("obs-pause").disabled=true;$("obs-screen").disabled=true;$("obs-invite").disabled=true;$("obs-status").textContent="SIN EMISIÓN";$("obs-status").classList.remove("live");$("obs-connection").textContent="DESCONECTADO";say("Emisión finalizada.");renderAll();}catch(err){say(err.message,true);}};
  $("obs-pause").onclick=async()=>{if(!room)return;paused=!paused;for(const t of localTracks){if(t.kind===Track.Kind.Audio||t.kind===Track.Kind.Video){if(paused)t.mute();else t.unmute();}}$("obs-pause").textContent=paused?"▶ Reanudar":"Ⅱ Pausar";say(paused?"Fuentes locales pausadas.":"Emisión reanudada.");};
  $("obs-screen").onclick=async()=>{if(!room)return;try{const stream=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:30},audio:false});const video=document.createElement("video");video.autoplay=true;video.muted=true;video.playsInline=true;video.srcObject=stream;await video.play();const source=addSource({name:"Pantalla compartida",type:"screen",element:video,localStream:stream});stream.getVideoTracks()[0].addEventListener("ended",()=>{if(sourceFor(source.id))removeSource(source.id);say("La captura de pantalla ha terminado.");},{once:true});say("Pantalla añadida como fuente del lienzo.");}catch(err){say("No se pudo compartir pantalla: "+err.message,true);}};
  $("obs-invite").onclick=async()=>{const u=new URL(location.href);u.searchParams.set("join",streamRoom);u.searchParams.set("role","guest");try{await navigator.clipboard.writeText(u.toString());say("Enlace de invitado copiado.");}catch{say(u.toString());}};
  renderAll();
  const joinParams=new URLSearchParams(location.search);
  if(joinParams.get("join")){
    streamRoom=joinParams.get("join");
    const joinRole=joinParams.get("role")==="guest"?"guest":"viewer";
    connect(streamRoom,joinRole).then(()=>say(joinRole==="guest"?"Te has unido como invitado.":"Te has unido al directo.")).catch(err=>say(err.message,true));
  }
}
