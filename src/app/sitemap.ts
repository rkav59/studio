import type { MetadataRoute } from 'next';
import { PUBLIC_PAGE_PATHS, SITE_URL } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_PAGE_PATHS.map(path => ({ url: `${SITE_URL}${path}` }));
}
