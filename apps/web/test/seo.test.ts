import { describe, expect, it } from 'vitest';
import { routeMeta, toolPageTitle } from '../src/lib/seo';

describe('routeMeta', () => {
  it('adds absolute og:image, og:url and canonical when an origin is known', () => {
    const meta = routeMeta('T', 'D', '/tools', 'https://example.com');

    expect(meta).toContainEqual({
      property: 'og:image',
      content: 'https://example.com/og-image.png',
    });

    expect(meta).toContainEqual({ property: 'og:url', content: 'https://example.com/tools' });
    expect(meta).toContainEqual({ name: 'twitter:card', content: 'summary_large_image' });

    expect(meta).toContainEqual({
      tagName: 'link',
      rel: 'canonical',
      href: 'https://example.com/tools',
    });
  });

  it('emits no og:image and keeps twitter:card summary without an origin', () => {
    const meta = routeMeta('T', 'D', '/tools', undefined);

    expect(meta.some((entry) => 'property' in entry && entry.property === 'og:image')).toBe(false);
    expect(meta).toContainEqual({ name: 'twitter:card', content: 'summary' });
  });
});

describe('toolPageTitle', () => {
  it('keeps every claim when the title fits in 60 characters', () => {
    expect(toolPageTitle('JSON Format')).toBe(
      'JSON Format – Free, Offline, No Upload | Dev Toolora',
    );
  });

  it('drops the upload claim from titles longer than 60 characters', () => {
    expect(toolPageTitle('Markdown Table Generator')).toBe(
      'Markdown Table Generator – Free, Offline | Dev Toolora',
    );
  });
});
