import '@testing-library/jest-dom';
import { TextEncoder, TextDecoder } from 'util';

// react-router v7 needs these in jsdom.
global.TextEncoder = global.TextEncoder || TextEncoder;
global.TextDecoder = global.TextDecoder || TextDecoder;

// Default to the desktop layout in tests unless a test overrides matchMedia.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    // Behave like a 1440px-wide desktop: any min-width up to 1440 matches.
    matches: (() => { const m = /min-width:\s*([\d.]+)px/.exec(query); return m ? Number(m[1]) <= 1440 : false; })(),
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return false; },
  });
}

// PDF export needs a real canvas; tests don't exercise it.
jest.mock('react-to-pdf', () => ({ __esModule: true, default: jest.fn(), Margin: { NONE: 0 }, Resolution: { MEDIUM: 3 } }));
window.scrollTo = () => {};
