import test from '@endo/ses-ava/test.js';

import harden from '@endo/harden';
import { passStyleOf as rawPassStyleOf } from '../src/passStyleOf.js';
import { Far } from '../src/make-far.js';
import { PASS_STYLE } from '../src/passStyle-helpers.js';

const extra = Symbol.for('test extra');

/** @type {(x: any) => string} */
const passStyleOf = rawPassStyleOf;

test('promise-tagged object passes as promise', t => {
  const obj = harden({ [PASS_STYLE]: 'promise' });
  t.is(passStyleOf(obj), 'promise');
  const withSym = harden({
    [PASS_STYLE]: 'promise',
    [extra]: Promise.resolve(),
  });
  t.is(passStyleOf(withSym), 'promise');
});

test('promise-tagged callable (stripped method) passes as promise', t => {
  /** @type {any} */
  const f = { m() {} }.m;
  delete f.length;
  delete f.name;
  Object.defineProperty(f, PASS_STYLE, { value: 'promise' });
  harden(f);
  t.is(passStyleOf(f), 'promise');
});

test('promise-tagged thenable via proxy, then not checked', t => {
  const target = harden({ [PASS_STYLE]: 'promise' });
  let thenReads = 0;
  const p = new Proxy(target, {
    get(tgt, key) {
      if (key === 'then') {
        thenReads += 1;
        return () => {};
      }
      return tgt[key];
    },
  });
  t.is(passStyleOf(p), 'promise');
  t.is(thenReads, 0);
});

test('promise-tagged rejections', t => {
  t.throws(() => passStyleOf(harden({ [PASS_STYLE]: 'promise', foo: 1 })), {
    message: /string-keyed/,
  });
  t.throws(
    () => passStyleOf(harden({ [PASS_STYLE]: 'promise', [extra]: () => {} })),
    { message: /Remotables must be explicitly declared|frozen/ },
  );
  t.is(passStyleOf(harden({ [PASS_STYLE]: 'promise', [extra]: {} })), 'promise');
  t.throws(() =>
    passStyleOf(harden({ [PASS_STYLE]: 'promise', [extra]: new Map() })),
  );
  t.throws(() => passStyleOf(Object.freeze({ [PASS_STYLE]: 'promise', [extra]: [] })));
  t.throws(
    () =>
      passStyleOf(
        harden(
          Object.defineProperty({ [PASS_STYLE]: 'promise' }, extra, {
            get: () => 1,
          }),
        ),
      ),
    { message: /accessor/ },
  );
  t.throws(() => passStyleOf({ [PASS_STYLE]: 'promise' }), {
    message: /non-frozen/,
  });
});

test('untagged thenables still rejected; native promises unchanged', t => {
  t.throws(() => passStyleOf(harden({ then() {} })), {
    message: /non-promise thenables/,
  });
  t.is(passStyleOf(harden(Promise.resolve())), 'promise');
  t.is(passStyleOf(Far('x', {})), 'remotable');
});
