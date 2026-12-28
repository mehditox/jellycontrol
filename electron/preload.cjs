'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const APP_VERSION = (() => {
  try {
    return require('../package.json').version || '1.0.0';
  } catch {
    return '1.0.0';
  }
})();

contextBridge.exposeInMainWorld('jellyControl', {
  httpRequest: (request) => ipcRenderer.invoke('http-request', request),
  platform: process.platform,
  version: APP_VERSION,
});
