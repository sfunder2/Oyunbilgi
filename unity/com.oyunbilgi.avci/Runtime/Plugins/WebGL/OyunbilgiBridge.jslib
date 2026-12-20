// Unity -> sayfa köprüsü. Sayfa tarafı public/avci-unity.html içindeki window.OyunUnity nesnesidir.
mergeInto(LibraryManager.library, {
  OyunReady: function () { if (window.OyunUnity) window.OyunUnity.ready(); },
  OyunHud: function (p) { if (window.OyunUnity) window.OyunUnity.hud(UTF8ToString(p)); },
  OyunAsk: function (p) { if (window.OyunUnity) window.OyunUnity.ask(UTF8ToString(p)); },
  OyunEvent: function (n, d) { if (window.OyunUnity) window.OyunUnity.event(UTF8ToString(n), UTF8ToString(d)); },
});
