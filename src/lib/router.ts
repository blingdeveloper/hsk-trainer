import { useEffect, useState } from 'react';

// Hash routes work on any static host (GitHub Pages) and offline.
export type Route =
  | { name: 'home' }
  | { name: 'write' }
  | { name: 'entry'; word: string }
  | { name: 'practice'; resume?: boolean }
  | { name: 'mistakes' }
  | { name: 'characters'; char?: string }
  | { name: 'words'; word?: string }
  | { name: 'cards' }
  | { name: 'licences' }
  | { name: 'settings' };

/** Decodes a link part. A badly encoded one ("%E0%A4%A") is used as typed instead of crashing the app. */
function decode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

export function parseRoute(hash: string): Route {
  const [, name = '', arg = ''] = hash.replace(/^#/, '').split('/');
  switch (name) {
    case 'write':
      return { name: 'write' };
    case 'entry':
      return arg ? { name: 'entry', word: decode(arg) } : { name: 'write' };
    case 'practice':
      return arg === 'resume' ? { name: 'practice', resume: true } : { name: 'practice' };
    case 'mistakes':
      return { name: 'mistakes' };
    case 'characters':
      return arg ? { name: 'characters', char: decode(arg) } : { name: 'characters' };
    case 'cards':
      return { name: 'cards' };
    case 'words':
      return arg ? { name: 'words', word: decode(arg) } : { name: 'words' };
    case 'licences':
      return { name: 'licences' };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'home' };
  }
}

export function href(route: Route): string {
  if (route.name === 'entry') return `#/entry/${encodeURIComponent(route.word)}`;
  if (route.name === 'practice' && route.resume) return '#/practice/resume';
  if (route.name === 'characters' && route.char) return `#/characters/${encodeURIComponent(route.char)}`;
  if (route.name === 'words' && route.word) return `#/words/${encodeURIComponent(route.word)}`;
  return `#/${route.name === 'home' ? '' : route.name}`;
}

// Hash of the previous in-app page, for "Back" links. Empty when the page was opened directly.
let previousHash = '';
window.addEventListener('hashchange', (e) => {
  previousHash = new URL(e.oldURL).hash;
});

export function hasInAppHistory(): boolean {
  return previousHash !== '';
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
