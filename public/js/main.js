// Lobby: pick or create a hero, choose solo or together, then start.

import { Net } from './net.js';
import { Game } from './game.js';
import { sfx } from './audio.js';
import { AVATARS } from '/shared/world.js';
import { setFestive } from '/shared/season.js';

const $ = (sel) => document.querySelector(sel);
const net = new Net();
const lobby = { profiles: [], party: [], urls: [] };
let screen = 'pick';
let hero = null;
let draft = { name: '', avatar: AVATARS[0], experienced: false };
let game = null;

net.on('hello', (m) => {
  if (game) return;
  setFestive(m.festive);
  if (m.festive) $('#lobby .subtitle').textContent = '🎄 A typing adventure for apprentice heroes · Merry Christmas! 🎅';
  Object.assign(lobby, { profiles: m.profiles, party: m.party, urls: m.urls });
  $('#lan-info').textContent = m.urls.length
    ? `Playing on another computer? Open ${m.urls[0]} in its browser.`
    : '';
  render();
});

net.on('lobby', (m) => {
  Object.assign(lobby, { profiles: m.profiles, party: m.party });
  if (!game && screen !== 'new') render();
});

net.on('created', (m) => {
  hero = { id: m.id, name: draft.name, avatar: draft.avatar };
  screen = 'mode';
  render();
});

net.on('joined', (m) => {
  if (game) return;
  setFestive(m.festive);
  $('#lobby').classList.add('hidden');
  $('#game').classList.remove('hidden');
  window.onbeforeunload = (e) => {
    e.preventDefault();
    e.returnValue = '';
  };
  game = new Game(net, m);
  window.game = game; // handy for poking at things from the browser console
});

net.on('error', (m) => alert(m.text));

// Refresh the "who's playing together" list now and then.
setInterval(() => {
  if (!game && screen === 'mode') net.send({ type: 'lobby' });
}, 3000);

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function render() {
  const body = $('#lobby-body');
  if (screen === 'pick') {
    body.innerHTML = `<h2>Who is adventuring today?</h2><div class="choices">${
      lobby.profiles.map((p) => `<button class="big" data-id="${p.id}"><span class="emoji">${esc(p.avatar)}</span>${esc(p.name)}${p.experienced ? '<small>grown-up</small>' : ''}</button>`).join('')
    }<button class="big" data-new="1"><span class="emoji">✨</span>New hero</button></div>`;
    body.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', () => {
      hero = lobby.profiles.find((p) => p.id === b.dataset.id);
      screen = 'mode';
      render();
    }));
    body.querySelector('[data-new]').addEventListener('click', () => {
      screen = 'new';
      draft = { name: '', avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)], experienced: false };
      render();
    });
    body.querySelector('button').focus();
  }

  if (screen === 'new') {
    body.innerHTML = `<h2>Create your hero</h2>
      <div><input class="name-input" maxlength="16" placeholder="Type your name" value="${esc(draft.name)}"></div>
      <p class="hint">Pick your animal friend:</p>
      <div class="avatar-grid">${AVATARS.map((a) => `<button data-av="${a}" class="${a === draft.avatar ? 'chosen' : ''}">${a}</button>`).join('')}</div>
      <label class="check"><input type="checkbox" ${draft.experienced ? 'checked' : ''}> I'm a grown-up who already types fast</label>
      <div class="choices"><button class="big" data-go="1">Start my adventure! ➜</button>
      <button class="big" data-back="1">⬅ Back</button></div>`;
    const input = body.querySelector('.name-input');
    input.addEventListener('input', () => { draft.name = input.value; });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        body.querySelector('.avatar-grid .chosen').focus();
      }
    });
    body.querySelectorAll('[data-av]').forEach((b) => b.addEventListener('click', () => {
      draft.avatar = b.dataset.av;
      body.querySelectorAll('[data-av]').forEach((o) => o.classList.toggle('chosen', o === b));
      body.querySelector('[data-go]').focus();
    }));
    body.querySelector('input[type=checkbox]').addEventListener('change', (e) => { draft.experienced = e.target.checked; });
    body.querySelector('[data-go]').addEventListener('click', () => {
      if (!draft.name.trim()) {
        input.focus();
        input.placeholder = 'Type your name first!';
        return;
      }
      net.send({ type: 'createProfile', ...draft });
    });
    body.querySelector('[data-back]').addEventListener('click', () => {
      screen = 'pick';
      render();
    });
    input.focus();
  }

  if (screen === 'mode') {
    const party = lobby.party.length ? `Already there: ${lobby.party.map(esc).join(', ')}` : 'Nobody else yet. Others can join any time.';
    body.innerHTML = `<h2>${esc(hero.avatar)} How do you want to play, ${esc(hero.name)}?</h2>
      <div class="choices">
        <button class="big" data-mode="solo"><span class="emoji">🏠</span>By myself<small>Your very own world</small></button>
        <button class="big" data-mode="party"><span class="emoji">🤝</span>Together<small>${party}</small></button>
      </div>
      <div class="choices"><button class="big" data-back="1">⬅ Back</button></div>`;
    body.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => start(b.dataset.mode)));
    body.querySelector('[data-back]').addEventListener('click', () => {
      screen = 'pick';
      render();
    });
    body.querySelector('button').focus();
  }
}

function start(mode) {
  sfx.unlock();
  // Fullscreen (and keyboard lock, in Chrome/Edge) keeps stray shortcuts
  // like Ctrl+W from ending the game. Must happen during the key/click.
  const el = document.documentElement;
  if (el.requestFullscreen && !document.fullscreenElement) {
    el.requestFullscreen()
      .then(() => navigator.keyboard?.lock?.(['Escape', 'Tab', 'KeyW', 'KeyQ', 'KeyR', 'KeyN', 'KeyT']).catch(() => {}))
      .catch(() => {});
  }
  net.send({ type: 'join', profileId: hero.id, mode });
}

// Arrow keys move between buttons in the lobby.
window.addEventListener('keydown', (e) => {
  if (game) return;
  const nav = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!nav) return;
  const active = document.activeElement;
  if (active?.classList.contains('name-input') && e.key !== 'ArrowDown') return;
  const items = [...document.querySelectorAll('#lobby-body button, #lobby-body input')];
  if (!items.length) return;
  e.preventDefault();
  const i = items.indexOf(active);
  items[(i + nav + items.length) % items.length].focus();
});
