// true while a CSS media query matches, e.g. useMediaQuery('(min-width: 1100px)').
// For layout decisions CSS alone can't make (which component to render, not just how it looks).

import { useEffect, useState } from 'react';

const matches = (query) => typeof window !== 'undefined' && window.matchMedia(query).matches;

export function useMediaQuery(query) {
  const [value, setValue] = useState(() => matches(query));
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setValue(list.matches);
    onChange();
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [query]);
  return value;
}

export default useMediaQuery;
