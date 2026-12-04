if (typeof chrome !== 'undefined' && chrome.devtools?.panels) {
  chrome.devtools.panels.create(
    'SQA Hub',
    '../../icons/icon16.png',
    'src/pages/devtools/panel.html'
  );
}
