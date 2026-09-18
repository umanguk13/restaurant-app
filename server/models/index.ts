/**
 * Base Model Interface
 * All models should extend this interface
 */
export interface BaseModel {
  id?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Example User Model
 * TODO: Customize based on your needs
 */
export interface User extends BaseModel {
  name: string;
  email: string;
  role?: string;
}

/**
 * Example Property Model
 * TODO: Customize based on your ERP needs
 */
export interface Property extends BaseModel {
  name: string;
  type: 'flat' | 'plot';
  price: number;
  status: 'available' | 'sold' | 'reserved';
  location?: string;
  description?: string;
}
