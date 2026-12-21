import test from '@endo/ses-ava/test.js';

import harden from '@endo/harden';
import hardenIsNoop from '@endo/harden/is-noop.js';
import { passStyleOf as rawPassStyleOf } from '../src/passStyleOf.js';
import { Far } from '../src/make-far.js';
import { PASS_STYLE } from '../src/passStyle-helpers.js';

const extra = Symbol.for('test extra');

/** @type {(x: any) => string} */
const passStyleOf = rawPassStyleOf;

/** A tag record: non-enumerable data properties, like Far's. */
const makeTag = (proto, props) =>
  harden(
    Object.create(
      proto,
      Object.fromEntries(
        Reflect.ownKeys(props).map(k => [k, { value: props[k] }]),
      ),
    ),
  );
/** A promise tag record, for objects. */
const tag = makeTag(Object.prototype, {
  [PASS_STYLE]: 'promise',
  [Symbol.toStringTag]: 'Promise',
});
/** A promise tag record, for callables. */
const fnTag = makeTag(Function.prototype, {
  [PASS_STYLE]: 'promise',
  [Symbol.toStringTag]: 'Promise',
});

/** A frozen object inheriting from `proto`, with own `props`. */
const make = (proto, props = {}) =>
  harden(Object.create(proto, Object.getOwnPropertyDescriptors(props)));

test('object inheriting from a promise tag record passes as promise', t => {
  t.is(passStyleOf(make(tag)), 'promise');
  t.is(passStyleOf(make(tag, { [extra]: Promise.resolve() })), 'promise');
  t.is(passStyleOf(make(tag, { [extra]: {} })), 'promise');
});

test('inheriting from another promise-style object passes', t => {
  const base = make(tag);
  t.is(passStyleOf(make(base)), 'promise');
  t.is(passStyleOf(make(make(base), { [extra]: 1 })), 'promise');
});

test('callable (stripped method) inheriting from a function tag record passes', t => {
  /** @type {any} */
  const f = { m() {} }.m;
  delete f.length;
  delete f.name;
  Object.setPrototypeOf(f, fnTag);
  Object.defineProperty(f, extra, { value: 1 });
  harden(f);
  t.is(passStyleOf(f), 'promise');
});

test('thenable through a proxy: then is not read (a supported use case)', t => {
  const target = make(tag);
  let reads = 0;
  const p = new Proxy(target, {
    get(tgt, key) {
      if (key === 'then') {
        reads += 1;
        return () => {};
      }
      return Reflect.get(tgt, key);
    },
    has(tgt, key) {
      if (key === 'then') reads += 1;
      return key === 'then' || Reflect.has(tgt, key);
    },
  });
  t.is(passStyleOf(p), 'promise');
  t.is(reads, 0);
});

test('an own PASS_STYLE is refused (also on a native promise)', t => {
  t.throws(() => passStyleOf(harden({ [PASS_STYLE]: 'promise' })), {
    message: /own PASS_STYLE/,
  });
  t.throws(() => passStyleOf(make(tag, { [PASS_STYLE]: 'promise' })), {
    message: /own PASS_STYLE/,
  });
  const native = Promise.resolve(1);
  Object.defineProperty(native, PASS_STYLE, { value: 'promise' });
  harden(native);
  t.throws(() => passStyleOf(native), { message: /own PASS_STYLE/ });
  t.throws(() => passStyleOf(tag), { message: /own PASS_STYLE/ },
    'the tag record itself is not a promise');
});

test('bad prototypes are refused', t => {
  const fakeProto = harden(
    Object.create(Promise.prototype, { [PASS_STYLE]: { value: 'promise' } }),
  );
  t.throws(() => passStyleOf(make(fakeProto)), {
    message: /own PASS_STYLE|tagRecord/,
  });
  const noIface = makeTag(Object.prototype, { [PASS_STYLE]: 'promise' });
  t.throws(() => passStyleOf(make(noIface)), { message: /toStringTag/ });
  const extraOnTag = makeTag(Object.prototype, {
    [PASS_STYLE]: 'promise',
    [Symbol.toStringTag]: 'Promise',
    [extra]: 1,
  });
  t.throws(() => passStyleOf(make(extraOnTag)), {
    message: /Unexpected properties/,
  });
  const remotableTag = Object.getPrototypeOf(Far('r', {}));
  t.throws(() =>
    passStyleOf(
      harden(
        Object.create(remotableTag, {
          [PASS_STYLE]: { value: 'promise' },
        }),
      ),
    ),
  );
  // a callable must inherit from a function tag record
  /** @type {any} */
  const f = { m() {} }.m;
  delete f.length;
  delete f.name;
  Object.setPrototypeOf(f, tag);
  harden(f);
  t.throws(() => passStyleOf(f), { message: /Function.prototype/ });
});

test('own property rules', t => {
  t.throws(() => passStyleOf(make(tag, { foo: 1 })), {
    message: /string-keyed/,
  });
  t.throws(() => passStyleOf(make(tag, { [extra]: () => {} })), {
    message: /Remotables must be explicitly declared|frozen/,
  });
  t.throws(() => passStyleOf(make(tag, { [extra]: new Map() })));
  t.throws(
    () =>
      passStyleOf(
        harden(
          Object.create(tag, {
            [extra]: { get: () => 1 },
          }),
        ),
      ),
    { message: /accessor/ },
  );
  if (!hardenIsNoop(harden)) {
    t.throws(() => passStyleOf(Object.create(tag)), { message: /non-frozen/ });
  }
});

test('untagged thenables still rejected; native promises unchanged', t => {
  t.throws(() => passStyleOf(harden({ then() {} })), {
    message: /non-promise thenables/,
  });
  t.is(passStyleOf(harden(Promise.resolve())), 'promise');
  t.is(passStyleOf(Far('x', {})), 'remotable');
});
