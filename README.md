# Streamforge — MVP 0.1

Primer esqueleto funcional de una plataforma que combina canales de streaming con un estudio de invitados tipo VDO.Ninja.

## Requisitos
- Node.js 20 o superior
- Docker Desktop
- Puertos locales: 5173, 3001, 7880, 7881 y UDP 50000-50100

## Arranque en Windows
1. Instala Node.js LTS y Docker Desktop.
2. Descomprime el proyecto.
3. Abre una terminal en la carpeta `streamforge`.
4. Ejecuta `npm install`.
5. Copia `.env.example` a `.env`.
6. Ejecuta `docker compose up -d`.
7. En otra terminal ejecuta `npm run dev`.
8. Abre `http://localhost:5173`.

## Qué incluye este primer MVP
- Interfaz inicial del estudio.
- Servicio Node para emitir tokens de acceso.
- Salas multimedia LiveKit.
- Conexión de streamer, invitados y espectadores.
- Publicación y recepción de cámara/micrófono.
- Enlace de invitación por sala.

## Importante: estado del proyecto
Esto es una base inicial, no una plataforma terminada. El mezclador visual, escenas reales, composición de vídeo, ingestión de imágenes/vídeos/audio como fuentes, cuentas, canales públicos, chat, grabación y distribución pública optimizada todavía deben implementarse.

El servidor LiveKit local está configurado para desarrollo. Para producción se necesita HTTPS, dominio, TURN, credenciales seguras, autenticación, permisos por sala, límites y despliegue de medios. No expongas las claves de desarrollo a Internet.

## Siguiente etapa
Implementar el compositor de escenas en el navegador (Canvas/Web Audio), publicar el resultado como una única fuente de programa y crear el reproductor público para espectadores.
