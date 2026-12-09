const search = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const test = search.get('test') === '1';
const lowDevice = typeof navigator !== 'undefined' && /Mobi|Android/i.test(navigator.userAgent);

export const Q = {
  test,
  low: test || lowDevice,
  pixelRatio: test ? 1 : Math.min(typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : 1, lowDevice ? 1.25 : 1.5),
  bloom: !test,
  octaves: test ? 3 : 5,
  stars: test ? 1500 : 7000,
  /** Scale an instance count for the current quality. */
  n(count: number): number {
    return test ? Math.max(1, Math.floor(count / 5)) : lowDevice ? Math.floor(count / 2) : count;
  },
  seg(segments: number): number {
    return test ? Math.max(8, Math.floor(segments / 2)) : segments;
  },
};
export type Quality = typeof Q;
