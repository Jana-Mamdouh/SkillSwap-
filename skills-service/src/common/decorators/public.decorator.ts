import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';
/** Marks a read-only route as accessible without a token (needed for SSR / ISR / SSG fetches). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
