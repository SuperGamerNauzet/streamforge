import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import admin from "firebase-admin";
import { AccessToken } from "livekit-server-sdk";

const app=express();
const PORT=Number(process.env.PORT||3001);
const LIVEKIT_URL=process.env.LIVEKIT_URL;
const API_KEY=process.env.LIVEKIT_API_KEY;
const API_SECRET=process.env.LIVEKIT_API_SECRET;
const serviceJson=process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
if(serviceJson){
  try{
    const credentials=JSON.parse(serviceJson);
    if(!admin.apps.length) admin.initializeApp({credential:admin.credential.cert(credentials)});
  }catch(e){console.error("FIREBASE_SERVICE_ACCOUNT_JSON no es JSON válido:",e.message);}
}
const db=admin.apps.length?admin.firestore():null;
const __dirname=path.dirname(fileURLToPath(import.meta.url));
const DIST_PATH=path.resolve(__dirname,"../dist");
app.use(cors({origin:true}));
app.use(express.json({limit:"2mb"}));

app.get("/api/health",(_req,res)=>res.json({ok:true,service:"streamforge",livekitConfigured:Boolean(LIVEKIT_URL&&API_KEY&&API_SECRET),firebaseAdminConfigured:Boolean(db)}));

async function requireUser(req,res,next){
  if(!db) return res.status(503).json({error:"Falta configurar FIREBASE_SERVICE_ACCOUNT_JSON en Render."});
  const header=req.headers.authorization||"";
  if(!header.startsWith("Bearer ")) return res.status(401).json({error:"Inicia sesión para continuar."});
  try{
    req.user=await admin.auth().verifyIdToken(header.slice(7));
    if(!req.user.email_verified) return res.status(403).json({error:"Verifica tu correo electrónico antes de continuar."});
    next();
  }catch{return res.status(401).json({error:"Sesión no válida. Vuelve a iniciar sesión."});}
}
function clean(value,max=80){return String(value??"").trim().replace(/[^\p{L}\p{N}_. -]/gu,"").slice(0,max);}
app.post("/api/stream/start",requireUser,async(req,res)=>{
  try{
    const title=clean(req.body.title,80)||"Directo sin título";
    const category=clean(req.body.category,40)||"General";
    const room="sf-"+req.user.uid;
    const ref=db.collection("streams").doc(room);
    await ref.set({room,ownerId:req.user.uid,ownerName:clean(req.body.displayName,40)||req.user.name||"Streamer",title,category,live:true,createdAt:admin.firestore.FieldValue.serverTimestamp(),updatedAt:admin.firestore.FieldValue.serverTimestamp()},{merge:true});
    res.json({room});
  }catch(e){console.error(e);res.status(500).json({error:"No se pudo iniciar el directo."});}
});
app.post("/api/stream/stop",requireUser,async(req,res)=>{
  try{
    const ref=db.collection("streams").doc(clean(req.body.room,100));
    const snap=await ref.get();
    if(!snap.exists||snap.data().ownerId!==req.user.uid) return res.status(403).json({error:"No puedes cerrar este directo."});
    await ref.update({live:false,updatedAt:admin.firestore.FieldValue.serverTimestamp()});
    res.json({ok:true});
  }catch(e){res.status(500).json({error:"No se pudo cerrar el directo."});}
});
app.post("/api/token",async(req,res)=>{
  try{
    if(!db) return res.status(503).json({error:"Firebase Admin no está configurado en Render."});
    if(!LIVEKIT_URL||!API_KEY||!API_SECRET) return res.status(503).json({error:"LiveKit no está configurado en Render."});
    const room=clean(req.body.room,100), role=req.body.role;
    if(!room||!["host","guest","viewer"].includes(role)) return res.status(400).json({error:"Sala o rol no válido."});
    const header=req.headers.authorization||"";
    if(header.startsWith("Bearer ")) req.user=await admin.auth().verifyIdToken(header.slice(7));
    if(role!=="viewer"){
      if(!req.user) return res.status(401).json({error:"Inicia sesión para participar en el directo."});
      if(!req.user.email_verified) return res.status(403).json({error:"Verifica tu correo electrónico antes de continuar."});
    }
    const ref=db.collection("streams").doc(room), snap=await ref.get();
    if(!snap.exists||!snap.data().live) return res.status(404).json({error:"Este directo no está activo."});
    const stream=snap.data();
    if(role==="host"&&stream.ownerId!==req.user.uid) return res.status(403).json({error:"Solo el propietario puede emitir como streamer."});
    if(role==="guest"&&stream.ownerId===req.user.uid) return res.status(400).json({error:"El propietario debe entrar como streamer."});
    const identity=req.user?req.user.uid.slice(0,64):"viewer-"+randomUUID();
    const displayName=clean(req.body.identity,64)||(req.user?.name)||"Espectador";
    const token=new AccessToken(API_KEY,API_SECRET,{identity,name:displayName,ttl:"2h"});
    token.addGrant({roomJoin:true,room,canPublish:role==="host"||role==="guest",canSubscribe:true,canPublishData:role!=="viewer"});
    res.json({token:await token.toJwt(),url:LIVEKIT_URL,stream:{title:stream.title,ownerName:stream.ownerName,category:stream.category}});
  }catch(e){console.error("Token:",e);res.status(500).json({error:"No se pudo generar el acceso al directo."});}
});

if(existsSync(DIST_PATH)){
  app.use(express.static(DIST_PATH));
  app.get("*",(req,res,next)=>req.method==="GET"&&req.accepts("html")?res.sendFile(path.join(DIST_PATH,"index.html")):next());
}else console.error("No existe dist:",DIST_PATH);
app.listen(PORT,"0.0.0.0",()=>console.log("Streamforge en puerto",PORT,"Firebase Admin:",Boolean(db),"LiveKit:",Boolean(LIVEKIT_URL&&API_KEY&&API_SECRET)));
