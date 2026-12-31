// The document engine in Node: XML from jsdom, and text measured as if every character were a fixed width.
import { JSDOM } from 'jsdom';

const { window } = new JSDOM('<!doctype html><body></body>');
Object.assign(globalThis, { window, document: window.document });
for (const name of ['DOMParser', 'XMLSerializer', 'Node', 'Element', 'HTMLElement', 'HTMLCanvasElement']) globalThis[name] = window[name];
const size = font => Number(/([\d.]+)px/.exec(font || '')?.[1] || 14);
const width = (text, font) => [...text].reduce((n, c) => n + (/[\u2e80-\uffef]/u.test(c) ? 1 : 0.5), 0) * size(font);
window.HTMLCanvasElement.prototype.getContext = () => new Proxy({ font: '14px x', fontKerning: 'auto', letterSpacing: '0px', wordSpacing: '0px', fontVariantCaps: 'normal', fontStretch: 'normal', textRendering: 'auto', direction: 'ltr', lang: '' }, {
  get: (target, key) => key === 'measureText' ? text => ({ width: width(text, target.font), actualBoundingBoxAscent: 0, actualBoundingBoxDescent: 0, fontBoundingBoxAscent: size(target.font) * 0.9, fontBoundingBoxDescent: size(target.font) * 0.3 })
    : key in target ? target[key] : () => {},
  set: (target, key, value) => { target[key] = value; return true; },
});
