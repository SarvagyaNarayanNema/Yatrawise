import assert from 'node:assert/strict';
import test from 'node:test';
import { validateWikimediaImageUrl } from '../../server/mediaProxy';
import { INDIA_CATALOGUE_108 } from './indiaCatalogue108';
import {
  REAL_DESTINATION_PHOTOS,
  REAL_EDITORIAL_PHOTOS,
  getRegionalFoodPhoto,
  isWikimediaImageUrl,
  toMediaProxyUrl,
} from './realPlacePhotos';

test('Every one of the 108 Indian destinations has a verified real Wikimedia Commons photograph', () => {
  assert.equal(INDIA_CATALOGUE_108.length, 108);

  const missing: string[] = [];
  const invalid: string[] = [];

  for (const dest of INDIA_CATALOGUE_108) {
    if (!dest.heroImage) {
      missing.push(dest.id);
      continue;
    }
    if (!isWikimediaImageUrl(dest.heroImage)) {
      invalid.push(`${dest.id}: ${dest.heroImage}`);
    }
    if (dest.heroImage.includes('/src/assets/images/')) {
      invalid.push(`${dest.id} uses legacy local AI asset: ${dest.heroImage}`);
    }
    if (dest.heroImage.includes('utm_source=')) {
      invalid.push(`${dest.id} contains tracking query parameter: ${dest.heroImage}`);
    }
    for (const vid of dest.videos) {
      assert.ok(
        !vid.thumbnailUrl.includes('/src/assets/images/'),
        `Video ${vid.id} on ${dest.id} must not reference deleted local AI assets`
      );
      assert.ok(
        isWikimediaImageUrl(vid.thumbnailUrl),
        `Video ${vid.id} on ${dest.id} should use a verified real photo URL`
      );
    }
  }

  assert.deepEqual(missing, [], `Missing real heroImage for: ${missing.join(', ')}`);
  assert.deepEqual(invalid, [], `Invalid heroImage URLs: ${invalid.join('; ')}`);
  assert.equal(Object.keys(REAL_DESTINATION_PHOTOS).length, 108);
});

test('All editorial showcase photos are verified Wikimedia Commons photographs with zero AI local paths', () => {
  for (const [key, url] of Object.entries(REAL_EDITORIAL_PHOTOS)) {
    assert.ok(!url.includes('/src/assets/images/'), `Editorial photo ${key} uses deleted local AI path`);
    assert.ok(!url.includes('utm_source='), `Editorial photo ${key} must not contain tracking query strings`);
    assert.ok(isWikimediaImageUrl(url), `Editorial photo ${key} must be a verified Wikimedia URL`);
    assert.ok(toMediaProxyUrl(url).startsWith('/api/media/image?url='), `toMediaProxyUrl must proxy ${key}`);
  }
});

test('getRegionalFoodPhoto serves distinct, region-authentic Indian food imagery', () => {
  const kerala = getRegionalFoodPhoto('South India', 'Kerala', 'Alappuzha');
  const goa = getRegionalFoodPhoto('West India', 'Goa', 'Panaji');
  const himachal = getRegionalFoodPhoto('North India', 'Himachal Pradesh', 'Manali');
  const bengal = getRegionalFoodPhoto('East India', 'West Bengal', 'Darjeeling');
  const rajasthan = getRegionalFoodPhoto('North India', 'Rajasthan', 'Jaipur');

  const urls = new Set([kerala.url, goa.url, himachal.url, bengal.url, rajasthan.url]);
  assert.equal(urls.size, 5, 'Expected five distinct verified regional culinary photographs');
  for (const item of [kerala, goa, himachal, bengal, rajasthan]) {
    assert.ok(isWikimediaImageUrl(item.url), `Regional food photo must be verified Wikimedia URL: ${item.url}`);
  }
});

test('Cherrapunji seasonality destination ID ml-cherrapunji exists in the 108-destination catalogue', () => {
  const cherrapunji = INDIA_CATALOGUE_108.find((d) => d.id === 'ml-cherrapunji');
  assert.ok(cherrapunji, 'ml-cherrapunji must exist in INDIA_CATALOGUE_108');
  assert.ok(cherrapunji.heroImage && isWikimediaImageUrl(cherrapunji.heroImage));
});

test('Server media proxy allowlist accepts only HTTPS Wikimedia raster paths and blocks SSRF/unsafe inputs', () => {
  // Valid Wikimedia URLs
  const validUpload = validateWikimediaImageUrl(
    'https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Taj_Mahal_%28Edited%29.jpeg/960px-Taj_Mahal_%28Edited%29.jpeg'
  );
  assert.equal(validUpload.ok, true);

  const validThumb = validateWikimediaImageUrl(
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/6f/Evening_view%2C_City_Palace%2C_Udaipur.jpg/1280px-Evening_view%2C_City_Palace%2C_Udaipur.jpg'
  );
  assert.equal(validThumb.ok, true);

  // Blocked unsafe / SSRF / non-Wikimedia URLs
  const blockedUrls = [
    '',
    'http://upload.wikimedia.org/wikipedia/commons/a/ab/Test.jpg',
    'https://127.0.0.1/wikipedia/commons/a/ab/Test.jpg',
    'https://localhost/wikipedia/commons/a/ab/Test.jpg',
    'https://169.254.169.254/latest/meta-data/',
    'https://evil.example.com/wikipedia/commons/a/ab/Test.jpg',
    'https://user:pass@upload.wikimedia.org/wikipedia/commons/a/ab/Test.jpg',
    'https://upload.wikimedia.org:8443/wikipedia/commons/a/ab/Test.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/../secret.jpg',
    'https://upload.wikimedia.org/not-wikipedia/test.jpg',
    'https://upload.wikimedia.org/wikipedia/commons/a/ab/Icon.svg',
    'file:///etc/passwd',
  ];

  for (const bad of blockedUrls) {
    const res = validateWikimediaImageUrl(bad);
    assert.equal(res.ok, false, `Expected validateWikimediaImageUrl to block: ${bad}`);
  }
});
