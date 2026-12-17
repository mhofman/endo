import harden from '@endo/harden';
import { Fail, q } from '@endo/errors';
import { PASS_STYLE, confirmPassStyle } from './passStyle-helpers.js';

/**
 * @import {PassStyleHelper} from './internal-types.js'
 */

const { ownKeys, getOwnPropertyDescriptor } = Reflect;
const { hasOwn, isFrozen } = Object;

/**
 * A non-native promise-like: a frozen object or callable whose own
 * `PASS_STYLE` data property is `'promise'`, with no own string-keyed
 * properties, and whose own symbol-keyed properties are all data properties
 * holding passable values. Its `then`, if any, is not checked: it may be a
 * thenable, as long as `then` is not an own property.
 *
 * pass-style gives the other symbol-keyed properties no meaning; a layer
 * above (e.g. eventual send) may.
 *
 * Native promises do not carry the tag and keep their own path
 * (`assertSafePromise`).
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
    const tagDesc = getOwnPropertyDescriptor(candidate, PASS_STYLE);
    (tagDesc !== undefined &&
      hasOwn(tagDesc, 'value') &&
      tagDesc.value === 'promise') ||
      Fail`A promise-style value must have an own PASS_STYLE data property: ${candidate}`;
    for (const key of ownKeys(candidate)) {
      typeof key === 'symbol' ||
        Fail`A promise-style value must not have own string-keyed properties: ${q(key)}`;
      if (key !== PASS_STYLE) {
        const desc = /** @type {PropertyDescriptor} */ (
          getOwnPropertyDescriptor(candidate, key)
        );
        hasOwn(desc, 'value') ||
          Fail`${q(String(key))} must not be an accessor property: ${candidate}`;
        passStyleOfRecur(desc.value);
      }
    }
  },
});
