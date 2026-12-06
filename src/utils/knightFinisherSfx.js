export const KNIGHT_FINISHER_SFX_URL = '/assets/knight-rpg/sfx/finisher-ko.mp3';
export const KNIGHT_FINISHER_SFX_VOLUME = 0.28;

let cachedFinisherAudio = null;

function getPreloadedFinisherAudio() {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!cachedFinisherAudio) {
    const audio = new Audio(KNIGHT_FINISHER_SFX_URL);
    audio.preload = 'auto';
    audio.volume = KNIGHT_FINISHER_SFX_VOLUME;
    cachedFinisherAudio = audio;
  }
  return cachedFinisherAudio;
}

export function preloadKnightFinisherSfx() {
  const audio = getPreloadedFinisherAudio();
  if (audio && audio.readyState === 0) {
    try {
      audio.load();
    } catch {}
  }
}

/**
 * Plays the custom Finisher KO MP3 sound effect (used in 1vs1 PvP KO & Chinh Chiến Final Smash).
 * Returns true if playback was initiated, false if muted or unavailable.
 */
export function playKnightFinisherSfx(muted = false) {
  if (muted || typeof window === 'undefined' || typeof Audio === 'undefined') return false;
  try {
    const base = getPreloadedFinisherAudio();
    const instance = base ? base.cloneNode(true) : new Audio(KNIGHT_FINISHER_SFX_URL);
    instance.volume = KNIGHT_FINISHER_SFX_VOLUME;
    instance.currentTime = 0;
    const playPromise = instance.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
    return true;
  } catch {
    return false;
  }
}
