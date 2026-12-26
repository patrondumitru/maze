// Client telemetry — Sentry (error tracking) + PostHog (analytics).
// Config-driven from /config.js (window.APP_CONFIG). Safe no-op when unconfigured,
// so local/offline runs and the hardware port are unaffected.
(function () {
  var c = window.APP_CONFIG || {};

  // --- Sentry: errors-only browser bundle (NOT the loader/tracing/replay bundle).
  // Replay would spawn a Web Worker from a blob: URL, which our CSP blocks — and
  // we don't want session replay anyway. The errors-only bundle needs no worker,
  // no extra CSP. DSN comes from /config.js so each deploy points at its own
  // project. Errors before this loads aren't captured (acceptable: gameplay
  // errors happen well after page load).
  if (c.sentryDsn) {
    var s = document.createElement('script');
    s.src = 'https://browser.sentry-cdn.com/10.58.0/bundle.min.js';
    s.crossOrigin = 'anonymous';
    s.onload = function () {
      if (window.Sentry && window.Sentry.init) {
        window.Sentry.init({ dsn: c.sentryDsn, release: c.release, environment: c.env });
      }
    };
    document.head.appendChild(s);
  }

  // --- PostHog: product analytics (P0-05) ---
  // Loaded only when a phc_ project key is configured AND the visitor hasn't
  // opted out via Do-Not-Track. array.js loads from the CSP-allowed assets host.
  var dnt = navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.msDoNotTrack === '1';
  if (c.posthogKey && !dnt) {
    // Official PostHog web snippet — queues calls until array.js loads.
    !function (t, e) { var o, n, p, r; e.__SV || (window.posthog = e, e._i = [], e.init = function (i, s, a) { function g(t, e) { var o = e.split('.'); 2 == o.length && (t = t[o[0]], e = o[1]), t[e] = function () { t.push([e].concat(Array.prototype.slice.call(arguments, 0))) } } (p = t.createElement('script')).type = 'text/javascript', p.crossOrigin = 'anonymous', p.async = !0, p.src = s.api_host.replace('.i.posthog.com', '-assets.i.posthog.com') + '/static/array.js', (r = t.getElementsByTagName('script')[0]).parentNode.insertBefore(p, r); var u = e; for (void 0 !== a ? u = e[a] = [] : a = 'posthog', u.people = u.people || [], u.toString = function (t) { var e = 'posthog'; return 'posthog' !== a && (e += '.' + a), t || (e += ' (stub)'), e }, u.people.toString = function () { return u.toString(1) + '.people (stub)' }, o = 'init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags updateEarlyAccessFeatureEnrollment getEarlyAccessFeatures on onFeatureFlags onSessionId getSurveys getActiveMatchingSurveys renderSurvey canRenderSurvey getNextSurveyStep identify setPersonProperties group resetGroups setPersonPropertiesForFlags resetPersonPropertiesForFlags setGroupPropertiesForFlags resetGroupPropertiesForFlags reset get_distinct_id getGroups get_session_id get_session_replay_url alias set_config startSessionRecording stopSessionRecording sessionRecordingStarted captureException loadToolbar get_property getSessionProperty createPersonProfile opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing clear_opt_in_out_capturing debug getPageViewId captureTraceFeedback captureTraceMetric'.split(' '), n = 0; n < o.length; n++) g(u, o[n]); e._i.push([i, s, a]) }, e.__SV = 1) }(document, window.posthog || []);

    window.posthog.init(c.posthogKey, { api_host: c.posthogHost, person_profiles: 'identified_only' });
  }

  // --- Thin analytics wrapper ---------------------------------------------------
  // window.track(event, props) -> posthog.capture, SAFE NO-OP otherwise so a
  // blocked / unconfigured / DNT environment never throws or breaks gameplay.
  window.track = function (event, props) {
    try {
      if (window.posthog && typeof window.posthog.capture === 'function') {
        window.posthog.capture(event, props || {});
      }
    } catch (e) { /* telemetry must never break gameplay */ }
  };

  // Fire session_start once on load.
  window.track('session_start', {
    platform: navigator.platform || 'unknown',
    referrer: document.referrer || '',
  });
})();
