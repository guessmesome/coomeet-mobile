(() => {
  'use strict';
  const analytics = window.COOMEET_ANALYTICS;
  const redirect = window.COOMEET_REDIRECT;
  const pages = Array.from(document.querySelectorAll('.page'));
  const phone = document.querySelector('.phone');
  const input = document.getElementById('email');
  const state = { step: 1, email: '', preference: null, person: null };
  let signupPending = false;
  let signupAttempt = 0;
  let emailEnteredTracked = false;
  let offerTimer = null;
  let offerDeadline = null;

  function syncCta() {
    const button = document.getElementById('next');
    button.disabled = signupPending;
    button.setAttribute('aria-busy', String(signupPending));
    button.querySelector('span').textContent = signupPending ? 'Connecting…' : 'See my trial terms';
  }
  const validEmail = value => value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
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
      if (state.step !== 5) return;
      const seconds = Math.max(0, Math.ceil((offerDeadline - Date.now()) / 1000));
      document.getElementById('offer-minutes').textContent = String(Math.floor(seconds / 60)).padStart(2, '0');
      document.getElementById('offer-seconds').textContent = String(seconds % 60).padStart(2, '0');
      if (!seconds) {
        document.getElementById('offer-title').textContent = 'CooMeet Premium';
        document.querySelector('.clock').hidden = true;
        clearInterval(offerTimer);
      }
    };
    update();
    if (offerDeadline > Date.now()) offerTimer = setInterval(update, 1000);
  }

  function stepFromHash() {
    const step = Number(location.hash.slice(1));
    return Number.isInteger(step) && step >= 1 && step <= pages.length ? step : 1;
  }

  function render(step, focus) {
    signupAttempt++;
    signupPending = false;
    input.disabled = false;
    input.form.removeAttribute('aria-busy');
    syncCta();
    clearInterval(offerTimer);
    state.step = step;
    pages.forEach((page, index) => { page.hidden = index + 1 !== step; });
    const progress = step <= 2 ? 1 : step <= 4 ? 2 : 3;
    document.querySelector('.progress').setAttribute('aria-valuenow', String(progress));
    if (step === 5) startOfferTimer();
    if (focus) pages[step - 1].querySelector('h1').focus({preventScroll: true});
    phone.scrollTop = 0;
    window.scrollTo(0, 0);
    updateViewport();
    analytics?.enter(step);
  }

  document.querySelectorAll('[data-go]').forEach(button => {
    button.addEventListener('click', () => {
      analytics?.cta(state.step);
      location.hash = button.dataset.go;
    });
  });
  window.addEventListener('hashchange', () => render(stepFromHash(), true));
  input.form.addEventListener('submit', submitEmail);
  ['input', 'change', 'keyup'].forEach(type => document.getElementById('email').addEventListener(type, event => {
    state.email = event.target.value.trim();
    if (state.email) analytics?.emailStarted?.();
    if (validEmail(state.email) && event.target.validity.valid) trackEmailEntered();
    event.target.removeAttribute('aria-invalid');
    document.getElementById('email-error').hidden = true;
    syncCta();
  }));

  // The visual viewport shrinks independently of the layout viewport in embedded browsers.
  const viewport = window.visualViewport;
  let restingHeight = viewport?.height || window.innerHeight;
  function updateViewport() {
    const height = viewport?.height || window.innerHeight;
    if (document.activeElement !== input && state.step !== 5) restingHeight = height;
    const compact = state.step === 5 && (height < 540 || restingHeight - height > 130);
    phone.classList.toggle('keyboard', compact);
    phone.style.setProperty('--visible-height', height + 'px');
    if (compact && document.activeElement === input) {
      input.form.scrollIntoView({block: 'nearest', behavior: 'instant'});
    }
  }
  viewport?.addEventListener('resize', updateViewport);
  window.addEventListener('resize', updateViewport);
  input.addEventListener('focus', updateViewport);
  window.addEventListener('pageshow', event => {
    if (event.persisted) render(stepFromHash(), false);
  });
  render(stepFromHash(), false);
  redirect.getOfferUrl().catch(() => {});
})();
