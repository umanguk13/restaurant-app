import bcrypt from 'bcryptjs';
import { Sequelize } from 'sequelize';
import { AppConfig } from '../../src/config/app.config';
import { bootstrapInitialAdmin } from '../../src/infrastructure/database/initial-admin-bootstrap';

const mockTransaction = Symbol('transaction');
const mockDatabase = {
  query: jest.fn(),
  transaction: jest.fn(),
};

jest.mock('sequelize', () => ({
  ...jest.requireActual<typeof import('sequelize')>('sequelize'),
  Sequelize: jest.fn(() => mockDatabase),
}));

describe('initial administrator bootstrap', () => {
  const sequelize = new Sequelize({ dialect: 'postgres' });
  const bootstrap: NonNullable<AppConfig['initialAdminBootstrap']> = {
    email: 'admin@example.com',
    password: 'unit-test-only-passphrase',
    firstName: 'Admin',
    lastName: 'User',
    organizationName: 'Restaurant Group',
    organizationCode: 'RESTAURANT-GROUP',
  };

  beforeEach(() => {
    mockDatabase.query.mockReset().mockResolvedValue([]);
    mockDatabase.transaction.mockReset().mockImplementation(
      (work: (transaction: symbol) => Promise<unknown>) => work(mockTransaction),
    );
  });

  function emptyDatabase(): void {
    mockDatabase.query
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ exists: false }]);
  }

  it('creates a hashed login and organization-scoped administrator with non-aggregator permissions', async () => {
    emptyDatabase();

    await expect(bootstrapInitialAdmin(sequelize, bootstrap, 10)).resolves.toBe('created');

    const userInsert = mockDatabase.query.mock.calls.find(
      ([sql]) => String(sql).includes('INSERT INTO users'),
    );
    expect(userInsert).toBeDefined();
    const passwordHash: string = userInsert![1].bind[5];
    expect(passwordHash).not.toBe(bootstrap.password);
    await expect(bcrypt.compare(bootstrap.password, passwordHash)).resolves.toBe(true);

    const organizationInsert = mockDatabase.query.mock.calls.find(
      ([sql]) => String(sql).includes('INSERT INTO organizations'),
    );
    const organizationId: string = organizationInsert![1].bind[0];
    const userId: string = userInsert![1].bind[0];
    expect(userInsert![1].bind).toEqual([
      userId, organizationId, bootstrap.email, bootstrap.firstName, bootstrap.lastName,
      passwordHash, expect.any(Date),
    ]);
    expect(mockDatabase.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO user_role_assignments'),
      expect.objectContaining({
        bind: [expect.any(String), userId, expect.any(String), organizationId, expect.any(Date)],
        transaction: mockTransaction,
      }),
    );
    expect(mockDatabase.query).toHaveBeenCalledWith(
      expect.stringContaining("'ORGANIZATION'"),
      expect.objectContaining({ transaction: mockTransaction }),
    );
    expect(mockDatabase.query).toHaveBeenCalledWith(
      expect.stringContaining("domain NOT IN ('aggregator-integrations', 'aggregator-events')"),
      expect.objectContaining({ transaction: mockTransaction }),
    );
    expect(mockDatabase.query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO outlets'),
      expect.objectContaining({ transaction: mockTransaction }),
    );
    const workspaceInsert = mockDatabase.query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO workspaces'));
    const restaurantInsert = mockDatabase.query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO restaurants'));
    const outletInsert = mockDatabase.query.mock.calls.find(([sql]) => String(sql).includes('INSERT INTO outlets'));
    expect(workspaceInsert![1].bind[1]).toBe(organizationId);
    expect(restaurantInsert![1].bind[1]).toBe(workspaceInsert![1].bind[0]);
    expect(outletInsert![1].bind[1]).toBe(restaurantInsert![1].bind[0]);
    expect(mockDatabase.query).toHaveBeenLastCalledWith(
      'INSERT INTO application_bootstrap (name, status) VALUES ($1, $2)',
      { bind: ['initial-admin', 'created'], transaction: mockTransaction },
    );
    for (const [sql, options] of mockDatabase.query.mock.calls.slice(1)) {
      expect(options.transaction).toBe(mockTransaction);
      expect(sql).not.toContain(bootstrap.password);
    }
  });

  it('does not reset an administrator after bootstrap completed, even with changed credentials', async () => {
    mockDatabase.query.mockResolvedValueOnce([]).mockResolvedValueOnce([{ status: 'created' }]);

    await expect(bootstrapInitialAdmin(sequelize, {
      ...bootstrap, password: 'different-unit-test-passphrase',
    }, 10)).resolves.toBe('already_completed');
    expect(mockDatabase.query).toHaveBeenCalledTimes(2);
  });

  it('does not recreate an administrator after a previously recorded skip', async () => {
    mockDatabase.query.mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ status: 'skipped_existing_users' }]);

    await expect(bootstrapInitialAdmin(sequelize, bootstrap, 10)).resolves.toBe('skipped_existing_users');
    expect(mockDatabase.query).toHaveBeenCalledTimes(2);
  });

  it('preserves existing users and records that bootstrap was skipped', async () => {
    mockDatabase.query.mockResolvedValueOnce([]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ exists: true }]);

    await expect(bootstrapInitialAdmin(sequelize, bootstrap, 10)).resolves.toBe('skipped_existing_users');
    expect(mockDatabase.query).toHaveBeenCalledTimes(4);
    expect(mockDatabase.query).toHaveBeenLastCalledWith(
      'INSERT INTO application_bootstrap (name, status) VALUES ($1, $2)',
      { bind: ['initial-admin', 'skipped_existing_users'], transaction: mockTransaction },
    );
  });

  it('leaves an empty database eligible for later bootstrap when settings are absent', async () => {
    emptyDatabase();

    await expect(bootstrapInitialAdmin(sequelize, undefined, 10)).resolves.toBe('disabled');
    expect(mockDatabase.query).toHaveBeenCalledTimes(3);
  });

  it('propagates seed failures without recording successful completion', async () => {
    emptyDatabase();
    const failure = new Error('user insert failed');
    mockDatabase.query.mockResolvedValueOnce([]).mockRejectedValueOnce(failure);

    await expect(bootstrapInitialAdmin(sequelize, bootstrap, 10)).rejects.toBe(failure);
    expect(mockDatabase.query).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO application_bootstrap'),
      expect.anything(),
    );
  });
});
