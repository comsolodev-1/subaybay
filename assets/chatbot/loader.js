(function () {
  var base = document.currentScript.src.replace(/loader\.js.*$/, '');
  function load(file, next) {
    var script = document.createElement('script');
    script.src = base + file;
    script.onload = next;
    document.body.appendChild(script);
  }
  load('config.js', function () {
    window.AI_WIDGET_CONFIG.apiEndpoint = new URL('../../api/chat.php', base).href;
    load('faq.js', function () { load('widget.js'); });
  });
})();
