(() => {
  "use strict";

  // Telegram Mini App setup only. The rose is played directly from rose.mp4.
  const webApp = window.Telegram && window.Telegram.WebApp;
  if (!webApp) return;

  webApp.ready();
  webApp.expand();
  webApp.setHeaderColor("#3a0a1e");
  webApp.setBackgroundColor("#3a0a1e");
})();
