// What the PDF reader (pdf.js) takes for granted in a browser and Safari before 17.4 lacks (old iPads stay
// on Safari 15, in its last version 15.8): added where missing. Loaded with the PDF reader only, in the
// page and in its worker. The newer syntax pdf.js uses is turned into older by the build (vite.config.ts);
// the rest it brings itself (core-js).
/* eslint-disable @typescript-eslint/no-explicit-any */

const P = Promise as any;
if (typeof P.withResolvers !== 'function') {
  P.withResolvers = function withResolvers<T>() {
    let resolve!: (v: T | PromiseLike<T>) => void;
    let reject!: (e?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

const A = Array.prototype as any;
if (typeof A.findLast !== 'function') {
  A.findLast = function findLast(this: unknown[], fn: (v: unknown, i: number, a: unknown[]) => unknown, self?: unknown) {
    for (let i = this.length - 1; i >= 0; i--) if (fn.call(self, this[i], i, this)) return this[i];
    return undefined;
  };
  A.findLastIndex = function findLastIndex(this: unknown[], fn: (v: unknown, i: number, a: unknown[]) => unknown, self?: unknown) {
    for (let i = this.length - 1; i >= 0; i--) if (fn.call(self, this[i], i, this)) return i;
    return -1;
  };
}
// Copies changed instead of the array itself (Safari 16).
if (typeof A.toSpliced !== 'function') {
  A.toSpliced = function toSpliced(this: unknown[], start: number, ...rest: unknown[]) {
    const copy = [...this];
    if (rest.length) copy.splice(start, rest[0] as number, ...rest.slice(1));
    else copy.splice(start);
    return copy;
  };
  A.toSorted = function toSorted(this: unknown[], fn?: (a: unknown, b: unknown) => number) {
    return [...this].sort(fn);
  };
  A.toReversed = function toReversed(this: unknown[]) {
    return [...this].reverse();
  };
}

const B = ArrayBuffer.prototype as any;
if (typeof B.transferToFixedLength !== 'function') {
  B.transferToFixedLength = function transferToFixedLength(this: ArrayBuffer, length = this.byteLength) {
    const out = new ArrayBuffer(length);
    new Uint8Array(out).set(new Uint8Array(this, 0, Math.min(length, this.byteLength)));
    return out;
  };
}

export {};
