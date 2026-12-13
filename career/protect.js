(function () {
  'use strict';
  // Discourages casual copying: no right-click menu, no copy/cut/drag, no text selection, and no
  // Ctrl+C/X/A/U/S/P or F12 shortcuts. The application form's fields are the exception: there applicants
  // can right-click, copy, cut and paste (the form only exists on jobapply.html).
  // This cannot stop a determined visitor, since the page has to reach the browser to be shown.
  function inField(t) { return !!(t && t.closest && t.closest('input, textarea, select')); }
  function block(e) { if (!inField(e.target)) e.preventDefault(); }

  document.addEventListener('contextmenu', block);
  ['copy', 'cut', 'dragstart', 'selectstart'].forEach(function (type) { document.addEventListener(type, block); });

  document.addEventListener('keydown', function (e) {
    var k = (e.key || '').toLowerCase();
    var ctrl = e.ctrlKey || e.metaKey;
    var devtools = k === 'f12' || (ctrl && e.shiftKey && 'ijc'.indexOf(k) !== -1);
    var always = ctrl && (k === 'u' || k === 's' || k === 'p');
    var outsideFields = ctrl && (k === 'c' || k === 'x' || k === 'a') && !inField(e.target);
    if (devtools || always || outsideFields) e.preventDefault();
  });

  var style = document.createElement('style');
  style.textContent = 'body{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}' +
    'input,textarea,select{-webkit-user-select:text;user-select:text}img,video{-webkit-user-drag:none}';
  document.head.appendChild(style);
})();
