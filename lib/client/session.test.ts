import { beforeEach, expect, it, vi } from 'vitest';
import { auth } from './auth';
import { ensureSession } from './session';
vi.mock('./auth', () => ({ auth: vi.fn() }));
const getSession = vi.fn();
const signInAnonymously = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(auth).mockReturnValue({ auth: { getSession, signInAnonymously } } as unknown as ReturnType<typeof auth>);
});
it('giữ nguyên phiên hiện có', async () => {
  getSession.mockResolvedValue({ data: { session: { access_token: 'existing' } } });
  expect((await ensureSession()).access_token).toBe('existing');
  expect(signInAnonymously).not.toHaveBeenCalled();
});
it('hai lần khởi tạo chỉ tạo một phiên ẩn danh', async () => {
  getSession.mockResolvedValue({ data: { session: null } });
  signInAnonymously.mockResolvedValue({ data: { session: { access_token: 'anonymous' } } });
  const sessions = await Promise.all([ensureSession(), ensureSession()]);
  expect(sessions[0]).toBe(sessions[1]);
  expect(signInAnonymously).toHaveBeenCalledTimes(1);
});
it('cho phép thử lại khi tạo phiên thất bại', async () => {
  getSession.mockResolvedValue({ data: { session: null } });
  signInAnonymously.mockResolvedValueOnce({ error: new Error('offline') })
    .mockResolvedValueOnce({ data: { session: { access_token: 'retry' } } });
  await expect(ensureSession()).rejects.toThrow('offline');
  expect((await ensureSession()).access_token).toBe('retry');
});
