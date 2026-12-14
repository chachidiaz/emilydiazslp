// Links screen: fills the New/Edit dialog and the delete dialog. Dialogs and toasts come from /admin/ui.js.
(function () {
  'use strict';
  var UI = window.LabUI;
  var dlg = document.getElementById('dlg-link');
  var form = dlg.querySelector('form');

  function openLink(data) {
    data = data || {};
    form.elements.id.value = data.id || '';
    form.elements.path.value = data.path || '';
    form.elements.to.value = data.to || '';
    form.elements.note.value = data.note || '';
    form.elements.code.value = String(data.code || 302);
    document.getElementById('dlg-link-h').textContent = data.id ? 'Edit link' : 'New link';
    UI.openDialog('dlg-link');
  }

  UI.$$('[data-new-link]').forEach(function (b) {
    b.addEventListener('click', function () { openLink(); });
  });
  UI.$$('[data-edit]').forEach(function (b) {
    b.addEventListener('click', function () { openLink(JSON.parse(b.getAttribute('data-edit'))); });
  });
  UI.$$('[data-delete]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = document.getElementById('dlg-delete');
      d.querySelector('[name=id]').value = b.getAttribute('data-delete');
      d.querySelector('[data-name]').textContent = b.getAttribute('data-name');
      UI.openDialog('dlg-delete');
    });
  });

  // A save that didn't pass the checks comes back with what was typed, so nothing is lost.
  if (window.LK_DRAFT) openLink(window.LK_DRAFT);
})();
