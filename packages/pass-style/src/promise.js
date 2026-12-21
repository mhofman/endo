import harden from '@endo/harden';
import { Fail, q } from '@endo/errors';
import {
  PASS_STYLE,
  confirmPassStyle,
  confirmTagRecord,
  confirmFunctionTagRecord,
} from './passStyle-helpers.js';

/**
 * @import {PassStyleHelper} from './internal-types.js'
 */

const { ownKeys, getOwnPropertyDescriptor } = Reflect;
const { hasOwn, isFrozen, getPrototypeOf, getOwnPropertyDescriptors } = Object;
const { prototype: objectPrototype } = Object;

/**
 * Checks the prototype of a promise-style value, like remotables do: it must
 * be a tag record (`PASS_STYLE: 'promise'` and a string `Symbol.toStringTag`,
 * nothing else; inheriting from `Object.prototype`, or from
 * `Function.prototype` for a callable), or, for an object, another valid
 * promise-style value.
 *
 * @param {object | Function} candidate
 * @param {(val: any) => string} passStyleOfRecur
 */
const assertPromiseProto = (candidate, passStyleOfRecur) => {
  const proto = getPrototypeOf(candidate);
  (proto !== null &&
    proto !== objectPrototype &&
    proto !== Function.prototype) ||
    Fail`A promise-style value must inherit from a promise tag record: ${candidate}`;
  if (typeof candidate === 'object') {
    const protoProto = getPrototypeOf(proto);
    if (protoProto !== objectPrototype && protoProto !== null) {
      // eslint-disable-next-line no-use-before-define
      PromiseHelper.assertRestValid(proto, passStyleOfRecur);
      return;
    }
    confirmTagRecord(proto, 'promise', Fail);
  } else {
    confirmFunctionTagRecord(proto, 'promise', Fail);
  }
  const {
    [/** @type {string} */ (/** @type {unknown} */ (PASS_STYLE))]: _tag,
    [/** @type {string} */ (/** @type {unknown} */ (Symbol.toStringTag))]:
      _iface,
    ...rest
  } = getOwnPropertyDescriptors(proto);
  ownKeys(rest).length === 0 ||
    Fail`Unexpected properties on a promise tag record ${ownKeys(rest)}`;
};

/**
 * A non-native promise-like: a frozen object or callable that inherits its
 * `PASS_STYLE: 'promise'` from a tag record (as remotables do; see
 * `assertPromiseProto`), with no own `PASS_STYLE`, no own string-keyed
 * properties, and whose own symbol-keyed properties are all data properties
 * holding passable values.
 *
 * Its `then` is not checked. It may be a thenable as long as `then` is not an
 * own property; in particular a Proxy may materialize `then` (or any other
 * property) through its `get` / `has` traps. That is a supported use case:
 * this check reads only own property descriptors and the prototype chain.
 *
 * pass-style gives the other symbol-keyed properties no meaning; a layer
 * above (e.g. eventual send) may.
 *
 * Native promises keep their own path (`assertSafePromise`). A native promise
 * carrying a `PASS_STYLE` tag comes here instead and is rejected: an own tag
 * is refused, and `Promise.prototype` is not a promise tag record.
 *
 * @type {PassStyleHelper}
 */
export const PromiseHelper = harden({
  styleName: 'promise',

  confirmCanBeValid: (candidate, reject) =>
    confirmPassStyle(candidate, candidate[PASS_STYLE], 'promise', reject),

  assertRestValid: (candidate, passStyleOfRecur) => {
    isFrozen(candidate) ||
      Fail`A promise-style value must be frozen: ${candidate}`;
    !hasOwn(candidate, PASS_STYLE) ||
      Fail`A promise-style value must not have an own PASS_STYLE (inherit it from a tag record): ${candidate}`;
    for (const key of ownKeys(candidate)) {
      typeof key === 'symbol' ||
        Fail`A promise-style value must not have own string-keyed properties: ${q(key)}`;
      const desc = /** @type {PropertyDescriptor} */ (
        getOwnPropertyDescriptor(candidate, key)
      );
      hasOwn(desc, 'value') ||
        Fail`${q(String(key))} must not be an accessor property: ${candidate}`;
      passStyleOfRecur(desc.value);
    }
    assertPromiseProto(candidate, passStyleOfRecur);
  },
});
