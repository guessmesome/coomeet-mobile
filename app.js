(() => {
  'use strict';

  // analytics.js initializes this client once after this deferred script runs.
  // Capture its instance for the greeting event so every event shares a session.
  let stream;
  const client = window.FunnelStream;
  if (client) {
    const init = client.init;
    client.init = function (config) {
      client.init = init;
      stream = init(config);
      return stream;
    };
  }

  document.addEventListener('DOMContentLoaded', start, { once: true });
  function start() {
    const redirect = window.COOMEET_REDIRECT;
    const analytics = window.COOMEET_ANALYTICS;
    const phone = document.querySelector('.phone');
    const screen = document.getElementById('screen');
    const progress = document.querySelector('.progress');
    const state = { step: 1, email: '' };
    const steps = ['opener', 'hello', 'day', 'alongside', 'offer'];
    const greeting = { hello: 'Nice to meet you', day: 'How’s your day?' };
    let signupPending = false;
    let signupAttempt = 0;
    let emailEnteredTracked = false;
    let offerTimer = null;
    let offerDeadline = null;
    let visited = [];
    const validEmail = value => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

    const shapes = {
      next: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
      back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
      chat: '<path d="M5 4.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8l-6 4v-4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2Z"/><path d="M7.5 9h9m-9 4h5"/>',
      globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
      video: '<rect x="2" y="5" width="14" height="14" rx="4"/><path d="m16 10 5-3v10l-5-3"/>',
      mail: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
      send: '<path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3"/>',
      exchange: '<path d="M7 3v11a4 4 0 0 0 4 4h9m-5-5 5 5-5 5"/>',
      gift: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M5 12v8h14v-8M12 8v12m0-12C7 8 5 6 6 4c2-3 6 0 6 4Zm0 0c5 0 7-2 6-4-2-3-6 0-6 4Z"/>'
    };
    const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
    const badge = (symbol, label) => `<span class="badge">${icon(symbol)}${label}</span>`;
    const back = '<button id="back" class="back" aria-label="Back">' + icon('back') + '</button>';
    const toolbar = (symbol, label) => `<div class="toolbar">${state.step > 1 ? back : ''}${badge(symbol, label)}</div>`;
    const next = label => `<button type="button" id="next" class="cta">${label}${icon('next')}</button>`;
    const bubbles = '<div class="emblem" aria-hidden="true"><i></i><b><span></span></b></div>';

    function opener() {
      const choices = Object.entries(greeting).map(([key, label]) =>
        `<button class="reply" data-answer="${key}"><span>${label}</span>${icon('next')}</button>`).join('');
      return `<div class="postcard-scene">
        <div class="postcard"><div class="stamp-shadow"><div class="stamp"><img src="assets/greeting-portrait.webp" width="126" height="126" alt="Woman in a cherry-patterned blouse"></div></div></div>
      </div>
      <div class="copy">${toolbar('chat', 'Chat preview')}
        <h1 tabindex="-1">What would you <em>say first?</em></h1>
        <p>Try a greeting and see how CooMeet translates text messages</p>
      </div>
      <div class="actions reply-list">${choices}</div>`;
    }

    function translation(key) {
      const spanish = key === 'hello' ? 'Mucho gusto' : '¿Qué tal tu día?';
      return `${toolbar('globe', 'English → Spanish')}
        <div class="letter-stage"><div class="letter-shadow"><article class="letter">
          <div class="letter-head" aria-hidden="true">${icon('mail')}<i></i>${icon('globe')}</div>
          <div class="phrase original"><h1 tabindex="-1">${greeting[key]}</h1></div>
          <div class="connector" aria-hidden="true">${icon('exchange')}</div>
          <div class="phrase translated"><p lang="es">${spanish}</p></div>
          <div class="post-lines" aria-hidden="true"><i></i><i></i><i></i></div>
        </article></div></div>
        <div class="actions">${next('Explore video chat')}</div>`;
    }

    function alongside() {
      return `${toolbar('video', 'Video chat preview')}
        <div class="video-frame">
          <img src="assets/chat-portrait.webp" width="600" height="600" loading="lazy" alt="A smiling woman in a white cardigan">
          <div class="composer" aria-hidden="true">${icon('globe')}<i></i><b>${icon('send')}</b></div>
        </div>
        <div class="copy"><h1 tabindex="-1">See her smile. <em>Type in your language</em></h1>
        <p>Meet verified women on video and use translated messages as you talk</p></div>
        <div class="actions">${next('Explore the 3-day trial')}</div>`;
    }

    function offer() {
      return `<div class="toolbar">${back}</div>
        <div class="offer-body"><div class="offer-intro">${bubbles}
          <h1 tabindex="-1">Bring your <em>own words</em></h1>
        </div><div class="form-sheet">
          <div class="deal">${icon('gift')}<strong id="offer-title">50% off</strong><span class="offer-clock" role="timer" aria-label="Discount time remaining"> · <span id="offer-minutes">15</span>:<span id="offer-seconds">00</span></span></div>
          <p id="email-benefit">Use your email to skip the full sign-up form and see your 3-day trial terms</p>
          <form id="email-form" novalidate>
            <label for="email">My email</label>
            <div class="input-wrap">${icon('mail')}<input type="email" id="email" name="email" autocomplete="email" inputmode="email" autocapitalize="none" autocorrect="off" enterkeyhint="go" maxlength="254" aria-describedby="email-benefit email-error" required></div>
            <p id="email-error" role="alert" hidden></p>
            <button type="submit" id="next" class="cta">See my trial terms${icon('next')}</button>
          </form>
        </div></div>`;
    }

    function render(focus = true) {
      clearInterval(offerTimer);
      const id = steps[state.step - 1];
      phone.dataset.screen = id;
      const stage = [1, 2, 2, 3, 4][state.step - 1];
      progress.setAttribute('aria-valuenow', stage);
      [...progress.children].forEach((bar, i) => bar.classList.toggle('filled', i < stage));
      if (state.step === 1) screen.innerHTML = opener();
      else if (state.step < 4) screen.innerHTML = translation(id);
      else if (state.step === 4) screen.innerHTML = alongside();
      else {
        screen.innerHTML = offer();
        bindEmail();
      }
      screen.scrollTop = 0;
      if (focus) screen.querySelector('h1').focus({ preventScroll: true });
      analytics?.enter(state.step);
    }

    function move(step) {
      if (state.step === 5) state.email = document.getElementById('email').value;
      ++signupAttempt;
      signupPending = false;
      state.step = step;
      render();
    }

    function go(step) {
      visited = [...visited, state.step];
      history.pushState({ visited }, '', '#' + step);
      move(step);
    }

    screen.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.id === 'back') {
        if (visited.length && history.length > 1) {
          history.back();
        } else {
          const previous = visited.pop() || 1;
          history.replaceState({ visited }, '', '#' + previous);
          move(previous);
        }
        return;
      }
      if (state.step === 5) return;
      if (button.dataset.answer) {
        if (screen.querySelector('.reply.is-chosen')) return;
        button.classList.add('is-chosen');
        const answer = button.dataset.answer;
        analytics?.cta(1);
        stream?.track('answer', { sc: 'opener', el: 'greeting', val: answer });
        setTimeout(() => {
          if (button.isConnected) go(answer === 'hello' ? 2 : 3);
        }, 140);
      } else if (button.id === 'next') {
        analytics?.cta(state.step);
        go(state.step === 4 ? 5 : 4);
      }
    });

    function syncCta() {
      const button = document.getElementById('next');
      button.disabled = signupPending;
      button.setAttribute('aria-busy', String(signupPending));
      button.innerHTML = signupPending ? 'Connecting…' : 'See my trial terms' + icon('next');
    }
    function trackEmailEntered() {
      if (emailEnteredTracked) return;
      emailEnteredTracked = true;
      analytics?.emailEntered?.();
    }
    async function submitEmail(event) {
      event?.preventDefault();
      if (state.step !== 5 || signupPending) return;
      const input = document.getElementById('email');
      const error = document.getElementById('email-error');
      state.email = input.value.trim();
      if (!validEmail(state.email) || !input.validity.valid) {
        error.hidden = false;error.textContent = 'Please enter a valid email address.';input.setAttribute('aria-invalid','true');input.focus();syncCta();return {valid:false};
      }
      analytics?.cta(5);
      input.removeAttribute('aria-invalid');error.hidden = true;
      trackEmailEntered();
      analytics?.emailSubmitted?.();
      const form = input.form;
      const email = state.email;
      const attempt = ++signupAttempt;
      let leavingPage = false;
      signupPending = true;
      input.disabled = true;
      form.setAttribute('aria-busy', 'true');
      syncCta();
      const currentAttempt = () => attempt === signupAttempt && state.step === 5 && Number(location.hash.slice(1)) === 5 && document.getElementById('email-form') === form;
      try {
        const offerUrl = await redirect.getOfferUrl();
        if (!currentAttempt()) return;
        // The tracker keeps the id of this visit's session with its click (analytics.js, tagOffer), so the hub
        // can join a registration or a purchase to the visit. Without analytics the link goes out as it is.
        const offerLink = redirect.buildFinalUrl(offerUrl, email);
        const finalUrl = analytics?.tagOffer ? analytics.tagOffer(offerLink) : offerLink;
        const detail = {email,preference:state.preference,person:state.person,paywallUrl:finalUrl};
        const transition = new CustomEvent('coomeet:signup',{detail,cancelable:true});
        if (window.dispatchEvent(transition) && currentAttempt()) {
          analytics?.finish();
          location.assign(finalUrl);
          analytics?.outboundRedirect?.();
          leavingPage = true;
        }
        return {valid:true,configured:true};
      } catch {
        if (currentAttempt()) {
          if (analytics?.redirectError) analytics.redirectError(); else analytics?.resume();
          error.hidden = false;
          error.textContent = 'Connection failed. Please try again.';
        }
      } finally {
        if (attempt === signupAttempt && document.getElementById('email-form') === form && !leavingPage) {
          signupPending = false;
          input.disabled = false;
          form.removeAttribute('aria-busy');
          syncCta();
        }
      }
    }

    function startOfferTimer() {
      const key = 'coomeet-premium-offer-until';
      if (offerDeadline === null) {
        try { offerDeadline = Number(sessionStorage.getItem(key)) || null; } catch {}
        if (!Number.isFinite(offerDeadline) || offerDeadline === null) {
          offerDeadline = Date.now() + 15 * 60 * 1000;
          try { sessionStorage.setItem(key, String(offerDeadline)); } catch {}
        }
      }
      const update = () => {
        const seconds = Math.max(0, Math.ceil((offerDeadline - Date.now()) / 1000));
        document.getElementById('offer-minutes').textContent = String(Math.floor(seconds / 60)).padStart(2, '0');
        document.getElementById('offer-seconds').textContent = String(seconds % 60).padStart(2, '0');
        if (!seconds) {
          document.getElementById('offer-title').textContent = 'CooMeet Premium';
          document.querySelector('.offer-clock').hidden = true;
          clearInterval(offerTimer);
        }
      };
      update();
      if (offerDeadline > Date.now()) offerTimer = setInterval(update, 1000);
    }

    function bindEmail() {
      startOfferTimer();
      const input = document.getElementById('email');
      input.value = state.email;
      const error = document.getElementById('email-error');
      document.getElementById('email-form').addEventListener('submit', submitEmail);
      ['input', 'change', 'keyup'].forEach(type => input.addEventListener(type, () => {
        state.email = input.value.trim();
        if (state.email) analytics?.emailStarted?.();
        if (validEmail(state.email) && input.validity.valid) trackEmailEntered();
        input.removeAttribute('aria-invalid');
        error.hidden = true;
        syncCta();
      }));
    }

    const viewport = window.visualViewport;
    function sizeViewport() {
      if (!viewport || viewport.scale !== 1) return;
      phone.style.setProperty('--available-height', viewport.height + 'px');
      phone.classList.toggle('compact', viewport.height < 560);
    }
    viewport?.addEventListener('resize', sizeViewport);
    sizeViewport();

    function currentStep() {
      const step = Number(location.hash.slice(1));
      return Number.isInteger(step) && step >= 1 && step <= 5 ? step : 1;
    }
    function restore() {
      const step = currentStep();
      visited = Array.isArray(history.state?.visited) ? history.state.visited : [];
      if (step !== state.step) move(step);
    }
    window.addEventListener('popstate', restore);
    window.addEventListener('hashchange', restore);
    window.addEventListener('pageshow', event => {
      if (event.persisted && state.step === 5) {
        signupPending = false;
        document.getElementById('email').disabled = false;
        document.getElementById('email-form').removeAttribute('aria-busy');
        syncCta();
      }
    });
    state.step = currentStep();
    visited = Array.isArray(history.state?.visited) ? history.state.visited : [];
    history.replaceState({ visited }, '', '#' + state.step);
    render(false);
    redirect.getOfferUrl().catch(() => {});
  }
})();
