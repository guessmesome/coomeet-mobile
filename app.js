(() => {
  'use strict';
  const redirect = window.COOMEET_REDIRECT;
  const analytics = window.COOMEET_ANALYTICS;
  const pages = [...document.querySelectorAll('.page')];
  const phone = document.querySelector('.phone');
  const back = document.getElementById('back');
  const form = document.getElementById('email-form');
  const input = document.getElementById('email');
  const movie = document.getElementById('movie');
  const play = document.getElementById('play');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const state = { step: 1, email: '' };
  let signupPending = false;
  let signupAttempt = 0;
  let emailEnteredTracked = false;
  let offerDeadline = null;
  let offerTimer;
  let manualPlayback = null;
  const validEmail = value => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

  function syncCta() {
    const next = document.getElementById('next');
    next.disabled = signupPending;
    next.setAttribute('aria-busy', String(signupPending));
    next.querySelector('span').textContent = signupPending ? 'Connecting…' : 'See my trial terms';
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
    function update() {
      const seconds = Math.max(0, Math.ceil((offerDeadline - Date.now()) / 1000));
      document.getElementById('offer-minutes').textContent = String(Math.floor(seconds / 60)).padStart(2,'0');
      document.getElementById('offer-seconds').textContent = String(seconds % 60).padStart(2,'0');
      if (!seconds) {
        document.getElementById('discount').textContent = 'CooMeet Premium';
        document.querySelector('.offer-clock').hidden = true;
        clearInterval(offerTimer);
      }
    }
    update();
    if (offerDeadline > Date.now()) offerTimer = setInterval(update, 1000);
  }

  function syncPlayback() {
    if (state.step !== 1 || document.hidden || !(manualPlayback ?? !reducedMotion.matches)) {
      movie.pause();
      return;
    }
    if (!movie.getAttribute('src')) movie.src = movie.dataset.src;
    movie.play().catch(() => {});
  }
  function showPlaybackState() {
    play.classList.toggle('playing', !movie.paused);
    play.setAttribute('aria-label', movie.paused ? 'Play preview' : 'Pause preview');
  }
  play.addEventListener('click', () => {
    manualPlayback = movie.paused;
    syncPlayback();
  });
  movie.addEventListener('play', showPlaybackState);
  movie.addEventListener('pause', showPlaybackState);
  movie.addEventListener('error', () => {
    movie.hidden = true;
    const poster = document.createElement('img');
    poster.src = movie.poster;
    poster.alt = 'Recorded video preview';
    poster.className = 'fallback-poster';
    movie.after(poster);
    play.parentElement.hidden = true;
  }, { once: true });
  movie.addEventListener('timeupdate', () => {
    document.getElementById('first-frame').hidden = movie.currentTime > 0 && movie.readyState >= 2;
    if (Number.isFinite(movie.duration)) {
      movie.parentElement.style.setProperty('--elapsed', (100 * movie.currentTime / movie.duration) + '%');
    }
  });
  document.addEventListener('visibilitychange', syncPlayback);
  reducedMotion.addEventListener('change', () => {
    manualPlayback = null;
    if (reducedMotion.matches) {
      document.getElementById('first-frame').hidden = false;
      movie.removeAttribute('src');
      movie.load();
    }
    syncPlayback();
  });

  function stepFromHash() {
    const n = Number(location.hash.slice(1));
    return Number.isInteger(n) && n >= 1 && n <= pages.length ? n : 1;
  }
  function show(step, focus = true) {
    clearInterval(offerTimer);
    signupAttempt++;
    signupPending = false;
    input.disabled = false;
    form.removeAttribute('aria-busy');
    syncCta();
    state.step = step;
    pages.forEach((page, index) => { page.hidden = index + 1 !== step; });
    back.hidden = step === 1;
    phone.scrollTop = 0;
    if (focus) pages[step - 1].querySelector('h1').focus({ preventScroll: true });
    if (step === 5) startOfferTimer();
    syncPlayback();
    analytics?.enter(step);
  }
  phone.addEventListener('click', event => {
    const button = event.target.closest('[data-go]');
    if (!button || !pages[state.step-1].contains(button)) return;
    if (button.classList.contains('cta')) analytics?.cta(state.step);
    const step = Number(button.dataset.go);
    history.pushState({ from: state.step }, '', '#' + step);
    show(step);
  });
  function followLocation() {
    const step = stepFromHash();
    if (step !== state.step) show(step);
  }
  window.addEventListener('popstate', followLocation);
  window.addEventListener('hashchange', followLocation);
  back.addEventListener('click', () => {
    if (history.state?.from) history.back();
    else {
      history.replaceState(null, '', '#1');
      show(1);
    }
  });

  form.addEventListener('submit', submitEmail);
  ['input', 'change', 'keyup'].forEach(type => input.addEventListener(type, () => {
    state.email = input.value.trim();
    if (state.email) analytics?.emailStarted?.();
    if (validEmail(state.email) && input.validity.valid) trackEmailEntered();
    input.removeAttribute('aria-invalid');
    document.getElementById('email-error').hidden = true;
    syncCta();
  }));
  function fitViewport() {
    const viewport = window.visualViewport;
    if (!viewport || viewport.scale !== 1) return;
    phone.style.setProperty('--visible-height', Math.round(viewport.height) + 'px');
    const typing = state.step === 5 && document.activeElement === input && viewport.height < 590;
    phone.classList.toggle('keyboard', typing);
    if (typing) requestAnimationFrame(() => { phone.scrollTop = phone.scrollHeight; });
  }
  window.visualViewport?.addEventListener('resize', fitViewport);
  input.addEventListener('focus', fitViewport);
  input.addEventListener('blur', fitViewport);
  fitViewport();
  show(stepFromHash(), false);
  redirect.getOfferUrl().catch(() => {});
})();
