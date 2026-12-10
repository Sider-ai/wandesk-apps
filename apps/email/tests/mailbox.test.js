import { test, expect, vi } from 'vitest';
import { openMailbox } from '../src/lib/mailbox.js';

test('opens the account mailbox and initializes its private inbox on first use', async () => {
  const mkdir = vi.fn().mockResolvedValue({});
  const sdk = {auth:{getUser:async () => ({uuid:'new-user', mailbox:'new-user@example.test'})},
    fs:{appData:'/Apps/email',mkdir}};
  const mailbox = await openMailbox(sdk);
  expect(mailbox.username).toBe('new-user');
  expect(mailbox.address).toBe('new-user@example.test');
  expect(mkdir).toHaveBeenCalledWith('/Apps/email/.mail/objects');
  mkdir.mockRejectedValue(new Error('Cloud unavailable'));
  await expect(openMailbox(sdk)).rejects.toThrow('Cloud unavailable');
});
