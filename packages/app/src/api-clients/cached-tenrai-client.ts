import { asyncMemoized } from '../../../../third-party/common/ts/runtime/memorized';
import * as orig from './tenrai-client';

export * from './tenrai-client';

export const getTenraiAnimePoster = asyncMemoized('getTenraiAnimePoster', orig.getTenraiAnimePoster);
