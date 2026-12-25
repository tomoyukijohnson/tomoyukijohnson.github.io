// Makes a generated puzzle off the main thread, so the page stays responsive
// (the Standard size can take a second or two on a phone).
import { generate } from './generate.js?v=202612251337';
self.onmessage = (e) => { self.postMessage(generate(e.data)); };
