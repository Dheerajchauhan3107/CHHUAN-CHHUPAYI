const SESSION_KEY = 'chhuan-chhupayi-session';
const ROOM_KEY = 'chhuan-chhupayi-room';
const PLAYER_KEY = 'chhuan-chhupayi-player';

function createSessionId() {
  return globalThis.crypto?.randomUUID?.() ??
    `cc-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

export function createGameUI(socket, { onJoined, onTag, onJump } = {}) {
  const elements = Object.fromEntries([
    'menu-screen', 'lobby-screen', 'game-hud', 'pause-screen',
    'settings-screen', 'results-screen', 'player-name',
    'room-code-input', 'create-room', 'join-room', 'copy-code',
    'lobby-message', 'lobby-count', 'lobby-roster', 'game-count',
    'game-roster', 'ready-button', 'start-button', 'leave-room',
    'character-color',
    'pause-button', 'resume-game', 'open-settings', 'pause-leave',
    'settings-done', 'sensitivity', 'shadows', 'result-round',
    'result-title', 'result-copy', 'results-roster', 'restart-game',
    'results-leave', 'toast', 'connection-dot', 'connection-label',
    'phase-label', 'role-label', 'timer-label', 'action-hint',
    'mobile-controls', 'touch-stick', 'mobile-hide', 'mobile-tag', 'mobile-jump', 'sound'
  ].map(id => [id, document.getElementById(id)]));

  let roomState = null;
  let playerId = localStorage.getItem(PLAYER_KEY);
  let paused = false;
  let toastTimer = 0;
  let touchMove = { x: 0, z: 0, sprint: false };
  let touchPointer = null;
  let touchCenter = null;
  let sessionId = localStorage.getItem(SESSION_KEY);
  let roomCode = localStorage.getItem(ROOM_KEY);

  if (!sessionId) {
    sessionId = createSessionId();
    localStorage.setItem(SESSION_KEY, sessionId);
  }
  const savedName = localStorage.getItem('chhuan-chhupayi-name');
  if (savedName) elements['player-name'].value = savedName;
  const savedColor = localStorage.getItem('chhuan-chhupayi-color');
  if (savedColor) elements['character-color'].value = savedColor;

  function notice(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elements.toast.classList.remove('visible'), 3200);
  }

  function setConnected(connected) {
    elements['connection-dot'].className = `connection-dot ${connected ? 'connected' : 'disconnected'}`;
    elements['connection-label'].textContent = connected
      ? 'CONNECTED TO VILLAGE'
      : 'RECONNECTING TO VILLAGE';
  }

  function showOnly(element) {
    for (const screen of [
      elements['menu-screen'],
      elements['lobby-screen'],
      elements['pause-screen'],
      elements['settings-screen'],
      elements['results-screen']
    ]) {
      screen.classList.add('is-hidden');
    }
    if (element) element.classList.remove('is-hidden');
  }

  function rosterMarkup(roster, hostId, compact = false) {
    return roster.map(player => {
      const state = player.connected === false
        ? 'Reconnecting'
        : player.alive === false
          ? 'Found'
          : player.role === 'seeker'
            ? 'Seeker'
            : player.ready
              ? 'Ready'
              : 'Getting ready';
      const host = player.id === hostId ? ' · Host' : '';
      return `<li class="roster-item"><span class="player-swatch" style="background:${escapeHtml(player.color || '#c8df9c')}"></span><span class="roster-name">${escapeHtml(player.name)}${host}</span><span class="roster-status">${state} · ${Number(player.score) || 0} pts</span></li>`;
    }).join('') || `<li class="roster-item"><span class="roster-name">${compact ? 'Waiting for players…' : 'Share your code to invite friends.'}</span></li>`;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function updateRoster() {
    if (!roomState) return;
    const roster = roomState.roster || [];
    elements['lobby-count'].textContent = `${roomState.playerCount} / 8`;
    elements['game-count'].textContent = `${roomState.playerCount} / 8`;
    elements['lobby-roster'].innerHTML = rosterMarkup(roster, roomState.hostId);
    elements['game-roster'].innerHTML = rosterMarkup(roster, roomState.hostId, true);
    elements['results-roster'].innerHTML = rosterMarkup(roster, roomState.hostId, true);
    elements['ready-button'].textContent = roster.find(player => player.id === playerId)?.ready
      ? 'Not ready'
      : "I'm ready";
    const isHost = roomState.hostId === playerId;
    const allReady = roster.length >= 2 && roster.every(player => player.ready && player.connected);
    elements['start-button'].disabled = !isHost || !allReady;
    elements['start-button'].textContent = !isHost
      ? 'Waiting for host'
      : allReady
        ? 'Start game ↗'
        : `Ready up (${roster.filter(player => player.ready && player.connected).length}/${roster.length})`;
  }

  function updateState(state) {
    roomState = state;
    elements['copy-code'].textContent = `${state.code} ⧉`;
    updateRoster();
    elements['mobile-controls'].classList.toggle(
      'is-hidden',
      !window.matchMedia('(pointer: coarse)').matches ||
      !['hiding', 'seeking'].includes(state.phase)
    );

    if (state.phase === 'waiting') {
      elements['game-hud'].classList.add('is-hidden');
      paused = false;
      showOnly(elements['lobby-screen']);
      elements['lobby-message'].textContent = state.playerCount < 2
        ? 'Invite a friend with your room code. At least two villagers are needed to play.'
        : 'Everyone ready? The host can start the round when the village is set.';
      return;
    }

    if (state.phase === 'ended') {
      elements['game-hud'].classList.add('is-hidden');
      showOnly(elements['results-screen']);
      elements['result-round'].textContent = String(state.round);
      elements['result-title'].textContent = state.winner === 'seekers'
        ? 'The seeker found everyone!'
        : 'The hiders win!';
      elements['result-copy'].textContent = state.winner === 'seekers'
        ? 'Every last hiding place was discovered.'
        : 'The village kept its secrets until the clock ran out.';
      elements['restart-game'].classList.toggle('is-hidden', state.hostId !== playerId);
      return;
    }

    elements['pause-screen'].classList.add('is-hidden');
    elements['settings-screen'].classList.add('is-hidden');
    elements['results-screen'].classList.add('is-hidden');
    elements['game-hud'].classList.remove('is-hidden');
    elements['role-label'].textContent = state.players.find(player => player.id === playerId)?.role?.toUpperCase() || 'VILLAGER';
    elements['role-label'].classList.toggle('seeker', elements['role-label'].textContent === 'SEEKER');
    const self = state.players.find(player => player.id === playerId);
    elements['mobile-hide'].innerHTML = `${self?.hidden ? 'UNHIDE' : 'HIDE'}<br><small>E</small>`;
    elements['mobile-hide'].classList.toggle('is-hidden', self?.role !== 'hider');
    elements['mobile-tag'].classList.toggle(
      'is-hidden',
      self?.role !== 'seeker' || state.phase !== 'seeking'
    );
    elements['phase-label'].textContent = state.phase === 'hiding'
      ? 'Find a hiding place'
      : 'Seekers are released!';
    elements['timer-label'].textContent = formatTime(state.timeLeft);
    elements['action-hint'].innerHTML = state.phase === 'hiding'
      ? 'WASD move <b>·</b> mouse look <b>·</b> E hide / enter'
      : 'WASD move <b>·</b> mouse look <b>·</b> G tag <b>·</b> F hide';
    if (paused) showOnly(elements['pause-screen']);
    else showOnly(null);
  }

  function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
    const seconds = (totalSeconds % 60).toString().padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  function joinResult(result) {
    if (!result?.ok) {
      notice(result?.error || 'Could not join that room.');
      return;
    }
    playerId = result.playerId;
    roomCode = result.code;
    localStorage.setItem(SESSION_KEY, result.sessionId);
    localStorage.setItem(ROOM_KEY, roomCode);
    localStorage.setItem(PLAYER_KEY, playerId);
    localStorage.setItem('chhuan-chhupayi-name', elements['player-name'].value.trim());
    localStorage.setItem('chhuan-chhupayi-color', elements['character-color'].value);
    onJoined?.(result);
  }

  function createRoom() {
    if (!socket.connected) return notice('Still connecting. Try again in a moment.');
    const name = elements['player-name'].value.trim() || 'Player';
    const color = elements['character-color'].value;
    socket.emit('room:create', { name, color, sessionId }, joinResult);
  }

  function joinRoom(code = elements['room-code-input'].value) {
    if (!socket.connected) return notice('Still connecting. Try again in a moment.');
    const cleanCode = code.trim().toUpperCase();
    if (cleanCode.length !== 5) return notice('Enter the 5-character room code.');
    const name = elements['player-name'].value.trim() || 'Player';
    const color = elements['character-color'].value;
    socket.emit('room:join', { code: cleanCode, name, color, sessionId }, joinResult);
  }

  function leaveRoom() {
    socket.emit('room:leave');
    roomState = null;
    playerId = null;
    paused = false;
    localStorage.removeItem(ROOM_KEY);
    localStorage.removeItem(PLAYER_KEY);
    elements['game-hud'].classList.add('is-hidden');
    showOnly(elements['menu-screen']);
    touchMove = { x: 0, z: 0, sprint: false };
  }

  function togglePause(force) {
    if (!roomState || !['hiding', 'seeking'].includes(roomState.phase)) return;
    paused = typeof force === 'boolean' ? force : !paused;
    if (paused) showOnly(elements['pause-screen']);
    else showOnly(null);
  }

  elements['create-room'].addEventListener('click', createRoom);
  elements['join-room'].addEventListener('click', () => joinRoom());
  elements['room-code-input'].addEventListener('keydown', event => {
    if (event.key === 'Enter') joinRoom();
  });
  elements['room-code-input'].addEventListener('input', event => {
    event.target.value = event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  });
  elements['copy-code'].addEventListener('click', async () => {
    if (!roomCode) return;
    await navigator.clipboard?.writeText(roomCode);
    notice('Room code copied.');
  });
  elements['ready-button'].addEventListener('click', () => {
    const current = roomState?.roster.find(player => player.id === playerId);
    if (current) socket.emit('player:ready', !current.ready);
  });
  elements['start-button'].addEventListener('click', () => socket.emit('game:start'));
  elements['leave-room'].addEventListener('click', leaveRoom);
  elements['pause-leave'].addEventListener('click', leaveRoom);
  elements['results-leave'].addEventListener('click', leaveRoom);
  elements['pause-button'].addEventListener('click', () => togglePause());
  elements['resume-game'].addEventListener('click', () => togglePause(false));
  elements['open-settings'].addEventListener('click', () => showOnly(elements['settings-screen']));
  elements['settings-done'].addEventListener('click', () => {
    if (paused) showOnly(elements['pause-screen']);
    else showOnly(null);
  });
  elements['restart-game'].addEventListener('click', () => socket.emit('game:restart'));
  elements['sensitivity'].addEventListener('input', event => {
    localStorage.setItem('chhuan-chhupayi-sensitivity', event.target.value);
  });
  elements['shadows'].addEventListener('change', event => {
    localStorage.setItem('chhuan-chhupayi-shadows', String(event.target.checked));
    window.dispatchEvent(new CustomEvent('game:setting', {
      detail: { shadows: event.target.checked }
    }));
  });
  elements['sound'].addEventListener('change', event => {
  localStorage.setItem('chhuan-chhupayi-sound', String(event.target.checked));
  window.dispatchEvent(new CustomEvent('game:setting', {
    detail: { sound: event.target.checked }
  }));
  });

  elements['mobile-hide'].addEventListener('click', () => {
    const self = roomState?.players.find(player => player.id === playerId);
    socket.emit('player:hide', !self?.hidden);
  });
  elements['mobile-tag'].addEventListener('click', () => onTag?.());
  elements['mobile-jump'].addEventListener('click', () => onJump?.());
  elements['touch-stick'].addEventListener('pointerdown', event => {
    event.preventDefault();
    touchPointer = event.pointerId;
    elements['touch-stick'].setPointerCapture(touchPointer);
    const rect = elements['touch-stick'].getBoundingClientRect();
    touchCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateStick(event);
  });
  elements['touch-stick'].addEventListener('pointermove', event => {
    if (event.pointerId === touchPointer) updateStick(event);
  });
  const stopStick = event => {
    if (event.pointerId !== touchPointer) return;
    touchPointer = null;
    touchMove = { x: 0, z: 0, sprint: false };
    elements['touch-stick'].firstElementChild.style.transform = '';
  };
  elements['touch-stick'].addEventListener('pointerup', stopStick);
  elements['touch-stick'].addEventListener('pointercancel', stopStick);

  function updateStick(event) {
    if (!touchCenter) return;
    const dx = event.clientX - touchCenter.x;
    const dy = event.clientY - touchCenter.y;
    const radius = 37;
    const length = Math.hypot(dx, dy);
    const scale = length > radius ? radius / length : 1;
    const x = dx * scale;
    const y = dy * scale;
    elements['touch-stick'].firstElementChild.style.transform = `translate(${x}px, ${y}px)`;
    touchMove = { x: x / radius, z: y / radius, sprint: false };
  }

  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') togglePause();
  });
  socket.on('connect', () => {
    setConnected(true);
    if (roomCode && playerId) {
      socket.emit('room:join', {
        code: roomCode,
        name: elements['player-name'].value.trim() || 'Player',
        color: elements['character-color'].value,
        sessionId
      }, result => {
        if (result?.ok) joinResult(result);
        else {
          roomCode = null;
          playerId = null;
          localStorage.removeItem(ROOM_KEY);
          localStorage.removeItem(PLAYER_KEY);
          notice('Your previous room is no longer available.');
        }
      });
    }
  });
  socket.on('disconnect', () => setConnected(false));
  socket.on('connect_error', () => setConnected(false));
  socket.on('room:state', updateState);
  socket.on('game:notice', notice);
  socket.on('player:tagged', data => notice(`${data.name} was found by ${data.by}!`));

  const savedSensitivity = localStorage.getItem('chhuan-chhupayi-sensitivity');
  if (savedSensitivity) elements.sensitivity.value = savedSensitivity;
  const savedShadows = localStorage.getItem('chhuan-chhupayi-shadows');
  if (savedShadows !== null) elements.shadows.checked = savedShadows === 'true';
  const savedSound = localStorage.getItem('chhuan-chhupayi-sound');
  if (savedSound !== null) elements.sound.checked = savedSound === 'true';
  window.dispatchEvent(new CustomEvent('game:setting', {
    detail: { shadows: elements.shadows.checked, sound: elements.sound.checked }
  }));
  setConnected(false);

  return {
    get playerId() { return playerId; },
    get paused() { return paused; },
    get touchMove() { return touchMove; },
    get sensitivity() { return Number(elements.sensitivity.value); },
    joinRoom,
    togglePause,
    updateRoster,
    notice,
    getRoomState() { return roomState; }
  };
}
