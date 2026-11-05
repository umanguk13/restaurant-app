export interface DataSource<T> {
  list(query?: Record<string, unknown>): Promise<T[]>;
  get(id: string): Promise<T | null>;
  create(payload: Partial<T>): Promise<T>;
  update(id: string, payload: Partial<T>): Promise<T>;
  delete(id: string): Promise<void>;
}

export interface MockDataSourceConfig<T> {
  seed: T[];
}

export class MockDataSource<T extends { id?: string | number }> implements DataSource<T> {
  constructor(private readonly config: MockDataSourceConfig<T>) {}

  async list(): Promise<T[]> {
    return [...this.config.seed];
  }

  async get(id: string): Promise<T | null> {
    const item = this.config.seed.find((entry) => String(entry.id) === String(id));
    return item ?? null;
  }

  async create(payload: Partial<T>): Promise<T> {
    const next = { ...(payload as T), id: Date.now() } as T;
    this.config.seed = [...this.config.seed, next];
    return next;
  }

  async update(id: string, payload: Partial<T>): Promise<T> {
    const index = this.config.seed.findIndex((entry) => String(entry.id) === String(id));
    if (index < 0) {
      throw new Error('Record not found');
    }

    const updated = { ...this.config.seed[index], ...payload } as T;
    this.config.seed[index] = updated;
    return updated;
  }

  async delete(id: string): Promise<void> {
    this.config.seed = this.config.seed.filter((entry) => String(entry.id) !== String(id));
  }
}
