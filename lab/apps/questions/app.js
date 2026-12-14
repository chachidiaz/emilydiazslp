// Cohort questions screen: fills the delete dialog. Dialogs, toasts and "Copy page link" come from /admin/ui.js.
(function () {
  'use strict';
  var UI = window.LabUI;
  UI.$$('[data-delete]').forEach(function (b) {
    b.addEventListener('click', function () {
      var d = document.getElementById('dlg-delete');
      d.querySelector('[name=id]').value = b.getAttribute('data-delete');
      d.querySelector('[data-name]').textContent = b.getAttribute('data-name');
      UI.openDialog('dlg-delete');
    });
  });
})();
