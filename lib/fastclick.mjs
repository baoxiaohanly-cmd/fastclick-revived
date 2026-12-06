// ESM wrapper around the UMD build, for bundlers and Node.js ESM consumers.
// The UMD module detects CommonJS and exposes `module.exports = FastClick.attach`,
// so the interop default import below is the attach() factory function.
import fastclick from './fastclick.js';

export default fastclick;
export const FastClick = fastclick.FastClick;
