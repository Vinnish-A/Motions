function setButton(button, icon, label) {
  button.querySelector('use').setAttribute('href', './player-icons.svg#i-' + icon);
  button.setAttribute('aria-label', label);
  button.title = label;
}

export function createPlayer(viewport) {
  const controls = viewport.querySelector('#stream-controls');
  const play = controls.querySelector('#stream-play');
  const mute = controls.querySelector('#stream-mute');
  const volume = controls.querySelector('#stream-volume');
  const thumbSize = parseFloat(getComputedStyle(volume).getPropertyValue('--thumb-size'));
  let lastAudible = Number(volume.value);
  let beforeMotion = null;

  function setVolume(value) {
    volume.value = value;
    volume.style.setProperty('--volume', volume.value + '%');
    const muted = Number(volume.value) === 0;
    setButton(mute, muted ? 'volume-x' : 'volume', muted ? '取消静音' : '静音');
  }

  mute.addEventListener('click', () => {
    const value = Number(volume.value);
    if (value > 0) lastAudible = value;
    setVolume(value > 0 ? 0 : lastAudible);
  });
  volume.addEventListener('input', () => {
    const value = Number(volume.value);
    if (value > 0) lastAudible = value;
    setVolume(value);
  });

  setVolume(volume.value);
  return {
    play,
    getVolumeFraction() {
      return Number(volume.value) / 100;
    },
    setVolumeFractionDirect(fraction) {
      const pct = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
      if (pct > 0) lastAudible = pct;
      setVolume(pct);
    },
    setPlaying(playing) {
      setButton(play, playing ? 'pause' : 'play', playing ? '暂停动作' : '播放动作');
    },
    animateVolume(value, completed = false) {
      if (value == null) {
        if (beforeMotion === null) return;
        const finalValue = completed ? 100 : beforeMotion;
        setVolume(finalValue);
        if (finalValue > 0) lastAudible = finalValue;
        beforeMotion = null;
        volume.disabled = mute.disabled = false;
      } else {
        if (beforeMotion === null) {
          beforeMotion = Number(volume.value);
          volume.disabled = mute.disabled = true;
        }
        setVolume(Math.round(value * 100));
      }
    },
    knobPosition() {
      const track = volume.getBoundingClientRect();
      const frame = viewport.getBoundingClientRect();
      const fraction = Number(volume.value) / 100;
      return [
        (track.left + thumbSize / 2 + (track.width - thumbSize) * fraction - frame.left - viewport.clientLeft) / viewport.clientWidth,
        (track.top + track.height / 2 - frame.top - viewport.clientTop) / viewport.clientHeight,
      ];
    },
  };
}
