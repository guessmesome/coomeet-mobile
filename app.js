(() => {
  'use strict';

  const redirect = window.COOMEET_REDIRECT;
  const analytics = window.COOMEET_ANALYTICS;
  const pages = ['priority', 'understand', 'reconnect', 'recap', 'offer'];
  const phone = document.querySelector('.phone');
  const progress = document.querySelector('.progress');
  const back = document.getElementById('back');
  const input = document.getElementById('email');
  const form = input.form;
  const error = document.getElementById('email-error');
  const state = { step: 1, branch: null, email: '' };
  let signupPending = false;
  let signupAttempt = 0;
  let emailEnteredTracked = false;
  let offerTimer;
  let offerDeadline = null;
  const validEmail = value => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);

  function render(step, focus = true) {
    signupAttempt++;
    signupPending = false;
    input.disabled = false;
    form.removeAttribute('aria-busy');
    error.hidden = true;
    input.removeAttribute('aria-invalid');
    clearInterval(offerTimer);
    state.step = step;
    pages.forEach((id, index) => { document.getElementById(id).hidden = index !== step - 1; });
    const position = [1, 2, 2, 3, 4][step - 1];
    progress.setAttribute('aria-valuenow', String(position));
    Array.from(progress.children).forEach((segment, index) => segment.classList.toggle('lit', index < position));
    back.hidden = step === 1;
    document.querySelectorAll('[data-answer]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.answer === state.branch));
    });
    if (step === 4) {
      const feature = document.querySelector('#' + state.branch + ' .badge');
      document.getElementById('recap-icon').replaceChildren(feature.querySelector('svg').cloneNode(true));
      document.getElementById('recap-feature').textContent = feature.textContent.trim();
      document.getElementById('recap').classList.toggle('recap-saved', state.branch === 'reconnect');
    }
    if (step === 5) {
      startOfferTimer();
      syncCta();
    }
    syncViewport();
    phone.scrollTop = 0;
    if (focus) document.getElementById(pages[step - 1] + '-title').focus({ preventScroll: true });
    analytics?.enter(step);
  }

  // Each entry stores its own branch so back, forward and reload reproduce the same preview.
  function go(step) {
    history.pushState({ step, branch: state.branch, fromFunnel: true }, '', '#' + step);
    render(step);
  }
  function restore(focus) {
    let step = Number(location.hash.slice(1));
    const entry = history.state || {};
    state.branch = ['understand', 'reconnect'].includes(entry.branch) ? entry.branch : null;
    if (!Number.isInteger(step) || step < 1 || step > 5) step = 1;
    if (step === 2 || step === 3) state.branch = pages[step - 1];
    if (step === 4 && !state.branch) step = 1;
    history.replaceState({ ...entry, step, branch: state.branch }, '', '#' + step);
    render(step, focus);
  }
  window.addEventListener('popstate', () => restore(true));
  back.addEventListener('click', () => {
    if (history.state?.fromFunnel) history.back();
    else {
      history.replaceState({}, '', '#1');
      restore(true);
    }
  });
  document.querySelectorAll('[data-answer]').forEach(button => {
    button.addEventListener('click', () => {
      if (state.step !== 1) return;
      state.branch = button.dataset.answer;
      history.replaceState({ ...history.state, branch: state.branch }, '', '#1');
      analytics?.cta(1);
      window.COOMEET_CONFIG?.trackPriority?.(state.branch);
      go(state.branch === 'understand' ? 2 : 3);
    });
  });
  for (const id of ['understand-next', 'reconnect-next', 'recap-next']) {
    document.getElementById(id).addEventListener('click', () => {
      analytics?.cta(state.step);
      go(state.step === 4 ? 5 : 4);
    });
  }

  function syncCta() {
    const button = document.getElementById('next');
    button.disabled = signupPending;
    button.setAttribute('aria-busy', String(signupPending));
    document.getElementById('submit-label').textContent = signupPending ? 'Connecting…' : 'See my trial terms';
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
      document.getElementById('offer-clock').hidden = !seconds;
      document.getElementById('discount-title').textContent = seconds ? '50% off' : 'CooMeet Premium';
      const minutesText = String(Math.floor(seconds / 60)).padStart(2, '0');
      const secondsText = String(seconds % 60).padStart(2, '0');
      document.getElementById('offer-time').textContent = minutesText + ':' + secondsText;
      if (!seconds) clearInterval(offerTimer);
    };
    update();
    if (offerDeadline > Date.now()) offerTimer = setInterval(update, 1000);
  }

  form.addEventListener('submit', submitEmail);
  for (const name of ['input', 'change', 'keyup']) {
    input.addEventListener(name, () => {
      state.email = input.value.trim();
      if (state.email) analytics?.emailStarted?.();
      if (validEmail(state.email) && input.validity.valid) trackEmailEntered();
      input.removeAttribute('aria-invalid');
      error.hidden = true;
    });
  }
  function syncViewport() {
    const height = window.visualViewport?.height || window.innerHeight;
    phone.style.setProperty('--visible-height', height + 'px');
    const compact = state.step === 5 && height <= 530;
    phone.classList.toggle('keyboard', compact);
    if (compact && document.activeElement === input) {
      requestAnimationFrame(() => form.scrollIntoView({ block: 'nearest' }));
    }
  }
  window.visualViewport?.addEventListener('resize', syncViewport);
  window.addEventListener('resize', syncViewport);
  window.addEventListener('pageshow', event => {
    if (event.persisted && state.step === 5) {
      signupPending = false;
      input.disabled = false;
      form.removeAttribute('aria-busy');
      syncCta();
      clearInterval(offerTimer);
      startOfferTimer();
    }
  });
  restore(false);
  redirect.getOfferUrl().catch(() => {});
})();
