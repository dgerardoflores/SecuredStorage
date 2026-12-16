import { createCipheriv, createHash, createHmac, randomBytes } from 'node:crypto';

// Independent 1.x wire-format fixture. Test data only.
export function legacyFixture(key, value) {
  const hash = text => createHash('md5').update(text).digest('hex');
  const encrypt = (text, secret) => {
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-128-ctr', Buffer.from(secret), iv);
    return Buffer.concat([iv, cipher.update(text, 'utf8'), cipher.final()]).toString('base64');
  };
  const seed = '1234567890123456';
  const secret = hash(seed).slice(0, 16);
  const pointer = encrypt('https://example.test', seed);
  const name = createHmac('md5', secret).update(key).digest('hex');
  return [['sapphire-pwd', pointer], [pointer, secret],
    [name, Buffer.from(encrypt(JSON.stringify(value), secret), 'utf8').toString('base64')]];
}
