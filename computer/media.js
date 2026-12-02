export const radioPresets = [
  { name: "NTS 1", url: "https://stream-relay-geo.ntslive.net/stream?client=direct", source: "https://ntslive.freshdesk.com/support/solutions/articles/77000587257-tunein" },
  { name: "NTS 2", url: "https://stream-relay-geo.ntslive.net/stream2?client=direct", source: "https://ntslive.freshdesk.com/support/solutions/articles/77000587257-tunein" },
  { name: "Radio Paradise", url: "https://stream.radioparadise.com/mp3-128", source: "https://radioparadise.com/listen/stream-links" },
];
export function audioUrl(value) {
  const url = new URL(value); if (url.protocol !== "https:") throw Error("Use a direct HTTPS audio URL."); return url.href;
}
export class MusicPlayer {
  constructor(changed) {
    this.changed = changed; this.audio = new Audio(); this.audio.preload = "none"; this.audio.volume = 0.5;
    this.status = "Stopped"; this.name = "Choose a station"; this.url = ""; this.localUrl = null; this.disposed = false;
    this.events = new AbortController();
    for (const [event, status] of [["playing", "Playing"], ["pause", "Paused"], ["waiting", "Buffering"], ["ended", "Ended"]]) this.audio.addEventListener(event, () => { if (!this.disposed) { this.status = status; changed(); } }, { signal: this.events.signal });
    this.audio.addEventListener("error", () => { if (!this.disposed) { this.status = "Unavailable. Try another source."; changed(); } }, { signal: this.events.signal });
  }
  async play(item) {
    const serial = this.playSerial = (this.playSerial ?? 0) + 1;
    if (item && item.url !== this.url) { this.audio.pause(); this.url = item.local ? item.url : audioUrl(item.url); this.name = item.name; this.audio.src = this.url; }
    if (!this.url) throw Error("Choose a station or open an audio file first.");
    this.status = "Connecting"; this.changed();
    if (this.audio.error) this.audio.load();
    try { await this.audio.play(); }
    catch (error) { if (this.disposed || serial !== this.playSerial) return; this.status = error.name === "NotAllowedError" ? "Press Play to allow audio." : "Unavailable. Try another source."; this.changed(); }
  }
  pause() { this.audio.pause(); }
  volume(delta) { this.audio.volume = Math.max(0, Math.min(1, Math.round((this.audio.volume + delta) * 10) / 10)); this.changed(); }
  openFile(file) {
    if (file.size > 100_000_000) throw Error("Open audio files up to 100 MB.");
    if (this.localUrl) URL.revokeObjectURL(this.localUrl);
    this.localUrl = URL.createObjectURL(file); return this.play({ name: file.name, url: this.localUrl, local: true });
  }
  dispose() { this.disposed = true; this.events.abort(); this.searchController?.abort(); this.audio.pause(); this.audio.removeAttribute("src"); this.audio.load(); if (this.localUrl) URL.revokeObjectURL(this.localUrl); }
  async search(query) {
    this.searchController?.abort(); const controller = this.searchController = new AbortController(), timer = setTimeout(() => controller.abort(), 10000);
    try {
      let servers = ["de1.api.radio-browser.info", "nl1.api.radio-browser.info"];
      try { const response = await fetch("https://all.api.radio-browser.info/json/servers", { signal: controller.signal }); if (response.ok) { const list = await response.json(); const names = list.map(s => s.name).filter(s => /^[a-z0-9.-]+\.api\.radio-browser\.info$/.test(s)); if (names.length) servers = names; } } catch (e) { if (controller.signal.aborted) throw e; }
      for (const server of servers.slice(0, 3)) {
        try {
          const response = await fetch(`https://${server}/json/stations/search?${new URLSearchParams({ name: query.slice(0, 80), hidebroken: "true", is_https: "true", order: "votes", reverse: "true", limit: "12" })}`, { signal: controller.signal });
          if (!response.ok) continue;
          return (await response.json()).flatMap(s => { try { return [{ name: String(s.name).slice(0, 80), url: audioUrl(s.url_resolved || s.url), source: s.homepage, uuid: s.stationuuid }]; } catch { return []; } });
        } catch (e) { if (controller.signal.aborted) throw e; }
      }
      throw Error("Radio directory unavailable. Presets and local files still work.");
    } finally { clearTimeout(timer); }
  }
}
