// The photos and the recorded names of the players of МЧМ that lie in our own files (the owner, 2026-12-28: «хранить у нас»).
// The lists say where every file comes from. A player who is not in them has no photo and no button, nothing is guessed.
//   state/wjc_player_audio.json    tools/wjc/build_wjc_pronunciations.py
//   state/wjc_player_photos.json   by hand, after the owner has seen the name, the photo and the source
import audio from "../../state/wjc_player_audio.json" with { type: "json" };
import photos from "../../state/wjc_player_photos.json" with { type: "json" };

const own = (list, id, key) => (Object.hasOwn(list, id) ? list[id][key] : null);
export const ownPhoto = (id) => own(photos, id, "photo");
// a photo under a free licence (Wikimedia Commons) must name its author, the licence and the page it was taken from
export const ownPhotoCredit = (id) => { const p = Object.hasOwn(photos, id) ? photos[id] : null; return p && p.licence ? { author: p.author, licence: p.licence, licence_url: p.licence_url, source_url: p.source_url } : null; };
export const ownAudio = (id) => own(audio, id, "audio");
export const ownAudioSource = (id) => own(audio, id, "source_url");
export const MEDIA_FILE = /^\/(?:player-audio\/wjc\/[a-z0-9-]{5,80}\.mp3|wjc-photos\/[a-z0-9-]{5,80}\.(?:jpg|png|webp))$/;
