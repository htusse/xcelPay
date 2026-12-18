import '@testing-library/jest-dom';
import { TextEncoder, TextDecoder } from 'util';

// react-router v7 needs these in jsdom.
global.TextEncoder = global.TextEncoder || TextEncoder;
global.TextDecoder = global.TextDecoder || TextDecoder;

// Default to the desktop layout in tests unless a test overrides matchMedia.
if (!window.matchMedia) {
  window.matchMedia = (query) => ({
    matches: /min-width:\s*900/.test(query),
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
