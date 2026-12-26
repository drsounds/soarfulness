import { isSong, type Song } from "@/apps/chords/song";

const KEY = "aquafulness:hum-song:v1";

/** The latest hummed song, kept on this device. */
export function loadSong(): Song | null {
  try {
    const song: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return isSong(song) ? song : null;
  } catch {
    return null;
  }
}

export function saveSong(song: Song | null) {
  try {
    if (song) localStorage.setItem(KEY, JSON.stringify(song));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode or full storage: the song lasts until the page is closed.
  }
}
